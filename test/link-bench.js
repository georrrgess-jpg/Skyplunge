'use strict';
// How far Bob gets in the user's own browser: the pages of link-world.js in a real Chromium, with the extension's own
// session.js and page.js and Bob's own end of the link. The model is played by one and the same simple rule for the old
// and the new link: it reads first, writes every step whose names it has seen, and after an error tries what the error
// says, then its other way, and gives up after three goes. Where a link gives no words after a press, it sees a picture:
// then it knows what stands in view, and the picture is counted as such.
//
//   BOB_TEST_CHROME=/path/to/chrome node test/link-bench.js [FOLDER OF AN OLDER BOB] [--fresh] [--json] [--real]
//
// --real: the same pages with the extension loaded in a real browser, see real-browser.js. --with=FOLDER: the extension of another Bob.
require('./own-home');
const path = require('node:path');
const { launch } = require('./ui-browser');
const { browser: pretend } = require('./fake-browser');
const { TASKS, FRESH } = require('./link-world');

const ORIGIN = 'https://bob.invalid', GIVES_UP = 3, MOST = 14;
// A model takes a moment for each reply, and a page goes on in the meantime: without this, slow pages would look worse than they are.
const THINKS = +(process.env.BENCH_THINKS || 1500), AT_ONCE = 6;
const WIDE = 1100, HIGH = 760;
const { imageTokens, textTokens } = require('../src/main/sight');
const PICTURE = imageTokens(WIDE, HIGH);
const say = process.env.BENCH_SAY ? (...a) => console.log(...a) : () => {};
const flat = (s) => String(s).toLowerCase().replace(/\s+/g, ' ');

/** One page with Bob in front of it. @param root the folder whose link is to be tried */
async function rig(root, web, task, t = null) {
  const from = (file) => require(path.join(root, file));
  const { inPage } = from('browser-extension/page.js'), { command } = from('src/main/browser-link/host-wire.js');
  const { browserSession } = from('browser-extension/session.js'), { bindAgent } = from('src/main/browser-link/agent.js');
  const { Outside } = from('src/main/outside.js');
  const ends = [], own = t || { after: (f) => ends.push(f) };
  const page = await web.page(own);
  await page.open('play', WIDE, HIGH, () => {
    window.stop();
    setTimeout(() => {
      document.replaceChildren(new DOMParser().parseFromString('<!doctype html><title>Page</title><body>', 'text/html').documentElement);
      window.browser = { runtime: { sendMessage: async () => {} } };
      window.ready = true;
    }, 0);
  });
  await page.evaluate(({ html, js }) => {
    document.body.innerHTML = html;
    document.title = document.querySelector('h1')?.textContent || 'Page';
    (0, eval)(js);
    // Without a window no frame is drawn, and scrolling is only told with a frame. So it is told by hand.
    const at = new Map();
    setInterval(() => {
      for (const el of [document.documentElement, ...document.querySelectorAll('[style*=overflow]')]) {
        if ((at.get(el) || 0) === el.scrollTop) continue;
        at.set(el, el.scrollTop);
        (el === document.documentElement ? document : el).dispatchEvent(new Event('scroll', { bubbles: true }));
      }
    }, 16);
  }, { html: task.html, js: `{${task.js}}` });
  const w = pretend(own, {}), stats = { asked: 0, calls: 0, reads: 0 };
  // The same pretend browser, with the version of the extension that is to be tried.
  const s = browserSession(w.api, Object.assign(() => {}, { calm: from('browser-extension/page.js').calmPage }), () => {});
  own.after(() => s.close());
  w.tabs.splice(0, w.tabs.length, { id: 1, windowId: 1, active: true, title: 'Page', incognito: false, url: `${ORIGIN}/play.html` });
  const sync = async () => {
    const tab = w.tabs[0], url = await page.evaluate(() => location.href);
    if (url !== tab.url) s.changed(1, { url }, Object.assign(tab, { url }));
  };
  w.api.scripting.executeScript = async ({ func, args: [input] }) => [{ frameId: 0, documentId: 'document-1', result: await page.evaluate(input.op ? inPage : func, input) }];
  const panel = { id: 'fixture', url: 'chrome-extension://fixture/access.html' };
  await s.ui({ type: 'intend', what: 'site', origins: [ORIGIN], choice: 'always' }, panel);
  w.granted.add(`${ORIGIN}/*`);
  await s.ui({ type: 'settle' }, panel);
  const front = () => ({ id: 41, exe: 'chrome.exe', title: `${w.tabs[0].title} - Google Chrome`, x: 0, y: 0, width: WIDE, height: HIGH });
  const agent = { running: true, wish: task.wish, request: task.wish, outside: new Outside(), front, refused: false,
    askApproval: async () => { stats.asked++; return { yes: true }; }, browsers: { said: '', wantedExe: () => null, find: () => null } };
  const ctx = { agent, settings: { get: () => 'risky', key: () => '' }, talk: { emit() {} }, input: { windowInfo: front, listWindows: () => [front()] },
    uia: { address: async () => (await sync(), { address: w.tabs[0].url, hidden: false }) } };
  const host = { status: () => ({ connected: ['chrome'], supported: true }), async request(_name, body, { signal } = {}) {
    const { id, ...packet } = command(body);
    signal?.throwIfAborted();
    stats.calls++;
    if (packet.op === 'read') stats.reads++;
    await sync();
    const r = await s.request(packet);
    await sync();
    if (!r.ok) throw Object.assign(Error(r.error), { code: r.code });
    return r.result;
  } };
  const link = bindAgent(ctx, host, { add() {}, sites: () => [] }, () => {}, () => false, { patience: 1000 });
  own.after(() => link.finish());

  return { page, link, agent, stats, end: async () => { for (const f of ends.reverse()) await f(); } };
}

/** What a picture of the page would show. */
const inView = () => {
  const out = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const el = n.nodeType === 3 ? n.parentElement : n, r = el.getBoundingClientRect();
    if (r.bottom <= 0 || r.top >= innerHeight || r.width < 1 || !el.checkVisibility()) continue;
    out.push(n.nodeType === 3 ? n.nodeValue : [n.getAttribute('aria-label'), n.placeholder, n.value].filter((s) => typeof s === 'string').join(' '));
  }
  return out.join(' ');
};
const calm = () => new Promise((resolve) => {
  let last = performance.now();
  const began = last, watch = new MutationObserver(() => (last = performance.now()));
  watch.observe(document, { childList: true, subtree: true, characterData: true, attributes: true });
  const look = setInterval(() => {
    const now = performance.now();
    if (now - last > 110 && now - began > 110 || now - began > 1100) { clearInterval(look); watch.disconnect(); resolve(); }
  }, 20);
});

const written = (s, how = '') => (s.press ? `press ${how || s.press}${s.in ? ` in ${s.in}` : ''}` : `set ${how || s.set}${s.in ? ` in ${s.in}` : ''}: ${s.to}`);

/** Does one task the way a model would. @returns { ok, turns, tokens, asked, calls, ms, why } */
async function solve(root, web, task) {
  const { parseLine } = require(path.join(root, 'src/main/parser.js'));
  const r = web.real ? await require('./real-browser').rig(web.real, task) : await rig(root, web, task), began = Date.now();
  let turns = 0, words = 0, pictures = 0, out = 0, at = 0, tries = 0, why = '', seen = '', fallback = null, told = '', looks = 0, idle = 0;
  const { steps } = task;
  const turn = async (lines) => {
    if (turns++) { await new Promise((resolve) => setTimeout(resolve, THINKS)); idle += THINKS; }
    out += textTokens(lines.join('\n'));
    const batch = { signal: AbortSignal.timeout(20000), notes: [], acts: [], deny() {} };
    let ran = 0, error = '', last = '';
    for (const line of lines) {
      const cmd = parseLine(line);
      last = cmd.op;
      try {
        if (!await r.link.step(cmd, batch)) throw Object.assign(new Error('the browser link had no part in it'), { over: true });
        ran++;
      } catch (e) {
        error = e.message;
        break;
      }
    }
    let news = batch.notes.join('\n') + (error ? `\n${error}` : '');
    // As in agent.js: after words there is no picture, unless something went wrong or he did something without being told what came of it.
    if ((batch.acts.length || error) && !(batch.worded || (!error && ['read', 'list'].includes(last)))) {
      await r.page.evaluate(calm);
      pictures++;
      news += `\n${await r.page.evaluate(inView)}`;
      words -= textTokens(news.slice(news.lastIndexOf('\n'))); // counted as a picture, not as words
    }
    words += textTokens(news);
    say('>', lines.join(' | '), '\n', news.slice(0, 1500));
    return { ran, error, news, over: r.agent.refused };
  };
  // Where a single fact is asked for, a model asks for the lines about it. Otherwise it reads what is there.
  let r0 = await turn([task.direct ? `read for ${steps[0].about}` : 'read']);
  seen = told = r0.news;
  while (at < steps.length && turns < MOST && !why) {
    const step = steps[at];
    if (step.tell) {
      if (step.tell.test(told) || step.tell.test(seen)) { at++; tries = 0; continue; }
      if (++tries > 9) { why = 'not found'; break; }
      const way = !step.scroll ? [`read for ${step.about}`, 'read', 'read 2'][looks++ % 3] : looks++ ? ['scroll down', `read for ${step.about}`] : [`scroll to ${step.scroll}`, `read for ${step.about}`];
      const got = await turn([].concat(way));
      seen += got.news;
      told = got.news;
      if (got.over) why = got.error;
      continue;
    }
    // Every step whose name it has seen goes into one reply.
    const lines = [], from = at;
    if (fallback) lines.push(...fallback);
    else for (let i = at; i < steps.length && !steps[i].tell; i++) {
      const s = steps[i], name = s.press || s.set, known = flat(seen).includes(flat(name));
      if (!known && !(i === at && tries)) break;
      lines.push(written(s, i === at && tries && s.short ? s.short : ''));
    }
    if (!lines.length) {
      if (tries++ >= GIVES_UP) { why = 'never saw the name'; break; }
      const got = await turn(['list']);
      seen += got.news;
      continue;
    }
    const got = await turn(lines);
    told = got.news;
    seen += `\n${got.news}`;
    if (!got.error) {
      at = fallback ? from + 1 : from + got.ran;
      fallback = null;
      tries = looks = 0;
      continue;
    }
    if (got.over) { why = got.error; break; }
    if (!fallback) at = from + got.ran;
    if (!fallback && got.ran) tries = 0;
    if (++tries > GIVES_UP) { why = got.error; break; }
    fallback = tries > 1 && steps[at].fallback || null;
  }
  const good = !why && at >= steps.length && await r.page.evaluate(task.ok);
  if (!good && !why) why = turns >= MOST ? 'too many turns' : 'the page does not hold what was wished';
  const { asked, calls } = r.stats, ms = Date.now() - began - idle;
  await r.end();
  return { name: task.name, kind: task.kind, ok: !!good, turns, words, pictures, tokens: words + pictures * PICTURE, out, asked, calls, ms, why };
}

/** The same pages through a real browser with the extension in it. Bob works in the tab in front, so each browser does one at a time. */
async function runReal(root, only = '', tasks = TASKS, { browsers = 3, browser, headless, extension = root } = {}) {
  const real = require('./real-browser'), done = [], list = tasks.filter((t) => !only || t.name.includes(only));
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(browsers, list.length) }, async () => {
    const b = await real.start({ bob: root, extension, browser, headless });
    try {
      await b.allow();
      while (next < list.length) { const i = next++; done[i] = await solve(root, { real: b }, list[i]).catch((e) => broke(list[i], e)); }
    } finally { await b.stop(); }
  }));
  return done;
}
const broke = (task, e) => ({ name: task.name, kind: task.kind, ok: false, turns: 0, tokens: 0, words: 0, pictures: 0, out: 0, asked: 0, calls: 0, ms: 0, why: `broke: ${e.message}` });

async function run(root, only = '', tasks = TASKS) {
  const web = launch(), done = [];
  try {
    const list = tasks.filter((t) => !only || t.name.includes(only));
    let next = 0;
    const one = async () => { while (next < list.length) { const i = next++, task = list[i]; done[i] = await solve(root, web, task).catch((e) => broke(task, e)); } };
    await Promise.all(Array.from({ length: AT_ONCE }, one));
  } finally { await web.close().catch(() => {}); }
  return done;
}
const sum = (list, k) => list.reduce((n, x) => n + x[k], 0);

if (require.main === module) (async () => {
  const [first = path.join(__dirname, '..'), only = ''] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const done = await (process.argv.includes('--real') ? runReal : run)(path.resolve(first), only, process.argv.includes('--fresh') ? FRESH : TASKS, { extension: path.resolve(process.argv.find((a) => a.startsWith('--with='))?.slice(7) || first) });
  if (process.argv.includes('--json')) return console.log(JSON.stringify(done));
  for (const d of done) console.log(`${d.ok ? 'ok  ' : 'NO  '} ${d.name.padEnd(46)} ${String(d.turns).padStart(2)} turns ${String(d.tokens).padStart(6)} tokens ${String(d.ms).padStart(6)} ms ${d.asked ? `asked ${d.asked} ` : ''}${d.why.slice(0, 110)}`);
  const good = done.filter((d) => d.ok);
  console.log(`\n${good.length} of ${done.length} done. All: ${sum(done, 'turns')} turns, ${sum(done, 'tokens')} tokens (${sum(done, 'pictures')} pictures of ${PICTURE}), ${sum(done, 'out')} written, ${sum(done, 'asked')} questions, ${(sum(done, 'ms') / 1000).toFixed(1)} s`);
})();
module.exports = { rig, solve, run, runReal, sum, PICTURE };
