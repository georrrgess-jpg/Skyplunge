'use strict';
// Movie night as it is seen: the real page in front of the real part, with a pretended OpenAI and a pretended film list.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { launch } = require('./ui-browser');
const { easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');
const { SERVICES, trusted } = require('../src/main/movies/discover-services');
const { GENRES } = require('../src/main/movies/discover');
const part = require('../src/main/parts/movies');

const FILMS = [['Alpine Lanterns', 'comedy'], ['Blue Water', 'comedy'], ['Orbit City', 'space'], ['West by Rail', 'history'], ['Summer', 'love']];
const PICTURE = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAA//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AN//Z';
let browser;
test.before(() => { browser = launch(); });
test.after(() => browser.close());

function preload({ settings, ease }) {
  const events = {}, waiting = new Map();
  let n = 0;
  window.asked = [];
  window.answer = (id, value, error) => { waiting.get(id)(error ? { ok: false, message: error } : { ok: true, value }); waiting.delete(id); };
  window.hear = (data) => (events['home:event'] || []).forEach((fn) => fn({ page: 'movies', data }));
  window.bobApi = { ease, on(name, fn) { (events[name] ||= []).push(fn); }, send() {},
    async invoke(name, req) {
      if (name === 'settings:get') return settings;
      if (name !== 'home:call') throw Error(name);
      if (req.page === 'home' && req.name === 'start') return { page: 'movies', pages: ['start', 'movies', 'settings', 'news'], state: { state: 'ready' } };
      if (req.page === 'home' && req.name === 'there') window.ready = true;
      if (req.page !== 'movies') return { ok: true, value: 0 };
      return new Promise((yes) => { waiting.set(++n, yes); window.asked.push({ id: n, name: req.name, data: req.data === undefined ? null : req.data }); });
    } };
}
const idea = ([title, genre], i, people) => ({ title, genre, year: 2023 - i, kind: 'movie', reasons: Array(people).fill('You like gentle comedy.') });
const found = (ideas) => ideas.map((x, i) => ({ ...x, minutes: 90 - i, rating: 'PG', minAge: 8, verified: i !== 1, service: 'Netflix', url: `https://www.netflix.com/title/1234567${i}`,
  sources: ['https://www.justwatch.com/us/movie/example'], poster: `https://images.justwatch.com/poster/${i}/s332/x.jpg` }));

/** The page with the part behind it. `world` says what the pretended services answer. */
async function open(t, { width = 1160, look = 'dark', world = {}, before } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-films-')), quits = [], p = await browser.page(t);
  const asked = [], opened = [], win = Object.assign(new EventEmitter(), { isVisible: () => true, isFocused: () => true });
  let handlers, over = false;
  t.after(() => { over = true; for (const f of quits) f(); fs.rmSync(dir, { recursive: true, force: true }); });
  world.look ||= (ideas) => ({ picks: found(ideas), spare: [], fault: false });
  const talk = Object.assign(new EventEmitter(), { active: true, state: 'ready', request: 0, epoch: 0, use() {} });
  part({
    talk, agent: {}, app: { getPath: () => dir, getLocaleCountryCode: () => 'US' }, settings: { get: () => true, key: () => world.key || 'sample' }, parts: {},
    home: { page: (_, actions) => { handlers = actions; }, tell: (_, data) => void p.evaluate((d) => window.hear?.(d), data).catch(() => {}), open() {}, window: () => win },
    onQuit: (f) => quits.push(f), onSettings() {}, shell: { openExternal: async (url) => { opened.push(url); } },
    electron: { safeStorage: { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(s), decryptString: (b) => b.toString() } },
  }, { backend: { SERVICES, trusted,
    suggest: async (_, data) => { asked.push(data); if (world.down) throw Error('no line'); return FILMS.map((f, i) => idea(f, i, data.people.length)); },
    lookup: async (_, ideas) => world.look(ideas), picture: async (_, card) => world.picture?.(card) || '' } });
  if (before) {
    const id = handlers.enter();
    await before((act, value, i) => handlers.act({ id, data: { act, value, i, revision: handlers.view({ id }).revision } }), talk);
    handlers.leave(id);
  }
  const settings = { ...DEFAULTS, look, motion: look === 'dark' ? 'auto' : 'less', hasKey: true, onboarded: true, browsers: ['chrome'], shortcut: 'Control+Shift+Space' };
  (async () => {
    while (!over) {
      for (const a of await p.evaluate(() => window.asked?.splice(0) || []).catch(() => [])) {
        let value, error = null;
        try { value = await handlers[a.name](a.data ?? undefined); } catch (e) { error = e.message; }
        await p.evaluate(([i, v, e]) => window.answer(i, v, e), [a.id, value === undefined ? null : value, error]).catch(() => {});
      }
      await new Promise((go) => setTimeout(go, 15));
    }
  })();
  await p.open('home', width, 824, preload, { settings, ease: easeOf(settings, {}, { zoomed: true }) });
  const press = (words) => p.evaluate((label) => {
    const all = [...document.querySelectorAll('.movies-page button, dialog[open] button')], b = all.find((x) => x.innerText.trim() === label);
    if (!b) throw Error(`There is no "${label}", only ${all.map((x) => x.innerText.trim()).join(' | ')}`);
    b.focus(); b.click();
  }, words);
  /** Nothing sticks out, everything has a name, there is one light at the most, and no word is cut off. */
  const sound = async (what) => assert.deepEqual([p.errors, await p.evaluate(() => {
    const page = document.querySelector('.movies-page'), seen = (el) => el.getClientRects().length > 0;
    const nameless = [...page.querySelectorAll('button, input, textarea, select')].filter((el) => seen(el) && !el.innerText.trim() && !el.getAttribute('aria-label') && !el.closest('label'));
    const cut = [...page.querySelectorAll('h1, h2, p, label, .btn, .mn-ask button')].filter((el) => seen(el) && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline');
    return { over: page.scrollWidth > page.clientWidth + 1, nameless: nameless.map((el) => el.outerHTML.slice(0, 80)), cut: cut.map((el) => el.outerHTML.slice(0, 80)), lights: [...page.querySelectorAll('.btn.flow')].filter(seen).length > 1 };
  })], [[], { over: false, nameless: [], cut: [], lights: false }], what);
  return { p, asked, opened, press, sound, world };
}
/** Fills in who is there, as somebody would. */
async function guests(p, press, all = [['Ann', 18], ['Kim', 9]]) {
  await p.waitFor(() => document.querySelector('.mn-seat'));
  for (const [i, [name, age]] of all.entries()) {
    if (i) await press('Add a viewer');
    await p.evaluate(([n, who, limit]) => {
      const seat = document.querySelectorAll('.mn-seat')[n], box = seat.querySelector('input'), list = seat.querySelector('select');
      box.value = who; box.dispatchEvent(new Event('input', { bubbles: true }));
      list.value = String(limit); list.dispatchEvent(new Event('change', { bubbles: true }));
    }, [i, name, age]);
  }
  await p.evaluate(() => [...document.querySelectorAll('.mn-services .mn-chip')].find((x) => x.textContent === 'Netflix').querySelector('input').click());
  await press('Continue');
  await p.waitFor(() => document.querySelector('.mn-people'));
}
const deck = (p) => p.waitFor(() => document.querySelectorAll('.mn-main > .mn-deck .mn-pick').length === 3);
const titles = (p) => p.evaluate(() => [...document.querySelectorAll('.mn-pick h2')].map((x) => x.textContent));

for (const [width, look] of [[1160, 'dark'], [490, 'light']]) test(`Movie night from the first name to the film, ${look} at ${width}`, async (t) => {
  const { p, asked, opened, press, sound } = await open(t, { width, look });
  await p.waitFor(() => document.querySelector('.mn-form'));
  const moves = await p.evaluate(() => [matchMedia('(prefers-reduced-motion: no-preference)').matches, getComputedStyle(document.querySelector('.mn-fan .mn-paper')).animationName]);
  assert.equal(moves[1], moves[0] && look === 'dark' ? 'mn-deal' : 'none');
  await sound('the form');
  await press('Continue');
  assert.deepEqual(await p.evaluate(() => [document.querySelector('.mn-said').textContent, document.activeElement.getAttribute('aria-label')]), ['Who is watching? A first name is enough.', 'Name of the viewer'], 'what is missing is said, and the cursor goes there');
  await guests(p, press);
  await sound('the questions');
  assert.deepEqual(await p.evaluate(() => [document.querySelectorAll('.mn-person').length, document.querySelectorAll('.mn-person [role=radiogroup]').length, document.querySelectorAll('.mn-person [aria-checked=true]').length, document.activeElement.textContent]),
    [2, 6, 0, 'What does everyone feel like?'], 'all viewers and all questions are on one screen');
  assert.match(await p.evaluate(() => document.querySelector('.mn-says').textContent), /^I send your answers to OpenAI, without names, and look the films up at JustWatch\. Details/);
  // The keyboard goes from answer to answer, and nothing is drawn anew under it.
  await p.evaluate(() => { document.querySelector('.mn-person').dataset.same = 'yes'; document.querySelector('.mn-person [role=radio]').focus(); });
  await p.keyboard.press('ArrowRight');
  await p.waitFor(() => document.querySelector('.mn-person [aria-checked=true]')?.textContent === 'Exciting' && document.querySelectorAll('.mn-ask')[1].classList.contains('mn-open'));
  assert.deepEqual(await p.evaluate(() => [document.activeElement.textContent, document.querySelector('.mn-person').dataset.same]), ['Exciting', 'yes']);
  await press('Details');
  await p.waitFor(() => document.querySelector('dialog[open]')?.textContent.includes('No names.'));
  await press('OK');
  await p.waitFor(() => !document.querySelector('dialog[open]'));
  await press('Find films'); // the rest stays open, and anything will do
  await deck(p);
  await sound('the posters');
  assert.deepEqual(asked.map((x) => [x.people[0].mood, x.people[1].mood, x.people[1].minutes]), [['exciting', 'any', 0]]);
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.mn-pick .mn-does > .btn:first-child')].map((b) => [b.innerText, b.classList.contains('flow')])), [['Open Netflix', true], ['Open Netflix', false], ['Open Netflix', false]]);
  await p.evaluate(() => document.querySelector('.mn-turn').focus());
  await p.keyboard.press('Enter');
  await p.waitFor(() => document.querySelector('.mn-turned .mn-back[aria-hidden=false]'));
  assert.match(await p.evaluate(() => document.querySelector('.mn-turned .mn-back').innerText), /Ann\s+You like gentle comedy/);
  await sound('the reasons');
  const [first] = await titles(p);
  await press('Another one');
  await p.waitFor(() => document.querySelector('.mn-pick h2').textContent !== 'Alpine Lanterns');
  assert.notEqual((await titles(p))[0], first);
  assert.equal(asked.length, 1, 'another one is free');
  await press('Open Netflix');
  await p.waitFor(() => document.querySelector('.mn-now h1')?.textContent === 'Enjoy the film');
  assert.equal(opened.length, 1);
  await sound('while they watch');
});

test('The same people as last time are the first button', async (t) => {
  const people = [{ name: 'Ann', age: 18 }, { name: 'Kim', age: 9 }];
  const { p, press, sound } = await open(t, { before: async (act) => {
    await act('group', { people, services: ['Netflix'], country: 'US', seen: [] });
    await act('keep', true);
    await act('find');
    await new Promise((go) => setTimeout(go, 20));
  } });
  await p.waitFor(() => document.querySelector('.mn-again'));
  await sound('last time');
  assert.deepEqual(await p.evaluate(() => [document.querySelector('.movies-page .btn.flow').innerText, !!document.querySelector('.mn-form'), document.querySelector('.mn-again').innerText.replace(/\s+/g, ' ')]).then(([a, b, c]) => [a, b, /Ann .*Kim Up to 9 .*Netflix, in the United States/.test(c)]), ['Same as last time', false, true]);
  await press('Same as last time');
  await p.waitFor(() => document.querySelectorAll('.mn-person').length === 2);
  assert.equal(await p.evaluate(() => document.querySelector('.mn-keep input').checked), true, 'they are remembered already');
});

test('A film list out of reach is not taken for a lack of films, and trying again asks OpenAI nothing', async (t) => {
  const world = { look: (ideas) => ({ picks: [], spare: ideas.map((x) => ({ ...x, why: 'unchecked' })), fault: true }) };
  const { p, asked, press, sound } = await open(t, { world });
  await guests(p, press, [['Ann', 18], ['Kim', 18]]);
  await press('Find films');
  await deck(p);
  await sound('unchecked');
  assert.deepEqual(await p.evaluate(() => [document.querySelector('.notice b').textContent, document.querySelector('.mn-doubt').textContent, document.querySelector('.mn-does .btn').innerText, document.body.innerText.includes('Nothing fits')]),
    ['I can’t reach the film list right now', 'Not checked: look on your service.', 'Copy the title', false]);
  world.look = (ideas) => ({ picks: found(ideas), spare: [], fault: false });
  await press('Try again');
  await p.waitFor(() => !document.querySelector('.notice') && document.querySelector('.mn-go'));
  assert.equal(asked.length, 1);
});

test('With a child watching, a film list out of reach shows no film at all, and the page says why', async (t) => {
  const world = { look: (ideas) => ({ picks: [], spare: ideas.map((x) => ({ ...x, why: 'unchecked' })), fault: true }) };
  const { p, asked, press, sound } = await open(t, { world });
  await guests(p, press);
  await press('Find films');
  await p.waitFor(() => document.body.innerText.includes('I can’t check the age ratings right now'));
  await sound('unchecked for a child');
  assert.deepEqual(await p.evaluate((names) => [document.querySelectorAll('.mn-pick').length, names.some((x) => document.body.innerText.includes(x)), document.querySelector('.movies-page .btn.flow').innerText], FILMS.map((f) => f[0])), [0, false, 'Try again']);
  world.look = (ideas) => ({ picks: found(ideas).slice(0, 2), spare: ideas.slice(2).map((x) => ({ ...x, why: 'unknown' })), fault: false });
  await press('Try again');
  await p.waitFor(() => document.querySelectorAll('.mn-pick').length === 2);
  assert.ok(await p.evaluate(() => document.body.innerText.includes('I left out 3 films: with a child watching')));
  assert.equal(asked.length, 1);
});

test('When nothing fits, he offers to be less strict; when OpenAI is out of reach, he says that', async (t) => {
  const world = { look: (ideas) => ({ picks: [], spare: found(ideas).map((x) => ({ ...x, why: 'long' })), fault: false }) };
  const { p, asked, press, sound } = await open(t, { world });
  await guests(p, press);
  await press('Find films');
  await p.waitFor(() => document.querySelector('.empty b'));
  await sound('nothing fits');
  assert.match(await p.evaluate(() => document.querySelector('.empty').innerText), /^Nothing fits all of you\. Shall I be a little less strict\?\s+Of what I found, 5 are longer than somebody has time for\. Age limits stay as they are\./);
  await press('Yes, a little');
  await deck(p);
  assert.equal(asked.length, 1, 'being less strict is free');
  assert.equal(await p.evaluate(() => document.querySelector('.mn-doubt').textContent), 'Longer than somebody has time for.');
  await press('Change our answers');
  await p.waitFor(() => document.querySelector('.mn-people'));
  world.down = true;
  await p.evaluate(() => document.querySelector('.mn-person [role=radio]').click());
  await press('Find films');
  await p.waitFor(() => /couldn’t reach OpenAI/.test(document.querySelector('.empty')?.innerText));
  await sound('OpenAI out of reach');
  assert.match(await p.evaluate(() => document.querySelector('.empty').innerText), /Your answers are still here\.\s+Change our answers\s+Try again$/);
});

test('The film’s own picture takes the place of the drawing as soon as it is there', async (t) => {
  const { p, press } = await open(t, { world: { picture: (card) => (card.title === 'Orbit City' ? PICTURE : '') } });
  await guests(p, press);
  await press('Find films');
  await deck(p);
  await p.waitFor(() => document.querySelectorAll('.mn-pick img').length === 1);
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.mn-pick')].map((x) => [x.querySelector('h2').textContent, !!x.querySelector('.mn-front img'), !!x.querySelector('.mn-front svg'), x.querySelector('.mn-front strong').textContent === x.querySelector('h2').textContent])),
    [['Alpine Lanterns', false, true, true], ['Orbit City', true, false, true], ['West by Rail', false, true, true]]);
});

test('Every kind of film has a poster of its own, in three colorings, and its title stays inside', async (t) => {
  const { p } = await open(t);
  await p.waitFor(() => document.querySelector('.mn-form'));
  const got = await p.evaluate(async (genres) => {
    const { poster, KINDS } = await import('/home/movie-posters.js').catch(() => import(new URL('home/movie-posters.js', location.href).href));
    const flat = (el) => el.outerHTML.replace(/mp\d+-/g, '');
    const drawn = genres.map((g) => [0, 1, 2].map((n) => flat(poster(g, 5, n).el)));
    const a = poster('space', 5), b = poster('space', 5), ids = [...a.el.querySelectorAll('[id]'), ...b.el.querySelectorAll('[id]')].map((x) => x.id);
    return { missing: genres.filter((g) => !KINDS.includes(g)), kinds: new Set(drawn.flat()).size, ids: new Set(ids).size === ids.length, steady: flat(a.el) === flat(b.el), spare: flat(poster('no such kind', 5).el) === flat(poster('film', 5).el), outside: genres.filter((g) => /href|url\((?!#)/.test(poster(g).el.outerHTML)) };
  }, GENRES);
  assert.deepEqual(got, { missing: [], kinds: GENRES.length * 3, ids: true, steady: true, spare: true, outside: [] });
});

test('A long title is made smaller until it fits its poster', async (t) => {
  const long = [['Supercalifragilisticexpialidocious', 'comedy'], ['The Assassination of a Rather Famous Outlaw by a Coward Who Was His Friend', 'history'], ['Up', 'drama']];
  const world = { look: (ideas) => ({ picks: found(ideas.slice(0, 3).map((x, i) => ({ ...x, title: long[i][0], genre: long[i][1] }))), spare: [], fault: false }) };
  const { p, press } = await open(t, { width: 490, look: 'light', world });
  await guests(p, press);
  await press('Find films');
  await deck(p);
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.mn-pick')].map((x) => {
    const name = x.querySelector('.mn-name'), box = name.getBoundingClientRect(), sheet = x.querySelector('.mn-paper').getBoundingClientRect();
    const range = document.createRange(); range.selectNodeContents(name);
    const words = [...range.getClientRects()];
    return words.every((r) => r.left >= sheet.left && r.right <= sheet.right) && box.height < sheet.height * 0.34;
  })), [true, true, true]);
});

test('After a new key the page asks whether the movie night from before was theirs, without telling what is in it', async (t) => {
  const world = {};
  const { p, press, sound } = await open(t, { world, before: async (act, talk) => {
    await act('group', { people: [{ name: 'Ann', age: 18 }, { name: 'Kim', age: 9 }], services: ['Netflix'], country: 'US', seen: [] });
    await act('consent', true);
    world.key = 'another';
    talk.emit('account-changed');
  } });
  await p.waitFor(() => document.querySelector('.movies-page .notice'));
  await sound('an earlier key');
  assert.deepEqual(await p.evaluate(() => [document.querySelector('.notice b').textContent, (/.*\b(?:Kim|Ann)\b.*/.exec(document.querySelector('.movies-page').innerText) || [''])[0]]), ['I kept a movie night under an earlier OpenAI key', '']);
  await press('That was us');
  await p.waitFor(() => document.querySelector('.mn-again'));
  assert.deepEqual(await p.evaluate(() => [!!document.querySelector('.notice'), /Kim Up to 9/.test(document.querySelector('.mn-again').innerText.replace(/\s+/g, ' '))]), [false, true]);
});
