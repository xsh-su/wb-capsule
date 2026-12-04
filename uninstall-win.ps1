$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$InstallDir = Join-Path $env:USERPROFILE '.workbuddy-capsule'
$StartupDir = [Environment]::GetFolderPath('Startup')
$DesktopDir = [Environment]::GetFolderPath('Desktop')

Write-Host '==> 正在卸载 wb-capsule (Windows)...' -ForegroundColor Cyan

Get-CimInstance Win32_Process |
    Where-Object { $_.Name -ieq 'node.exe' -and $_.CommandLine -and $_.CommandLine -like '*workbuddy-capsule*daemon.mjs*' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force }

Unregister-ScheduledTask -TaskName 'wb-capsule-daemon' -Confirm:$false -ErrorAction SilentlyContinue
Remove-Item -Force (Join-Path $StartupDir 'wb-capsule.lnk')
Remove-Item -Force (Join-Path $DesktopDir 'WorkBuddy-CDP.lnk')
if (Test-Path $InstallDir) {
    Remove-Item -Recurse -Force $InstallDir
}

Write-Host '卸载完成！（WorkBuddy 本体与对话数据未受任何影响，重启 WorkBuddy 即可恢复原界面。）' -ForegroundColor Green
