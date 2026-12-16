#!/usr/bin/env bash
# Pizza Hub OS — Installeur 1-Clic Print Bridge 80mm pour macOS (LaunchAgent au démarrage)
set -e

HERE="$(cd "$(dirname "$0")" && pwd)"
BRIDGE_JS="$HERE/bridge.js"
NODE_BIN="$(command -v node || true)"

if [ -z "$NODE_BIN" ]; then
  echo "Erreur : Node.js est requis (https://nodejs.org)."
  exit 1
fi

read -r -p "Adresse IP de votre imprimante thermique 80mm [192.168.1.200] : " PRINTER_IP
PRINTER_IP="${PRINTER_IP:-192.168.1.200}"

PLIST="$HOME/Library/LaunchAgents/dev.nodecore.pizzahub.printbridge.plist"
mkdir -p "$HOME/Library/LaunchAgents"

cat <<EOF > "$PLIST"
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>dev.nodecore.pizzahub.printbridge</string>
  <key>ProgramArguments</key>
  <array>
    <string>$NODE_BIN</string>
    <string>$BRIDGE_JS</string>
  </array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PRINTER_IP</key><string>$PRINTER_IP</string>
    <key>PRINTER_PORT</key><string>9100</string>
    <key>BRIDGE_PORT</key><string>9100</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
</dict>
</plist>
EOF

launchctl unload "$PLIST" 2>/dev/null || true
launchctl load "$PLIST"
sleep 1
echo "OK : Pizza Hub Print Bridge 80mm installé et démarré automatiquement sur http://127.0.0.1:9100/health"
