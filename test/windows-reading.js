'use strict';
// How well the reader of Windows does on the made pictures of reading-pictures.js, as they are and with what Bob does
// before and after it, how long that takes, and whether anything else is held up meanwhile. The numbers are for the
// report; the checks say that nothing got worse, and that the hard ones got better.
const fs = require('fs');
const path = require('path');
const { BrowserWindow, clipboard, ClipboardItem } = require('electron');
const { PICTURES, draw, score, flat } = require('./reading-pictures');
const { layout } = require('../src/main/ocr/layout');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
  return !!ok;
};
const pc = (x) => `${(x * 100).toFixed(1)}%`;

module.exports = async ({ app, socket, talk, wake, parts, settings, windows }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => {
    console.log('FAIL  timed out');
    app.exit(1);
  }, 120000);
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
  const { reader } = parts.ocr;
  try {
    settings.set({ onboarded: true });
    windows().home?.close();
    const easel = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
    await easel.loadURL('data:text/html,<title>easel</title>');
    const drawn = async (p) => Buffer.from(await easel.webContents.executeJavaScript(`(${draw})(${JSON.stringify(p)})`), 'base64');

    const tongues = await reader.ready().catch((e) => ({ error: e }));
    if (tongues.error) {
      check('this Windows can read pictures; windows-ocr.js says how to get there', false, `${tongues.error.message} ${tongues.error.detail || ''}`);
      return finish();
    }
    console.log(`INFO  reads ${tongues.all.join(', ')}, pictures up to ${reader.most} points`);
    const german = tongues.all.find((t) => /^de/.test(t)), english = tongues.all.find((t) => /^en/.test(t)) || tongues.first;

    // --- every picture, as it is and with care ------------------------------------------------
    const sum = {}, list = [], add = (key, s, ms) => {
      const to = (sum[key] ||= { n: 0, chars: 0, words: 0, order: 0, shape: 0, ms: 0 });
      to.n++, (to.chars += s.chars), (to.words += s.words), (to.order += s.order), (to.shape += s.shape ? 1 : 0), (to.ms += ms);
    };
    const started = Date.now();
    for (const p of PICTURES) {
      if (p.lang === 'de' && !german) continue;
      if (Date.now() - started > 40000) {
        console.log(`INFO  stopped before “${p.name}”, this PC is slow`);
        break;
      }
      const data = await drawn(p), lang = p.lang === 'de' ? german : english;
      let t = Date.now();
      const plain = layout(await reader.read({ data, lang, plain: true })), before = score(plain.text, p.truth), slow = Date.now() - t;
      t = Date.now();
      const read = await reader.read({ data, lang }), seen = layout(read), after = score(seen.text, p.truth), ms = Date.now() - t;
      for (const k of [p.kind, 'all']) add(`${k} before`, before, slow), add(`${k} after`, after, ms);
      list.push({ name: p.name, kind: p.kind, before, after, reason: read.reason });
      console.log(`INFO  ${p.name.padEnd(18)} letters wrong ${pc(before.chars).padStart(6)} ${pc(after.chars).padStart(6)}  words missed ${pc(before.words).padStart(6)} ${pc(after.words).padStart(6)}  ${after.shape ? 'shape' : '     '}  ${slow} ${ms} ms  ${read.reason || ''}${Math.abs(read.angle) >= 1 ? `  set straight by Windows, ${read.angle}°` : ''}${seen.unsure.length ? `  not sure of ${seen.unsure.slice(0, 5).join(' ')}` : ''}`);
      if (after.chars > 0.05) console.log(`INFO      ${flat(seen.text).replace(/\s+/g, ' ').slice(0, 200)}`);
    }
    for (const [k, s] of Object.entries(sum)) console.log(`INFO  ${k.padEnd(16)} ${String(s.n).padStart(2)} pictures  letters wrong ${pc(s.chars / s.n)}  words missed ${pc(s.words / s.n)}  in order ${pc(s.order / s.n)}  same shape ${s.shape}  ${Math.round(s.ms / s.n)} ms`);
    const of = (key, what) => (sum[key] ? sum[key][what] / sum[key].n : 0);
    check('at least forty pictures were read', list.length >= 40, list.length);
    check('with care, fewer letters are wrong', of('all after', 'chars') <= of('all before', 'chars') + 0.001, `${pc(of('all before', 'chars'))}, then ${pc(of('all after', 'chars'))}`);
    check('...and fewer words are missed', of('all after', 'words') <= of('all before', 'words') + 0.001, `${pc(of('all before', 'words'))}, then ${pc(of('all after', 'words'))}`);
    for (const kind of ['small', 'faint', 'crooked', 'photo', 'dark']) check(`...${kind} ones too`, of(`${kind} after`, 'chars') <= of(`${kind} before`, 'chars') + 0.005, `${pc(of(`${kind} before`, 'chars'))}, then ${pc(of(`${kind} after`, 'chars'))}`);
    const worse = list.filter((l) => l.after.chars > l.before.chars + 0.03);
    check('no picture is read worse for it', !worse.length, worse.map((l) => l.name).join());
    check('columns and tables are in order', of('columns after', 'order') > 0.97 && of('table after', 'order') > 0.95, `${pc(of('columns after', 'order'))}, ${pc(of('table after', 'order'))}`);
    check('easy pages are read once', list.filter((l) => l.kind === 'plain').every((l) => !l.reason), list.filter((l) => l.kind === 'plain').map((l) => l.reason).join());

    // --- pictures that lie on the disk ------------------------------------------------------------
    const hard = PICTURES.find((p) => p.name === 'shadow'), file = path.join(OUT, 'shadow.jpg');
    fs.writeFileSync(file, await drawn({ ...hard, type: 'image/jpeg' }));
    const points = await reader.ask({ file, points: true }).catch((e) => ({ error: `${e.message} ${e.detail}` }));
    check('the helper hands over the points of a JPEG', points.points?.length === points.w * points.h * points.per && points.w === hard.w && points.h === hard.h, points.error || `${points.w} x ${points.h}, ${points.per} each`);
    const photo = await reader.read({ file }), told = score(layout(photo).text, hard.truth);
    check('a photo with a shadow on it is read from the disk', told.chars < 0.08, `${pc(told.chars)} ${photo.reason || ''}`);

    // --- speed, and nothing is held up -----------------------------------------------------------------
    for (const name of ['page', 'full screen']) {
      const data = await drawn(PICTURES.find((p) => p.name === name)), times = { before: [], after: [] };
      let worst = 0, last = Date.now();
      const beat = setInterval(() => ((worst = Math.max(worst, Date.now() - last - 5)), (last = Date.now())), 5);
      for (let i = 0; i < 3; i++) {
        let t = Date.now();
        await reader.read({ data, lang: english, plain: true });
        times.before.push(Date.now() - t);
        t = Date.now();
        await reader.read({ data, lang: english });
        times.after.push(Date.now() - t);
      }
      clearInterval(beat);
      const [a, b] = [Math.min(...times.before), Math.min(...times.after)];
      check(`${name}: hardly longer than without a look at it`, b < a + 400, `${a} ms, then ${b} ms`);
      check('...and nothing else waits for it', worst < 90, `${worst} ms at most`);
    }

    // --- at a word -----------------------------------------------------------------------------------------
    await wake({ quiet: true });
    await sleep(800);
    let last = null;
    talk.on('caption', (c) => ['done', 'say', 'error'].includes(c.kind) && c.text && (last = c));
    const say = async (text) => {
      last = null;
      await talk.submit(text);
      for (const end = Date.now() + 15000; Date.now() < end && !last;) await sleep(50);
      return last?.text || '';
    };
    const show = async (name) => clipboard.write([new ClipboardItem({ 'image/png': new Blob([await drawn(PICTURES.find((p) => p.name === name))], { type: 'image/png' }) })]);
    await show('parts list');
    let said = await say('Copy the table from this screenshot');
    // While another program looks at it, as the history of the clipboard does with everything new, Windows says that nothing is there.
    let types = [], html = '', looks = 0;
    for (const end = Date.now() + 2000; Date.now() < end && (!types.length || (types.includes('text/html') && !html)); looks++) {
      if (looks) await sleep(60);
      const [item] = await clipboard.read().catch(() => []);
      types = item?.types || [];
      html = types.includes('text/html') ? await item.getType('text/html').then((b) => b.text()).catch(() => '') : '';
    }
    check('copies a table as a table', /5 rows/.test(said) && /<table/.test(html) && /Hinge/.test(html), `${said} | ${looks} looks: ${types.filter((t) => !/^electron/.test(t)).join(', ') || 'nothing there'} | ${html.slice(0, 80)}`);
    await show('invoice');
    said = await say('What is the total on this screenshot?');
    check('tells the total', /65\.27/.test(said), said);
    await show('card');
    said = await say('Copy just the phone number from this picture');
    check('copies only the phone number', /7946 0958$/.test((await clipboard.readText()).trim()), said);
    check('no model was asked for any of it', asked === 0, asked);
  } catch (e) {
    check('ran to the end', false, `${e.stack} ${e.detail || ''}`);
  }
  finish();
};
