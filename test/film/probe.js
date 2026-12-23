'use strict';
// What a Windows machine offers for filming: sizes of the picture, programs, a recorder, the look of the desktop.
const { execFileSync } = require('child_process');
const fs = require('fs');
const ps = (s, ms = 120000) => { try { return execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', s], { timeout: ms, maxBuffer: 1 << 28 }).toString(); } catch (e) { return `ERR ${e.message.slice(0, 300)} ${String(e.stdout || '').slice(0, 800)}`; } };
const put = (name, file) => { const b = fs.readFileSync(file).toString('base64'); for (let i = 0; i < b.length; i += 8000) console.log(`@@${name} ${b.slice(i, i + 8000)}`); };
module.exports = async ({ app, windows, input }) => {
  setTimeout(() => app.exit(1), 420000);
  try {
    windows().settingsWindow?.close(); windows().home?.close();
    console.log(ps('Get-CimInstance Win32_VideoController | fl Name,CurrentHorizontalResolution,CurrentVerticalResolution,VideoModeDescription; Get-CimInstance Win32_OperatingSystem | fl Caption,Version'));
    fs.writeFileSync('modes.ps1', `Add-Type @'
using System; using System.Runtime.InteropServices;
public class D { [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)] public struct M { [MarshalAs(UnmanagedType.ByValTStr, SizeConst=32)] public string n; public short a,b,s,e; public int f; public int x,y,o,fo; public short c,d,yr,t,co; [MarshalAs(UnmanagedType.ByValTStr, SizeConst=32)] public string fn; public short lp; public int bpp,w,h,df,fr,i1,i2,i3,i4,r1,r2,pw,ph; }
[DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern bool EnumDisplaySettingsW(string d, int i, ref M m);
[DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int ChangeDisplaySettingsW(ref M m, int f); }
'@
$m = New-Object D+M; $m.s = [Runtime.InteropServices.Marshal]::SizeOf($m); $i=0; $l=@(); while([D]::EnumDisplaySettingsW($null,$i,[ref]$m)){ $l += "$($m.w)x$($m.h)@$($m.fr)/$($m.bpp)"; $i++ }; ($l | select -Unique) -join ' '
$i=0; $best=$null; while([D]::EnumDisplaySettingsW($null,$i,[ref]$m)){ if($m.w -eq 1920 -and $m.h -eq 1080 -and $m.bpp -eq 32){$best=$m}; $i++ }; if($best){ "set " + [D]::ChangeDisplaySettingsW([ref]$best,1) }`);
    console.log(ps('& ./modes.ps1'));
    console.log(ps('(Get-Command Set-DisplayResolution -ErrorAction SilentlyContinue).Source; Get-ChildItem C:\\Windows\\Web -Recurse -File | select -Expand FullName'));
    console.log(ps("foreach($p in 'notepad','mspaint','calc','wordpad','snippingtool','code','msedge','firefox','chrome','ffmpeg','soffice','winget','choco'){ $c=Get-Command $p -ErrorAction SilentlyContinue; \"$p => $($c.Source)\" }; Get-StartApps | % { $_.Name + ' | ' + $_.AppID }"));
    console.log(ps('choco install ffmpeg-full -y --no-progress | select -last 4; choco install libreoffice-fresh -y --no-progress | select -last 4', 300000));
    console.log(JSON.stringify(input.listWindows()));
    await new Promise((r) => setTimeout(r, 3000));
    fs.mkdirSync('test-output', { recursive: true });
    console.log(ps(`$f=(Get-ChildItem C:\\ProgramData\\chocolatey -Recurse -Filter ffmpeg.exe | select -first 1).FullName; $f; & $f -hide_banner -v error -y -f gdigrab -framerate 30 -t 6 -i desktop -c:v libx264 -preset ultrafast -crf 16 test-output/p.mkv 2>&1; & $f -hide_banner -i test-output/p.mkv -f null - 2>&1 | select -last 3; & $f -v error -y -i test-output/p.mkv -ss 3 -frames:v 1 -q:v 3 test-output/p.jpg; (gi 'C:\\Program Files\\LibreOffice\\program\\soffice.exe').FullName`));
    put('p.jpg', 'test-output/p.jpg');
    console.log('PASS  probed');
  } catch (e) { console.log('FAIL', e.stack); }
  app.exit(0);
};
