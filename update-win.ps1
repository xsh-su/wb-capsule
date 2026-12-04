$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$InstallDir = Join-Path $env:USERPROFILE '.workbuddy-capsule'

Write-Host '==> 正在检查并更新 wb-capsule (Windows)...' -ForegroundColor Cyan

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
                    return $bin
                }
            }
        } catch {}
    }
    return $null
}

$NodeBin = Find-NodeBinary
if (-not $NodeBin) {
    Write-Host '错误：未找到 Node.js >= 22.5。' -ForegroundColor Red
    exit 1
}

$UpdaterJs = $null
foreach ($cand in @(
    (Join-Path $InstallDir 'updater.mjs'),
    (Join-Path $ScriptDir 'src\updater.mjs'),
    (Join-Path $ScriptDir 'updater.mjs')
)) {
    if (Test-Path $cand) { $UpdaterJs = $cand; break }
}

if (-not $UpdaterJs) {
    Write-Host '错误：未找到 updater.mjs，请先运行 install-win.bat 安装。' -ForegroundColor Red
    exit 1
}

$passArgs = @($UpdaterJs, '--apply', '--dir', $InstallDir) + $args
& $NodeBin @passArgs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

# 重启后台守护进程以热注入最新版（无需重启 WorkBuddy）
Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -and $_.CommandLine -like '*workbuddy-capsule*daemon.mjs*' } |
    ForEach-Object {
        try { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue } catch {}
    }

$VbsPath = Join-Path $InstallDir 'start-hidden.vbs'
if (Test-Path $VbsPath) {
    Start-Process -FilePath 'wscript.exe' -ArgumentList ('"{0}"' -f $VbsPath) -WindowStyle Hidden
    Write-Host '    后台守护已热重启，2 秒内自动注入最新版（无需重启 WorkBuddy）。' -ForegroundColor Green
} else {
    Write-Host '    提示：未找到 start-hidden.vbs，请运行一次 install-win.bat 初始化后台守护。' -ForegroundColor Yellow
}
