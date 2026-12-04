$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$InstallDir = Join-Path $env:USERPROFILE '.workbuddy-capsule'
$StartupDir = [Environment]::GetFolderPath('Startup')
$DesktopDir = [Environment]::GetFolderPath('Desktop')
$TaskName = 'wb-capsule-daemon'

Write-Host '==> 正在安装 wb-capsule (Windows)...' -ForegroundColor Cyan

# 安全执行外部命令探测（兼容 Windows PowerShell 5.1：避免原生 stderr 触发终止异常）
function Invoke-SafeProbe {
    param(
        [string]$FilePath,
        [string[]]$ArgumentList
    )
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $out = & $FilePath @ArgumentList 2>$null
        return @{ Code = $LASTEXITCODE; Output = ($out -join "`n").Trim() }
    } catch {
        return @{ Code = 1; Output = '' }
    } finally {
        $ErrorActionPreference = $prevPref
    }
}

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
        $probe = Invoke-SafeProbe -FilePath $bin -ArgumentList @('-v')
        if ($probe.Code -eq 0 -and $probe.Output -match '^v(\d+)\.(\d+)\.') {
            $maj = [int]$Matches[1]
            $min = [int]$Matches[2]
            if ($maj -gt 22 -or ($maj -eq 22 -and $min -ge 5)) {
                return @{ Path = $bin; Version = $probe.Output }
            }
        }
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

# 检测是否需要 --experimental-sqlite（Node 22.5 ~ 23.3）；加 --no-warnings 兼容 PowerShell 5.1
$NodeFlags = New-Object System.Collections.Generic.List[string]
$sqliteDirect = Invoke-SafeProbe -FilePath $NodeBin -ArgumentList @('--no-warnings', '-e', "import('node:sqlite')")
if ($sqliteDirect.Code -ne 0) {
    $sqliteExp = Invoke-SafeProbe -FilePath $NodeBin -ArgumentList @('--no-warnings', '--experimental-sqlite', '-e', "import('node:sqlite')")
    if ($sqliteExp.Code -eq 0) {
        $NodeFlags.Add('--experimental-sqlite')
    }
}
$NodeFlags.Add('--disable-warning=ExperimentalWarning')

# 2. 停止旧的 wb-capsule 守护进程（精确匹配 node.exe + daemon.mjs，避免误伤调用者）
Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -ieq 'node.exe' -and $_.CommandLine -and $_.CommandLine -like '*workbuddy-capsule*daemon.mjs*' } |
    ForEach-Object {
        try { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue } catch {}
    }

# 3. 复制核心文件与更新/卸载脚本到 %USERPROFILE%\.workbuddy-capsule
New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
Copy-Item -Force (Join-Path $ScriptDir 'src\telemetry.mjs') (Join-Path $InstallDir 'telemetry.mjs')
Copy-Item -Force (Join-Path $ScriptDir 'src\ui_script.mjs') (Join-Path $InstallDir 'ui_script.mjs')
Copy-Item -Force (Join-Path $ScriptDir 'src\daemon.mjs') (Join-Path $InstallDir 'daemon.mjs')
Copy-Item -Force (Join-Path $ScriptDir 'src\updater.mjs') (Join-Path $InstallDir 'updater.mjs')
foreach ($helper in @('update-win.ps1', 'update-win.bat', 'uninstall-win.ps1', 'uninstall-win.bat')) {
    $srcHelper = Join-Path $ScriptDir $helper
    if (Test-Path $srcHelper) {
        Copy-Item -Force $srcHelper (Join-Path $InstallDir $helper)
    }
}
# 清理旧版本遗留的 vbs/cmd 包装文件（不再使用 wscript.exe）
foreach ($legacy in @('start-hidden.vbs', 'run-daemon.cmd')) {
    $lp = Join-Path $InstallDir $legacy
    if (Test-Path $lp) { Remove-Item -Force $lp -ErrorAction SilentlyContinue }
}
Write-Host ("    已同步核心文件至: {0}" -f $InstallDir)

# 4. 直接以无窗方式拉起 node.exe 后台守护（零 wscript.exe / cmd.exe LOLBin 依赖）
$DaemonJs = Join-Path $InstallDir 'daemon.mjs'
$DaemonArgs = @($NodeFlags.ToArray()) + @($DaemonJs)
$DaemonArgLine = (($NodeFlags.ToArray() + @('"' + $DaemonJs + '"')) -join ' ')

Start-Process -FilePath $NodeBin -ArgumentList $DaemonArgs -WorkingDirectory $InstallDir -WindowStyle Hidden

# 5. 注册开机自启：优先使用用户级计划任务（完全无黑框），受限时回退启动文件夹快捷方式
$wsh = New-Object -ComObject WScript.Shell
$startupLnkPath = Join-Path $StartupDir 'wb-capsule.lnk'
$autostartRegistered = $false
try {
    $action = New-ScheduledTaskAction -Execute $NodeBin -Argument $DaemonArgLine -WorkingDirectory $InstallDir
    $trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
    $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Days 0) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)
    Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Description 'wb-capsule WorkBuddy background daemon' -Force -ErrorAction Stop | Out-Null
    if (Test-Path $startupLnkPath) { Remove-Item -Force $startupLnkPath -ErrorAction SilentlyContinue }
    $autostartRegistered = $true
    Write-Host ("    后台守护已启动并注册开机自启计划任务 ({0})" -f $TaskName)
} catch {
    $startupLnk = $wsh.CreateShortcut($startupLnkPath)
    $startupLnk.TargetPath = $NodeBin
    $startupLnk.Arguments = $DaemonArgLine
    $startupLnk.WorkingDirectory = $InstallDir
    $startupLnk.WindowStyle = 7
    $startupLnk.Save()
    $autostartRegistered = $true
    Write-Host '    后台守护已启动并加入启动文件夹开机自启'
}

# 6. 自动探测 WorkBuddy.exe 并在桌面创建 WorkBuddy-CDP 快捷方式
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
