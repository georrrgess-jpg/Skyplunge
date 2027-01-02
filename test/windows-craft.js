'use strict';
// Every tool that makes things (src/main/craft/tools) makes one real thing on a real Windows, from the spoken wish to the files
// in Documents and the card in the Workshop. Only the model is played, see ./craft-wishes.js. The folders have names as people
// have them: spaces, umlauts and OneDrive's own Documents.
//
// It can be loaded into the packed Bob, too: electron.exe dist/win-unpacked/resources/app.asar. So everything of his is taken
// from where he runs, and nothing from beside this file.
//   CRAFT_MAY_STOP=1   a PC that is merely slow is no fault: at the end of the time what is left is left out. A tool that hangs is red before
//   CRAFT_ONLY=latex,cards   only these     CRAFT_HAS=Blender,GIMP   these programs are here, so to be told that they are missing is a fault
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const { wishes } = require('./craft-wishes');

const OUT = path.join(__dirname, '..', 'test-output'), LONGEST = Number(process.env.CRAFT_LONGEST) || 4 * 60e3, KEEP = 6 << 20;
const only = (process.env.CRAFT_ONLY || '').split(',').filter(Boolean), has = (process.env.CRAFT_HAS || '').split(',').filter(Boolean);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
  return !!ok;
};
const until = async (what, ms) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) { const got = await what(); if (got) return got; } return null; };
const under = (dir) => { let l = []; try { l = fs.readdirSync(dir, { withFileTypes: true }); } catch {} return l.flatMap((f) => (f.isDirectory() ? under(path.join(dir, f.name)) : [path.join(dir, f.name)])); };

/** Programs that a tool may have started and forgotten. @returns [[pid, name]] */
const PROGRAMS = /^(?:blender|gimp[\w.-]*|script-fu[\w.-]*|python[\w.]*|py|ffmpeg|ffprobe|audacity|pdflatex|xelatex|lualatex|latexmk|tectonic|bibtex|biber|miktex[\w-]*|initexmf|perl|pdftoppm|rscript|octave[\w-]*|winget)(?:\.exe)?$/i;
const running = () => new Promise((resolve) => (process.platform === 'win32'
  ? execFile('tasklist.exe', ['/FO', 'CSV', '/NH'], { windowsHide: true, maxBuffer: 4e6 }, (_e, out = '') => resolve([...out.matchAll(/^"([^"]+)","(\d+)"/gm)].map((m) => [m[2], m[1]]).filter(([, n]) => PROGRAMS.test(n))))
  : execFile('ps', ['-eo', 'pid=,comm='], (_e, out = '') => resolve([...out.matchAll(/^\s*(\d+) (.+)$/gm)].map((m) => [m[1], m[2]]).filter(([, n]) => PROGRAMS.test(n))))));

/** What a program would see first in a file of that kind. @returns what is wrong, '' for nothing */
function wrong(file) {
  const b = fs.readFileSync(file), ext = path.extname(file).toLowerCase(), head = b.toString('latin1', 0, 16);
  if (!b.length) return 'empty';
  const zip = () => (head.startsWith('PK\x03\x04') && b.subarray(-65557).includes(Buffer.from('PK\x05\x06')) ? '' : 'no whole zip');
  if (ext === '.pdf') return head.startsWith('%PDF-') && b.subarray(-2048).includes('%%EOF') ? '' : 'no whole PDF';
  if (['.pptx', '.apkg', '.zip', '.3mf', '.docx', '.xlsx'].includes(ext)) return zip();
  if (ext === '.wav') return head.startsWith('RIFF') && head.slice(8, 12) === 'WAVE' && b.length > 40000 ? '' : 'no sound';
  if (ext === '.mid') return head.startsWith('MThd') ? '' : 'no MIDI';
  if (ext === '.mp4') return head.slice(4, 8) === 'ftyp' ? '' : 'no MP4';
  if (ext === '.webm') return b.readUInt32BE(0) === 0x1a45dfa3 ? '' : 'no WebM';
  if (ext === '.stl') return b.length === 84 + b.readUInt32LE(80) * 50 || head.startsWith('solid') ? '' : 'no STL';
  if (ext === '.gif') return /^GIF8[79]a/.test(head) && b.at(-1) === 0x3b && b.length > 2000 ? '' : 'no whole GIF';
  if (ext === '.psd') return head.startsWith('8BPS') ? '' : 'no PSD';
  if (ext === '.glb') return head.startsWith('glTF') ? '' : 'no GLB';
  if (['.ipynb', '.json'].includes(ext)) try { JSON.parse(b.toString('utf8')); } catch (e) { return e.message; }
  return '';
}
/** Whether something is to be seen in a picture, and not one colour from edge to edge. */
function seen(file, nativeImage) {
  const img = nativeImage.createFromPath(file), { width, height } = img.getSize();
  if (img.isEmpty()) return { bad: 'cannot be opened' };
  const p = img.resize({ width: 48, height: 48 }).toBitmap(), light = [];
  for (let i = 0; i < p.length; i += 4) light.push(p[i] + p[i + 1] + p[i + 2]);
  const range = Math.max(...light) - Math.min(...light);
  return { size: `${width}x${height}`, bad: range < 60 ? `blank, ${range}` : '' };
}

/** A film that is a page, as a browser would show it. Windows on a server has its animations off: then it waits for Play. @returns { bad, info } */
async function plays(file, BrowserWindow) {
  const win = new BrowserWindow({ show: false, width: 960, height: 540, webPreferences: { sandbox: true, offscreen: true, backgroundThrottling: false, partition: 'craft-look' } });
  const ask = (code) => win.webContents.executeJavaScript(code, true), now = () => ask("document.getElementById('now').textContent"), faults = [];
  win.webContents.on('console-message', (e) => e.level === 'error' && faults.push(e.message));
  try {
    await win.loadFile(file);
    await sleep(700);
    const from = await now(), line = () => ask("Number(document.getElementById('line').value)"), was = await line(), calm = await ask("document.getElementById('go').getAttribute('aria-label') === 'Play' && (document.getElementById('go').click(), true)");
    const on = await until(async () => (await line()) > was + 0.4, 8000), to = await now(), img = await win.webContents.capturePage(), p = img.resize({ width: 48, height: 27 }).toBitmap(), light = [];
    for (let i = 0; i < p.length; i += 4) light.push(p[i] + p[i + 1] + p[i + 2]);
    const range = light.length ? Math.max(...light) - Math.min(...light) : 0;
    return { bad: [!on && 'it stands still', range < 60 && `blank, ${range}`, ...faults.slice(0, 2)].filter(Boolean).join(', '), info: `${from} to ${to}${calm ? ', after Play' : ''}` };
  } catch (e) { return { bad: e.message, info: '' }; } finally { win.destroy(); }
}

module.exports = async ({ app, socket, agent, talk, wake, parts, settings, home, files: theirs }) => {
  const { nativeImage, BrowserWindow } = require('electron'), at = app.getAppPath();
  fs.mkdirSync(OUT, { recursive: true });
  // OneDrive moves Documents into a folder of its own, and names it in the language of Windows.
  const base = fs.mkdtempSync(path.join(process.env.CRAFT_BASE || app.getPath('temp'), 'Zoë Müller ')), documents = path.join(base, 'OneDrive - Bäckerei & Söhne', 'Dokumente');
  fs.mkdirSync(documents, { recursive: true });
  app.setPath('documents', documents);
  const watchdog = setTimeout(() => {
    if (process.env.CRAFT_MAY_STOP && results.every(Boolean)) return console.log(`::warning::Left out: this PC is too slow, ${results.length} checks were done and all passed`), app.exit(0);
    console.log('FAIL  timed out');
    app.exit(1);
  }, Number(process.env.CRAFT_MS) || 450e3);
  console.log(`note  he runs from ${at}, Electron ${process.versions.electron}, ${os.release()}, Documents are ${documents}`);

  const all = wishes({ dir: path.join(documents, 'Meine Dateien'), load: (f) => require(path.join(at, f)) }).filter((w) => !only.length || only.includes(w.tool)), byName = new Map();
  for (const t of parts.craft.craft.tools.values()) byName.set(t.name, t.key);
  check('there is a wish for every tool', only.length || [...byName.values()].every((k) => all.some((w) => w.tool === k)), [...byName.values()].filter((k) => !all.some((w) => w.tool === k)).join());

  // --- the model ---
  const asked = new Map(), other = [];
  let now = null;
  socket.ready = async () => {};
  socket.prewarm = null;
  socket.create = async (body, { onDelta, aside } = {}) => {
    const text = JSON.stringify(body.input), name = /You are Bob's expert for ([^]*?)\. You make/.exec(JSON.parse(text)[0]?.content?.[0]?.text || '')?.[1], tool = byName.get(name), w = all.find((x) => x.tool === tool);
    await sleep(120);
    if (!aside && !tool) { // the one who works on the screen hands it to the tool, where a wish does not go there by itself
      const go = now && !asked.has(`${now.tool} by the model`) ? `craft ${now.tool}: ${now.say}\n` : 'done It is on its way.\n';
      if (now) asked.set(`${now.tool} by the model`, 1);
      onDelta?.('tool', go);
      return { id: `r${Math.random()}`, usage: { input_tokens: 1000, output_tokens: 20 }, output: [{ type: 'custom_tool_call', call_id: 'c1' }] };
    }
    let reply = 'done It is ready.';
    if (w) {
      const n = asked.get(tool) || 0;
      asked.set(tool, n + 1);
      const last = body.input.at(-1)?.content?.map((c) => c.text || '').join('\n') || '';
      if (/^That did not work/.test(last)) console.log(`note  ${tool} is told: ${last.slice(0, 900).replace(/\n/g, ' / ')}`);
      reply = w.replies[n] || (/^That did not work/.test(last) ? 'cannot It did not work.' : 'score: 9\ndone It is ready.');
    } else other.push(text.slice(0, 200));
    onDelta?.('text', reply);
    return { id: `r${Math.random()}`, usage: { input_tokens: 1000, output_tokens: 20 }, output: [{ type: 'message', content: [{ type: 'output_text', text: reply }] }] };
  };
  const captions = [], questions = [], steps = []; // what the job in hand said it was at, and when
  talk.on('jobs', ({ items = [] } = {}) => { const at = items.find((j) => j.kind === 'craft')?.detail?.replace(/,? \d+ percent/, ''); if (at && at !== steps.at(-1)?.[0]) steps.push([at, Date.now()]); });
  talk.on('caption', (c) => c.text && c.kind !== 'stream' && captions.push(c.text));
  // Yes to the programs that are here, and no to putting others onto the PC.
  talk.on('approval', (a) => a && (questions.push(a.question), setTimeout(() => agent.answer(!/\b(?:install|download|get it)\b/i.test(a.question)), 100)));

  try {
    settings.set({ onboarded: true, check: 'off', learning: false, voice: 'off', critic: 'off', ...(process.env.CRAFT_PYTHON && { craftPlaces: { ...settings.get('craftPlaces'), python: process.env.CRAFT_PYTHON } }) });
    await parts.craft.craft.look();
    console.log(`note  here: ${parts.craft.tools().map((t) => t.key).join(', ')}`);
    await wake({ quiet: true });
    home.open('crew');
    const own = await running();
    for (const w of all) {
      const before = new Set(under(base)), from = Date.now(), had = captions.length, past = new Set(parts.crew.past), was = new Set(parts.craft.list().map((p) => p.id)), log = questions.length;
      now = w;
      steps.length = 0;
      await talk.submit(w.say);
      const gone = w.needs && !parts.craft.tools().some((t) => t.key === w.tool);
      if (gone) {
        const said = await until(() => captions.slice(had).find((c) => c.includes(w.needs)), 8000);
        check(`${w.tool}: he says that ${w.needs} is missing, and where to get it`, said && /isn[’']t on this PC/.test(said) && !has.includes(w.needs), said || captions.slice(had).join(' | '));
        continue;
      }
      const over = await until(() => parts.crew.past.find((p) => !past.has(p) && p.kind === 'craft'), LONGEST), took = Date.now() - from, it = parts.craft.list().find((p) => !was.has(p.id));
      if (questions.length > log) console.log(`note  ${w.tool} asked: ${questions.slice(log).join(' | ')}`);
      if (took > 8000) console.log(`note  ${w.tool} took its time with: ${steps.map(([at, t], i) => `${at} ${((steps[i + 1]?.[1] || from + took) - t) / 1000} s`).join(', ')}`);
      if (!check(`${w.tool}: it is made`, over?.state === 'done' && it, `${took} ms; ${over ? `${over.state}: ${over.line}` : captions.slice(had).join(' | ')}`)) continue;
      const files = it.files.map((f) => f.path), ends = files.map((f) => path.extname(f).toLowerCase());
      check(`${w.tool}: the files are there`, w.files.every((e) => (e instanceof RegExp ? files.some((f) => e.test(f)) : ends.includes(e))), files.map((f) => `${path.relative(it.folder, f)} ${fs.existsSync(f) ? fs.statSync(f).size : 'GONE'}`).join(', '));
      const faults = files.map((f) => [path.basename(f), wrong(f)]).filter(([, x]) => x);
      check(`${w.tool}: and sound`, !faults.length, faults.map((x) => x.join(': ')).join(', '));
      const pictures = [...new Set([it.picture, ...files.filter((f) => /\.(?:png|jpe?g)$/i.test(f))].filter(Boolean))];
      for (const [i, f] of pictures.slice(0, 6).entries()) {
        const s = seen(f, nativeImage);
        if (s.bad || !i) check(`${w.tool}: something is to be seen in ${path.basename(f)}`, !s.bad, s.bad || s.size);
        fs.copyFileSync(f, path.join(OUT, `craft-${w.tool}-${i}${path.extname(f)}`));
      }
      if (!pictures.length) console.log(`note  ${w.tool} has no picture`);
      for (const f of files) if (/\.(?:pdf|pptx|ipynb|apkg|3mf|mp4|webm|zip|html|docx|gif)$/i.test(f) && fs.statSync(f).size < KEEP) fs.copyFileSync(f, path.join(OUT, `craft-${w.tool}${path.extname(f)}`));
      const outside = under(base).filter((f) => !before.has(f) && !f.startsWith(it.folder + path.sep));
      check(`${w.tool}: nothing lies outside its folder`, it.folder.startsWith(path.join(documents, 'Bob') + path.sep) && !outside.length, outside.slice(0, 5).join(', '));
      // What “open it” gives to Windows, without the program that Windows would start for it.
      const go = theirs.open, given = [];
      theirs.open = async (f) => { given.push(f); return ''; };
      const word = await Promise.resolve(parts.craft.open(it.id)).catch((e) => e.message).finally(() => { theirs.open = go; });
      check(`${w.tool}: it can be opened`, given.length ? files.includes(given[0]) && fs.existsSync(given[0]) : /only show you/.test(word || ''), given.map((f) => path.basename(f)).join() || word);
      if (w.holds) {
        const { words } = require(path.join(at, 'src/main/craft/study/given.js')), flat = (t) => String(t || '').normalize('NFC').replace(/\s+/g, ' ');
        for (const f of files.filter((x) => /\.(?:pdf|docx)$/i.test(x))) {
          const text = flat((await words(f, 40000).catch((e) => ({ text: `cannot be read: ${e.message}` })))?.text), less = w.holds.filter((x) => !text.includes(x));
          check(`${w.tool}: what was asked for can be read in the ${path.extname(f).slice(1)}`, !less.length, less.length ? `without ${less.join(', ')}: ${text.slice(0, 400)}` : w.holds.join(', '));
        }
      }
      const film = w.plays && files.find((f) => /\.html$/i.test(f));
      if (film) { const r = await plays(film, BrowserWindow); check(`${w.tool}: the page plays it`, !r.bad, [r.bad, r.info].filter(Boolean).join(', ')); }
      check(`${w.tool}: the Workshop has its card`, over.tool === w.tool && over.show, JSON.stringify(over.show)?.slice(0, 160));
      // What could not be made for want of a program is said, and not only left out.
      if (w.lacks && !ends.includes(w.lacks[0])) check(`${w.tool}: he says what ${w.lacks[1]} is missing for`, String(over.result).includes(w.lacks[1]));
      if (w.better) console.log(`note  ${w.tool}: ${w.better} ${ends.includes(w.better) ? 'is there, too' : 'is not there'}`);
      console.log(`note  ${w.tool} says: ${String(over.result).replace(/\n+/g, ' / ').slice(0, 500)}`);
    }
    const left = await until(async () => { const l = (await running()).filter(([pid]) => !own.some(([o]) => o === pid)); return l.length ? null : [true]; }, 15000);
    check('no program is left over', left, (await running()).filter(([pid]) => !own.some(([o]) => o === pid)).map((x) => x.join(' ')).join(', '));
    const work = path.join(app.getPath('temp'), 'bob-craft');
    check('nor any of his own copies', await until(() => !under(work).length, 8000), under(work).slice(0, 4).join(', '));
    if (other.length) console.log(`note  asked besides: ${other.slice(0, 4).join(' | ')}`);
    await sleep(1200);
    if (home.window()) fs.writeFileSync(path.join(OUT, 'craft-workshop.png'), (await home.window().webContents.capturePage()).toPNG());
    // Small ones go into the log as well when somebody asks for it, for whoever can read that and not the files of a run.
    if (process.env.CRAFT_LOOK) for (const f of fs.readdirSync(OUT).filter((x) => /^craft-.*(?:-0|workshop)\.png$/.test(x))) console.log(`look ${f} ${nativeImage.createFromPath(path.join(OUT, f)).resize({ width: 560, quality: 'better' }).toJPEG(62).toString('base64')}`);
  } catch (e) {
    check('no unexpected errors', false, e.stack);
  }
  clearTimeout(watchdog);
  fs.rmSync(base, { recursive: true, force: true, maxRetries: 3 });
  console.log(`${results.filter(Boolean).length}/${results.length} passed`);
  app.exit(results.every(Boolean) ? 0 : 1);
};
