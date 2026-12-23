#!/usr/bin/env bash
set -euo pipefail

source "$(dirname "${BASH_SOURCE[0]}")/scripts/lib/nexus-ubuntu.sh"

nexus_compose up -d

for app in "${NEXUS_WEB_APPS[@]}"; do
  name="${app%:*}"
  port="${app#*:}"
  nexus_start_unit "$name" "apps/$name" \
    --setenv="VITE_GATEWAY_BFF_URL=$NEXUS_GATEWAY" \
    /bin/bash -ec '
      if [[ ! -x node_modules/.bin/vite ]]; then npm ci --no-audit --no-fund; fi
      exec npm run dev -- --host 127.0.0.1 --port "$1" --strictPort
    ' bash "$port"
done

for app in "${NEXUS_MOBILE_APPS[@]}"; do
  name="${app%:*}"
  port="${app#*:}"
  nexus_start_unit "$name" "apps/$name" \
    --setenv=CI=1 --setenv=EXPO_OFFLINE=1 \
    --setenv="EXPO_PUBLIC_GATEWAY_BASE_URL=$NEXUS_GATEWAY" \
    --setenv="EXPO_PUBLIC_GATEWAY_FALLBACK_BASE_URLS=$NEXUS_GATEWAY" \
    /bin/bash -ec '
      if [[ ! -x node_modules/.bin/expo ]]; then npm ci --no-audit --no-fund; fi
      exec node_modules/.bin/expo start --web --localhost --port "$1"
    ' bash "$port"
done

nexus_start_unit chatbot services/chatbot-service --setenv=PORT=3013 \
  /bin/bash -ec '
    if [[ ! -x node_modules/.bin/ts-node ]]; then npm ci --no-audit --no-fund; fi
    exec npm run start:dev
  '

wait_for_http() {
  local url="$1"
  until curl --fail --silent --max-time 2 --output /dev/null "$url"; do
    if (( SECONDS >= deadline )); then
      printf 'Không truy cập được %s\n' "$url" >&2
      printf 'Xem log bằng docker logs NEXUS-dev-TEN_DICH_VU hoặc journalctl --user -u nexus-TEN_APP.\n' >&2
      return 1
    fi
    sleep 2
  done
}

deadline=$((SECONDS + 180))
for port in {3000..3013}; do
  wait_for_http "http://127.0.0.1:$port/health"
done
for app in "${NEXUS_WEB_APPS[@]}" "${NEXUS_MOBILE_APPS[@]}"; do
  wait_for_http "http://127.0.0.1:${app#*:}/"
done

cat <<'EOF'

NEXUS đã sẵn sàng

Ops              http://localhost:5173/    20000001
Merchant         http://localhost:5174/    41100001
Admin            http://localhost:5175/    10000001
Courier Mobile   http://localhost:5176/    30000001
Customer Mobile  http://localhost:8082/    0909000001

Mật khẩu demo chung: password
Guest Web: http://localhost:5177/ (không cần đăng nhập)
EOF
