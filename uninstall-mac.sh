#!/bin/sh
set -eu

UID_NUM="$(id -u)"
echo "==> 正在卸载 wb-capsule (macOS)..."

PLIST_LABEL="com.wb-capsule.daemon"
PLIST_PATH="$HOME/Library/LaunchAgents/${PLIST_LABEL}.plist"
launchctl bootout "gui/$UID_NUM/$PLIST_LABEL" 2>/dev/null || true
rm -f "$PLIST_PATH"

rm -rf "$HOME/.workbuddy-capsule"
rm -rf "/Applications/WorkBuddy-CDP.app" "$HOME/Applications/WorkBuddy-CDP.app"

echo "卸载完成！（WorkBuddy 本体与对话数据未受任何影响，重启 WorkBuddy 即可恢复原界面。）"
