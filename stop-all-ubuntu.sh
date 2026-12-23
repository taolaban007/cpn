#!/usr/bin/env bash
set -euo pipefail

source "$(dirname "${BASH_SOURCE[0]}")/scripts/lib/nexus-ubuntu.sh"

status=0
for app in "${NEXUS_WEB_APPS[@]}" "${NEXUS_MOBILE_APPS[@]}" chatbot; do
  nexus_stop_unit "${app%:*}" || status=1
done
nexus_compose stop || status=1

if (( status == 0 )); then
  printf 'Đã tắt NEXUS. Dữ liệu Docker được giữ lại.\n'
fi
exit "$status"
