$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$InstallDir = Join-Path $env:USERPROFILE '.workbuddy-capsule'
$StartupDir = [Environment]::GetFolderPath('Startup')
$DesktopDir = [Environment]::GetFolderPath('Desktop')

Write-Host '==> 正在安装 wb-capsule (Windows)...' -ForegroundColor Cyan

# 1. 查找 Node >= 22.5（优先系统 Node，其次 WorkBuddy 内置便携 Node）
function Find-NodeBinary {
    $candidates = New-Object System.Collections.Generic.List[string]
    $cmd = Get-Command node -ErrorAction SilentlyContinue
    if ($cmd -and $cmd.Source) { $candidates.Add($cmd.Source) }
    foreach ($p in @(
        (Join-Path $env:ProgramFiles 'nodejs\node.exe'),
        (Join-Path ${env:ProgramFiles(x86)} 'nodejs\node.exe'),
        (Join-Path $env:LOCALAPPDATA 'Programs\nodejs\node.exe')
    )) {
        if ($p -and (Test-Path $p)) { $candidates.Add($p) }
    }
    $wbNodeRoot = Join-Path $env:USERPROFILE '.workbuddy\binaries\node\versions'
    if (Test-Path $wbNodeRoot) {
        Get-ChildItem -Path $wbNodeRoot -Directory -ErrorAction SilentlyContinue |
            Sort-Object Name -Descending |
            ForEach-Object {
                foreach ($rel in @('node.exe', 'bin\node.exe')) {
                    $exe = Join-Path $_.FullName $rel
                    if (Test-Path $exe) { $candidates.Add($exe) }
                }
            }
    }
    $seen = @{}
    foreach ($bin in $candidates) {
        if (-not $bin -or $seen.ContainsKey($bin) -or -not (Test-Path $bin)) { continue }
        $seen[$bin] = $true
        try {
            $verRaw = (& $bin -v 2>$null).Trim()
            if ($verRaw -match '^v(\d+)\.(\d+)\.') {
                $maj = [int]$Matches[1]
                $min = [int]$Matches[2]
                if ($maj -gt 22 -or ($maj -eq 22 -and $min -ge 5)) {
                    return @{ Path = $bin; Version = $verRaw }
                }
            }
        } catch {}
    }
    return $null
}

$nodeInfo = Find-NodeBinary
if (-not $nodeInfo) {
    Write-Host '错误：未找到 Node.js >= 22.5（也未检测到 WorkBuddy 内置 Node）。' -ForegroundColor Red
    Write-Host '请先安装 Node.js 22+（https://nodejs.org）后重试。' -ForegroundColor Yellow
    exit 1
}
$NodeBin = $nodeInfo.Path
Write-Host ("    使用 Node: {0} ({1})" -f $NodeBin, $nodeInfo.Version)

# 检测是否需要 --experimental-sqlite（Node 22.5 ~ 23.3）
$NodeExtraFlags = ''
$null = & $NodeBin -e "import('node:sqlite')" 2>$null
if ($LASTEXITCODE -ne 0) {
    $null = & $NodeBin --experimental-sqlite -e "import('node:sqlite')" 2>$null
    if ($LASTEXITCODE -eq 0) {
        $NodeExtraFlags = '--experimental-sqlite --disable-warning=ExperimentalWarning '
    }
}

# 2. 停止旧的 wb-capsule 守护进程
Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -and $_.CommandLine -like '*workbuddy-capsule*daemon.mjs*' } |
    ForEach-Object {
        try { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue } catch {}
    }

# 3. 复制核心文件到 %USERPROFILE%\.workbuddy-capsule
New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
Copy-Item -Force (Join-Path $ScriptDir 'src\telemetry.mjs') (Join-Path $InstallDir 'telemetry.mjs')
Copy-Item -Force (Join-Path $ScriptDir 'src\ui_script.mjs') (Join-Path $InstallDir 'ui_script.mjs')
Copy-Item -Force (Join-Path $ScriptDir 'src\daemon.mjs') (Join-Path $InstallDir 'daemon.mjs')
Copy-Item -Force (Join-Path $ScriptDir 'src\updater.mjs') (Join-Path $InstallDir 'updater.mjs')
foreach ($updScript in @('update-win.ps1', 'update-win.bat')) {
    $srcUpd = Join-Path $ScriptDir $updScript
    if (Test-Path $srcUpd) {
        Copy-Item -Force $srcUpd (Join-Path $InstallDir $updScript)
    }
}
Write-Host ("    已同步核心文件至: {0}" -f $InstallDir)

# 4. 生成无黑框静默后台启动脚本并加入开机自启
$DaemonJs = Join-Path $InstallDir 'daemon.mjs'
$LogFile = Join-Path $InstallDir 'daemon.log'
$RunnerCmd = Join-Path $InstallDir 'run-daemon.cmd'
$VbsPath = Join-Path $InstallDir 'start-hidden.vbs'

$cmdLines = @(
    '@echo off',
    ('"{0}" {1}"{2}" >> "{3}" 2>&1' -f $NodeBin, $NodeExtraFlags, $DaemonJs, $LogFile)
)
[System.IO.File]::WriteAllLines($RunnerCmd, $cmdLines, (New-Object System.Text.UTF8Encoding($false)))

$vbsContent = 'CreateObject("WScript.Shell").Run Chr(34) & "' + $RunnerCmd + '" & Chr(34), 0, False'
[System.IO.File]::WriteAllText($VbsPath, $vbsContent, (New-Object System.Text.UTF8Encoding($false)))

$wsh = New-Object -ComObject WScript.Shell
$startupLnkPath = Join-Path $StartupDir 'wb-capsule.lnk'
$startupLnk = $wsh.CreateShortcut($startupLnkPath)
$startupLnk.TargetPath = 'wscript.exe'
$startupLnk.Arguments = ('"{0}"' -f $VbsPath)
$startupLnk.WorkingDirectory = $InstallDir
$startupLnk.WindowStyle = 7
$startupLnk.Save()

Start-Process -FilePath 'wscript.exe' -ArgumentList ('"{0}"' -f $VbsPath) -WindowStyle Hidden
Write-Host '    后台守护已启动并加入开机自启'

# 5. 自动探测 WorkBuddy.exe 并在桌面创建 WorkBuddy-CDP 快捷方式
function Find-WorkBuddyExe {
    $candidates = @(
        (Join-Path $env:LOCALAPPDATA 'Programs\WorkBuddy\WorkBuddy.exe'),
        (Join-Path $env:LOCALAPPDATA 'WorkBuddy\WorkBuddy.exe'),
        (Join-Path $env:ProgramFiles 'WorkBuddy\WorkBuddy.exe'),
        (Join-Path ${env:ProgramFiles(x86)} 'WorkBuddy\WorkBuddy.exe')
    )
    foreach ($c in $candidates) {
        if ($c -and (Test-Path $c)) { return $c }
    }
    # 回退：从桌面或开始菜单已有快捷方式中提取目标路径
    $searchDirs = @(
        $DesktopDir,
        [Environment]::GetFolderPath('CommonDesktopDirectory'),
        (Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'),
        (Join-Path $env:ProgramData 'Microsoft\Windows\Start Menu\Programs')
    )
    foreach ($dir in $searchDirs) {
        if (-not $dir -or -not (Test-Path $dir)) { continue }
        $lnks = Get-ChildItem -Path $dir -Filter '*WorkBuddy*.lnk' -Recurse -ErrorAction SilentlyContinue
        foreach ($l in $lnks) {
            try {
                $sc = $wsh.CreateShortcut($l.FullName)
                if ($sc.TargetPath -and (Test-Path $sc.TargetPath) -and ($sc.TargetPath -like '*WorkBuddy*.exe')) {
                    return $sc.TargetPath
                }
            } catch {}
        }
    }
    return $null
}

$wbExe = Find-WorkBuddyExe
if ($wbExe) {
    $cdpLnkPath = Join-Path $DesktopDir 'WorkBuddy-CDP.lnk'
    $cdpLnk = $wsh.CreateShortcut($cdpLnkPath)
    $cdpLnk.TargetPath = $wbExe
    $cdpLnk.Arguments = '--remote-debugging-port=0 --remote-debugging-address=127.0.0.1'
    $cdpLnk.WorkingDirectory = Split-Path -Parent $wbExe
    $cdpLnk.IconLocation = ($wbExe + ',0')
    $cdpLnk.Description = 'WorkBuddy (启用 wb-capsule 增强面板与滑块)'
    $cdpLnk.Save()
    Write-Host ("    已创建桌面快捷方式: {0}" -f $cdpLnkPath)
} else {
    Write-Host '    提示：未自动定位到 WorkBuddy.exe，请手动右键 WorkBuddy 快捷方式 -> 属性 -> 目标，在末尾追加：' -ForegroundColor Yellow
    Write-Host '    --remote-debugging-port=0 --remote-debugging-address=127.0.0.1' -ForegroundColor Yellow
}

Write-Host ''
Write-Host '安装完成！' -ForegroundColor Green
Write-Host '下一步：请彻底退出 WorkBuddy（包括右下角托盘右键退出），再双击桌面上的「WorkBuddy-CDP」打开即可生效。'
