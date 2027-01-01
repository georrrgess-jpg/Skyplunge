'use strict';
// Text and tabs in a real Chrome on a real Windows: what Windows tells of the address bar, of "find on this page" and of
// the boxes of a page, that nothing is typed into the wrong one of them, and that only the tab that was named goes.
const fs = require('fs');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const raw = require('../src/main/input/win32');
const { zoneOf } = require('../src/main/meant-field');
const { aside } = require('./small-model');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
  return !!ok;
};

// The title tells what is in the boxes, so that the test need not ask the program that it tests.
const page = (name, more = '') => `<!doctype html><meta charset="utf-8"><title>${name}</title><style>body{font:16px sans-serif;margin:30px}input{display:block;width:320px;height:30px;margin:14px 0}</style>
<h1>${name}</h1><p>The lease of the garden, and lamps for it.</p><input id="q" aria-label="Search products"><input id="n" aria-label="Notes">${more}
<script>const show=()=>document.title='${name} q='+q.value+' n='+n.value+' '+(window.sent||'');q.oninput=n.oninput=show;q.onkeydown=e=>{if(e.key==='Enter'){window.sent='sent '+q.value;show()}}</script>`;

module.exports = async ({ app, socket, agent, talk, wake, input, eyes, settings, windows, uia, browsers }) => {
  fs.mkdirSync(OUT, { recursive: true });
  let doing = 'start', turns = 0;
  const watchdog = setTimeout(() => {
    console.log(`FAIL  timed out while he did: ${doing}`);
    app.exit(1);
  }, 200000);
  const script = [], heard = [], captions = [];
  socket.ready = async () => {};
  socket.prewarm = null; // what is kept warm for later takes none of the answers below
  socket.create = aside(async (body, { onDelta, signal }) => {
    turns++;
    const last = [body.input || []].flat().findLast((i) => i.type === 'custom_tool_call_output')?.output;
    heard.push((Array.isArray(last) ? last.map((p) => p.text || '').join(' ') : String(last || '')).replace(/\s+/g, ' ').trim());
    const text = script.length ? script.shift() : 'done ok\n';
    for (const part of text.match(/[\s\S]{1,9}/g)) {
      if (signal.aborted) throw Object.assign(new Error('aborted'), { code: 'aborted' });
      onDelta('tool', part);
      await sleep(2);
    }
    return { id: `r${Math.random()}`, usage: { input_tokens: 1000, output_tokens: 20 }, output: [{ type: 'custom_tool_call', call_id: 'c1' }] };
  });
  talk.on('caption', (c) => ['done', 'error', 'say'].includes(c.kind) && captions.push(c.text));
  talk.on('approval', (a) => a && setTimeout(() => agent.answer(true), 100));
  const until = async (what, ms = 6000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) {
      const got = await what();
      if (got) return got;
    }
    return null;
  };
  const run = async (wish, ...lines) => {
    script.push(`${lines.join('\n')}\n`, 'done ok\n');
    doing = lines.join(' / ');
    heard.length = 0;
    talk.submit(wish);
    await sleep(40);
    while (agent.running) await sleep(10);
    script.length = 0;
    return (heard[1] || 'nothing').slice(0, 1200);
  };
  const say = async (text) => {
    const before = turns;
    doing = text;
    await talk.submit(text);
    while (agent.running) await sleep(10);
    await sleep(300);
    return `${captions.at(-1)}; the model was asked ${turns - before} times`;
  };
  const photo = async (name) => fs.writeFileSync(path.join(OUT, `${name}.png`), await eyes.full().catch(() => Buffer.alloc(0)));
  let child = null;
  try {
    settings.set({ onboarded: true, check: 'off', learning: false });
    windows().home?.close();
    for (const w of raw.listWindows()) input.showForeground('minimize', w.id);
    await wake({ keyboard: true });
    await browsers.load?.();
    const chrome = browsers.find('chrome');
    if (!check('finds Chrome', chrome)) throw new Error('cannot go on without it');
    const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'bob-fields-'));
    const urls = ['Garden', 'Kitchen', 'Kitchen', 'Office', 'Cellar'].map((name, i) => {
      const file = path.join(dir, `${i}.html`);
      fs.writeFileSync(file, page(name));
      return `file:///${file.replace(/\\/g, '/')}`;
    });
    child = spawn(chrome.file, [`--user-data-dir=${path.join(dir, 'profile')}`, '--no-first-run', '--no-default-browser-check', '--disable-search-engine-choice-screen', '--start-maximized', ...urls], { stdio: 'ignore' });
    const win = () => input.listWindows().find((w) => w.exe === 'chrome'), title = () => win()?.title || '';
    await until(() => /Garden|Kitchen|Office|Cellar/.test(title()), 25000);
    await sleep(1500);
    const strip = () => uia.tabs(win().id, input.windowInfo(win().id), { identity: true });
    const names = async () => (await strip()).map((t) => t.name.split(' ')[0]).join();
    const first = await until(async () => ((s) => s.length === 5 && s)(await strip()), 8000);
    if (!check('every tab has an identity of its own, and one is shown', first && first.every((t) => t.runtime) && new Set(first.map((t) => t.runtime)).size === 5 && first.filter((t) => t.selected).length === 1, JSON.stringify(first))) throw new Error('cannot go on without it');
    await say('go to the garden tab');
    check('goes to a tab by its name', /^Garden/.test(title()), title());

    // --- what has the keyboard ---
    const has = async () => ((r) => ({ zone: zoneOf(r, win()), name: r?.name, type: r?.type, inPage: r?.inPage, value: r?.value }))(await uia.focused({ value: true, where: true }));
    for (const [keys, zone] of [['ctrl+l', 'address'], ['ctrl+f', 'find']]) {
      await input.combo(keys.split('+'));
      const now = await until(async () => ((h) => h.zone === zone && h)(await has()), 1500);
      check(`${keys} is known as ${zone}`, now, JSON.stringify(now || (await has())));
      await input.combo(['esc']);
      await sleep(200);
    }
    const took = [];
    for (let i = 0; i < 15; i++) {
      const t = performance.now();
      await uia.focused({ value: true, where: true });
      took.push(performance.now() - t);
    }
    took.sort((a, b) => a - b);
    check('the look before the first letter is quick', took[7] < 60, `${took[7].toFixed(1)} ms, at most ${took[14].toFixed(1)}`);

    // --- text ---
    let told = await say('type red lamps in the search box');
    check('a text goes into the box of the page', await until(() => / q=red lamps n= /.test(`${title()} `), 1500), `${title()}; ${told}`);
    told = await run('write it down in the notes', 'press Notes', 'type a line for the garden');
    check('and into another one', await until(() => / n=a line for the garden/.test(title()), 1500), `${title()}; ${told}`);
    // Somebody presses ctrl+l a moment after the first letters: a page that takes the cursor away is no different. At several
    // moments, as the browser needs longest for the list below its bar when that opens for the first time.
    const { type } = input, { focused } = uia;
    for (const [i, ms] of [30, 5, 60, 110, 170].entries()) {
      const more = `${i} and a second line that is a good deal longer than the first one was`, course = [];
      let seen = 0, over = false, from = 0;
      // What he was told at each look and how many letters were out by then: without it nobody can say afterwards why some went astray.
      const at = (what) => from && course.length < 160 && course.push(`${Date.now() - from}:${what}`);
      uia.focused = async function (...args) {
        const asked = from && Date.now() - from, it = await focused.apply(this, args);
        at(`${it ? `${zoneOf(it, win()) || it.type}${typeof it.value === 'string' ? ` ${it.value.length}` : ''}` : 'no answer'}${from && Date.now() - from - asked > 60 ? ` after ${Date.now() - from - asked}` : ''}`);
        return it;
      };
      input.type = function (text, signal, still, ...rest) {
        input.type = type;
        from = Date.now();
        const args = [text, signal, still && (async (n) => ((ok) => (at(ok ? `out ${n}` : `stop at ${n}`), ok))(await still(n))), ...rest];
        setTimeout(() => (at('ctrl+l'), input.combo(['ctrl', 'l']).catch(() => {})), ms);
        (async () => {
          // How much of it is seen in the bar meanwhile, whatever becomes of it later.
          while (!over) {
            const it = await uia.scout.ask({ kind: 'focus', value: true, where: true }, 1000);
            if (it && !it.inPage && typeof it.value === 'string' && !/^file:|\.html/.test(it.value)) seen = Math.max(seen, it.value.length);
            await sleep(5);
          }
        })().catch(() => {});
        return type.apply(this, args);
      };
      const begun = Date.now();
      told = await run('add this to the notes', 'press Notes', 'key ctrl+a', `type ${more}`);
      const took = Date.now() - begun;
      over = true;
      input.type = type;
      delete uia.focused;
      await sleep(300);
      const whole = title().includes(` n=${more}`);
      await input.combo(['ctrl', 'l']);
      await sleep(200);
      const bar = await has();
      check(`nothing is left in the address bar when the cursor went there after ${ms} ms`, /^file:|\.html$/.test(bar.value || ''), `${JSON.stringify(bar)}; ${title()}; ${told}; ${course.join(', ')}`);
      check('only a few letters went astray', seen <= 24, `${seen} letters were seen in the bar; ${course.join(', ')}`);
      check('and all of it is in the box, or he says that it is not', whole || /look before going on|Check/.test(told), `${whole ? 'all of it' : 'not all'}, ${took} ms, at most ${seen} letters were seen in the bar; ${title()}; ${told}`);
      await input.combo(['esc']);
      await input.combo(['esc']);
      await sleep(100);
    }
    await input.combo(['esc']);
    told = await say('find lease on this page');
    const box = await has();
    check('“find on this page” has the word, and the page has not', box.value === 'lease' && !/q=\S*lease|n=\S*lease/.test(title()), `${JSON.stringify(box)}; ${title()}; ${told}`);
    await input.combo(['esc']);
    await photo('fields');

    // --- tabs ---
    told = await say('close the office tab');
    check('closes the tab that was named, though another is in front', (await names()) === 'Garden,Kitchen,Kitchen,Cellar' && /^Garden/.test(title()), `${await names()}; ${title()}; ${told}`);
    told = await say('undo that');
    check('and brings exactly that one back', (await until(async () => (await names()).includes('Office'), 3000)), `${await names()}; ${told}`);
    await say('go to the garden tab');
    told = await say('close the kitchen tab');
    check('of two with one name he asks which', /which|first/i.test(told) && (await strip()).length === 5, `${await names()}; ${told}`);
    told = await say('the second');
    const left = await strip();
    check('and closes that one', left.length === 4 && left.some((t) => t.runtime === first[1].runtime) && !left.some((t) => t.runtime === first[2].runtime), `${await names()}; ${told}`);
    await photo('fields-tabs');
  } catch (e) {
    check('no exceptions', false, e.stack);
    await photo('failed');
  }
  if (child?.pid) try { execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
  clearTimeout(watchdog);
  const failed = results.filter((r) => !r).length;
  console.log(failed ? `${failed} of ${results.length} failed` : `All ${results.length} passed`);
  app.exit(failed ? 1 : 0);
};
