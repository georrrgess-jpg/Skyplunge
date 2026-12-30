'use strict';
// Makes a real page and a real video of a pretend program in a real Electron: started by tutorial.test.js, or by hand with
// a folder to put them in. SOUND=no makes it silent, KIND=webm as on a PC without H.264, and
// AAC=a file of raw AAC (48 kHz, mono) in place of an encoder for it, which only Windows and macOS have.
const { app, BrowserWindow, protocol, net, ipcMain, nativeImage } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { Film, planOf } = require('../src/main/tutorial/film');
const { Camera } = require('../src/main/tutorial/camera');
const { stepsOf, titled } = require('../src/main/tutorial/steps');
const { page } = require('../src/main/tutorial/page');

const ROOT = path.join(__dirname, '..'), OUT = process.argv.at(-1), W = 1920, H = 1080;
app.setPath('userData', path.join(OUT, 'profile'));
protocol.registerSchemesAsPrivileged([{ scheme: 'bob', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

/** A program that looks like one: the state says what is open. */
const program = `<!doctype html><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}body{width:${W}px;height:${H}px;font:15px 'Segoe UI',Arial,sans-serif;color:#22252b;background:linear-gradient(140deg,#9db8d8,#d7c3d9 60%,#e9cdb9);overflow:hidden}
#w{position:absolute;left:180px;top:70px;width:1560px;height:900px;background:#eef0f4;border-radius:10px;box-shadow:0 30px 80px rgba(20,30,60,.35);overflow:hidden}
.t{height:44px;display:flex;align-items:center;justify-content:center;background:#fff;font-size:14px;color:#555}.r{height:46px;background:#fff;border-bottom:1px solid #dde0e7;display:flex;gap:6px;padding:0 16px;align-items:center}
.r span{padding:7px 16px;border-radius:6px}.sheet{width:820px;height:900px;margin:34px auto;background:#fff;box-shadow:0 2px 10px rgba(0,0,0,.1);padding:80px 90px;line-height:1.7}
.sheet h1{font-size:32px;margin-bottom:20px}.sheet p{margin-bottom:14px;color:#444}#m{position:absolute;left:16px;top:92px;width:280px;background:#fff;border-radius:8px;box-shadow:0 14px 40px rgba(0,0,0,.25);padding:8px}
#m div{padding:12px 16px;border-radius:6px}#d{position:absolute;left:470px;top:250px;width:620px;background:#fff;border-radius:12px;box-shadow:0 30px 90px rgba(0,0,0,.35);padding:28px}
#d h2{font-size:20px;margin-bottom:18px}#d label{display:block;color:#666;margin-bottom:6px}#d i{display:block;font-style:normal;height:42px;border:1px solid #b9bfcc;border-radius:6px;padding:10px 12px;margin-bottom:22px}
#d b{display:inline-block;background:#2457c5;color:#fff;padding:11px 26px;border-radius:6px;font-weight:600}.bar{position:absolute;bottom:0;width:100%;height:50px;background:rgba(245,246,250,.9)}</style>
<div id="w"><div class="t">Quarterly report</div><div class="r"><span id="file">File</span><span>Home</span><span>Insert</span><span>Layout</span><span>Review</span></div>
<div class="sheet"><h1>Quarterly report</h1>${'<p>Sales grew in every region this quarter. The new shop opened in March and paid for itself by June. Costs stayed where they were, and the team is now nine people.</p>'.repeat(5)}</div>
<div id="m" hidden><div>New</div><div>Open</div><div>Save as</div><div id="export">Export as PDF</div><div>Print</div></div>
<div id="d" hidden><h2>Export as PDF</h2><label>File name</label><i id="name"></i><label>Password</label><i id="secret"></i><b id="save">Save</b></div></div><div class="bar"></div>`;

const ready = (async () => {
  await app.whenReady();
  const mounts = { assets: path.join(ROOT, 'assets') };
  protocol.handle('bob', (req) => {
    const parts = decodeURIComponent(new URL(req.url).pathname).split('/').filter(Boolean), mount = mounts[parts[0]];
    return net.fetch(pathToFileURL(mount ? path.join(mount, ...parts.slice(1)) : path.join(ROOT, 'src', 'renderer', ...parts)).toString());
  });
})();
app.on('window-all-closed', () => {});

async function main() {
  await ready;
  const win = new BrowserWindow({ show: false, width: W, height: H, useContentSize: true, webPreferences: { offscreen: true, deviceScaleFactor: 1 } });
  win.webContents.on('paint', (_e, _r, image) => (win.newest = image));
  win.setContentSize(W, H);
  await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(program)}`);
  const run = (js) => win.webContents.executeJavaScript(js);
  const bounds = { x: 0, y: 0, width: W, height: H };
  const shoot = async () => {
    await run('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');
    for (let i = 0; i < 2; i++) { // the first one may still be of before
      await new Promise((r) => setTimeout(r, 120));
      win.newest = null;
      win.webContents.invalidate();
      while (!win.newest) await new Promise((r) => setTimeout(r, 20));
    }
    return { png: win.newest.toPNG(), bounds, windows: [], origin: { x: 0, y: 0 }, open: await run('!d.hidden') };
  };
  const box = (id) => run(`(({ x, y, width: w, height: h }) => ({ x, y, w, h }))(document.getElementById('${id}').getBoundingClientRect())`);
  const middle = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
  const acts = [{ k: 'screen', id: 1, title: 'Quarterly report - Writer', exe: 'writer.exe' }];
  const click = async (id, name, type, then) => {
    const b = await box(id), pic = await shoot();
    acts.push({ k: 'click', how: 'left', name, type, mods: [], where: '', box: b, point: middle(b), pic });
    await run(then);
  };
  acts.push({ k: 'hint', text: 'I do this at the end of every quarter, so everybody gets the same file' });
  await click('file', 'File', 50011, "m.hidden = false; file.style.background = '#e3e8f3'");
  await click('export', 'Export as PDF', 50011, 'm.hidden = true; d.hidden = false');
  await click('name', 'File name', 50004, "document.getElementById('name').textContent = 'Report for the spring'");
  acts.push({ k: 'text', field: { name: 'File name', type: 50004 }, text: 'Report for the spring', whole: true, box: await box('name'), pic: await shoot() });
  await click('secret', 'Password', 50004, "secret.textContent = 'hunter2 in the open'");
  acts.push({ k: 'text', field: { name: 'Password', type: 50004 }, text: '', secret: true, box: await box('secret'), pic: await shoot() });
  const hidden = await box('secret');
  acts.push({ k: 'key', combo: ['ctrl', 's'], pic: await shoot() });
  await click('save', 'Save', 50000, 'd.hidden = true');
  const steps = stepsOf(acts), last = await shoot();
  steps.push({ title: 'That’s it', say: 'And this is how it looks at the end.', end: true, pic: last, spot: null, box: null });

  const camera = new Camera({ nativeImage, input: { listWindows: () => [] }, uia: {}, eyes: {} }), pictures = [];
  for (const s of steps) pictures.push((await camera.develop(s.pic, s.pic.open ? [hidden] : []))?.jpeg || null);
  const t = { title: titled('how to export a report as a PDF'), intro: 'So that everybody can open it, on any computer.', steps: steps.map(({ pic, ...s }) => s) };
  fs.writeFileSync(path.join(OUT, 'page.html'), page(t, pictures.map((p) => (p ? `data:image/jpeg;base64,${p.toString('base64')}` : ''))));
  pictures.forEach((p, i) => p && fs.writeFileSync(path.join(OUT, `step-${i + 1}.jpg`), p));
  fs.writeFileSync(path.join(OUT, 'steps.json'), JSON.stringify(t, null, 1));

  // Something to hear: a soft tone for each line, as long as the line would take.
  const tone = (text) => {
    const pcm = Buffer.alloc(Math.round(text.length / 15 * 24000) * 2);
    for (let i = 0; i < pcm.length / 2; i++) pcm.writeInt16LE(Math.round(5000 * Math.sin(i * 0.0576) * Math.abs(Math.sin(i / 3000))), i * 2);
    return pcm;
  };
  const sounds = process.env.SOUND === 'no' ? [null, ...steps.map(() => null)] : [tone(t.title), ...t.steps.map((s) => tone(s.say))];
  const film = new Film({
    accent: () => '#FFB020', send: (w, channel, data) => w.webContents.send(channel, data),
    listen: (get, channel, fn) => ipcMain.on(channel, (e, data) => e.sender === get()?.webContents && fn(data)),
    makeWindow: (name, options) => {
      const w = new BrowserWindow({ show: false, ...options, webPreferences: { preload: path.join(ROOT, 'src', 'preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false } });
      w.webContents.on('console-message', (e) => console.log('page:', e.message));
      w.loadURL(`bob://app/${name}.html`);
      return w;
    },
  });
  const began = Date.now(), plan = planOf(t, sounds);
  if (process.env.KIND === 'webm') pretend(film, '{ const was = VideoEncoder.isConfigSupported; VideoEncoder.isConfigSupported = (c) => (c.codec.startsWith("avc") ? Promise.resolve({ supported: false }) : was.call(VideoEncoder, c)); }');
  if (process.env.AAC) pretend(film, `(${aac})(${JSON.stringify(frames(fs.readFileSync(process.env.AAC)))})`);
  if (process.env.KIND === 'none') {
    pretend(film, 'delete window.VideoEncoder; delete window.AudioEncoder;');
    const said = await film.make({ plan, pictures, folder: OUT, name: t.title, signal: new AbortController().signal, onProgress() {} }).then(() => 'made', (e) => e.message);
    return console.log(`SAID ${JSON.stringify(said)}`);
  }
  const parts = [], file = await film.make({ plan, pictures, folder: OUT, name: t.title, signal: new AbortController().signal, onProgress: (p) => parts.push(p) });
  console.log(`DONE ${JSON.stringify({ file, long: plan.long, took: Date.now() - began, told: parts.length })}`);
  // A second one is stopped on the way, and leaves nothing behind.
  const stop = new AbortController();
  const said = await film.make({ plan, pictures, folder: OUT, name: 'Stopped', signal: stop.signal, onProgress: () => stop.abort() }).then(() => 'made', (e) => e.name);
  console.log(`STOPPED ${JSON.stringify({ said, left: fs.readdirSync(OUT).filter((f) => /^~|Stopped/.test(f)) })}`);
}
/** Another PC than this one: runs a script in the page before it begins. */
function pretend(film, script) {
  const make = film.makeWindow;
  film.makeWindow = (...a) => {
    const w = make(...a), { webContents } = w;
    webContents.on('dom-ready', () => webContents.executeJavaScript(script));
    return w;
  };
}
/** The frames of an ADTS file, without their heads. */
function frames(b) {
  const out = [];
  for (let at = 0; at + 7 < b.length;) {
    const size = ((b[at + 3] & 3) << 11) | (b[at + 4] << 3) | (b[at + 5] >> 5);
    out.push(b.subarray(at + (b[at + 1] & 1 ? 7 : 9), at + size).toString('base64'));
    at += size;
  }
  return out;
}
function aac(all) {
  const Was = window.AudioEncoder;
  window.AudioEncoder = class {
    static isConfigSupported = async (c) => (c.codec === 'mp4a.40.2' ? { supported: true } : Was.isConfigSupported(c));
    constructor(on) { this.on = on; this.n = 0; }
    configure() {}
    encode(d) { this.n += d.numberOfFrames; }
    async flush() {
      for (let i = 0; i < Math.min(all.length, Math.ceil(this.n / 1024)); i++) {
        const data = Uint8Array.from(atob(all[i]), (c) => c.charCodeAt(0));
        this.on.output({ byteLength: data.length, type: 'key', timestamp: Math.round(i * 1024 / 0.048), duration: 21333, copyTo: (to) => to.set(data) }, i ? {} : { decoderConfig: { description: new Uint8Array([0x11, 0x88]) } });
      }
    }
    close() {}
  };
}

main().then(() => app.exit(0), (e) => (console.log('FAILED', e.stack), app.exit(1)));
