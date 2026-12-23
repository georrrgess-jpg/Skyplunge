'use strict';
// Films a real Windows desktop while Bob really works on it. His own windows and the pointer are left out of the
// picture (both are drawn anew, sharp, when the film is cut); what he showed and where the pointer was is written
// down with the time of day, so that they fall exactly into place. Nothing here is part of the app.
const fs = require('fs');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const raw = require('../../src/main/input/win32');

const OUT = path.join(__dirname, '..', '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => performance.timeOrigin + performance.now();
const FF = 'C:\\ProgramData\\chocolatey\\bin\\ffmpeg.exe';

function ps(code, ms = 120000) {
  try {
    return execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', code], { timeout: ms, maxBuffer: 1 << 28 }).toString().trim();
  } catch (e) {
    return `ERR ${e.message.slice(0, 200)} ${String(e.stdout || '').slice(0, 400)}`;
  }
}
/** A file goes out through the log, as lines of letters. */
function put(name, file) {
  const b = fs.readFileSync(file).toString('base64');
  console.log(`@#${name} ${b.length}`);
  for (let i = 0; i < b.length; i += 16000) console.log(`@@${name} ${b.slice(i, i + 16000)}`);
}

const SHELL = `Add-Type @'
using System; using System.Text; using System.Runtime.InteropServices;
public class W { public delegate bool P(IntPtr h, IntPtr l);
[DllImport("user32.dll")] public static extern bool EnumWindows(P p, IntPtr l);
[DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
[DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
[DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
[DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern bool SystemParametersInfo(uint a, int b, string c, uint d);
[DllImport("user32.dll", EntryPoint="SystemParametersInfoW")] public static extern bool Spi(uint a, int b, IntPtr c, uint d);
public static void Hide() { EnumWindows((h, l) => { var s = new StringBuilder(300); GetWindowText(h, s, 300); var t = s.ToString(); if (IsWindowVisible(h) && (t.Contains("hosted-compute") || t.Contains("GitHub") || t.Contains("System Properties") || t.Contains("ProgramData"))) ShowWindow(h, 0); return true; }, IntPtr.Zero); } }
'@
`;

/**
 * @param scene { name, wallpaper, scale, dark, choco, setup(k), play(k), seconds }
 */
module.exports = (scene) => async (x) => {
  const { app, socket, agent, talk, windows, input, settings } = x;
  fs.mkdirSync(OUT, { recursive: true });
  setTimeout(() => (console.log('FAIL  timed out'), app.exit(1)), 520000);
  const k = { ...x, ps, sleep, raw, OUT, cue: [], replies: [] };
  try {
    settings.set({ onboarded: true, look: 'dark', wakeWord: false, voice: false, ...(scene.settings || {}) });
    windows().settingsWindow?.close();
    const tools = ['ffmpeg-full', ...(scene.choco || [])].map((p) => spawn('choco', ['install', p, '-y', '--no-progress'], { stdio: 'ignore', shell: true }));
    const paper = scene.wallpaper || 'C:\\Windows\\Web\\Wallpaper\\Windows\\img19.jpg';
    const { screen } = require('electron');
    const size = () => { const d = screen.getPrimaryDisplay(); return [Math.round(d.size.width * d.scaleFactor), Math.round(d.size.height * d.scaleFactor)]; };
    for (const [w, h] of [[2560, 1440], [1920, 1080]]) {
      ps(`Set-DisplayResolution -Width ${w} -Height ${h} -Force`);
      await sleep(1500);
      if (size()[0] === w) break;
    }
    [k.W, k.H] = size();
    console.log('view', k.W, k.H);
    // Late in the evening, by the clock of some place on earth.
    const hour = new Date().getUTCHours(), off = ((((scene.hour ?? 23) - hour + 12) % 24) + 24) % 24 - 12;
    const dark = !scene.light;
    console.log('desk', ps(`${SHELL}
$p='HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize'
Set-ItemProperty $p AppsUseLightTheme ${dark ? 0 : 1} -Type DWord; Set-ItemProperty $p SystemUsesLightTheme ${dark ? 0 : 1} -Type DWord; Set-ItemProperty $p EnableTransparency 1 -Type DWord
Set-ItemProperty 'HKCU:\\Control Panel\\Desktop' PaintDesktopVersion 0 -Type DWord
Set-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced' ShowTaskViewButton 0 -Type DWord
Set-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Search' SearchboxTaskbarMode 1 -Type DWord
"scale " + [W]::Spi(0x9F, ${(k.W > 2000 ? 3 : 1) - (scene.scale || 0)}, [IntPtr]::Zero, 1)
[W]::Hide()
Set-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced' IconsOnly 0 -Type DWord
Get-TimeZone -ListAvailable | ? { $_.BaseUtcOffset.TotalHours -eq ${off} -and -not $_.SupportsDaylightSavingTime } | select -First 1 | Set-TimeZone
Stop-Process -Name explorer -Force; Start-Sleep 8; if(-not (Get-Process explorer -ErrorAction SilentlyContinue)){ Start-Process explorer; Start-Sleep 4 }; [W]::Hide()`));
    // The desktop icons of the machine's own trade go to a folder of their own.
    ps(`$to='C:\\Users\\Public\\Other'; New-Item $to -ItemType Directory -Force | Out-Null; foreach($d in 'C:\\Users\\Public\\Desktop',[Environment]::GetFolderPath('Desktop')){ Get-ChildItem $d -Filter 'R *.lnk' | Move-Item -Destination $to; Get-ChildItem $d -Filter 'Epic*' | Move-Item -Destination $to }`);
    // The wallpaper at the size of the screen, and a piece of it over the words in the corner that Windows writes there on test machines.
    let cover = null;
    k.paper = (file) => {
      const bmp = path.join(OUT, `paper-${Date.now()}.bmp`);
      console.log('paper', ps(`${SHELL} Add-Type -AssemblyName System.Drawing; $s=[Drawing.Image]::FromFile('${file}'); $b=New-Object Drawing.Bitmap ${k.W},${k.H}; $g=[Drawing.Graphics]::FromImage($b); $g.InterpolationMode='HighQualityBicubic'; $r=[Math]::Max(${k.W}/$s.Width,${k.H}/$s.Height); $w=$s.Width*$r; $h=$s.Height*$r; $g.DrawImage($s,[single]((${k.W}-$w)/2),[single]((${k.H}-$h)/2),[single]$w,[single]$h); $g.Dispose(); $b.Save('${bmp}',[Drawing.Imaging.ImageFormat]::Bmp); [W]::SystemParametersInfo(20,0,'${bmp}',3)`));
      cover?.kill();
      cover = spawn('powershell', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; Add-Type 'using System;using System.Runtime.InteropServices;public class Z{[DllImport("user32.dll")]public static extern bool SetProcessDpiAwarenessContext(IntPtr c);[DllImport("user32.dll")]public static extern bool SetWindowPos(IntPtr h,IntPtr a,int x,int y,int w,int c,uint f);[DllImport("user32.dll")]public static extern int SetWindowLong(IntPtr h,int i,int v);}'; [Z]::SetProcessDpiAwarenessContext([IntPtr](-4)); $b=[Drawing.Bitmap]::FromFile('${bmp}'); $w=[int](${k.W}*0.2); $h=[int](${k.H}*0.075); $x=${k.W}-$w; $y=[int](${k.H}*0.87); $f=New-Object Windows.Forms.Form; $f.Text='cover'; $f.FormBorderStyle='None'; $f.ShowInTaskbar=$false; $f.StartPosition='Manual'; $f.BackgroundImage=$b.Clone((New-Object Drawing.Rectangle $x,$y,$w,$h),$b.PixelFormat); $f.Add_Shown({ [Z]::SetWindowLong($f.Handle,-20,0x08000080) | Out-Null; [Z]::SetWindowPos($f.Handle,[IntPtr]1,$x,$y,$w,$h,0x10) | Out-Null }); [Windows.Forms.Application]::Run($f)`], { stdio: 'ignore', windowsHide: true });
    };
    k.paper(paper);
    for (const t of tools) await new Promise((r) => (t.exitCode !== null ? r() : t.on('close', r)));
    console.log('tools', fs.existsSync(FF));

    // The model's part is scripted: each entry is what it would write in one turn. All else is Bob himself.
    socket.ready = async () => {};
    socket.create = async (body, { onDelta, signal }) => {
      const r = k.replies.shift() ?? 'done All done.\n', { text, think = 500, pace = 14 } = typeof r === 'string' ? { text: r } : r;
      const seen = JSON.stringify((body.input || []).slice(-3)).replace(/data:image[^"]*/g, '').replace(/\[Guide.*?\]/g, '').slice(-900);
      console.log('view told', seen);
      await sleep(think);
      for (const part of text.match(/[\s\S]{1,12}/g)) {
        if (signal.aborted) throw Object.assign(new Error('aborted'), { code: 'aborted' });
        onDelta('tool', part);
        await sleep(pace);
      }
      return { id: `r${Math.random()}`, usage: { input_tokens: 1000, output_tokens: 20 }, output: [{ type: 'custom_tool_call', call_id: 'c1' }] };
    };
    k.until = async (what, ms = 15000) => {
      for (const end = Date.now() + ms; Date.now() < end; await sleep(25)) {
        const got = await what();
        if (got) return got;
      }
      console.log('NOTE  waited in vain for', String(what).slice(0, 90));
      return null;
    };
    k.find = (re) => raw.listWindows().find((w) => re.test(w.title));
    k.job = async (words, replies) => {
      k.replies.push(...replies);
      mark('ask', words);
      talk.submit(words);
      await k.until(() => agent.running, 1800);
      for (let still = 0, end = Date.now() + 90000; still < 15 && Date.now() < end; still = agent.running ? 0 : still + 1) await sleep(20);
      k.replies.length = 0;
      mark('end', agent.lastReport || '');
      return agent.lastReport;
    };
    k.still = (name) => {
      execFileSync(FF, ['-v', 'error', '-y', '-f', 'gdigrab', '-draw_mouse', '0', '-i', 'desktop', '-frames:v', '1', '-q:v', '3', path.join(OUT, name)], { windowsHide: true });
      put(name, path.join(OUT, name));
    };
    const log = [], mark = (what, data) => log.push([now(), 'mark', what, data]);
    k.mark = mark;
    await scene.setup?.(k);
    if (scene.look) k.still('ready.jpg');
    k.still('before.jpg');
    if (!scene.play) return;

    // Everything he tells his windows, with the time.
    for (const [name, w] of Object.entries(windows())) {
      if (!w || w.isDestroyed()) continue;
      const send = w.webContents.send.bind(w.webContents);
      w.webContents.send = (ch, ...a) => {
        if (!['voice', 'level', 'look'].includes(ch)) log.push([now(), name, ch, a[0]]);
        return send(ch, ...a);
      };
    }
    let last = '';
    const mouse = setInterval(() => {
      const p = screen.dipToScreenPoint ? screen.dipToScreenPoint(screen.getCursorScreenPoint()) : screen.getCursorScreenPoint(), s = `${Math.round(p.x)},${Math.round(p.y)}`;
      if (s !== last) log.push([now(), 'mouse', (last = s)]);
    }, 8);
    talk.on('approval', (a) => a && setTimeout(() => (mark('yes'), agent.answer(true)), 1300));
    const film = path.join(OUT, `${scene.name}.mkv`);
    const cam = spawn(FF, ['-hide_banner', '-v', 'error', '-y', '-f', 'gdigrab', '-draw_mouse', '0', '-framerate', String(scene.fps || 30), '-i', 'desktop', '-copyts', '-fps_mode', 'passthrough', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '10', '-pix_fmt', 'yuv420p', film], { stdio: ['pipe', 'inherit', 'inherit'], windowsHide: true });
    await k.until(() => fs.existsSync(film) && fs.statSync(film).size > 60000, 10000);
    await sleep(700);
    mark('go');
    await scene.play(k);
    await sleep(scene.tail ?? 900);
    mark('stop');
    cam.stdin.write('q');
    await new Promise((r) => cam.on('close', r));
    clearInterval(mouse);
    const pts = execFileSync(FF.replace('ffmpeg.exe', 'ffprobe.exe'), ['-v', 'error', '-select_streams', 'v', '-show_entries', 'packet=pts_time', '-of', 'csv=p=0', film], { maxBuffer: 1 << 26 }).toString().trim().split(/\r?\n/).map(Number).sort((a, b) => a - b);
    fs.writeFileSync(path.join(OUT, 'log.json'), JSON.stringify({ size: screen.getPrimaryDisplay(), pts, log }));
    const small = path.join(OUT, `${scene.name}.mp4`);
    execFileSync(FF, ['-v', 'error', '-y', '-i', film, '-fps_mode', 'passthrough', '-c:v', 'libx264', '-preset', 'medium', '-crf', String(scene.crf || 17), '-pix_fmt', 'yuv420p', small]);
    console.log('pictures', pts.length, 'seconds', (pts.at(-1) - pts[0]).toFixed(1), 'bytes', fs.statSync(small).size);
    put('log.json', path.join(OUT, 'log.json'));
    put('film.mp4', small);
    console.log('PASS  filmed');
  } catch (e) {
    console.log('FAIL', e.stack);
  } finally {
    setTimeout(() => app.exit(0), 300);
  }
};
