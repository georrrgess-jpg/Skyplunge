'use strict';
// A video in the tab in front: what may go over the browser link and what may not, a page that has changed meanwhile, and
// the skill that is left of a tutorial, as it is stored and as it is given to somebody else.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { command } = require('../src/main/browser-link/host-wire');
const { LinkPlayer } = require('../src/main/video/player');
const { browser, A } = require('./fake-browser');
const { Skills } = require('../src/main/teach/store');
const know = require('../src/main/video/knowhow');

const TAB = { browser: 'chrome', tabId: 1, origin: 'https://videos.example.org', permission: 'always' };
const PAGE = { ...TAB, doc: 'b5429595-986c-48e5-8c24-940a93cc30bf' };

test('only a question about a video of a page that was read goes to the extension', () => {
  const ask = { op: 'video', tabId: 1, origin: TAB.origin, doc: PAGE.doc, film: { do: 'state' } };
  assert.ok(command(ask));
  assert.throws(() => command({ ...ask, script: 'x' }));
  const { doc, ...without } = ask;
  assert.throws(() => command(without), undefined, doc);
});

test('the extension runs nothing about a video before the page has been read, and nothing that is not on its list', async (t) => {
  const w = browser(t, { stored: { [A]: 'always' }, granted: [`${A}/*`] });
  const early = await w.ask({ op: 'video', tabId: 1, origin: A, doc: PAGE.doc, film: { do: 'state' } });
  assert.equal(early.ok, false);
  const { result } = await w.read();
  const before = w.runs.length;
  const bad = await w.ask({ op: 'video', tabId: 1, origin: A, doc: result.doc, film: { do: 'eval', code: 'x' } });
  assert.equal(bad.ok, false);
  assert.equal(w.runs.length, before, 'nothing ran in the page');
});

test('a page that has changed a little is read once more, and a site that is not allowed says so', async () => {
  const did = [];
  const ch = { read: async () => (did.push('read'), PAGE), video: async (p, film) => { did.push(film.do); if (did.length === 2) throw Object.assign(new Error(''), { code: 'STALE' }); return { key: 'k', at: 3 }; }, end: async () => did.push('end'), close: async () => did.push('close'), tabs: async () => [TAB] };
  const p = new LinkPlayer({}, { ch }, TAB);
  assert.equal((await p.state()).at, 3);
  assert.deepEqual(did, ['read', 'state', 'read', 'state']);
  assert.equal(await p.open(), true);
  ch.tabs = async () => [];
  assert.equal(await p.open(), false, 'the tab is gone, and with it what was read');
  p.close();
  assert.equal(p.film, null);
  const no = new LinkPlayer({}, { ch: { ...ch, read: async () => { throw Object.assign(new Error('x'), { code: 'PERMISSION' }); } } }, TAB);
  await assert.rejects(no.state(), /Allow me on this site/);
  no.close();
});

const HOW = know.proper({ title: 'Warm a photo', program: 'Pixelroom', exe: 'pixelroom', video: { title: 'x', site: 'YouTube', url: 'https://example.com/watch?v=1' }, steps: [
  { id: 's1', does: 'menu', path: ['Colors', 'Warmer'], label: 'Warmer', ways: [['Colors', 'Color Temperature']], ok: ['Warmth'] },
  { id: 's2', does: 'set', label: 'Warmth', value: '35', taste: true }, { id: 's3', does: 'press', label: 'OK' }] });

test('a skill from a video keeps what was learned about each step, on this PC only', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-how-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'skills.json'), store = new Skills(file), s = store.add(know.skillOf(structuredClone(HOW), { s2: '20' }));
  store.close(); // written now, and not in a moment
  assert.deepEqual(s.params.map((p) => [p.label, p.value]), [['Warmth', '20']]);
  const again = new Skills(file).items[0];
  assert.deepEqual(again.how.steps[0].ways, [['Colors', 'Color Temperature']]);
  // Given to somebody else it is made of ordinary lines, without the video and without what things are called here in secret places.
  const text = JSON.stringify(know.shared(again.lines[0], again.how));
  assert.equal(text, JSON.stringify(['press Colors', 'press Color Temperature']));
  assert.throws(() => store.add({ name: 'Broken', lines: ['learned s9 Something'], params: [], wordings: [] }), /no longer known/);
  const last = new Skills(file);
  last.remove(s.id);
  last.close();
  assert.equal(new Skills(file).items.length, 0);
});

test('two clean runs and he knows it by heart; one that had to be put right begins anew', () => {
  const how = structuredClone(HOW);
  know.ranOnce(how, 1);
  assert.equal(know.byHeart(how), false);
  know.ranOnce(how, 0);
  know.ranOnce(how, 0);
  assert.equal(know.byHeart(how), true);
  know.ranOnce(how, 1);
  assert.equal(know.byHeart(how), false);
});
