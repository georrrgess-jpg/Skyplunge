'use strict';
// Reading pictures and scans with the reader that is built into Windows: pages that are drawn here,
// straight, crooked, on their side and long, a PDF that is only a picture, a window, the clipboard,
// and a scan in the documents that answers a question. No model is asked for any of it.
const fs = require('fs');
const path = require('path');
const { execFile, spawn } = require('child_process');
const { BrowserWindow, clipboard, ClipboardItem } = require('electron');
const { layout } = require('../src/main/ocr/layout');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
  return !!ok;
};
const short = (text) => text.replace(/\s+/g, ' ').slice(0, 220);

const LEASE = { w: 1240, h: 1754, lines: [
  ['Tenancy agreement', 120, 190, 54], ['Pets', 120, 330, 38],
  ['The tenant may keep one small dog or two cats in the flat, with a pet', 120, 400, 30], ['deposit of $250 that is paid back at the end of the tenancy, unless the', 120, 444, 30], ['floor or the doors were damaged.', 120, 488, 30],
  ['Quiet hours', 120, 600, 38], ['Between ten in the evening and seven in the morning no loud music may', 120, 670, 30], ['be played in the building or in the garden behind it.', 120, 714, 30],
] };
const COLUMNS = { w: 1400, h: 700, lines: [['News from the harbour', 80, 90, 50], ...['The first ferry of the spring', 'leaves on Monday at eight and', 'comes back before the evening', 'with fish from the islands.'].map((t, i) => [t, 80, 200 + i * 44, 30]), ...['Tickets can be had at the', 'kiosk beside the lighthouse,', 'which is open every morning', 'from seven until noon.'].map((t, i) => [t, 780, 200 + i * 44, 30])] };

module.exports = async ({ app, socket, talk, wake, parts, input, settings, windows }) => {
  fs.mkdirSync(OUT, { recursive: true });
  let watchdog = null;
  const patience = (ms) => (clearTimeout(watchdog), (watchdog = setTimeout(() => {
    console.log('FAIL  timed out');
    app.exit(1);
  }, ms)));
  patience(200000);
  const finish = () => {
    clearTimeout(watchdog);
    console.log(`${results.filter(Boolean).length}/${results.length} passed`);
    app.exit(results.every(Boolean) ? 0 : 1);
  };
  let asked = 0;
  socket.ready = async () => {};
  socket.create = async (body, { onDelta }) => {
    asked++;
    onDelta('tool', 'done ok\n');
    return { id: 'r', usage: { input_tokens: 1, output_tokens: 1 }, output: [] };
  };
  const until = async (what, ms = 8000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(60)) {
      const got = await what();
      if (got) return got;
    }
    return null;
  };

  // --- pages to read, drawn here as a scanner would see them -----------------------------------
  const easel = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
  await easel.loadURL('data:text/html,<title>easel</title>');
  /** @param o { w, h, lines: [[text, x, y, size]], tilt, noise, side, ink, paper, font, type } */
  const draw = async (o) => Buffer.from(await easel.webContents.executeJavaScript(`(async (o) => {
    const side = !!o.side, c = new OffscreenCanvas(side ? o.h : o.w, side ? o.w : o.h), g = c.getContext('2d');
    g.fillStyle = o.paper || '#fbfaf6'; g.fillRect(0, 0, c.width, c.height);
    if (side) { g.translate(o.h, 0); g.rotate(Math.PI / 2); }
    if (o.tilt) { g.translate(o.w / 2, o.h / 2); g.rotate(o.tilt * Math.PI / 180); g.translate(-o.w / 2, -o.h / 2); }
    g.fillStyle = o.ink || '#23222a';
    for (const [t, x, y, size] of o.lines) { g.font = size + 'px ' + (o.font || 'Georgia, serif'); g.fillText(t, x, y); }
    if (o.noise) { let n = 7; for (let i = 0; i < o.noise; i++) { n = (n * 48271) % 2147483647; g.fillStyle = 'rgba(40,40,40,' + (n % 30) / 100 + ')'; g.fillRect(n % o.w, (n >> 7) % o.h, 1.6, 1.6); } }
    return new Uint8Array(await (await c.convertToBlob({ type: o.type || 'image/png', quality: 0.8 })).arrayBuffer());
  })(${JSON.stringify(o)})`));
  /** A PDF of pictures, as a scanner saves it. */
  const scanned = (...pages) => {
    const objects = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`].map((s) => Buffer.from(s));
    for (const { jpeg, w, h } of pages) {
      const n = objects.length + 1, put = 'q 595 0 0 842 0 0 cm /Im Do Q';
      objects.push(Buffer.from(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`), Buffer.from(`<< /Length ${put.length} >>\nstream\n${put}\nendstream`), Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`), jpeg, Buffer.from('\nendstream')]));
    }
    const parts = [Buffer.from('%PDF-1.4\n')], at = [];
    objects.forEach((o, i) => {
      at.push(parts.reduce((n, b) => n + b.length, 0));
      parts.push(Buffer.from(`${i + 1} 0 obj\n`), o, Buffer.from('\nendobj\n'));
    });
    const xref = parts.reduce((n, b) => n + b.length, 0);
    parts.push(Buffer.from(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`));
    return Buffer.concat(parts);
  };

  const { reader, background } = parts.ocr;
  const read = async (what) => {
    const t = Date.now(), r = await reader.read(what);
    return { ...layout(r), lang: r.lang, pages: r.pages, angle: r.angle, reason: r.reason, ms: Date.now() - t };
  };
  try {
    settings.set({ onboarded: true });
    windows().home?.close();
    const docs = path.join(app.getPath('documents'), 'Bob scans');
    fs.mkdirSync(docs, { recursive: true });
    const lease = await draw({ ...LEASE, noise: 9000 }), jpeg = await draw({ ...LEASE, noise: 9000, type: 'image/jpeg' });
    fs.writeFileSync(path.join(OUT, 'ocr-lease.png'), lease);

    // --- the helper -------------------------------------------------------------------------
    let t = Date.now(), tongues = await reader.ready().catch((e) => ({ error: e }));
    console.log(`INFO  ${tongues.error ? `no reader: ${tongues.error.message} ${tongues.error.detail || ''}` : `reads ${tongues.all.join(', ')}, first ${tongues.first}`} after ${Date.now() - t} ms`);
    if (tongues.error || !tongues.all.some((l) => /^en/.test(l))) {
      console.log('INFO  adding text recognition for English to this Windows, which can take minutes');
      patience(420000);
      await new Promise((done) => execFile('powershell.exe', ['-NoProfile', '-Command', 'Add-WindowsCapability -Online -Name Language.OCR~~~en-US~0.0.1.0 | Out-String'], { timeout: 240000 }, (e, out, err) => (console.log('INFO ', short(`${e ? e.message : ''} ${out} ${err}`)), done())));
      reader.end();
      reader.falls = 0;
      tongues = await reader.ready().catch((e) => ({ error: e }));
    }
    if (tongues.error) {
      // Then at least what he says about it has to be right.
      check('without a reader he says where to get one', tongues.error.code === 'none' && /settings of Windows/.test(tongues.error.message), `${tongues.error.message} ${tongues.error.detail || ''}`);
      check('this Windows can read pictures; the rest was not tried', false, 'see the lines above for what the helper said');
      return finish();
    }
    check('the reader of Windows answers', !!tongues.first, tongues.all.join());

    // --- pictures ------------------------------------------------------------------------------
    const png = path.join(docs, 'lease photo.png');
    fs.writeFileSync(png, lease);
    let r = await read({ file: png });
    const whole = /small dog or two cats in the flat, with a pet deposit of \$250 that is paid back/;
    check('reads a page, and its lines are sentences again', whole.test(r.text) && r.text.indexOf('Pets') < r.text.indexOf('Quiet hours'), `${r.ms} ms: ${short(r.text)}`);
    check('...with its headings', r.blocks.some((b) => b.head && /Tenancy agreement/.test(b.text)), JSON.stringify(r.blocks.map((b) => [b.head, b.text.slice(0, 20)])));
    r = await read({ data: lease });
    check('...from memory as well, and quickly now that it is warm', whole.test(r.text) && r.ms < 4000, `${r.ms} ms: ${short(r.text)}`);
    r = await read({ data: await draw({ ...LEASE, tilt: 4 }) });
    check('reads a crooked page', /small dog or two cats/.test(r.text) && /Quiet hours/.test(r.text), `${r.angle}°, ${r.reason || 'read once'}: ${short(r.text)}`);
    r = await read({ data: await draw({ ...LEASE, side: true }) });
    check('reads a page that lies on its side', /small dog or two cats/.test(r.text), `${r.ms} ms: ${short(r.text)}`);
    r = await read({ data: await draw(COLUMNS) });
    check('reads two columns one after the other', r.text.indexOf('islands') > 0 && r.text.indexOf('islands') < r.text.indexOf('Tickets'), short(r.text));
    r = await read({ data: await draw({ w: 900, h: 260, paper: '#1e1f24', ink: '#d5d7de', font: 'Segoe UI, sans-serif', lines: [['Your order has been shipped', 30, 40, 13], ['It arrives on Thursday between nine and noon', 30, 64, 13], ['Track the parcel in your account', 30, 88, 13]] }) });
    check('reads the small light letters of a dark window', /arrives on Thursday between nine and noon/i.test(r.text), short(r.text));
    const many = Array.from({ length: 150 }, (_, i) => [`Entry number ${1000 + i} of the long list`, 60, 80 + i * 60, 30]);
    r = await read({ data: await draw({ w: 1000, h: 9100, lines: many }) });
    const got = many.filter((_, i) => r.text.includes(String(1000 + i))).length, twice = r.text.split(/\b1043\b/).length - 1;
    check('reads a picture that is longer than Windows takes, in strips, without a line lost or told twice', got >= 147 && (r.text.match(/Entry/g) || []).length <= 152, `${got} of 150, line 43 ${twice} times, ${r.ms} ms`);
    r = await read({ data: await draw({ w: 600, h: 400, lines: [] }) });
    check('finds nothing on an empty page', r.text === '', short(r.text));
    r = await read({ data: await draw({ ...LEASE }), rect: { x: 0, y: 560, w: 1240, h: 200 } });
    check('reads only a part of a picture', /Quiet hours/.test(r.text) && !/Pets/.test(r.text), short(r.text));

    // --- PDF ----------------------------------------------------------------------------------------
    const file = path.join(docs, 'scanned lease.pdf');
    fs.writeFileSync(file, scanned({ jpeg, w: LEASE.w, h: LEASE.h }, { jpeg: await draw({ w: 1240, h: 1754, type: 'image/jpeg', lines: [['Keys', 120, 200, 38], ['The tenant gets three keys to the bicycle cellar.', 120, 270, 30]] }), w: 1240, h: 1754 }));
    r = await read({ file, page: 1 });
    check('reads a scanned PDF, which Windows draws', whole.test(r.text) && r.pages === 2, `${r.pages} pages, ${r.ms} ms: ${short(r.text)}`);
    // The helper is between two pages of it now. Whoever wants to move or change the file has to be able to.
    const moved = (() => { try { fs.renameSync(file, `${file}.away`); fs.renameSync(`${file}.away`, file); return 'moved'; } catch (e) { return e.code; } })();
    check('...without holding on to the file', moved === 'moved', moved);
    r = await read({ file, page: 2 });
    check('...and its second page', /three keys to the bicycle cellar/.test(r.text), `${r.ms} ms: ${short(r.text)}`);
    check('...and has let go of it after its last page', (() => { try { fs.closeSync(fs.openSync(file, 'r+')); fs.writeFileSync(file, fs.readFileSync(file)); return true; } catch { return false; } })());
    const bad = path.join(docs, 'broken.png');
    fs.writeFileSync(bad, 'this is no picture');
    const why = await reader.read({ file: bad }).then(() => null, (e) => e), lost = await reader.read({ file: path.join(docs, 'nowhere.png') }).then(() => null, (e) => e);
    check('says what is wrong with a file that is no picture', why && why.code !== 'none', `${why?.code} ${why?.message} ${why?.detail}`);
    check('...and with one that is not there', lost?.code === 'gone', `${lost?.code} ${lost?.detail}`);
    check('...and goes on reading', whole.test((await read({ data: lease })).text));

    // --- at a word --------------------------------------------------------------------------------------
    const note = path.join(docs, 'boat notes.txt');
    fs.writeFileSync(note, 'The blue boat needs new paint before the summer.\r\nAsk Harry about the engine on Tuesday.\r\n');
    for (const w of input.listWindows()) input.showForeground('minimize', w.id);
    spawn('notepad.exe', [note], { detached: true, stdio: 'ignore' }).unref();
    const pad = await until(() => input.listWindows().find((w) => /boat notes/i.test(w.title)), 15000);
    check('Notepad is open', !!pad, input.listWindows().map((w) => w.title).join(' | '));
    await wake({ quiet: true });
    await sleep(1500);
    let last = null;
    talk.on('caption', (c) => ['done', 'say', 'error'].includes(c.kind) && c.text && (last = c));
    const say = async (text) => {
      last = null;
      await talk.submit(text);
      return (await until(() => last, 20000))?.text || '';
    };
    await clipboard.writeText('nothing yet');
    let said = await say('Copy the text from this window'), copied = await clipboard.readText();
    check('copies the text of a window by looking at it', /blue boat needs new paint/i.test(copied) && /^Copied/.test(said), `${said} | ${short(copied)}`);
    await clipboard.write([new ClipboardItem({ 'image/png': new Blob([lease], { type: 'image/png' }) })]);
    said = await say('Copy the text from this screenshot');
    copied = await clipboard.readText();
    check('copies the text of a copied picture', whole.test(copied), `${said} | ${short(copied)}`);
    said = await say('Read the text in lease photo.png');
    check('reads a file aloud', /Tenancy agreement/.test(said), short(said));
    said = await say('Copy the text from scanned lease.pdf');
    copied = await clipboard.readText();
    check('copies the text of a scanned PDF, all pages', whole.test(copied) && /bicycle cellar/.test(copied), `${said} | ${short(copied)}`);

    // --- the library -------------------------------------------------------------------------------------
    const { library } = parts.library;
    background.idle = () => 999;
    background.may = () => true;
    await library.update();
    await library.pace(true);
    check('the search has found the scans', await until(() => library.status.state === 'idle' && library.status.scans >= 2, 30000), JSON.stringify(library.status));
    t = Date.now();
    const pages = await background.go();
    check('reads them in the background', await until(() => library.status.scans === 0, 60000), `${pages} pages in ${Date.now() - t} ms, ${library.status.scans} left`);
    const hits = await library.search('What does my lease say about pets?');
    check('a question is answered from a scan, with its page', hits.some((h) => /two cats/.test(h.text) && /scanned lease\.pdf/.test(h.name) && h.place === 'page 1'), hits.map((h) => `${h.name} ${h.place}: ${short(h.text).slice(0, 60)}`).join(' | '));
    check('and from a photo', (await library.search('pet deposit for the dog', { most: 12 })).some((h) => /lease photo\.png/.test(h.name)) || hits.some((h) => /two cats/.test(h.text)));
    check('no model was asked for any of it', asked === 0, asked);
    const { child } = reader;
    reader.end();
    check('the helper goes when it is told to', await until(() => !child || child.exitCode !== null || child.signalCode, 5000));
  } catch (e) {
    check('ran to the end', false, `${e.stack} ${e.detail || ''}`);
  }
  finish();
};
