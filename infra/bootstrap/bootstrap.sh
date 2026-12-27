#!/usr/bin/env bash
set -euo pipefail

export PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
export DEBIAN_FRONTEND=noninteractive
export LC_ALL=C

PREFLIGHT_ONLY=0
KEY_FILE="${DEPLOY_SSH_PUBLIC_KEY_FILE:-}"
KEY_LINE=""
SSH_PORTS=()
TEMP_FILES=()
CREATING_SWAP=0
ARCH=""
FREE_KIB=0

readonly DEPLOY_USER=deploy
readonly DEPLOY_HOME=/home/deploy
readonly DAEMON_JSON=/etc/docker/daemon.json
readonly SWAPFILE=/swapfile
readonly FSTAB=/etc/fstab
readonly BASE_PACKAGES=(ca-certificates curl jq ufw)
readonly DOCKER_PACKAGES=(docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin)
readonly CONFLICTS=(docker.io docker-doc docker-compose docker-compose-v2 podman-docker containerd runc)
readonly COLLAB_DIRS=(
  /opt/collab-board
  /opt/collab-board/infra
  /opt/collab-board/infra/caddy
  /opt/collab-board/scripts
  /opt/collab-board/develop
  /opt/collab-board/develop/state
  /opt/collab-board/staging
  /opt/collab-board/staging/state
)

log() { printf '[INFO] %s\n' "$*"; }
warn() { printf '[WARN] %s\n' "$*" >&2; }
die() { printf '[ERROR] %s\n' "$*" >&2; exit 1; }

cleanup() {
  local file
  for file in "${TEMP_FILES[@]+"${TEMP_FILES[@]}"}"; do
    rm -f -- "$file" || true
  done
  if (( CREATING_SWAP )); then
    rm -f -- "$SWAPFILE" || true
  fi
}
trap cleanup EXIT

usage() {
  cat <<'HELP'
Usage: bootstrap.sh [--preflight-only] [--deploy-ssh-key-file <path>]
       bootstrap.sh --help

Bootstrap a clean Ubuntu 22.04 VPS. Run as root or via sudo, including preflight (sshd -T needs host keys).

  --preflight-only         Check inputs and environment without changes.
  --deploy-ssh-key-file    Single ordinary Ed25519 public key file.
                           Required for installation. Can also be set with
                           DEPLOY_SSH_PUBLIC_KEY_FILE.
  -h, --help               Show this help.

SSH configuration is left unchanged. UFW allows ports reported by sshd.
HELP
}

parse_args() {
  while (( $# )); do
    case "$1" in
      --preflight-only) PREFLIGHT_ONLY=1; shift ;;
      --deploy-ssh-key-file)
        if (( $# < 2 )) || [[ -z "$2" || "$2" == --* ]]; then die "Missing key file path."; fi
        KEY_FILE="$2"; shift 2 ;;
      --deploy-ssh-key-file=*)
        KEY_FILE="${1#*=}"
        [[ -n "$KEY_FILE" ]] || die "Missing key file path."
        shift ;;
      -h|--help) usage; exit 0 ;;
      *) die "Unknown argument: $1 (see --help)." ;;
    esac
  done
}

require_command() {
  command -v "$1" >/dev/null 2>&1 || die "Required command not found: $1"
}

validate_key() {
  if [[ -z "$KEY_FILE" ]]; then
    (( PREFLIGHT_ONLY )) || die "--deploy-ssh-key-file is required for installation."
    log "No deploy key supplied for preflight."
    return
  fi
  [[ -f "$KEY_FILE" && -r "$KEY_FILE" && -s "$KEY_FILE" ]] ||
    die "Key file is missing, empty or unreadable: $KEY_FILE"
  require_command ssh-keygen

  # Accept exactly one line, with no authorized_keys options.
  local line type payload _comment count=0
  while IFS= read -r line || [[ -n "$line" ]]; do
    line="${line%$'\r'}"
    (( count += 1 ))
    (( count == 1 )) || die "Expected exactly one public key line."
    KEY_LINE="$line"
  done < "$KEY_FILE"
  (( count == 1 )) || die "Expected exactly one public key line."
  read -r type payload _comment <<< "$KEY_LINE"
  [[ "$type" == ssh-ed25519 && "${payload:-}" =~ ^[A-Za-z0-9+/]+={0,2}$ ]] ||
    die "Expected an ordinary ssh-ed25519 public key without options."
  ssh-keygen -l -f "$KEY_FILE" >/dev/null 2>&1 || die "ssh-keygen rejected the public key."
  log "Deploy public key verified."
}

check_registry() {
  local code
  code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 10 https://ghcr.io/v2/)" ||
    die "Cannot connect to GHCR."
  [[ "$code" == 200 || "$code" == 401 ]] || die "Unexpected GHCR status: $code"
  log "GHCR reachable (HTTP $code)."
}

validate_environment() {
  [[ -r /etc/os-release ]] || die "Cannot read /etc/os-release."
  # Ubuntu supplies this file as shell assignments.
  local ID="" VERSION_ID=""
  # shellcheck source=/dev/null
  . /etc/os-release
  [[ "$ID" == ubuntu && "$VERSION_ID" == 22.04 ]] ||
    die "Ubuntu 22.04 is required (found $ID $VERSION_ID)."
  require_command dpkg
  ARCH="$(dpkg --print-architecture)"
  [[ "$ARCH" == amd64 || "$ARCH" == arm64 ]] || die "Unsupported architecture: $ARCH"
  log "Ubuntu $VERSION_ID, $ARCH."

  systemd-detect-virt || true
  free -h
  df -h /
  swapon --show
  FREE_KIB="$(df -Pk / | awk 'NR == 2 {print $4}')"
  [[ "$FREE_KIB" =~ ^[0-9]+$ ]] || die "Cannot determine free space on /."
  (( FREE_KIB >= 5 * 1024 * 1024 )) || die "At least 5 GiB free on / is required."
  if (( FREE_KIB < 10 * 1024 * 1024 )); then
    warn "Less than 10 GiB free on /."
  fi
}

detect_ssh_ports() {
  local sshd dump port client_ip client_port server_ip server_port extra found
  sshd="$(command -v sshd || true)"
  [[ -n "$sshd" ]] || die "sshd is required to determine SSH ports."
  dump="$("$sshd" -T)" || die "sshd -T failed; cannot safely configure UFW."
  while IFS= read -r port; do
    [[ "$port" =~ ^[0-9]{1,5}$ ]] || die "Invalid sshd port: $port"
    port=$((10#$port))
    (( port >= 1 && port <= 65535 )) || die "Invalid sshd port: $port"
    found=0
    local existing
    for existing in "${SSH_PORTS[@]+"${SSH_PORTS[@]}"}"; do
      if [[ "$existing" == "$port" ]]; then found=1; fi
    done
    if (( ! found )); then SSH_PORTS+=("$port"); fi
  done < <(awk '$1 == "port" {print $2}' <<< "$dump")
  (( ${#SSH_PORTS[@]} > 0 )) || die "sshd reported no ports; refusing to guess."
  if [[ -n "${SSH_CONNECTION:-}" ]]; then
    read -r client_ip client_port server_ip server_port extra <<< "$SSH_CONNECTION"
    [[ -n "$client_ip" && "${client_port:-}" =~ ^[0-9]{1,5}$ &&
       -n "${server_ip:-}" && "${server_port:-}" =~ ^[0-9]{1,5}$ && -z "${extra:-}" ]] ||
      die "Malformed SSH_CONNECTION."
    found=0
    for port in "${SSH_PORTS[@]+"${SSH_PORTS[@]}"}"; do
      if (( port == 10#$server_port )); then found=1; fi
    done
    (( found )) || die "Current SSH port $server_port is absent from sshd -T; refusing UFW changes."
  fi
  log "SSH ports from sshd: ${SSH_PORTS[*]}."
}

is_installed() {
  # The format string is expanded by dpkg-query.
  # shellcheck disable=SC2016
  [[ "$(dpkg-query -W -f='${Status}' "$1" 2>/dev/null || true)" == "install ok installed" ]]
}

# Inspect the key fields, including options containing quoted spaces.
authorized_key_status() {
  local file=$1 type=$2 key=$3
  if [[ ! -f "$file" ]]; then printf '%s\n' absent; return; fi
  awk -v type="$type" -v key="$key" '
    function fields(line, out,    i,c,quoted,escaped,n,word) {
      n=0; word=""; quoted=0; escaped=0
      for (i=1; i<=length(line); i++) {
        c=substr(line,i,1)
        if (escaped) { word=word c; escaped=0; continue }
        if (c=="\\" && quoted) { word=word c; escaped=1; continue }
        if (c=="\"") { quoted=!quoted; word=word c; continue }
        if (!quoted && c ~ /[ \t]/) {
          if (length(word)) { out[++n]=word; word="" }
          if (n==3) return n
        } else word=word c
      }
      if (length(word)) out[++n]=word
      return n
    }
    {
      delete f
      n=fields($0,f)
      if (n>=2 && f[1]==type && f[2]==key) present=1
      else if (n>=3 && f[1] !~ /^#/ && f[2]==type && f[3]==key) restricted=1
    }
    END { print restricted ? "restricted" : (present ? "present" : "absent") }
  ' "$file"
}

check_authorized_key() {
  local status file=${1:-$DEPLOY_HOME/.ssh/authorized_keys}
  [[ -n "$KEY_LINE" ]] || return 0
  local type key rest
  read -r type key rest <<< "$KEY_LINE"
  status="$(authorized_key_status "$file" "$type" "$key")"
  [[ "$status" != restricted ]] || die "Deploy key already has authorized_keys restrictions; review it manually."
}

validate_existing_state() {
  local pkg entry uid home shell group
  for pkg in "${CONFLICTS[@]}"; do
    if is_installed "$pkg"; then
      die "Conflicting package installed: $pkg. Resolve it before installation."
    fi
  done
  if entry="$(getent passwd "$DEPLOY_USER")"; then
    IFS=: read -r _ _ uid _ _ home shell <<< "$entry"
    if [[ ! "$uid" =~ ^[0-9]+$ || "$home" != "$DEPLOY_HOME" || "$shell" != /bin/bash ]] ||
       (( uid < 1000 || uid >= 65534 )); then
      die "Existing deploy account has unexpected UID, home or shell."
    fi
    if ! id -nG "$DEPLOY_USER" | tr ' ' '\n' | grep -qx docker; then
      die "Existing deploy account is not a Docker user. Verify it manually before granting access."
    fi
    group="$(id -gn "$DEPLOY_USER")"
    [[ "$group" == "$DEPLOY_USER" ]] || die "Existing deploy account has unexpected primary group."
    if id -nG "$DEPLOY_USER" | tr ' ' '\n' | grep -qx sudo; then
      die "Existing deploy account belongs to sudo; refusing to grant Docker access."
    fi
    [[ -d "$DEPLOY_HOME" && ! -L "$DEPLOY_HOME" &&
       "$(stat -c %u "$DEPLOY_HOME")" == "$uid" ]] ||
      die "Existing deploy home is missing or has unexpected ownership."
  elif [[ -e "$DEPLOY_HOME" || -L "$DEPLOY_HOME" ]]; then
    die "Deploy home already exists without the deploy account."
  fi
  [[ ! -L "$DEPLOY_HOME/.ssh" && ! -L "$DEPLOY_HOME/.ssh/authorized_keys" ]] ||
    die "Deploy SSH paths must not be symlinks."
  if [[ -e "$DEPLOY_HOME/.ssh" && ! -d "$DEPLOY_HOME/.ssh" ]]; then
    die "Deploy .ssh is not a directory."
  fi
  if [[ -e "$DEPLOY_HOME/.ssh/authorized_keys" && ! -f "$DEPLOY_HOME/.ssh/authorized_keys" ]]; then
    die "Deploy authorized_keys is not a regular file."
  fi
  if [[ -d "$DEPLOY_HOME" ]]; then
    local path owner_mode owner mode
    for path in "$DEPLOY_HOME" "$DEPLOY_HOME/.ssh" "$DEPLOY_HOME/.ssh/authorized_keys"; do
      [[ -e "$path" ]] || continue
      owner_mode="$(stat -c '%u:%a' "$path")"
      owner="${owner_mode%:*}"; mode="${owner_mode#*:}"
      [[ "$owner" == "$uid" ]] || die "Unexpected ownership on $path."
      (( (8#$mode & 0022) == 0 )) || die "Unsafe writable permissions on $path."
    done
  fi
  check_authorized_key
  if [[ -e "$DAEMON_JSON" || -L "$DAEMON_JSON" ]]; then
    [[ -f "$DAEMON_JSON" && ! -L "$DAEMON_JSON" ]] ||
      die "Docker daemon config must be a regular file."
    require_command python3
    python3 -c 'import json,sys; assert isinstance(json.load(open(sys.argv[1])), dict)' "$DAEMON_JSON" ||
      die "Docker daemon config must be a JSON object."
  fi
  if [[ -e "$SWAPFILE" || -L "$SWAPFILE" ]]; then
    [[ -f "$SWAPFILE" && ! -L "$SWAPFILE" ]] || die "Existing swapfile is not a regular file."
    [[ "$(blkid -o value -s TYPE "$SWAPFILE" 2>/dev/null || true)" == swap ]] ||
      die "Existing $SWAPFILE is not a swap file."
  fi
  [[ -f "$FSTAB" && ! -L "$FSTAB" ]] || die "Expected a regular $FSTAB."
}

install_base_packages() {
  local pkg missing=()
  for pkg in "${BASE_PACKAGES[@]}"; do
    if ! is_installed "$pkg"; then missing+=("$pkg"); fi
  done
  if (( ${#missing[@]} )); then
    apt-get update
    apt-get install -y "${missing[@]}"
  fi
}

docker_source_content() {
  printf 'Types: deb\nURIs: https://download.docker.com/linux/ubuntu\nSuites: jammy\nComponents: stable\nArchitectures: %s\nSigned-By: /etc/apt/keyrings/docker.asc\n' "$ARCH"
}

validate_docker_apt() {
  local root=${1:-} source key
  source="$root/etc/apt/sources.list.d/docker.sources"
  key="$root/etc/apt/keyrings/docker.asc"
  local file official
  for file in "$root"/etc/apt/sources.list "$root"/etc/apt/sources.list.d/*.list "$root"/etc/apt/sources.list.d/*.sources; do
    [[ -e "$file" || -L "$file" ]] || continue
    [[ "$file" != "$source" ]] || continue
    if grep -Eq 'download\.docker\.com' "$file"; then
      die "Docker APT repository already configured in $file; review it manually."
    fi
  done
  if [[ -e "$source" || -L "$source" ]]; then
    [[ -f "$source" && ! -L "$source" ]] || die "Incompatible Docker APT source: $source"
    cmp -s "$source" <(docker_source_content) || die "Incompatible Docker APT source: $source"
  fi
  if [[ -e "$key" || -L "$key" ]]; then
    [[ -f "$key" && ! -L "$key" ]] || die "Incompatible Docker APT key: $key"
    require_command curl
    official="$(mktemp)"
    TEMP_FILES+=("$official")
    curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o "$official" ||
      die "Cannot verify existing Docker APT key."
    cmp -s "$key" "$official" || die "Docker APT key differs from the official key: $key"
  fi
}

install_docker() {
  local pkg missing=() key sources root=${1:-}
  for pkg in "${DOCKER_PACKAGES[@]}"; do
    if ! is_installed "$pkg"; then missing+=("$pkg"); fi
  done
  if (( ${#missing[@]} )); then
    validate_docker_apt "$root"
    log "Configuring the official Docker APT repository."
    install -d -m 0755 "$root/etc/apt/keyrings"
    if [[ ! -e "$root/etc/apt/keyrings/docker.asc" ]]; then
      key="$(mktemp)"
      TEMP_FILES+=("$key")
      curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o "$key"
      install -m 0644 "$key" "$root/etc/apt/keyrings/docker.asc"
    fi
    if [[ ! -e "$root/etc/apt/sources.list.d/docker.sources" ]]; then
      sources="$(mktemp)"
      TEMP_FILES+=("$sources")
      docker_source_content > "$sources"
      install -m 0644 "$sources" "$root/etc/apt/sources.list.d/docker.sources"
    fi
    apt-get update
    apt-get install -y "${DOCKER_PACKAGES[@]}"
  fi
  systemctl enable --now docker
}

configure_docker_logging() {
  local config=${1:-$DAEMON_JSON} dir new backup="" had_existing=0
  dir="$(dirname "$config")"
  mkdir -p "$dir"
  new="$(mktemp "$dir/.daemon.XXXXXX")"
  TEMP_FILES+=("$new")
  if [[ -f "$config" ]]; then
    had_existing=1
    cp -a -- "$config" "$new"
    jq '. * {"log-driver":"json-file","log-opts":{"max-size":"10m","max-file":"3"}}' "$config" > "$new"
    if jq -e --slurpfile desired "$new" '. == $desired[0]' "$config" >/dev/null; then
      log "Docker logging is already configured."
      return
    fi
    backup="$(mktemp "$dir/.daemon-backup.XXXXXX")"
    TEMP_FILES+=("$backup")
    cp -a -- "$config" "$backup"
  else
    printf '%s\n' '{"log-driver":"json-file","log-opts":{"max-size":"10m","max-file":"3"}}' > "$new"
  fi
  # The existing file was copied with its owner and mode before rendering.
  mv -f -- "$new" "$config"
  log "Restarting Docker with log rotation."
  if ! systemctl restart docker; then
    if (( had_existing )); then
      mv -f -- "$backup" "$config" || warn "Could not restore Docker configuration."
    else
      rm -f -- "$config" || warn "Could not remove new Docker configuration."
    fi
    systemctl start docker || warn "Docker failed to start after rollback."
    die "Docker restart failed; attempted configuration rollback and service start."
  fi
}

fstab_swap_status() {
  awk -v file="${2:-/swapfile}" '
    !/^[[:space:]]*#/ && $1 == file {
      count++
      if ($3 != "swap") invalid=1
    }
    END { print (invalid || count > 1) ? "invalid" : (count ? "present" : "absent") }
  ' "$1"
}

validate_swap_state() {
  local swap=${1:-$SWAPFILE} fstab=${2:-$FSTAB} status
  status="$(fstab_swap_status "$fstab" "$swap")"
  [[ "$status" != invalid ]] || die "Conflicting or duplicate /swapfile entries in $FSTAB."
  if [[ -e "$swap" || -L "$swap" ]]; then
    [[ -f "$swap" && ! -L "$swap" ]] || die "Existing swapfile is not a regular file."
    [[ "$(blkid -o value -s TYPE "$swap" 2>/dev/null || true)" == swap ]] ||
      die "Existing $swap is not a swap file."
    [[ "$(stat -c '%u:%a' "$swap")" == 0:600 ]] ||
      die "Existing $swap must be owned by root with mode 0600."
  elif [[ "$status" == present ]]; then
    die "$fstab refers to a missing $swap."
  fi
}

ensure_swap_fstab() {
  local swap=${1:-$SWAPFILE} fstab=${2:-$FSTAB}
  if [[ "$(fstab_swap_status "$fstab" "$swap")" == absent ]]; then
    if [[ -s "$fstab" && -n "$(tail -c 1 "$fstab")" ]]; then printf '\n' >> "$fstab"; fi
    printf '%s\n' "$swap none swap sw 0 0" >> "$fstab"
  fi
}

configure_swap() {
  local swap=${1:-$SWAPFILE} fstab=${2:-$FSTAB} active
  active="$(swapon --show=NAME --noheadings --raw)"
  if [[ ! -f "$swap" ]]; then
    if [[ -n "$active" ]]; then
      log "Other swap is active; leaving it unchanged."
      return
    fi
    if (( $(df -Pk / | awk 'NR == 2 {print $4}') < 5 * 1024 * 1024 )); then
      warn "Less than 5 GiB free after installation. Skipping swap."
      return
    fi
    log "Creating 2 GiB swap file."
    CREATING_SWAP=1
    if ! (umask 077; fallocate -l 2G "$swap"); then
      (umask 077; dd if=/dev/zero of="$swap" bs=1M count=2048 status=none)
    fi
    chmod 0600 "$swap"
    mkswap "$swap"
  fi
  if ! grep -Fxq "$swap" <<< "$active"; then
    swapon "$swap"
  fi
  CREATING_SWAP=0
  ensure_swap_fstab "$swap" "$fstab"
}

configure_deploy_user() {
  local key_type key_payload _rest file=${1:-$DEPLOY_HOME/.ssh/authorized_keys}
  if ! id "$DEPLOY_USER" >/dev/null 2>&1; then
    useradd --create-home --shell /bin/bash --user-group --groups docker "$DEPLOY_USER"
    passwd -l "$DEPLOY_USER" >/dev/null
  fi
  read -r key_type key_payload _rest <<< "$KEY_LINE"
  check_authorized_key "$file"
  local status
  status="$(authorized_key_status "$file" "$key_type" "$key_payload")"
  # Write as deploy so root never follows paths controlled by the account.
  # shellcheck disable=SC2016
  runuser -u "$DEPLOY_USER" -- bash -c '
    set -euo pipefail
    umask 077
    dir="$HOME/.ssh"
    file="$dir/authorized_keys"
    mkdir -p "$dir"
    if [[ ! -e "$file" ]]; then : > "$file"; fi
    if [[ "$4" == absent ]]; then
      if [[ -s "$file" && -n "$(tail -c 1 "$file")" ]]; then printf "\n" >> "$file"; fi
      printf "%s\n" "$3" >> "$file"
    fi
  ' bash "$key_type" "$key_payload" "$KEY_LINE" "$status"
  log "Deploy account and public key configured."
}

create_directories() {
  install -d -o "$DEPLOY_USER" -g "$DEPLOY_USER" -m 0750 "${COLLAB_DIRS[@]}"
}

# Accept only rules produced by this bootstrap. Unknown rules need manual review.
ufw_rules_compatible() {
  local rules=$1 line port matched
  shift
  while IFS= read -r line; do
    case "$line" in
      ""|"Added user rules (see 'ufw status' for running firewall):"|"(None)"|"No user rules added") continue ;;
      "ufw allow 80/tcp"|"ufw allow 443/tcp") continue ;;
    esac
    matched=0
    for port in "$@"; do
      if [[ "$line" == "ufw allow $port/tcp" ]]; then matched=1; break; fi
    done
    (( matched )) || return 1
  done <<< "$rules"
}

validate_ufw_state() {
  local rules status port
  command -v ufw >/dev/null || return 0
  status="$(ufw status)" || die "Cannot inspect UFW status."
  rules="$(ufw show added)" || die "Cannot inspect UFW rules."
  ufw_rules_compatible "$rules" "${SSH_PORTS[@]}" ||
    die "Existing UFW rules are not managed by bootstrap; refusing to change SSH access."
  if [[ "$status" == *"Status: active"* || "$rules" == *"ufw allow "* ]]; then
    for port in "${SSH_PORTS[@]}"; do
      grep -Fxq "ufw allow $port/tcp" <<< "$rules" ||
        die "Existing UFW rules lack an unrestricted SSH rule for port $port; review manually."
    done
    [[ -f /etc/default/ufw ]] || die "Cannot inspect UFW defaults."
    grep -Eq '^DEFAULT_INPUT_POLICY="?DROP"?$' /etc/default/ufw ||
      die "Existing UFW incoming default is incompatible; review manually."
    grep -Eq '^DEFAULT_OUTPUT_POLICY="?ACCEPT"?$' /etc/default/ufw ||
      die "Existing UFW outgoing default is incompatible; review manually."
  fi
}

configure_ufw() {
  local port
  validate_ufw_state
  # Only add SSH rules on a fresh firewall. Existing rules are already verified.
  local rules
  rules="$(ufw show added)"
  for port in "${SSH_PORTS[@]}"; do
    if ! grep -Fxq "ufw allow $port/tcp" <<< "$rules"; then
      ufw allow "$port/tcp"
    fi
  done
  ufw allow 80/tcp
  ufw allow 443/tcp
  if ! grep -Fxq "DEFAULT_INPUT_POLICY=\"DROP\"" /etc/default/ufw 2>/dev/null ||
     ! grep -Fxq "DEFAULT_OUTPUT_POLICY=\"ACCEPT\"" /etc/default/ufw 2>/dev/null; then
    ufw default deny incoming
    ufw default allow outgoing
  fi
  if ! ufw status | grep -q '^Status: active'; then
    ufw --force enable
  fi
}

self_check() {
  docker --version
  docker compose version
  systemctl is-active docker
  runuser -u "$DEPLOY_USER" -- docker info >/dev/null
  ufw status verbose
  swapon --show
  ls -ld "${COLLAB_DIRS[@]}"
  log "Bootstrap complete. Verify deploy SSH login in a second session."
}

main() {
  parse_args "$@"
  if (( EUID != 0 )); then
    die "Run as root or via sudo, including preflight (sshd -T needs host keys)."
  fi
  validate_key
  validate_environment
  detect_ssh_ports
  validate_existing_state
  validate_docker_apt
  validate_swap_state "$SWAPFILE" "$FSTAB"
  validate_ufw_state
  if (( PREFLIGHT_ONLY )); then
    if command -v curl >/dev/null; then
      check_registry
    else
      warn "No curl yet. GHCR check deferred to installation."
    fi
    log "Preflight completed without system changes."
    return
  fi
  install_base_packages
  check_registry
  install_docker ""
  configure_docker_logging "$DAEMON_JSON"
  configure_swap "$SWAPFILE" "$FSTAB"
  configure_deploy_user "$DEPLOY_HOME/.ssh/authorized_keys"
  create_directories
  configure_ufw
  self_check
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then main "$@"; fi
