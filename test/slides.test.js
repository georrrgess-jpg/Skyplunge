'use strict';
// Presentations: the source is read, laid out, written as a PowerPoint file, drawn as pages, measured by the critic, and made
// through the whole chain with a pretend model and a pretend printer.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { parse, number, plain, proper } = require('../src/main/craft/slides/source');
const { build, check } = require('../src/main/craft/slides/deck');
const { LAYOUTS, NEEDS } = require('../src/main/craft/slides/layouts');
const { THEMES, theme, palette, contrast, mix } = require('../src/main/craft/slides/themes');
const { ICONS } = require('../src/main/craft/slides/icons');
const { ART } = require('../src/main/craft/slides/art');
const { pptx } = require('../src/main/craft/slides/pptx');
const { deckPage, sheetPage } = require('../src/main/craft/slides/page');
const { set } = require('../src/main/craft/slides/print');
const { brief } = require('../src/main/craft/slides/brief');
const zip = require('../src/main/library/zip');
const tool = require('../src/main/craft/tools/slides');
const critic = require('../src/main/critic');

const DECKS = path.join(__dirname, 'decks'), names = fs.readdirSync(DECKS).filter((f) => f.endsWith('.deck')), deck = (n) => fs.readFileSync(path.join(DECKS, `${n}.deck`), 'utf8');
const files = (buffer) => { const z = zip.open(buffer); return Object.fromEntries(z.names.map((n) => [n, z.text(n)])); };

/** Whether every tag is closed in its order: enough to find a slip in what is put together by hand. */
function whole(xml) {
  const open = [], bare = xml.replace(/<\?[^>]*\?>|<!--[\s\S]*?-->/g, '');
  assert.ok(!/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);)/i.test(bare), 'a bare &');
  for (const [, end, name, , self] of bare.matchAll(/<(\/?)([\w:.-]+)((?:\s+[\w:.-]+="[^"<]*")*)\s*(\/?)>/g)) {
    if (end) assert.equal(open.pop(), name); else if (!self) open.push(name);
  }
  assert.deepEqual(open, []);
  assert.equal((bare.match(/</g) || []).length, [...bare.matchAll(/<(\/?)([\w:.-]+)((?:\s+[\w:.-]+="[^"<]*")*)\s*(\/?)>/g)].length, 'a tag that is no tag');
}

test('the source is read into slides, and a slip is told so that it can be mended', () => {
  const { deck: d, slides, faults } = parse('theme: night\n\n== points\ntitle: One\n- a | b\n  - c\n- d\nnotes: first\nsecond\n\n== chart\ntitle: Two\n| x | y |\n|---|---|\n| 1 | 2,5 |\n');
  assert.deepEqual(faults, []);
  assert.equal(d.theme, 'night');
  assert.deepEqual(slides[0].items.map((i) => [i.parts, i.under.length]), [[['a', 'b'], 1], [['d'], 0]]);
  assert.equal(slides[0].notes, 'first\nsecond');
  assert.equal(slides[1].rows.length, 2);
  for (const [source, say] of [['', /no slides/], ['== pointz\ntitle: x', /no such layout.*cover/], ['theme: lilac\n== cover\ntitle: x', /no theme "lilac"/], ['== chart\ntitle: x', /table of at least 3 rows/], ['== chart\ntitle: x\n| a | b |\n| c | many |\n| d | 2 |', /"many".*no number/], ['== compare\ntitle: x\n# One\n- a', /2 parts/], ['== table\ntitle: x\n| a | b |\n| c |', /different numbers/], ['== points\ntitle: x\ncolour: red\n- a\n- b', /no field "colour"/], ['== cover\ntitle: x\nart: dragon', /no art "dragon"/]]) assert.match(check(source).join('\n'), say);
});

test('numbers and marks are read as people write them', () => {
  for (const [cell, n] of [['1,250', 1250], ['12 %', 12], ['€3.4', 3.4], ['2,5', 2.5], ['1.250,5', 1250.5], ['−4', -4], ['many', null], ['', null]]) assert.equal(number(cell), n, cell);
  assert.equal(plain('**H~2~O** and *m^2^*'), 'H2O and m2');
  assert.equal(proper('"Yes" -- 5 km', 'en'), '“Yes” – 5\u00a0km');
  assert.equal(proper('"Ja"', 'de'), '„Ja“');
});

test('there are layouts, themes, icons and drawings enough, and the brief names every one', () => {
  assert.ok(Object.keys(LAYOUTS).length >= 14 && Object.keys(THEMES).length >= 10 && Object.keys(ICONS).length >= 60);
  assert.deepEqual(Object.keys(LAYOUTS).sort(), Object.keys(NEEDS).sort());
  assert.ok(brief.length < 14000, `${brief.length}`);
  for (const k of [...Object.keys(LAYOUTS), ...Object.keys(THEMES), ...Object.keys(ART)]) assert.ok(new RegExp(`\\b${k}\\b`).test(brief), k);
  const example = brief.slice(brief.indexOf('theme: harbour\n'), brief.indexOf('\n- "field'));
  assert.deepEqual(check(example), []);
});

test('text can be read on every ground of every theme, also turned to dark or light and with their own colour', () => {
  for (const name of Object.keys(THEMES)) for (const dark of [null, true, false]) for (const accent of ['', 'FFE600', '101010']) {
    const t = theme(name, { dark, accent });
    for (const ground of ['bg', 'deep', 'accent']) { const p = palette(t, ground); for (const c of ['ink', 'soft', 'a1']) assert.ok(contrast(mix(p.ground.hex, p[c].hex, p[c].alpha ?? 1), p.ground.hex) >= 4.3, `${name} ${dark} ${accent} ${ground} ${c}`); }
  }
});

for (const n of names) test(`${n}: builds, fits, and is as good as the critic can measure`, () => {
  const source = fs.readFileSync(path.join(DECKS, n), 'utf8');
  assert.deepEqual(check(source), []);
  const built = build(source), { findings, score } = critic.measure({ kind: 'slides', source, request: '', now: new Date(2026, 2, 1) }); // the weekdays in them are those of 2026
  assert.ok(score >= 9.3, JSON.stringify(findings));
  const inside = files(pptx(built));
  for (const [name, data] of Object.entries(inside)) if (/\.(?:xml|rels)$/.test(name)) whole(data.toString('utf8'));
  // Each part that is spoken of is there, and each part has its kind.
  const kinds = inside['[Content_Types].xml'].toString();
  for (const [name, data] of Object.entries(inside)) if (name.endsWith('.rels')) for (const [, target, mode] of data.toString().matchAll(/Target="([^"]+)"( TargetMode="External")?/g)) {
    if (mode) continue;
    const from = path.posix.dirname(path.posix.dirname(name)), to = target.startsWith('/') ? target.slice(1) : path.posix.normalize(path.posix.join(from, target));
    assert.ok(inside[to], `${name} -> ${to}`);
  }
  for (const name of Object.keys(inside)) if (name.endsWith('.xml') && !name.startsWith('[')) assert.ok(kinds.includes(`/${name}`), name);
  built.slides.forEach((s, i) => {
    const xml = inside[`ppt/slides/slide${i + 1}.xml`].toString(), ids = [...xml.matchAll(/<p:cNvPr id="(\d+)"/g)].map((m) => m[1]);
    assert.equal(new Set(ids).size, ids.length, 'an id twice');
    assert.equal((xml.match(/<p:graphicFrame>/g) || []).length, s.all.filter((e) => e.t === 'chart' || e.t === 'table').length);
    if (s.all.some((e) => e.ph)) assert.match(xml, /<p:ph type="(?:title|ctrTitle|body)"/);
    for (const [, descr] of xml.matchAll(/<p:graphicFrame>.*?<p:cNvPr [^>]*?(?:descr="([^"]*)")?\/?>/g)) assert.ok(descr !== undefined && descr.length > 3, 'a chart or table without words for those who cannot see it');
    if (s.notes) assert.ok(inside[`ppt/notesSlides/notesSlide${i + 1}.xml`] || Object.keys(inside).some((k) => k.startsWith('ppt/notesSlides/notesSlide')));
  });
  const html = deckPage(built);
  assert.ok(!/NaN|undefined|\[object/.test(html + Object.entries(inside).filter(([k]) => k.endsWith('.xml')).map(([, v]) => v).join('')), 'a hole in what is written');
  assert.ok(sheetPage(built, {}).html.length > 1000);
});

test('every layout can be laid out, also with little and with much, and nothing leaves the slide', () => {
  const words = (n) => Array.from({ length: n }, (_, i) => ['water', 'takes', 'the', 'shortest', 'way', 'downhill'][i % 6]).join(' ');
  const of = (layout, much) => {
    const need = NEEDS[layout], out = [`== ${layout}`], k = much ? 9 : 2;
    for (const f of need.fields || []) out.push(`${f}: ${words(much ? 11 : 2)}`);
    const n = (range) => range[much ? 1 : 0];
    if (need.items && layout === 'tree') out.push('- Top', ...Array.from({ length: much ? 5 : 2 }, (_, i) => `  - ${words(2)} ${i}\n    - ${words(3)}`));
    else if (need.items && layout === 'flow') out.push(...Array.from({ length: much ? 7 : 2 }, (_, i) => `- box ${i} -> box ${i + 1} | ${much ? 'then' : ''}`));
    else if (need.items) out.push(...Array.from({ length: n(need.items) }, (_, i) => `- ${words(much ? 3 : 1)} ${i} | ${words(k)}`));
    if (need.groups || need.parts) out.push(...Array.from({ length: Math.min(n(need.groups || need.parts), 6) }, (_, i) => `# ${words(2)} ${i}\n- ${words(k)}\n- ${words(3)}`));
    if (need.rows) out.push('| a | b | c |', ...Array.from({ length: much ? 8 : need.rows }, (_, i) => `| row ${i} | ${i * 7} | ${i + 2} |`));
    return out.join('\n');
  };
  for (const layout of Object.keys(LAYOUTS)) for (const much of [false, true]) for (const size of layout === 'poster' ? ['a1', 'a1 upright', 'a0'] : ['16:9', '4:3']) {
    const source = `size: ${size}\n${of(layout, much)}`;
    assert.deepEqual(check(source), [], layout);
    const [s] = build(source).slides;
    for (const e of s.all) if (e.w !== undefined && !e.turn && e.role !== 'art') assert.ok(e.x >= -1 && e.y >= -1 && e.x + e.w <= s.W + 1 && e.y + e.h <= s.H + 1, `${layout} ${much} ${size}: ${e.t} ${e.role} ${[e.x, e.y, e.w, e.h].map(Math.round)}`);
    const found = critic.measure({ kind: 'slides', source }).findings.filter((f) => /on top of each other|over the edge|hardly stands out/.test(f.what));
    assert.deepEqual(found, [], `${layout} ${much} ${size}`);
  }
});

test('the critic finds what a designer would find', () => {
  const bad = `theme: harbour\n== points\ntitle: Introduction\n${Array.from({ length: 7 }, () => `- ${'many words that nobody can read while somebody is speaking to them at the same time '.repeat(3)}`).join('\n')}\n== points\ntitle: Results\n- TODO\n- more\n== chart\ntitle: Data\n| a | b |\n| c | 1 |\n| d | 2 |\n== points\ntitle: Results\n- a\n- b\n== close\ntitle: Thank you!`;
  const { findings, score } = critic.measure({ kind: 'slides', source: bad, request: 'a presentation with 12 slides and speaker notes' }), all = findings.map((f) => f.what).join('\n');
  for (const want of [/only the topic/, /words are too many/, /where its numbers come from/, /only says thank you/, /asked for 12 slides, there are 5/, /speaker notes/, /filler/, /been there before/, /without a cover/, /too many points/]) assert.match(all, want);
  assert.ok(score < 2);
  assert.match(critic.rubric('slides', 'x'), /coach/);
});

test('a picture is only taken when they spoke of it', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-slides-')), file = path.join(dir, 'mill.png');
  fs.writeFileSync(file, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
  const source = `== picture\npicture: ${file} | The mill\ntitle: The mill still turns`;
  assert.throws(() => build(source), (e) => e.mend && /not given to you/.test(e.message));
  const built = build(source, { allowed: `make a slide with ${file}` });
  assert.ok(Object.keys(files(pptx(built))).some((k) => /ppt\/media\/.*\.png$/.test(k)));
});

test('the tool makes the file, the PDF and one picture to look at, and a failing printer does not cost the deck', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-slides-')), seen = [];
  const before = set.printer;
  try {
    const write = (kind) => async (page, to) => { assert.match(fs.readFileSync(page, 'utf8'), /Why do/); seen.push(kind); fs.writeFileSync(to, 'x'); };
    set.printer = { pdf: write('pdf'), png: write('png') };
    const made = await tool.make({ source: deck('volcanoes'), title: 'Volcanoes', dir });
    assert.deepEqual(made.files.map((f) => f.name), ['Volcanoes.pptx', 'Volcanoes.pdf']);
    assert.deepEqual(made.pictures.map((p) => path.basename(p)), ['sheet1.png']);
    assert.deepEqual(seen, ['pdf', 'png']);
    assert.equal(made.facts.slides, 8);
    assert.equal(tool.open(made), made.files[0].path);
    const no = async () => { throw new Error('no printer'); };
    set.printer = { pdf: no, png: no };
    const quiet = console.error; console.error = () => {};
    const poor = await tool.make({ source: deck('club'), title: 'Club', dir });
    console.error = quiet;
    assert.deepEqual(poor.files.map((f) => f.name), ['Club.pptx']);
    assert.match(poor.notes.join(' '), /no PDF/);
  } finally { set.printer = before; }
});

test('through the whole chain: a deck is made, sent back by the critic, and changed later without touching the other slides', async () => {
  const { make } = require('../src/main/craft/maker'), craft = require('../src/main/craft'), before = set.printer, folder = () => fs.mkdtempSync(path.join(os.tmpdir(), 'bob-slides-'));
  const draw = async (page, to) => fs.writeFileSync(to, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
  set.printer = { pdf: draw, png: draw };
  try {
    const weak = deck('volcanoes').replace('title: Thick magma explodes, thin magma flows', 'title: Results'), asked = [];
    const replies = [`title: Volcanoes\n\`\`\`\n${weak}\n\`\`\``, 'score: 7\nwrong: the title of slide 5\n```change\n<<<<\ntitle: Results\n====\ntitle: Thick magma explodes, thin magma flows\n>>>>\n```', 'score: 9\nwrong: nothing\ndone Your eight slides on volcanoes are ready.'];
    const first = await make({ tool, request: 'a presentation about volcanoes', dir: folder(), rounds: 2, critic, craft, think: async (input) => { asked.push(JSON.stringify(input)); return replies.shift(); } });
    assert.match(asked[1], /names only the topic/);
    assert.equal(first.source.trim(), deck('volcanoes').trim());
    assert.ok(tool.follows('make it a darker theme', first));
    const later = ['```change\n<<<<\ntheme: school\n====\ntheme: school\nmode: dark\n>>>>\n```', 'score: 9\nwrong: nothing\ndone It is dark now.'];
    const second = await make({ tool, request: 'make it a darker theme', project: { title: 'Volcanoes', source: first.source }, dir: folder(), rounds: 1, critic, craft, think: async () => later.shift() });
    assert.equal(second.source.replace('mode: dark\n', '').trim(), first.source.trim());
    assert.ok(second.files.some((f) => f.path.endsWith('.pptx')));
  } finally { set.printer = before; }
});
