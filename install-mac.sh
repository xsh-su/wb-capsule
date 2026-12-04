#!/bin/sh
set -eu

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
INSTALL_DIR="$HOME/.workbuddy-capsule"
PLIST_LABEL="com.wb-capsule.daemon"
PLIST_PATH="$HOME/Library/LaunchAgents/${PLIST_LABEL}.plist"
UID_NUM="$(id -u)"

echo "==> 正在安装 wb-capsule (macOS)..."

# 1. 查找 Node >= 22.5（优先系统 Node，其次 WorkBuddy 内置便携 Node）
check_node_ver() {
  bin="$1"
  [ -n "$bin" ] && [ -x "$bin" ] || return 1
  ver="$("$bin" -v 2>/dev/null | sed 's/^v//')"
  [ -n "$ver" ] || return 1
  major="$(echo "$ver" | cut -d. -f1)"
  minor="$(echo "$ver" | cut -d. -f2)"
  if [ "${major:-0}" -gt 22 ] 2>/dev/null; then
    return 0
  fi
  if [ "${major:-0}" -eq 22 ] 2>/dev/null && [ "${minor:-0}" -ge 5 ] 2>/dev/null; then
    return 0
  fi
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
  echo "错误：未找到 Node.js >= 22.5（也未检测到 WorkBuddy 内置 Node）。"
  echo "请先安装 Node.js 22+（如 brew install node）后重试。"
  exit 1
fi
NODE_VER="$("$NODE_BIN" -v)"
echo "    使用 Node: $NODE_BIN ($NODE_VER)"

# 检测是否需要 --experimental-sqlite（Node 22.5 ~ 23.3）
NEED_EXP_SQLITE="no"
if ! "$NODE_BIN" -e "import('node:sqlite')" >/dev/null 2>&1; then
  if "$NODE_BIN" --experimental-sqlite -e "import('node:sqlite')" >/dev/null 2>&1; then
    NEED_EXP_SQLITE="yes"
  fi
fi

# 2. 复制核心脚本到 ~/.workbuddy-capsule
mkdir -p "$INSTALL_DIR"
cp "$SCRIPT_DIR/src/telemetry.mjs" "$INSTALL_DIR/telemetry.mjs"
cp "$SCRIPT_DIR/src/ui_script.mjs" "$INSTALL_DIR/ui_script.mjs"
cp "$SCRIPT_DIR/src/daemon.mjs" "$INSTALL_DIR/daemon.mjs"
cp "$SCRIPT_DIR/src/updater.mjs" "$INSTALL_DIR/updater.mjs"
if [ -f "$SCRIPT_DIR/update-mac.sh" ]; then
  cp "$SCRIPT_DIR/update-mac.sh" "$INSTALL_DIR/update-mac.sh"
  chmod +x "$INSTALL_DIR/update-mac.sh"
fi
if [ -f "$SCRIPT_DIR/uninstall-mac.sh" ]; then
  cp "$SCRIPT_DIR/uninstall-mac.sh" "$INSTALL_DIR/uninstall-mac.sh"
  chmod +x "$INSTALL_DIR/uninstall-mac.sh"
fi
echo "    已同步核心文件至: $INSTALL_DIR"

# 3. 创建带原版图标的 WorkBuddy-CDP.app 启动器
WB_APP=""
for cand in "/Applications/WorkBuddy.app" "$HOME/Applications/WorkBuddy.app"; do
  if [ -d "$cand" ]; then
    WB_APP="$cand"
    break
  fi
done

TARGET_APPS_DIR="/Applications"
if [ ! -w "$TARGET_APPS_DIR" ]; then
  TARGET_APPS_DIR="$HOME/Applications"
  mkdir -p "$TARGET_APPS_DIR"
fi
LAUNCHER_APP="$TARGET_APPS_DIR/WorkBuddy-CDP.app"

rm -rf "$LAUNCHER_APP"
osacompile -o "$LAUNCHER_APP" -e 'do shell script "open -a WorkBuddy --args --remote-debugging-port=0 --remote-debugging-address=127.0.0.1"'

if [ -n "$WB_APP" ]; then
  ICON_FILE="$(plutil -extract CFBundleIconFile raw "$WB_APP/Contents/Info.plist" 2>/dev/null || echo "icon.icns")"
  SRC_ICNS="$WB_APP/Contents/Resources/$ICON_FILE"
  [ -f "$SRC_ICNS" ] || SRC_ICNS="$WB_APP/Contents/Resources/${ICON_FILE}.icns"
  if [ -f "$SRC_ICNS" ]; then
    BASE_ICNS="$(basename "$SRC_ICNS")"
    cp "$SRC_ICNS" "$LAUNCHER_APP/Contents/Resources/$BASE_ICNS"
    cp "$SRC_ICNS" "$LAUNCHER_APP/Contents/Resources/applet.icns"
    plutil -replace CFBundleIconFile -string "$BASE_ICNS" "$LAUNCHER_APP/Contents/Info.plist"
  fi
  if [ -f "$WB_APP/Contents/Resources/Assets.car" ]; then
    cp "$WB_APP/Contents/Resources/Assets.car" "$LAUNCHER_APP/Contents/Resources/Assets.car"
    ICON_NAME="$(plutil -extract CFBundleIconName raw "$WB_APP/Contents/Info.plist" 2>/dev/null || echo "")"
    if [ -n "$ICON_NAME" ]; then
      plutil -replace CFBundleIconName -string "$ICON_NAME" "$LAUNCHER_APP/Contents/Info.plist"
    fi
  else
    rm -f "$LAUNCHER_APP/Contents/Resources/Assets.car"
    plutil -remove CFBundleIconName "$LAUNCHER_APP/Contents/Info.plist" 2>/dev/null || true
  fi
fi

codesign --force --deep --sign - "$LAUNCHER_APP" >/dev/null 2>&1 || true
touch "$LAUNCHER_APP"
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$LAUNCHER_APP" >/dev/null 2>&1 || true
echo "    已创建启动器: $LAUNCHER_APP"

# 4. 写入 LaunchAgent 并启动
mkdir -p "$HOME/Library/LaunchAgents"
launchctl bootout "gui/$UID_NUM/$PLIST_LABEL" 2>/dev/null || true

{
  echo '<?xml version="1.0" encoding="UTF-8"?>'
  echo '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">'
  echo '<plist version="1.0">'
  echo '<dict>'
  echo '  <key>Label</key>'
  echo "  <string>${PLIST_LABEL}</string>"
  echo '  <key>ProgramArguments</key>'
  echo '  <array>'
  echo "    <string>${NODE_BIN}</string>"
  if [ "$NEED_EXP_SQLITE" = "yes" ]; then
    echo '    <string>--experimental-sqlite</string>'
    echo '    <string>--disable-warning=ExperimentalWarning</string>'
  fi
  echo "    <string>${INSTALL_DIR}/daemon.mjs</string>"
  echo '  </array>'
  echo '  <key>RunAtLoad</key>'
  echo '  <true/>'
  echo '  <key>KeepAlive</key>'
  echo '  <true/>'
  echo '  <key>ThrottleInterval</key>'
  echo '  <integer>3</integer>'
  echo '  <key>StandardOutPath</key>'
  echo "  <string>${INSTALL_DIR}/daemon.log</string>"
  echo '  <key>StandardErrorPath</key>'
  echo "  <string>${INSTALL_DIR}/daemon.log</string>"
  echo '  <key>EnvironmentVariables</key>'
  echo '  <dict>'
  echo '    <key>PATH</key>'
  echo '    <string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin</string>'
  echo '  </dict>'
  echo '</dict>'
  echo '</plist>'
} > "$PLIST_PATH"

plutil -lint "$PLIST_PATH" >/dev/null
sleep 0.6
if ! launchctl bootstrap "gui/$UID_NUM" "$PLIST_PATH" 2>/dev/null; then
  sleep 1
  launchctl bootout "gui/$UID_NUM/$PLIST_LABEL" 2>/dev/null || true
  sleep 0.6
  launchctl bootstrap "gui/$UID_NUM" "$PLIST_PATH"
fi
echo "    后台守护已启动并设为开机自启 ($PLIST_LABEL)"
echo ""
echo "安装完成！"
echo "下一步：请按 Command+Q 彻底退出 WorkBuddy，再双击打开「${LAUNCHER_APP}」即可生效。"
echo "提示：建议将程序坞（Dock）里的 WorkBuddy 图标替换为 WorkBuddy-CDP.app。"
