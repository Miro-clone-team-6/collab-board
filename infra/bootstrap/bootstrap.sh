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

install_docker() {
  local pkg missing=() key sources
  for pkg in "${DOCKER_PACKAGES[@]}"; do
    if ! is_installed "$pkg"; then missing+=("$pkg"); fi
  done
  if (( ${#missing[@]} )); then
    log "Configuring the official Docker APT repository."
    install -d -m 0755 /etc/apt/keyrings
    key="$(mktemp)"
    sources="$(mktemp)"
    TEMP_FILES+=("$key" "$sources")
    curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o "$key"
    install -m 0644 "$key" /etc/apt/keyrings/docker.asc
    cat > "$sources" <<REPO
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: jammy
Components: stable
Architectures: $ARCH
Signed-By: /etc/apt/keyrings/docker.asc
REPO
    install -m 0644 "$sources" /etc/apt/sources.list.d/docker.sources
    apt-get update
    apt-get install -y "${DOCKER_PACKAGES[@]}"
  fi
  systemctl enable --now docker
}

configure_docker_logging() {
  local new backup="" had_existing=0
  install -d -m 0755 /etc/docker
  new="$(mktemp /etc/docker/.daemon.XXXXXX)"
  TEMP_FILES+=("$new")
  if [[ -f "$DAEMON_JSON" ]]; then
    had_existing=1
    jq '. * {"log-driver":"json-file","log-opts":{"max-size":"10m","max-file":"3"}}' "$DAEMON_JSON" > "$new"
    if jq -e --slurpfile desired "$new" '. == $desired[0]' "$DAEMON_JSON" >/dev/null; then
      log "Docker logging is already configured."
      return
    fi
    backup="$(mktemp /etc/docker/.daemon-backup.XXXXXX)"
    TEMP_FILES+=("$backup")
    cp -a -- "$DAEMON_JSON" "$backup"
  else
    printf '%s\n' '{"log-driver":"json-file","log-opts":{"max-size":"10m","max-file":"3"}}' > "$new"
  fi
  chmod 0644 "$new"
  mv -f -- "$new" "$DAEMON_JSON"
  log "Restarting Docker with log rotation."
  if ! systemctl restart docker; then
    if (( had_existing )); then
      cp -a -- "$backup" "$DAEMON_JSON" || warn "Could not restore Docker configuration."
    else
      rm -f -- "$DAEMON_JSON" || warn "Could not remove new Docker configuration."
    fi
    systemctl start docker || warn "Docker failed to start after rollback."
    die "Docker restart failed; attempted configuration rollback and service start."
  fi
}

ensure_swap_fstab() {
  if ! awk '!/^[[:space:]]*#/ && $1 == "/swapfile" {found=1} END {exit !found}' "$FSTAB"; then
    if [[ -s "$FSTAB" && -n "$(tail -c 1 "$FSTAB")" ]]; then printf '\n' >> "$FSTAB"; fi
    printf '%s\n' "$SWAPFILE none swap sw 0 0" >> "$FSTAB"
  fi
}

configure_swap() {
  if [[ -n "$(swapon --show --noheadings)" ]]; then
    log "Swap is already active."
    return
  fi
  if [[ ! -f "$SWAPFILE" ]]; then
    if (( $(df -Pk / | awk 'NR == 2 {print $4}') < 5 * 1024 * 1024 )); then
      warn "Less than 5 GiB free after installation. Skipping swap."
      return
    fi
    log "Creating 2 GiB swap file."
    CREATING_SWAP=1
    if ! fallocate -l 2G "$SWAPFILE"; then
      dd if=/dev/zero of="$SWAPFILE" bs=1M count=2048 status=none
    fi
    chmod 0600 "$SWAPFILE"
    mkswap "$SWAPFILE"
  else
    chmod 0600 "$SWAPFILE"
  fi
  swapon "$SWAPFILE"
  CREATING_SWAP=0
  ensure_swap_fstab
}

configure_deploy_user() {
  local key_type key_payload _rest
  if ! id "$DEPLOY_USER" >/dev/null 2>&1; then
    useradd --create-home --shell /bin/bash --user-group "$DEPLOY_USER"
    passwd -l "$DEPLOY_USER" >/dev/null
  fi
  read -r key_type key_payload _rest <<< "$KEY_LINE"
  # Write as deploy so root never follows paths controlled by the account.
  # shellcheck disable=SC2016
  runuser -u "$DEPLOY_USER" -- bash -c '
    set -euo pipefail
    umask 077
    dir="$HOME/.ssh"
    file="$dir/authorized_keys"
    mkdir -p "$dir"
    chmod 700 "$dir"
    touch "$file"
    chmod 600 "$file"
    if ! awk -v type="$1" -v key="$2" '\''$1 == type && $2 == key {found=1} END {exit !found}'\'' "$file"; then
      if [[ -s "$file" && -n "$(tail -c 1 "$file")" ]]; then printf "\n" >> "$file"; fi
      printf "%s\n" "$3" >> "$file"
    fi
  ' bash "$key_type" "$key_payload" "$KEY_LINE"
  if ! id -nG "$DEPLOY_USER" | tr ' ' '\n' | grep -qx docker; then
    usermod -aG docker "$DEPLOY_USER"
  fi
  log "Deploy account and public key configured."
}

create_directories() {
  install -d -o "$DEPLOY_USER" -g "$DEPLOY_USER" -m 0750 "${COLLAB_DIRS[@]}"
}

configure_ufw() {
  local port
  # Allow every detected SSH port before changing defaults or enabling UFW.
  for port in "${SSH_PORTS[@]+"${SSH_PORTS[@]}"}"; do
    ufw allow "$port/tcp"
  done
  ufw allow 80/tcp
  ufw allow 443/tcp
  ufw default deny incoming
  ufw default allow outgoing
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
  install_docker
  configure_docker_logging
  configure_swap
  configure_deploy_user
  create_directories
  configure_ufw
  self_check
}

main "$@"
