# Saves a picture of the ares window, even when another window covers it (PrintWindow with full-content rendering):
#   pwsh tests/ares_shot.ps1 out/shot.png
param([string]$out = "G:\GitHub\Anaroch_N64\out\shot.png")
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System; using System.Runtime.InteropServices;
public class W {
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr dc, uint flags);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
}
"@
$p = Get-Process ares -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $p) { "ares is not running"; exit 1 }
$r = New-Object W+RECT
[void][W]::GetWindowRect($p.MainWindowHandle, [ref]$r)
$w = $r.R - $r.L; $h = $r.B - $r.T
$bmp = New-Object System.Drawing.Bitmap $w, $h
$g = [System.Drawing.Graphics]::FromImage($bmp)
$dc = $g.GetHdc()
[void][W]::PrintWindow($p.MainWindowHandle, $dc, 2)   # 2 = PW_RENDERFULLCONTENT
$g.ReleaseHdc($dc)
# PrintWindow sometimes returns an all-black frame from the Vulkan (paraLLEl-RDP) view, even while the game draws fine:
# then copy the window's area of the screen instead (correct only if nothing covers ares)
$lit = 0
for ($x = 40; $x -lt $w - 40; $x += 24) { for ($y = 80; $y -lt $h - 60; $y += 24) { $c = $bmp.GetPixel($x, $y); $lit += $c.R + $c.G + $c.B } }
if ($lit -eq 0) { $g.CopyFromScreen($r.L, $r.T, 0, 0, $bmp.Size); "PrintWindow gave black; copied from the screen" }
$bmp.Save($out)
"$out ${w}x${h}"
