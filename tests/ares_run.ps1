# Starts ares (closing any running copy) with a ROM: pwsh tests/ares_run.ps1 out/prof.z64
param([string]$rom = "anaroch64.z64")
Stop-Process -Name ares -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 500
$a = "G:\GitHub\Anaroch_N64_SDK\ares\ares-v148\ares.exe"
$full = (Resolve-Path (Join-Path "G:\GitHub\Anaroch_N64" $rom)).Path
Start-Process -FilePath $a -ArgumentList "--system `"Nintendo 64`" --no-file-prompt `"$full`"" -WorkingDirectory (Split-Path $a)
