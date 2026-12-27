#!/usr/bin/env bash

# Mocks and variables are consumed by functions sourced below.
# shellcheck disable=SC2317,SC2329,SC2034
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
# shellcheck source=/dev/null
source "$root/infra/bootstrap/bootstrap.sh"
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"; cleanup' EXIT

fail() { printf 'FAIL: %s\n' "$*" >&2; exit 1; }
expect() { [[ "$1" == "$2" ]] || fail "expected [$2], got [$1]"; }
rejects() {
  local reason=$1
  shift
  if ( "$@" ) >"$tmp/rejection.log" 2>&1; then fail "expected rejection: $*"; fi
  grep -Fxq "[ERROR] $reason" "$tmp/rejection.log" || {
    cat "$tmp/rejection.log" >&2
    fail "expected rejection reason: $reason"
  }
}
pass() { printf 'PASS: %s\n' "$*"; }

# Keys are matched by type and payload, including options with quoted spaces.
export TMPDIR="$tmp"
mkdir -p "$tmp/.ssh"
keys="$tmp/.ssh/authorized_keys"
printf '%s\n' 'ssh-ed25519 AAAA first comment' > "$keys"
expect "$(authorized_key_status "$keys" ssh-ed25519 AAAA)" present
expect "$(authorized_key_status "$keys" ssh-ed25519 BBBB)" absent
printf '%s\n' 'from="192.0.2.0/24",command="echo hello world" ssh-ed25519 AAAA other' >> "$keys"
expect "$(authorized_key_status "$keys" ssh-ed25519 AAAA)" restricted
printf '%s\n' 'from="192.0.2.0/24" ssh-ed25519 AAAA old comment' > "$keys"
cp "$keys" "$tmp/keys-before"
(
  id() { return 0; }
  runuser() {
    touch "$tmp/write-attempt"
    shift 3
    HOME="$tmp" "$@"
  }
  KEY_LINE='ssh-ed25519 AAAA new comment'
  rejects 'Deploy key already has authorized_keys restrictions; review it manually.' configure_deploy_user "$keys"
)
[[ ! -e "$tmp/write-attempt" ]] || fail 'restricted key reached writer'
cmp -s "$keys" "$tmp/keys-before" || fail 'restricted authorized_keys changed'
pass 'SSH key identity and restrictions'

# Existing unknown accounts must never be granted Docker access.
(
  is_installed() { return 1; }
  getent() { printf '%s\n' 'deploy:x:1001:1001::/home/deploy:/bin/bash'; }
  id() { printf '%s\n' deploy; }
  rejects 'Existing deploy account is not a Docker user. Verify it manually before granting access.' validate_existing_state
)
(
  id() { return 1; }
  useradd() { printf '%s\n' "$*" > "$tmp/useradd"; }
  passwd() { :; }
  runuser() { :; }
  check_authorized_key() { :; }
  authorized_key_status() { printf '%s\n' absent; }
  KEY_LINE='ssh-ed25519 AAAA test'
  configure_deploy_user
)
grep -Fq -- '--groups docker' "$tmp/useradd" || fail 'Docker group missing at creation'
pass 'Deploy creation and unknown account rejection'

# Recover fstab for active swap without touching other swap devices.
swap="$tmp/swapfile"
fstab="$tmp/fstab"
: > "$swap"
printf '/dev/example none swap sw 0 0' > "$fstab"
swapon() {
  if [[ "$1" == --show=NAME ]]; then printf '%s\n' "$swap" /dev/example
  else fail 'unexpected swapon'; fi
}
(
  blkid() { printf '%s\n' swap; }
  stat() { printf '%s\n' 0:600; }
  validate_swap_state "$swap" "$fstab"
)
configure_swap "$swap" "$fstab"
configure_swap "$swap" "$fstab"
expect "$(fstab_swap_status "$fstab" "$swap")" present
expect "$(grep -Fc "$swap" "$fstab")" 1
grep -Fq '/dev/example none swap sw 0 0' "$fstab" || fail 'other swap changed'
printf '%s none swap sw 0 0\n' "$swap" >> "$fstab"
expect "$(fstab_swap_status "$fstab" "$swap")" invalid
pass 'Swap persistence and duplicate detection'

(
  SSH_PORTS=(22)
  ufw() {
    case "$*" in
      'status') echo 'Status: inactive' ;;
      'show added') printf '%s\n' "Added user rules (see 'ufw status' for running firewall):" '(None)' ;;
      *) fail 'UFW was modified during preflight' ;;
    esac
  }
  validate_ufw_state
)
ufw_rules_compatible $'Added user rules (see \'ufw status\' for running firewall):\nufw allow 22/tcp\nufw allow 80/tcp' 22 ||
  fail 'managed UFW rules rejected'
if ufw_rules_compatible 'ufw allow from 192.0.2.0/24 to any port 22 proto tcp' 22; then
  fail 'restricted SSH rule accepted'
fi
if ufw_rules_compatible 'ufw deny 22/tcp' 22; then fail 'deny rule accepted'; fi
(
  SSH_PORTS=(22)
  ufw() {
    case "$*" in
      'status') printf '%s\n' 'Status: active' ;;
      'show added') printf '%s\n' 'ufw allow from 192.0.2.0/24 to any port 22 proto tcp' ;;
      *) fail 'UFW was modified during preflight' ;;
    esac
  }
  rejects 'Existing UFW rules are not managed by bootstrap; refusing to change SSH access.' validate_ufw_state
)
pass 'UFW empty state accepted, restricted and conflicting rules rejected'

config="$tmp/docker/daemon.json"
mkdir -p "$(dirname "$config")"
printf '%s\n' '{"data-root":"/srv/docker"}' > "$config"
chmod 0640 "$config"
metadata() {
  if [[ "$(uname -s)" == Darwin ]]; then
    stat -f '%Lp:%u:%g' "$1"
  else
    stat -c '%a:%u:%g' "$1"
  fi
}
original_metadata="$(metadata "$config")"
(
  systemctl() { printf '%s\n' "$*" >> "$tmp/docker-calls"; }
  configure_docker_logging "$config"
  configure_docker_logging "$config"
)
jq -e '.["data-root"] == "/srv/docker" and .["log-opts"]["max-size"] == "10m"' "$config" >/dev/null ||
  fail 'Docker settings lost'
expect "$(metadata "$config")" "$original_metadata"
expect "$(wc -l < "$tmp/docker-calls" | tr -d ' ')" 1
cp "$config" "$tmp/original"
printf '%s\n' '{"data-root":"/different"}' > "$config"
cp "$config" "$tmp/before-rollback"
(
  systemctl() { [[ "$1" != restart ]]; }
  rejects 'Docker restart failed; attempted configuration rollback and service start.' configure_docker_logging "$config"
)
cmp -s "$config" "$tmp/before-rollback" || fail 'Docker rollback failed'
pass 'Docker metadata, settings, idempotency and rollback'

apt="$tmp/apt"
mkdir -p "$apt/etc/apt/sources.list.d" "$apt/etc/apt/keyrings"
ARCH=amd64
docker_source_content > "$apt/etc/apt/sources.list.d/docker.sources"
printf '%s\n' official > "$apt/official"
cp "$apt/official" "$apt/etc/apt/keyrings/docker.asc"
curl() {
  local arg last
  for arg in "$@"; do last=$arg; done
  cp "$apt/official" "$last"
}
(
  is_installed() { return 1; }
  install() {
    if [[ "$*" != "-d -m 0755 $apt/etc/apt/keyrings" ]]; then fail "unexpected install: $*"; fi
  }
  apt-get() { printf '%s\n' "$*" >> "$tmp/apt-calls"; }
  systemctl() { :; }
  cp "$apt/etc/apt/sources.list.d/docker.sources" "$tmp/source-before"
  install_docker "$apt"
  grep -Fxq "install -y ${DOCKER_PACKAGES[*]}" "$tmp/apt-calls" || fail 'Docker installation skipped'
  cmp -s "$tmp/source-before" "$apt/etc/apt/sources.list.d/docker.sources" || fail 'Docker source changed'
  cmp -s "$apt/official" "$apt/etc/apt/keyrings/docker.asc" || fail 'Docker key changed'
)
printf '%s\n' foreign > "$apt/etc/apt/keyrings/docker.asc"
rejects "Docker APT key differs from the official key: $apt/etc/apt/keyrings/docker.asc" validate_docker_apt "$apt"
cp "$apt/official" "$apt/etc/apt/keyrings/docker.asc"
printf '%s\n' 'deb https://download.docker.com/linux/ubuntu jammy stable' > "$apt/etc/apt/sources.list.d/foreign.list"
rejects "Docker APT repository already configured in $apt/etc/apt/sources.list.d/foreign.list; review it manually." validate_docker_apt "$apt"
grep -Fq 'download.docker.com' "$apt/etc/apt/sources.list.d/foreign.list" || fail 'foreign source changed'
rm "$apt/etc/apt/sources.list.d/foreign.list"
printf '%s\n' 'URIs: https://example.invalid' > "$apt/etc/apt/sources.list.d/docker.sources"
rejects "Incompatible Docker APT source: $apt/etc/apt/sources.list.d/docker.sources" validate_docker_apt "$apt"
grep -Fq 'example.invalid' "$apt/etc/apt/sources.list.d/docker.sources" || fail 'foreign source overwritten'
pass 'Docker APT reuse and conflict rejection'
