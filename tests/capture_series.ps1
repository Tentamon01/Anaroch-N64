# Runs ROMs in ares one after another and keeps a few non-black captures of each:
#   pwsh tests/capture_series.ps1 -roms stages,swarm -wait 24 -count 5 -gap 1.5
# Writes out/<rom>_<n>.png.
param([string[]]$roms, [int]$wait = 24, [int]$count = 5, [double]$gap = 1.5)
Set-Location G:\GitHub\Anaroch_N64
Add-Type -AssemblyName System.Drawing
function Bright($f) { $b = [System.Drawing.Bitmap]::FromFile($f); $s = 0; for ($x = 50; $x -lt 740; $x += 20) { for ($y = 80; $y -lt 600; $y += 20) { $c = $b.GetPixel($x, $y); $s += $c.R + $c.G + $c.B } }; $b.Dispose(); $s }
foreach ($r in $roms) {
  pwsh tests/ares_run.ps1 "out/$r.z64" | Out-Null
  Start-Sleep $wait
  $n = 0
  for ($i = 0; $i -lt 40 -and $n -lt $count; $i++) {
    pwsh tests/ares_shot.ps1 "out/tmp.png" | Out-Null
    if ((Bright "G:\GitHub\Anaroch_N64\out\tmp.png") -gt 20000) { $n++; Copy-Item out/tmp.png "out/${r}_$n.png" -Force }
    Start-Sleep $gap
  }
  "$r : $n captures"
}
