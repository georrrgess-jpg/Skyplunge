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
    console.log('desk', ps(`${SHELL}
Set-DisplayResolution -Width ${scene.w || 1920} -Height ${scene.h || 1080} -Force
$p='HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize'
Set-ItemProperty $p AppsUseLightTheme ${scene.dark ? 0 : 1} -Type DWord; Set-ItemProperty $p SystemUsesLightTheme ${scene.dark ? 0 : 1} -Type DWord; Set-ItemProperty $p EnableTransparency 1 -Type DWord
Set-ItemProperty 'HKCU:\\Control Panel\\Desktop' PaintDesktopVersion 0 -Type DWord
Set-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced' ShowTaskViewButton 0 -Type DWord
Set-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Search' SearchboxTaskbarMode 1 -Type DWord
"scale " + [W]::Spi(0x9F, ${scene.scale ?? 1}, [IntPtr]::Zero, 1)
"paper " + [W]::SystemParametersInfo(20, 0, '${paper}', 3)
[W]::Hide()
Set-TimeZone -Id 'Eastern Standard Time'`));
    for (const t of tools) await new Promise((r) => (t.exitCode !== null ? r() : t.on('close', r)));
    console.log('tools', fs.existsSync(FF));

    // The model's part is scripted: each entry is what it would write in one turn. All else is Bob himself.
    socket.ready = async () => {};
    socket.create = async (_body, { onDelta, signal }) => {
      const r = k.replies.shift() ?? 'done All done.\n', { text, think = 500, pace = 14 } = typeof r === 'string' ? { text: r } : r;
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
    k.place = (w, x0, y0, wd, h) => ps(`${SHELL} Add-Type 'using System;using System.Runtime.InteropServices;public class M{[DllImport("user32.dll")]public static extern bool MoveWindow(IntPtr h,int x,int y,int w,int c,bool r);}'; [W]::ShowWindow([IntPtr]${w.hwnd ?? w.id ?? w.handle}, 9); [M]::MoveWindow([IntPtr]${w.hwnd ?? w.id ?? w.handle}, ${x0}, ${y0}, ${wd}, ${h}, $true)`);
    k.job = async (words, replies) => {
      k.replies.push(...replies);
      mark('ask', words);
      talk.submit(words);
      await sleep(80);
      for (const end = Date.now() + 90000; agent.running && Date.now() < end; ) await sleep(20);
      mark('end', agent.lastReport || '');
      return agent.lastReport;
    };
    k.still = (name) => {
      execFileSync(FF, ['-v', 'error', '-y', '-f', 'gdigrab', '-draw_mouse', '0', '-i', 'desktop', '-frames:v', '1', '-q:v', '3', path.join(OUT, name)]);
      put(name, path.join(OUT, name));
    };
    const log = [], mark = (what, data) => log.push([now(), 'mark', what, data]);
    k.mark = mark;
    await scene.setup?.(k);
    if (scene.look) k.still('ready.jpg');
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
    const { screen } = require('electron');
    const mouse = setInterval(() => {
      const p = screen.dipToScreenPoint ? screen.dipToScreenPoint(screen.getCursorScreenPoint()) : screen.getCursorScreenPoint(), s = `${Math.round(p.x)},${Math.round(p.y)}`;
      if (s !== last) log.push([now(), 'mouse', (last = s)]);
    }, 8);
    const film = path.join(OUT, `${scene.name}.mkv`);
    const cam = spawn(FF, ['-hide_banner', '-v', 'error', '-y', '-f', 'gdigrab', '-draw_mouse', '0', '-framerate', String(scene.fps || 30), '-i', 'desktop', '-copyts', '-fps_mode', 'passthrough', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '10', '-pix_fmt', 'yuv420p', film], { stdio: ['pipe', 'inherit', 'inherit'] });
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
