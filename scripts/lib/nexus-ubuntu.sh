#!/usr/bin/env bash

NEXUS_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
NEXUS_GATEWAY="http://127.0.0.1:3000"

NEXUS_WEB_APPS=(ops-web:5173 merchant-web:5174 admin-web:5175 guest-web:5177)
NEXUS_MOBILE_APPS=(courier-mobile:5176 customer-mobile:8082)

nexus_compose() {
  docker compose --project-name dev \
    -f "$NEXUS_ROOT/infra/dev/docker-compose.yml" \
    -f "$NEXUS_ROOT/infra/dev/docker-compose.services.yml" \
    -f "$NEXUS_ROOT/infra/dev/docker-compose.ubuntu.yml" "$@"
}

nexus_start_unit() {
  local name="$1" directory="$2"
  shift 2
  if systemctl --user is-active --quiet "nexus-$name.service"; then
    return
  fi
  systemctl --user reset-failed "nexus-$name.service" 2>/dev/null || true
  systemd-run --user --collect --unit="nexus-$name" \
    --working-directory="$NEXUS_ROOT/$directory" --setenv="PATH=$PATH" "$@"
}

nexus_stop_unit() {
  local unit="nexus-$1.service"
  local state
  state="$(systemctl --user show "$unit" --property=LoadState --value)"
  if [[ "$state" != "not-found" ]]; then
    systemctl --user stop "$unit"
  fi
}
