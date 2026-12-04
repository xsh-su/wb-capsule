#!/bin/sh
set -eu

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
INSTALL_DIR="$HOME/.workbuddy-capsule"
PLIST_LABEL="com.wb-capsule.daemon"
PLIST_PATH="$HOME/Library/LaunchAgents/${PLIST_LABEL}.plist"
UID_NUM="$(id -u)"

echo "==> 正在检查并更新 wb-capsule (macOS)..."

check_node_ver() {
  bin="$1"
  [ -n "$bin" ] && [ -x "$bin" ] || return 1
  ver="$("$bin" -v 2>/dev/null | sed 's/^v//')"
  [ -n "$ver" ] || return 1
  major="$(echo "$ver" | cut -d. -f1)"
  minor="$(echo "$ver" | cut -d. -f2)"
  if [ "${major:-0}" -gt 22 ] 2>/dev/null; then return 0; fi
  if [ "${major:-0}" -eq 22 ] 2>/dev/null && [ "${minor:-0}" -ge 5 ] 2>/dev/null; then return 0; fi
  return 1
}

NODE_BIN=""
for cand in "/opt/homebrew/bin/node" "/usr/local/bin/node" "$(command -v node 2>/dev/null || true)"; do
  if check_node_ver "$cand"; then
    NODE_BIN="$cand"
    break
  fi
done

if [ -z "$NODE_BIN" ] && [ -d "$HOME/.workbuddy/binaries/node/versions" ]; then
  for cand in $(ls -1d "$HOME/.workbuddy/binaries/node/versions/"*/bin/node 2>/dev/null | sort -Vr || true); do
    if check_node_ver "$cand"; then
      NODE_BIN="$cand"
      break
    fi
  done
fi

if [ -z "$NODE_BIN" ]; then
  echo "错误：未找到 Node.js >= 22.5。"
  exit 1
fi

UPDATER_JS=""
if [ -f "$INSTALL_DIR/updater.mjs" ]; then
  UPDATER_JS="$INSTALL_DIR/updater.mjs"
elif [ -f "$SCRIPT_DIR/src/updater.mjs" ]; then
  UPDATER_JS="$SCRIPT_DIR/src/updater.mjs"
elif [ -f "$SCRIPT_DIR/updater.mjs" ]; then
  UPDATER_JS="$SCRIPT_DIR/updater.mjs"
fi

if [ -z "$UPDATER_JS" ]; then
  echo "错误：未找到 updater.mjs，请先运行 sh install-mac.sh 安装。"
  exit 1
fi

"$NODE_BIN" "$UPDATER_JS" --apply --dir "$INSTALL_DIR" "$@"
chmod +x "$INSTALL_DIR/update-mac.sh" 2>/dev/null || true

# 若 LaunchAgent 尚未运行则拉起；运行中时 daemon 会自动检测文件变动并在 3 秒内热重启注入
if [ -f "$PLIST_PATH" ]; then
  if launchctl print "gui/$UID_NUM/$PLIST_LABEL" >/dev/null 2>&1; then
    echo "    后台守护将自动热重启并在 2~3 秒内注入最新版（无需重启 WorkBuddy）。"
  else
    launchctl bootstrap "gui/$UID_NUM" "$PLIST_PATH" 2>/dev/null || true
    echo "    已重新拉起后台守护 ($PLIST_LABEL)。"
  fi
fi

echo "更新流程完成！"
