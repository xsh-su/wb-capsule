$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$InstallDir = Join-Path $env:USERPROFILE '.workbuddy-capsule'

Write-Host '==> 正在检查并更新 wb-capsule (Windows)...' -ForegroundColor Cyan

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
                return $bin
            }
        }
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

# 检测是否需要 --experimental-sqlite
$NodeFlags = New-Object System.Collections.Generic.List[string]
$sqliteDirect = Invoke-SafeProbe -FilePath $NodeBin -ArgumentList @('--no-warnings', '-e', "import('node:sqlite')")
if ($sqliteDirect.Code -ne 0) {
    $sqliteExp = Invoke-SafeProbe -FilePath $NodeBin -ArgumentList @('--no-warnings', '--experimental-sqlite', '-e', "import('node:sqlite')")
    if ($sqliteExp.Code -eq 0) { $NodeFlags.Add('--experimental-sqlite') }
}
$NodeFlags.Add('--disable-warning=ExperimentalWarning')

# 精确重启 node.exe 后台守护（零 wscript.exe 依赖）
Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -ieq 'node.exe' -and $_.CommandLine -and $_.CommandLine -like '*workbuddy-capsule*daemon.mjs*' } |
    ForEach-Object {
        try { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue } catch {}
    }

$DaemonJs = Join-Path $InstallDir 'daemon.mjs'
if (Test-Path $DaemonJs) {
    $DaemonArgs = @($NodeFlags.ToArray()) + @($DaemonJs)
    Start-Process -FilePath $NodeBin -ArgumentList $DaemonArgs -WorkingDirectory $InstallDir -WindowStyle Hidden
    Write-Host '    后台守护已热重启，2 秒内自动注入最新版（无需重启 WorkBuddy）。' -ForegroundColor Green
} else {
    Write-Host '    提示：未找到 daemon.mjs，请运行一次 install-win.bat 初始化后台守护。' -ForegroundColor Yellow
}
