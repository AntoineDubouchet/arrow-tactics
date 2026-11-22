param([int]$Activate = 0)
# Fenetre au premier plan : processus et si c'est la fenetre du jeu (titre « Arrow Tactics »). Le titre des autres
# fenetres n'est jamais rapporte. -Activate 1 : met la fenetre Edge du jeu au premier plan (AttachThreadInput).
Add-Type @"
using System; using System.Runtime.InteropServices; using System.Text;
public class FG {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, IntPtr pid);
  [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool attach);
  [DllImport("user32.dll")] public static extern void SwitchToThisWindow(IntPtr h, bool alt);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
}
"@
if ($Activate -gt 0) {
  $game = Get-Process msedge -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle -like 'Arrow Tactics*' } | Select-Object -First 1
  if ($game) {
    $h = $game.MainWindowHandle
    $fgw = [FG]::GetForegroundWindow()
    $fgThread = [FG]::GetWindowThreadProcessId($fgw, [IntPtr]::Zero)
    $me = [FG]::GetCurrentThreadId()
    [void][FG]::AttachThreadInput($me, $fgThread, $true)
    [void][FG]::ShowWindow($h, 3)
    [void][FG]::BringWindowToTop($h)
    [void][FG]::SetForegroundWindow($h)
    [void][FG]::AttachThreadInput($me, $fgThread, $false)
    Start-Sleep -Milliseconds 300
    if ([FG]::GetForegroundWindow() -ne $h) { [FG]::SwitchToThisWindow($h, $true); Start-Sleep -Milliseconds 300 }
  }
}
$h2 = [FG]::GetForegroundWindow()
$p = 0
[void][FG]::GetWindowThreadProcessId($h2, [ref]$p)
$sb = New-Object System.Text.StringBuilder 512
[void][FG]::GetWindowText($h2, $sb, 512)
$proc = Get-Process -Id $p -ErrorAction SilentlyContinue
"{0}|{1}|{2}|{3}" -f $proc.ProcessName, $p, [FG]::IsZoomed($h2), ($sb.ToString() -like 'Arrow Tactics*')
