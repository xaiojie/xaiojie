#!/usr/bin/env bash
set -euo pipefail

if [[ -z "${STATUS_WORKER_URL:-}" || -z "${STATUS_PUSH_TOKEN:-}" ]]; then
  echo "Usage:"
  echo "  STATUS_WORKER_URL='https://xaiojie-live-status.<you>.workers.dev' \\"
  echo "  STATUS_PUSH_TOKEN='your-secret-token' \\"
  echo "  bash live-status/mac-agent/install_launchd.sh"
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SRC_COLLECTOR="${SCRIPT_DIR}/collector.py"
INSTALL_DIR="${HOME}/.local/share/xaiojie-live-status"
COLLECTOR="${INSTALL_DIR}/collector.py"
WORKSPACE="${STATUS_WORKSPACE:-/Volumes/OS/Work/个人开发}"
PLIST_PATH="${HOME}/Library/LaunchAgents/top.papaclaoud.live-status.plist"
LOG_PATH="${HOME}/Library/Logs/xaiojie-live-status.log"

mkdir -p "${HOME}/Library/LaunchAgents" "${HOME}/Library/Logs" "${INSTALL_DIR}"
cp "${SRC_COLLECTOR}" "${COLLECTOR}"
chmod +x "${COLLECTOR}"

PROXY_XML=""
if [[ -n "${https_proxy:-${HTTPS_PROXY:-}}" ]]; then
  PROXY_VAL="${https_proxy:-${HTTPS_PROXY}}"
  PROXY_XML="    <key>https_proxy</key>
    <string>${PROXY_VAL}</string>
    <key>http_proxy</key>
    <string>${http_proxy:-${HTTP_PROXY:-${PROXY_VAL}}}</string>"
fi

cat > "${PLIST_PATH}" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>top.papaclaoud.live-status</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/bin/python3</string>
    <string>${COLLECTOR}</string>
    <string>--interval</string>
    <string>30</string>
    <string>--heartbeat</string>
    <string>240</string>
  </array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>STATUS_WORKER_URL</key>
    <string>${STATUS_WORKER_URL}</string>
    <key>STATUS_PUSH_TOKEN</key>
    <string>${STATUS_PUSH_TOKEN}</string>
    <key>STATUS_WORKSPACE</key>
    <string>${WORKSPACE}</string>
${PROXY_XML}
  </dict>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>StandardOutPath</key>
  <string>${LOG_PATH}</string>
  <key>StandardErrorPath</key>
  <string>${LOG_PATH}</string>
</dict>
</plist>
EOF

: > "${LOG_PATH}"
launchctl unload "${PLIST_PATH}" >/dev/null 2>&1 || true
launchctl load "${PLIST_PATH}"

echo "Installed and started LaunchAgent: ${PLIST_PATH}"
echo "Installed collector: ${COLLECTOR}"
echo "Logs: ${LOG_PATH}"
