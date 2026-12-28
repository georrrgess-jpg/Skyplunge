'use strict';
// The strip under the bar and the full view, in a real Chromium without a network: the made-up minute is shown at chosen
// moments, pressed, dragged and read out, and looked at in both looks and with large words. No model and no desktop.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { MINUTE } = require('./deck-bench');
const { look, settle, faint, nameless } = require('./access-checks');
const { easeOf } = require('../src/main/ease');

let browser, reader;
test.before(async () => { browser = launch(); reader = await browser.page(); });
test.after(() => browser.close());

async function open(t, name, { width = 620, height = 560, size = 100, theme = 'dark', motion = 'less' } = {}) {
  const p = await browser.page(t);
  await p.open(name, width, height, ({ ease }) => {
    const heard = {}, timer = window.setInterval.bind(window);
    window.clocks = new Set();
    window.setInterval = (...a) => { const id = timer(...a); clocks.add(id); return id; };
    const clear = window.clearInterval.bind(window);
    window.clearInterval = (id) => (clocks.delete(id), clear(id));
    window.sent = [];
    window.last = (channel) => sent.findLast(([c]) => c === channel)?.[1];
    window.tell = (channel, data) => (heard[channel] || []).forEach((fn) => fn(data));
    window.bobApi = { ease, on: (channel, fn) => (heard[channel] ||= []).push(fn), send: (channel, data) => (/:ready$/.test(channel) && (window.ready = true), sent.push([channel, data])), invoke: async () => ({ ok: true }) };
    window.all = (css) => [...document.querySelectorAll(css)];
    window.box = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
  }, { ease: easeOf({ textSize: size, motion, contrast: theme === 'high' ? 'high' : 'auto' }) });
  await p.evaluate(`async () => { ${MINUTE}
    window.minute = minute;
    tell('settings', { accent: '#FFB020', shortcut: 'Control+Shift+Space', look: ${JSON.stringify(theme === 'light' ? 'light' : 'dark')} });
    window.at = (s, extra) => { // the minute as it is at second s
      const base = Date.now() - s * 1000, m = minute(s, { at0: base });
      if (document.getElementById('sheet')) {
        const state = { ...m, main: 'job-1', began: m.stages.map((x) => x.at).slice(0, m.plan?.at || 7), asks: s >= 26 && s < 33 ? { 'side-4': { question: 'May I move 14 old installers to the Recycle Bin?' } } : {}, ...extra };
        tell(document.body.classList.contains('shown') ? 'deck:state' : 'deck:show', document.body.classList.contains('shown') ? state : { focus: '', state });
      } else {
        tell('deck:asks', s >= 26 && s < 33 ? { 'side-4': { question: 'May I move 14 old installers to the Recycle Bin?' } } : {});
        tell('threads', { list: m.threads, ...extra });
        tell('plan', m.plan);
        tell('state', m.plan ? { state: 'acting', detail: m.plan.steps[m.plan.at - 1] } : { state: 'ready' });
      }
    };
    await document.fonts.ready;
  }`);
  if (name === 'island') await p.evaluate(() => (tell('mode', { typing: false, voice: true, muted: false }), tell('state', { state: 'ready' })));
  t.after(() => assert.deepEqual(p.errors, []));
  return p;
}
const wait = (p, ms) => p.evaluate((ms) => new Promise((r) => setTimeout(r, ms)), ms);
/** Everything that can be pressed is large enough, has a name, is not cut off and can be read. */
async function good(p, what) {
  await settle(p);
  const seen = await p.evaluate(look), names = await nameless(p);
  assert.deepEqual({ small: seen.small, cut: seen.cut, bad: names.bad }, { small: [], cut: [], bad: [] }, what);
  assert.ok(seen.wide <= 0, `${what}: wider than the window`);
  assert.deepEqual(await faint(p, reader, seen.words), [], what);
}

test('each question hangs from the bar with a Bob of its own, the large job stays on the bar', async (t) => {
  const p = await open(t, 'island');
  await p.evaluate(() => at(19));
  await wait(p, 300);
  const got = await p.evaluate(() => all('.dk').map((e) => [e.dataset.id, e.dataset.as]));
  assert.ok(got.length >= 2);
  assert.ok(!got.some(([id]) => id === 'job-1'), 'the large job is what the bar itself shows');
  assert.equal(await p.evaluate(() => new Set(all('.dk').map((e) => e.style.getPropertyValue('--hue'))).size), got.length, 'each has its colour');
  // Clicks land only where something is seen, and everywhere where something is.
  const { rects, seen } = await p.evaluate(() => ({ rects: last('deck:rects'), seen: all('.dk:not([inert]) .dk-plate').map(box) }));
  for (const b of seen) assert.ok(rects.some((r) => r.x <= b.x + 1 && r.y <= b.y + 1 && r.x + (r.w ?? r.width) >= b.x + b.w - 1 && r.y + (r.h ?? r.height) >= b.y + b.h - 1), JSON.stringify([b, rects]));
});

test('an answer becomes a card with its keys, folds away once it was read, and can be fetched back', async (t) => {
  const p = await open(t, 'island');
  const card = { id: 'a1', kind: 'answer', title: 'What time is it in Tokyo?', state: 'done', text: 'It is 4:12 in the morning.', note: '', progress: null, started: 1, ended: 2, cost: 0, free: true, sources: [], actions: ['more', 'copy', 'pin', 'close'] };
  await p.evaluate((c) => { window.now = [{ ...c, state: 'thinking', text: '', ended: 0, started: Date.now() }]; tell('threads', { list: now }); }, card);
  await p.evaluate((c) => tell('threads', { list: [{ ...c, started: Date.now() - 2000, ended: Date.now() }] }), card);
  await p.waitFor(() => document.querySelector('.dk[data-as="card"] .dk-text')?.textContent.includes('4:12'));
  const keys = await p.evaluate(() => all('.dk[data-as="card"] button').map((b) => (b.getAttribute('aria-label') || b.textContent).trim()));
  for (const word of [/Copy/, /More/i, /Pin|Keep/i, /Close/i]) assert.ok(keys.some((k) => word.test(k)), `${word} in ${keys}`);
  await p.evaluate(() => all('.dk[data-as="card"] button').find((b) => /Copy/.test(b.getAttribute('aria-label') || b.textContent)).click());
  assert.deepEqual(await p.evaluate(() => last('island:thread')), { id: 'a1', action: 'copy' });
  await p.evaluate(() => document.querySelector('.dk .dk-close').click());
  await p.waitFor(() => !document.querySelector('.dk[data-as="card"]') && !document.querySelector('.dk-chip').inert);
  assert.match(await p.evaluate(() => document.querySelector('.dk-chip').getAttribute('aria-label')), /1 folded answer\. Bring it back/);
  await p.evaluate(() => document.querySelector('.dk-chip').click());
  await p.waitFor(() => document.querySelector('.dk[data-as="card"] .dk-text')?.textContent.includes('4:12'));
});

test('nothing jumps when a new one comes: what is there starts from where it stands', async (t) => {
  const p = await open(t, 'island', { motion: 'auto' });
  await p.evaluate(() => at(19));
  await wait(p, 900);
  const { far, moved } = await p.evaluate(async () => {
    const where = () => Object.fromEntries(all('.dk').map((e) => [e.dataset.id, box(e)])), one = where();
    const list = minute(19, { at0: Date.now() - 19000 }).threads;
    tell('threads', { list: [{ ...list.find((x) => x.kind === 'answer'), id: 'a99', state: 'thinking', text: '', ended: 0, started: Date.now(), title: 'One more?' }, ...list] });
    const at = where(), far = Math.max(...Object.keys(one).map((id) => Math.abs(at[id].x - one[id].x) + Math.abs(at[id].y - one[id].y)));
    for (let i = 0; i < 90; i++) await new Promise((r) => requestAnimationFrame(r));
    const then = where();
    return { far, moved: Object.keys(one).filter((id) => then[id] && Math.abs(then[id].x - one[id].x) > 2).length };
  });
  assert.equal(far, 0, 'at once it is where it was');
  assert.ok(moved > 0, 'and then it makes room');
});

test('the bar hides, the full view opens, a game begins: the strip is gone and takes no clicks', async (t) => {
  const p = await open(t, 'island');
  await p.evaluate(() => at(19));
  await wait(p, 200);
  assert.ok((await p.evaluate(() => last('deck:rects'))).length > 0);
  for (const channel of ['deck:shown', 'deck:quiet']) {
    await p.evaluate((c) => tell(c, true), channel);
    await wait(p, 120);
    assert.deepEqual(await p.evaluate(() => last('deck:rects')), [], channel);
    assert.ok(await p.evaluate(() => all('.dk').every((e) => e.inert)));
    await p.evaluate((c) => tell(c, false), channel);
    await wait(p, 120);
    assert.ok((await p.evaluate(() => last('deck:rects'))).length > 0);
  }
});

for (const [theme, size] of [['dark', 100], ['light', 100], ['high', 100], ['dark', 150], ['light', 200]]) test(`the strip can be read and pressed: ${theme}, ${size} %`, async (t) => {
  const p = await open(t, 'island', { theme, size, width: Math.min(1200, 6.2 * size), height: Math.min(840, 5.6 * size) });
  for (const s of [13, 29]) {
    await p.evaluate((s) => at(s), s);
    await wait(p, 300);
    await good(p, `${theme} ${size} second ${s}`);
  }
});

test('the full view: the line with its stages, the questions above it, the jobs below, and first what needs a yes', async (t) => {
  const p = await open(t, 'deck-view', { width: 1536, height: 816 });
  await p.evaluate(() => at(29));
  await wait(p, 300);
  const got = await p.evaluate(() => {
    const line = box(document.querySelector('.rv')), of = (id) => box(document.querySelector(`.tg[data-id="${id}"]`));
    return { line, stages: all('.rv-stages li').map((li) => li.dataset.state), a: of('a2'), job: of('side-2'), ask: of('side-4'), first: document.querySelector('#things .tg').dataset.id, sum: document.getElementById('sum').textContent, waits: all('#waits li').map((li) => li.dataset.id), tiles: all('.tg').map(box) };
  });
  assert.equal(got.stages.length, 7);
  assert.equal(got.stages.filter((s) => s === 'now').length, 1);
  assert.ok(got.a.y + got.a.h < got.line.y && got.job.y > got.line.y, 'questions above, jobs below');
  assert.ok(got.ask.y < got.line.y && got.first === 'side-4', 'what needs a yes comes first, for the ear as well');
  assert.deepEqual(got.waits, ['side-3', 'side-6', 'side-7']);
  got.tiles.forEach((a, i) => got.tiles.slice(i + 1).forEach((b) => assert.ok(a.x + a.w <= b.x + 1 || b.x + b.w <= a.x + 1 || a.y + a.h <= b.y + 1 || b.y + b.h <= a.y + 1, 'two lie over one another')));
  // Yes goes to the job that asks.
  await p.evaluate(() => all('.tg[data-id="side-4"] button').find((b) => b.textContent.trim() === 'Yes').click());
  assert.deepEqual(await p.evaluate(() => last('deck:answer')), { id: 'side-4', yes: true });
});

test('the full view by keyboard: one Escape closes, arrows go from one to the next, Alt and arrows change the order', async (t) => {
  const p = await open(t, 'deck-view', { width: 1536, height: 816 });
  await p.evaluate(() => at(24));
  await wait(p, 200);
  await p.evaluate(() => { document.querySelector('.tg-head').focus(); });
  const first = await p.evaluate(() => document.activeElement.closest('.tg').dataset.id);
  await p.keyboard.press('ArrowDown');
  assert.notEqual(await p.evaluate(() => document.activeElement.closest('.tg').dataset.id), first);
  const before = await p.evaluate(() => all('#waits li').map((li) => li.dataset.id));
  await p.evaluate(() => { const row = all('#waits .row.free').at(-1); row.focus(); row.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', altKey: true, bubbles: true, cancelable: true })); });
  const after = await p.evaluate(() => ({ order: last('deck:order'), at: document.activeElement.closest('li')?.dataset.id, said: document.getElementById('said').textContent }));
  assert.equal(after.order.at(-2), before.at(-1), 'the last one is done one place sooner');
  assert.equal(after.at, before.at(-1), 'and the focus goes with it');
  assert.match(after.said, /place \d of \d/);
  await p.keyboard.press('Escape');
  assert.ok(await p.evaluate(() => sent.some(([c]) => c === 'deck:close')));
});

test('a job is told something in its own box, and an answer that is unfolded moves nothing else', async (t) => {
  const p = await open(t, 'deck-view', { width: 1536, height: 816 });
  await p.evaluate(() => at(24));
  await wait(p, 200);
  await p.evaluate(() => { all('.tg[data-id="side-2"] button').find((b) => /Tell it/.test(b.textContent)).click(); });
  await p.type('Only with breakfast');
  await p.keyboard.press('Enter');
  assert.deepEqual(await p.evaluate(() => last('deck:do')), { what: 'tell', data: { id: 'side-2', text: 'Only with breakfast' } });
  const was = await p.evaluate(() => all('.tg:not([data-id="a2"])').map(box));
  await p.evaluate(() => { all('.tg[data-id="a2"] button').find((b) => /More/.test(b.textContent)).click(); });
  await wait(p, 200);
  assert.ok(await p.evaluate(() => document.querySelector('.tg[data-id="a2"] .tg-text').classList.contains('whole')));
  assert.deepEqual(await p.evaluate(() => all('.tg:not([data-id="a2"])').map(box)), was);
});

test('closed, the full view draws nothing and no clock runs', async (t) => {
  const p = await open(t, 'deck-view', { width: 1536, height: 816, motion: 'auto' });
  await p.evaluate(() => at(24));
  await wait(p, 300);
  assert.equal(await p.evaluate(() => deckLook().clock), true);
  await p.evaluate(() => tell('deck:hide'));
  await wait(p, 200);
  const asked = await p.evaluate(async () => {
    let n = 0;
    const raf = window.requestAnimationFrame;
    window.requestAnimationFrame = (fn) => (n++, raf.call(window, fn));
    await new Promise((r) => setTimeout(r, 1200));
    return { n, clocks: clocks.size, look: deckLook() };
  });
  assert.deepEqual(asked, { n: 0, clocks: 0, look: { running: false, clock: false, flow: false, tiles: [] } });
});

for (const [theme, size, width, height] of [['dark', 100, 1536, 816], ['light', 100, 1366, 728], ['high', 100, 1536, 816], ['dark', 150, 1920, 1040], ['light', 200, 1366, 728], ['dark', 100, 700, 900]]) test(`the full view can be read and pressed: ${theme}, ${size} %, ${width} wide`, async (t) => {
  const p = await open(t, 'deck-view', { theme, size, width, height });
  for (const s of [12, 29, 61]) {
    await p.evaluate((s) => at(s), s);
    await wait(p, 300);
    await good(p, `${theme} ${size} second ${s}`);
  }
});
