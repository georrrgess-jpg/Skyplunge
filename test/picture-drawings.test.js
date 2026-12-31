'use strict';
// The design desk with the drawings and free photographs that Bob has: what a source may ask for, that the author is named, that a
// badge hides nothing, and that the critic sees a face that is covered. Rendered in a plain Chromium, as in picture.test.js.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { read } = require('../src/main/craft/picture/page');
const tool = require('../src/main/craft/tools/picture');
const stages = require('../src/main/craft/picture/stage');
const critic = require('../src/main/critic');
const stage = require('./design-stage');

const skip = stage.there ? false : 'no Chromium here';
stages.start = stage.start;
test.after(() => stage.close());
const folder = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-drawings-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const page = (inner, css = '') => `<style>${css}</style><page size="a5" palette="clay" fonts="Fraunces + Onest">${inner}</page>`;
const score = (made, request = '') => critic.measure({ kind: 'picture', request, made, source: '' });

test('drawings and photographs in a source', () => {
  const d = read(page('<draw class="dog" of="brown dog flip"></draw><draw of="cat" look="ink"/><photo class="round" of="night market Hanoi"></photo><draw of="sky night | moon 80 20 6 | mountains 60"/>'));
  assert.deepEqual(d.wrong, []);
  assert.deepEqual(d.wants, ['night market Hanoi']);
  assert.match(d.pages[0].html, /<draw class="dog"[^>]*aspect-ratio[^>]*data-layer="Drawing dog"/);
  assert.match(d.pages[0].html, /data-keep="dog"/);
  assert.match(d.pages[0].html, /<img class="photo round" data-layer="Photo" src="found:0">/);
  const ids = [...d.pages[0].html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'two drawings do not take each other’s colours');
  assert.match(read(page('<draw of="quarterly tax"/>')).wrong.join(), /no drawing of “quarterly tax”.*cat dog/);
  assert.match(read('<page fonts="Bagel Sans + Onest">a</page>').wrong.join(), /“Bagel Sans” is not on this PC/);
  assert.deepEqual(read('<page fonts="Georgia + Segoe UI">a</page>').wrong, []);
  assert.match(read(page('<photo>')).wrong.join(), /needs of=/);
  assert.match(read(page('<draw of="dog" onload="x()"/>')).wrong.join(), /onload/);
});

test('the days of a month stand under their weekdays, whichever day begins the week', () => {
  const grid = (attrs) => {
    const html = read(`<page>${`<month ${attrs}/>`}</page>`).pages[0].html, cells = [];
    for (const m of html.matchAll(/<span class="(wd|day[^"]*)"(?: style="grid-column:span (\d)")?>(?:<b>(\d+)<\/b>)?/g)) for (let i = 0; i < Number(m[2] || 1); i++) cells.push(m[1] === 'wd' ? 'wd' : Number(m[3] || 0));
    return cells.slice(7);
  };
  for (const [of, days] of [['2027-02', 28], ['2028-02', 29], ['2027-03', 31], ['2026-11', 30], ['2100-02', 28]]) for (const [start, first] of [['monday', 1], ['sunday', 0]]) {
    const cells = grid(`of="${of}" start="${start}"`), [y, m] = of.split('-').map(Number);
    assert.equal(cells.length % 7, 0, of);
    assert.equal(Math.max(...cells), days, of);
    cells.forEach((d, i) => { if (d) assert.equal((i + first) % 7, new Date(Date.UTC(y, m - 1, d)).getUTCDay(), `${of} ${d}`); });
  }
  assert.match(read('<page lang="de"><month of="2027-03" marks="14, 25"/></page>').pages[0].html, /März.*Mo|März[^]*day off on/);
  assert.match(read('<page><month of="March"/></page>').wrong.join(), /YEAR-MONTH/);
});

test('something over a face is found, and so is a letter over a dark spot; a badge finds its own place', { skip }, async (t) => {
  const dir = folder(t), dog = '.dog{position:absolute;right:-4cqmin;bottom:-2cqmin;width:80cqmin}.price{position:absolute;right:28cqmin;top:52cqh;width:30cqmin;height:30cqmin;border-radius:50%;background:var(--second);color:#fff}';
  const make = (inner) => tool.make({ source: page(inner, dog), title: 'Dog', options: {}, dir, step() {} });
  const covered = score(await make('<draw class="dog" of="brown dog"/><h1 class="margin t2">Out</h1><div class="price" data-layer="Price"><p class="t4">12</p></div>'));
  assert.ok(covered.findings.some((f) => f.grave && /“price” lies over \d+% of the face or main part of the dog/.test(f.what)), JSON.stringify(covered.findings));
  const made = await make('<draw class="dog" of="brown dog"/><h1 class="margin t2">Out</h1><div class="badge" data-layer="Price"><p class="t4">12</p></div>'), free = score(made);
  assert.ok(!free.findings.some((f) => /lies over|gets lost/.test(f.what)), JSON.stringify(free.findings));
  assert.ok(made.seen[0].keeps[0].covered < 0.02);
  const cut = score(await make('<draw class="dog" of="brown dog" style="right:-40cqmin"/><h1 class="margin t2">Out</h1>'));
  assert.ok(cut.findings.some((f) => /edge of the page cuts off \d+% of the face/.test(f.what)), JSON.stringify(cut.findings));
  const lost = score(await make('<draw class="dog" of="brown dog" style="right:-26cqmin"/><div class="margin"><p class="t5" style="margin-top:52cqmin">Walks in the park with Mia</p></div>'));
  assert.ok(lost.findings.some((f) => /gets lost/.test(f.what)), JSON.stringify(lost.findings));
});

test('a free photograph names its author on the page; without one there is a drawing, and without either the designer hears it', { skip }, async (t) => {
  const dir = folder(t), png = require('../src/main/craft/picture/png'), data = Buffer.alloc(900 * 600 * 4, 90), shot = png.encode({ w: 900, h: 600, data });
  const hit = (x) => ({ title: 'Lighthouse <at> dusk', author: 'A. Writer', licence: 'CC BY 4.0', w: 1800, h: 1200, page: `https://example.org/${x}`, small: 's', large: 'l', by: 'x' });
  const asked = [], ctx = { settings: { get: () => undefined }, parts: { refs: { inside: { finder: { find: async () => ({ list: [hit(1)] }) }, pictures: { get: async () => `data:image/png;base64,${shot.toString('base64')}` } } } } };
  const o = { source: page('<photo of="lighthouse at dusk"><h1 class="margin t2" style="color:#fff">Up</h1>'), title: 'Tour', options: {}, dir, step() {} };
  const made = await tool.make({ ...o, ready: { ctx }, ask: async (q, how) => { asked.push(how.key); return true; } });
  assert.deepEqual(asked, ['photos']);
  assert.ok(made.seen[0].texts.some((x) => /A\. Writer, CC BY 4\.0/.test(x.text) && x.deco));
  assert.match(made.notes.join(), /A\. Writer/);
  const drawn = await tool.make(o);
  assert.match(drawn.tells.join(), /drawing instead of a photo/);
  await assert.rejects(tool.make({ ...o, source: page('<photo of="abstract tax law">') }), (e) => e.mend && /no photo and no drawing/.test(e.message));
});
