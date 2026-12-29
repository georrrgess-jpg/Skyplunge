'use strict';
// "Work on a PDF" in the real app: the hidden page draws the pages, a signature is drawn with a real mouse and kept encrypted by
// Windows, the question for each document is answered, a scan is read with the reader of Windows and blacked out, and the
// copy is saved beside the original. No model is asked. Off Windows the parts that need Windows are left out.
const fs = require('fs');
const path = require('path');
const { dialog, safeStorage } = require('electron');

const OUT = path.join(__dirname, '..', 'test-output'), isWin = process.platform === 'win32';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
  return !!ok;
};

module.exports = async ({ app, socket, agent, talk, parts, settings, home }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => (console.log('FAIL  timed out'), app.exit(1)), 150000), dir = path.join(app.getPath('documents'), `Bob PDFs ${process.pid}`), at = (n) => path.join(dir, n);
  let asked = 0;
  socket.ready = async () => {};
  socket.create = async (body, { onDelta }) => (asked++, onDelta('tool', 'done ok\n'), { id: 'r', usage: { input_tokens: 1, output_tokens: 1 }, output: [] });
  const until = async (what, ms = 15000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(60)) { const got = await what(); if (got) return got; }
    return null;
  };
  const web = () => home.window().webContents, page = (code) => web().executeJavaScript(`(() => { ${code} })()`, true).catch((e) => e.message);
  const picture = async (name) => fs.writeFileSync(path.join(OUT, name), (await web().capturePage()).toPNG());
  const press = (words, inside = '') => page(`const b = [...document.querySelectorAll('${inside} button')].find((x) => x.textContent.trim() === ${JSON.stringify(words)} && !x.disabled && x.offsetWidth); b?.click(); return !!b;`);
  const quiet = () => until(() => page(`return !!document.querySelector('.dk-body') && !document.querySelector('.dk-body[inert]');`), 40000);
  const said = () => page(`return document.querySelector('.dk-line')?.textContent || '';`);
  const drawn = () => until(() => page(`return [...document.querySelectorAll('.pd-leaf img')].some((i) => i.naturalWidth > 0);`), 30000);
  const { JOBS } = require('../src/main/pdf/jobs'), { PDFDocument } = require('pdf-lib/dist/pdf-lib.min.js');
  const words = async (file) => { const { second } = require('../src/main/pdf/second'), s = await second(new Uint8Array(fs.readFileSync(file))), out = []; for (let n = 1; n <= s.pages; n++) out.push(...(await s.items(n)).map((x) => x.str)); await s.close(); return out.join(' '); };
  if (!isWin) safeStorage.setUsePlainTextEncryption?.(true); // so that the way there can be tried on Linux too
  try {
    fs.mkdirSync(dir, { recursive: true });
    settings.set({ onboarded: true, check: 'off', learning: false, voice: 'off', approval: 'risky', look: 'dark' });
    const { darkroom } = parts.toolkit.inside, lease = Buffer.from(await require('../src/main/pdf/example').example());
    fs.writeFileSync(at('Lease.pdf'), lease);

    parts.pdf.workshop(at('Lease.pdf'), 'sign');
    check('the page opens', await until(() => home.window()?.isVisible()) && (await quiet()));
    const from = Date.now();
    check('and shows the pages of the file', await drawn(), `${Date.now() - from} ms`);
    await sleep(600);
    await picture('pdf-open.png');

    // --- sign
    if (safeStorage.isEncryptionAvailable()) {
      await quiet();
      check('the signature is asked for once', await until(() => press('Draw it', '.pd-side'), 8000));
      const box = await until(() => page(`const r = document.querySelector('.pd-canvas')?.getBoundingClientRect(); return r && r.width ? { x: r.x, y: r.y, w: r.width, h: r.height } : null;`), 8000);
      if (check('there is a place to draw it', box)) {
        const go = (type, x, y) => web().sendInputEvent({ type, x: Math.round(box.x + box.w * x), y: Math.round(box.y + box.h * y), button: 'left', clickCount: 1, ...(type === 'mouseMove' && { modifiers: ['leftButtonDown'] }) });
        for (const line of [[[0.2, 0.7], [0.26, 0.2], [0.33, 0.35], [0.26, 0.5], [0.36, 0.72]], [[0.4, 0.6], [0.44, 0.5], [0.47, 0.65], [0.52, 0.5], [0.62, 0.52], [0.82, 0.45]]]) {
          go('mouseDown', ...line[0]);
          for (const p of line.slice(1)) { await sleep(30); go('mouseMove', ...p); }
          go('mouseUp', ...line.at(-1));
          await sleep(60);
        }
        await sleep(200);
        await picture('pdf-signature.png');
        await press('Keep it');
        const kept = path.join(app.getPath('userData'), 'signature-private.json');
        check('it is kept, and only encrypted', (await until(() => fs.existsSync(kept))) && !/iVBOR|strokes/.test(fs.readFileSync(kept, 'latin1')));
        await quiet();
        const line = await until(() => page(`return document.querySelectorAll('.pd-move').length;`), 20000);
        check('it stands on the line that he found', line, line);
        await press('Sign', '.pd-side');
        check('he asks about this document', await until(() => agent.approval, 12000), JSON.stringify(agent.approval || '').slice(0, 200));
        agent.answer(true);
        await quiet();
        await drawn();
        await sleep(500);
        await picture('pdf-signed.png');
        dialog.showSaveDialog = async () => ({ canceled: false, filePath: at('Lease.pdf') });
        await press('Save a copy');
        const other = await until(() => fs.readdirSync(dir).find((f) => /^Lease.+\.pdf$/.test(f)), 20000);
        check('the copy lies beside the original, which stays as it was', other && fs.readFileSync(at('Lease.pdf')).equals(lease), other);
        if (other) check('and opens with its two pages', (await JOBS.about({ bytes: new Uint8Array(fs.readFileSync(at(other))), name: other })).pages.length === 2);
        check('the signature goes when they say so', (parts.pdf.drop(), !fs.existsSync(kept)));
      }
    } else console.log('      no encrypted storage here, so nothing is signed');

    // --- a scan, which only the reader of Windows can read
    if (isWin) {
      await darkroom.pdfopen({ key: 'scan', bytes: new Uint8Array(lease) });
      const pic = await darkroom.pdfpage({ key: 'scan', page: 1, dpi: 200, to: 'jpg', quality: 0.9 }), doc = await PDFDocument.create(), sheet = doc.addPage([612, 792]);
      sheet.drawImage(await doc.embedJpg(pic.bytes), { x: 0, y: 0, width: 612, height: 792 });
      fs.writeFileSync(at('Scan.pdf'), await doc.save());
      const { bench } = parts.toolkit.inside, bytes = new Uint8Array(fs.readFileSync(at('Scan.pdf'))), t = Date.now();
      const read = await bench('pdf', { job: 'searchable', name: 'Scan.pdf', bytes }, { report() {} }).catch((e) => e);
      if (check('the words of a scan are read and put behind it', read.words > 40, `${read.words ?? read.message}, ${Date.now() - t} ms`)) {
        fs.writeFileSync(at('Scan searchable.pdf'), read.bytes);
        check('and can be found in it', /Agreement/.test(await words(at('Scan searchable.pdf'))));
      }
      const got = await bench('pdf', { job: 'find', name: 'Scan.pdf', bytes, said: 'all account numbers and email addresses', known: {} }, { report() {} }).catch((e) => e);
      if (check('what shall go is found on a scan', got.places?.length >= 2, got.places?.map((p) => p.text).join(' | ') || got.message)) {
        const out = await bench('pdf', { job: 'erase', name: 'Scan.pdf', bytes, places: got.places, drawn: [], told: got.places.flatMap((p) => p.texts) }, { report() {} });
        const again = await bench('pdf', { job: 'find', name: 'Scan.pdf', bytes: new Uint8Array(out.bytes), said: 'all account numbers and email addresses', known: {} }, { report() {} });
        check('and the reader of Windows finds none of it in the copy', again.places.length === 0, again.places.map((p) => p.text).join(' | '));
        await darkroom.pdfopen({ key: 'gone', bytes: new Uint8Array(out.bytes) });
        fs.writeFileSync(path.join(OUT, 'pdf-scan-black.jpg'), (await darkroom.pdfpage({ key: 'gone', page: 1, dpi: 90, to: 'jpg' })).bytes);
      }
    }

    // --- blacked out by voice
    talk.submit('redact all account numbers in Lease.pdf');
    await sleep(1500);
    parts.pdf.workshop(at('Lease.pdf'), 'black out all account numbers');
    check('every place is shown first', await until(() => page(`return document.querySelectorAll('.pd-spot[data-on]').length;`), 30000));
    await sleep(400); // the spoken order opens the page as well, and he may still be looking
    await quiet();
    await page(`[...document.querySelectorAll('.pd-side button')].find((b) => /^Black out/.test(b.textContent))?.click();`);
    check('and is gone afterwards', await until(async () => /gone/.test(await said()), 30000), await said());
    await sleep(700);
    await picture('pdf-black.png');
    check('no model was asked', asked === 0, asked);
  } catch (e) {
    check('no error', false, e.stack);
  } finally {
    clearTimeout(watchdog);
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) { console.log(`      ${e.message}`); } // else the app would never end
    const bad = results.filter((x) => !x).length;
    console.log(`${results.length - bad} of ${results.length} passed`);
    app.exit(bad ? 1 : 0);
  }
};
