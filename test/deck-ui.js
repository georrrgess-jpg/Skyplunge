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
  // Pinned, it stays, even when the list has long forgotten it; and no note is made of it.
  const pin = () => all('.dk-foot [data-what="pin"]')[0].click();
  await p.evaluate(pin);
  await p.evaluate(() => tell('threads', { list: [] }));
  await wait(p, 200);
  assert.deepEqual(await p.evaluate(() => [all('.dk[data-as="card"]').length, sent.filter(([, d]) => d?.action === 'pin').length]), [1, 0]);
  await p.evaluate((c) => tell('threads', { list: [{ ...c, started: Date.now() - 2000, ended: Date.now() }] }), card);
  await p.evaluate(pin);
  await p.evaluate(() => document.querySelector('.dk .dk-close').click());
  await p.waitFor(() => !document.querySelector('.dk[data-as="card"]') && !document.querySelector('.dk-chip').inert);
  assert.match(await p.evaluate(() => document.querySelector('.dk-chip').getAttribute('aria-label')), /1 folded answer\. Bring it back/);
  await p.evaluate(() => document.querySelector('.dk-chip').click());
  await p.waitFor(() => document.querySelector('.dk[data-as="card"] .dk-text')?.textContent.includes('4:12'));
});

test('a job that waits for something they do themselves says what, and is told to carry on', async (t) => {
  const p = await open(t, 'island');
  await p.evaluate(() => {
    tell('state', { state: 'acting', detail: 'Fill in the sheet' });
    tell('threads', { list: [{ id: 'side-2', kind: 'job', title: 'Book the small meeting room', state: 'asking', text: '', note: 'Please sign in to the booking page.', progress: null, started: Date.now() - 4000, ended: 0, cost: 0, sources: [], actions: ['open', 'stop'] }] });
  });
  await wait(p, 200);
  assert.deepEqual(await p.evaluate(() => [document.querySelector('.dk[data-as="card"] .dk-text').textContent, all('.dk-foot button').map((b) => b.textContent.trim())]), ['Please sign in to the booking page.', ['Show me', 'Carry on']]);
  await p.evaluate(() => all('.dk-foot button').at(-1).click());
  assert.deepEqual(await p.evaluate(() => last('deck:answer')), { id: 'side-2', yes: true, ask: '' });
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
  // The line runs through its stages, and what is tied to it is tied to the line itself.
  const { nodes, track, knots } = await p.evaluate(() => {
    const y = (e) => { const b = box(e); return b.y + b.h / 2; };
    return { nodes: all('.rv-node').map(y), track: y(document.querySelector('.rv-done')), knots: all('#ties .knot').map(y) };
  });
  for (const y of [...nodes, ...knots]) assert.ok(Math.abs(y - track) < 1.5, `${y} beside ${track}`);
  assert.equal(got.stages.filter((s) => s === 'now').length, 1);
  assert.ok(got.a.y + got.a.h < got.line.y && got.job.y > got.line.y, 'questions above, jobs below');
  assert.ok(got.ask.y < got.line.y && got.first === 'side-4', 'what needs a yes comes first, for the ear as well');
  assert.deepEqual(got.waits, ['side-3', 'side-6', 'side-7']);
  got.tiles.forEach((a, i) => got.tiles.slice(i + 1).forEach((b) => assert.ok(a.x + a.w <= b.x + 1 || b.x + b.w <= a.x + 1 || a.y + a.h <= b.y + 1 || b.y + b.h <= a.y + 1, 'two lie over one another')));
  // Yes goes to the job that asks.
  await p.evaluate(() => all('.tg[data-id="side-4"] button').find((b) => b.textContent.trim() === 'Yes').click());
  assert.deepEqual(await p.evaluate(() => last('deck:answer')), { id: 'side-4', yes: true, ask: 'May I move 14 old installers to the Recycle Bin?' });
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
  // One movement without an end would have the whole sheet drawn sixty times a second for as long as it is open.
  assert.deepEqual(await p.evaluate(() => document.getAnimations().filter((x) => x.effect.getComputedTiming().iterations === Infinity).map((x) => x.animationName || x.effect.target.className)), []);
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

/** The Workshop in Bob's own window, with the same minute. */
async function workshop(t, { width = 1160, size = 100, theme = 'dark' } = {}) {
  const p = await browser.page(t), ease = easeOf({ textSize: size, motion: 'less', contrast: theme === 'high' ? 'high' : 'auto' });
  await p.open('home', width, 1000, ({ ease, minute, look }) => {
    const heard = {}, play = new Function(`${minute}; return minute`)();
    let revision = 0;
    window.now = (s, extra) => { const m = play(s, { at0: Date.now() - s * 1000 }); return { ...m, revision: ++revision, lanes: 4, going: 3, active: true, main: 'job-1', began: m.stages.map((x) => x.at).slice(0, m.plan?.at || 7), ask: null, past: [], ...extra }; };
    window.calls = [];
    window.all = (css) => [...document.querySelectorAll(css)];
    window.box = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
    window.update = (s, extra) => heard['home:event'].forEach((fn) => fn({ page: 'crew', data: now(s, extra) }));
    window.bobApi = {
      ease, on: (name, fn) => (heard[name] ||= []).push(fn), send() {},
      async invoke(channel, { page, name, data } = {}) {
        if (channel === 'settings:get') return { look, accent: '#FFB020' };
        if (page === 'home' && name === 'start') return { page: 'crew', pages: ['crew'], state: { state: 'ready' } };
        if (page === 'home' && name === 'there') window.ready = true;
        if (page === 'crew' && name === 'state') return { ok: true, value: now(40) };
        if (page === 'crew' && name !== 'look') calls.push([name, data]);
        return { ok: true };
      },
    };
  }, { ease, minute: MINUTE, look: theme === 'light' ? 'light' : 'dark' });
  await p.waitFor(() => document.querySelector('.cw-flow .rv-stages li'));
  await p.evaluate(() => document.fonts.ready.then(() => 0));
  await wait(p, 300);
  t.after(() => assert.deepEqual(p.errors, []));
  return p;
}

test('the Workshop shows the same line, the same questions tied to it and the same colours, and leads to the full view', async (t) => {
  const p = await workshop(t);
  const got = await p.evaluate(() => ({
    title: document.querySelector('.cw-flow h2').textContent, stages: all('.cw-flow .rv-stages li').length, asked: all('.cw-asked .tg').map((e) => e.dataset.id), tied: document.querySelectorAll('.cw-ties path:not(.knot)').length, knots: document.querySelectorAll('.cw-ties .knot').length,
    boxes: all('.cw-asked .tg').map(box), older: document.querySelector('.cw-older').textContent, hues: Object.fromEntries(all('.cw-card').map((c) => [c.dataset.id, c.style.getPropertyValue('--hue')])),
    y: { line: box(document.querySelector('.cw-flow .rv-node')).y, tile: box(document.querySelector('.cw-asked .tg')) },
  }));
  assert.equal(got.title, 'Get everything ready for the client meeting');
  assert.equal(got.stages, 7);
  assert.deepEqual(got.asked, ['a3', 'a4', 'a5'], 'the newest that have room');
  assert.equal(got.tied, 3);
  assert.equal(got.knots, 2, 'the third was asked where he stands now, and ends at him');
  assert.equal(got.older, '2 more in the full view');
  got.boxes.forEach((b, i) => assert.ok(!i || got.boxes[i - 1].x + got.boxes[i - 1].w <= b.x, 'side by side'));
  assert.ok(got.y.tile.y + got.y.tile.h < got.y.line);
  const { hueOf } = await import('../src/renderer/deck-logic.js');
  assert.equal(got.hues['side-3'], hueOf('side-3'));
  assert.equal(new Set(Object.values(got.hues)).size, Object.keys(got.hues).length);
  await p.evaluate(() => { all('.cw-flow > header button')[0].click(); all('.cw-asked [data-what="copy"]')[0].click(); });
  await wait(p, 50);
  assert.deepEqual(await p.evaluate(() => calls), [['whole', null], ['thread', { id: 'a3', action: 'copy' }]]);
  // Without a large job and without questions the page is as it always was.
  await p.evaluate(() => update(40, { threads: [], main: '', plan: null }));
  assert.equal(await p.evaluate(() => document.querySelector('.cw-flow').hidden), true);
});

for (const [theme, size, width] of [['dark', 100, 1160], ['light', 100, 1400], ['high', 100, 1160], ['light', 150, 900], ['dark', 200, 420]]) test(`the Workshop’s line can be read and pressed: ${theme}, ${size} %, ${width} wide`, async (t) => {
  const p = await workshop(t, { theme, size, width });
  await good(p, `${theme} ${size}`);
  assert.deepEqual(await p.evaluate(() => all('.cw-flow, .cw-flow *').filter((e) => e.checkVisibility() && box(e).w > 1 && !e.closest('.rv-halo, .dk-bob, .rv-him') && box(e).x + box(e).w > innerWidth + 1).map((e) => e.className)), []);
});
