'use strict';
// How good and how fast photo search is: 100 searches over 2,000 free photos, with everything as Bob has it, only that
// the page that opens the pictures runs in Chromium and the processes are threads. What came out is in photos-bench.md.
//   node --disable-warning=ExperimentalWarning test/photos-bench.js FOLDER [--fresh]
// FOLDER holds val2017/ and annotations/ of COCO (cocodataset.org/#download, "2017 Val images" and "2017 Train/Val
// annotations"). What Bob fetches is put there too, and what he has made of the photos stays there for the next time.
const fs = require('node:fs');
const path = require('node:path');
const { Photos } = require('../src/main/photos/photos');
const { READY } = require('../src/main/photos/model');
const rig = require('./photos-rig');
const { photos: numbers, things, pairs, known, joined } = require('./photos-bench.json');

const root = path.resolve(process.argv[2] || '.'), at = path.join(root, 'bob-bench'), pictures = path.join(at, 'Pictures'), dir = path.join(at, 'library');
const NOW = Date.UTC(2026, 11, 28, 12);
// Invented: where and when. Six of ten photos know their place, as with a phone.
const CITIES = [['Florence', 'IT', 43.7696, 11.2558], ['Paris', 'FR', 48.8566, 2.3522], ['Berlin', 'DE', 52.52, 13.405], ['Barcelona', 'ES', 41.3874, 2.1686], ['Venice', 'IT', 45.4371, 12.3326], ['London', 'GB', 51.5072, -0.1276], ['Zermatt', 'CH', 46.0207, 7.7491], ['Amsterdam', 'NL', 52.3676, 4.9041], ['New York City', 'US', 40.758, -73.9855], ['Naples', 'IT', 40.8518, 14.2681]];
const factsOf = (i) => ({ city: i % 5 < 3 ? CITIES[(i * 7 + Math.floor(i / 10)) % 10] : null, year: 2012 + ((i * 11 + Math.floor(i / 15)) % 15), month: 1 + ((i * 5 + Math.floor(i / 12)) % 12), day: 1 + (i % 28) });
const mean = (l) => l.reduce((n, x) => n + x, 0) / (l.length || 1), pct = (x) => `${Math.round(x * 100)}%`, ms = (x) => `${x < 10 ? x.toFixed(1) : Math.round(x)} ms`;
const quantile = (l, q) => [...l].sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * q))];

async function main() {
  const ids = numbers.split(' ').map(Number), notes = JSON.parse(fs.readFileSync(path.join(root, 'annotations', 'instances_val2017.json'), 'utf8'));
  const cat = new Map(notes.categories.map((c) => [c.id, c.name])), on = new Map(ids.map((id) => [id, new Set()])), file = (id) => `${String(id).padStart(12, '0')}.jpg`;
  for (const a of notes.annotations) on.get(a.image_id)?.add(cat.get(a.category_id));
  if (process.argv.includes('--fresh')) fs.rmSync(path.join(dir, 'photos.db'), { force: true });
  fs.mkdirSync(pictures, { recursive: true });
  const two = (n) => String(n).padStart(2, '0');
  ids.forEach((id, i) => {
    const f = factsOf(i), to = path.join(pictures, file(id));
    if (!fs.existsSync(to)) fs.writeFileSync(to, rig.withFacts(fs.readFileSync(path.join(root, 'val2017', file(id))), { when: `${f.year}:${two(f.month)}:${two(f.day)} 12:00:00`, model: 'Bench', ...(f.city && { lat: f.city[2], lon: f.city[3] }) }));
  });
  const dark = await rig.darkroom(), make = () => new Photos({ dir, spawn: rig.spawn, darkroom: dark, usual: () => [pictures], safe: rig.safe, fetch, wanted: () => true, faces: () => false, idle: () => 999, plugged: () => true });
  let p = make();
  if (!p.has) {
    const t = Date.now();
    await p.fetchModels('photos');
    if (!p.has) throw new Error(p.at.issue);
    console.log(`Download and getting ready: ${Math.round((Date.now() - t) / 1000)} s; on the disk ${Math.round(READY.photos.reduce((n, f) => n + fs.statSync(p.models.file(f)).size, 0) / 1e6)} MB`);
  }
  await p.ask('numbers');
  if (p.at.numbers.ready < ids.length) {
    const t = Date.now();
    p.kept.scanned = 0;
    if (!p.going) p.tick();
    await p.going;
    const n = p.at.numbers;
    console.log(`Looked at ${n.ready} photos (${n.failed} failed) in ${Math.round((Date.now() - t) / 1000)} s, ${((Date.now() - t) / n.ready).toFixed(0)} ms each`);
  }
  p.close();
  const kept = fs.statSync(path.join(dir, 'photos.db')).size;
  console.log(`Kept: ${(kept / 1e6).toFixed(1)} MB, ${(kept / ids.length / 1000).toFixed(1)} KB for each photo`);

  // The first question, when nothing is loaded yet.
  p = make();
  let t = performance.now();
  const ask = async (said) => { const u = await p.understand(said, null); return { q: u.q, ...(await p.search(u.q)) }; };
  await ask('a red bicycle in front of a wall');
  console.log(`First question, with nothing loaded: ${ms(performance.now() - t)}`);

  const index = new Map(ids.map((id, i) => [file(id), i])), took = [], bad = [], say = process.argv.includes('--all');
  const run = async (said) => {
    const t0 = performance.now(), r = await ask(said);
    await p.ask('pictures', { ids: r.photos.map((x) => x.id) });
    took.push(performance.now() - t0);
    return { list: r.photos.map((x) => index.get(x.name)), r };
  };
  const has = (i, want) => want.every((w) => on.get(ids[i]).has(w));
  const words = (s) => { const out = []; let rest = s; for (const c of [...cat.values()].sort((a, b) => b.length - a.length)) if (` ${rest} `.includes(` ${c} `)) (rest = ` ${rest} `.replace(` ${c} `, ' ').trim()), out.push(c); return out; };
  const table = [];
  const score = async (name, list, fits) => {
    const first = [], right = [];
    for (const q of list) {
      const all = ids.map((_, i) => i).filter((i) => fits(i, q)).length, { list: got, r } = await run(q[0]);
      const hit = got.filter((i) => fits(i, q)).length, could = Math.min(12, all);
      if (!could) { console.log('  nothing to find:', q[0]); continue; }
      first.push(fits(got[0], q) ? 1 : 0), right.push(hit / could);
      if (say || hit / could < 0.5) bad.push(`  ${hit}/${could}  ${q[0]}${say ? `   ${JSON.stringify({ t: r.q.text, w: r.q.when?.label, at: r.q.where?.name, p: r.q.people })}` : ''}`);
    }
    table.push([name, list.length, pct(mean(first)), pct(mean(right))]);
  };
  await score('one thing', things, (i, q) => has(i, words(q[1])));
  await score('two things together', pairs, (i, q) => has(i, words(q[1])));
  await score('with a time, a place or no people', joined, (i, [, w, m]) => {
    const f = factsOf(i);
    return has(i, words(w)) && (!m.land || f.city?.[1] === m.land) && (!m.town || f.city?.[0] === m.town) && (!m.year || f.year === m.year) && (!m.months || m.months.includes(f.month)) && (!m.since || f.year >= m.since) && (!m.until || f.year <= m.until) && (!m.nobody || !on.get(ids[i]).has('person'));
  });
  console.log('\nsearches | how many | the first is right | right among the twelve (of those there are)');
  for (const r of table) console.log(r.join(' | '));
  const place = [];
  for (const [said, i] of known) place.push((await run(said)).list.indexOf(i));
  console.log(`one certain photo, by a sentence | ${known.length} | in front ${pct(mean(place.map((x) => +(x === 0))))} | among the first three ${pct(mean(place.map((x) => +(x >= 0 && x < 3))))} | on the wall ${pct(mean(place.map((x) => +(x >= 0))))}`);
  console.log(`\nFrom the sentence to the twelve small pictures, ${took.length} searches: half within ${ms(quantile(took, 0.5))}, 95 of 100 within ${ms(quantile(took, 0.95))}, the slowest ${ms(Math.max(...took))}`);

  // Without people, by itself, and what is wrongly left out.
  let wall = [], alone = (await p.understand('without people')).q, r = await p.search(alone, { most: 2000 });
  const person = (i) => on.get(ids[i]).has('person'), free = ids.filter((_, i) => !person(i)).length;
  wall = r.photos.map((x) => index.get(x.name));
  console.log(`“Without people”: ${r.all} photos, on ${pct(mean(wall.map((i) => +person(i))))} of them COCO knows of somebody (often far away); ${pct(wall.filter((i) => !person(i)).length / free)} of those without people are kept. Among the first twelve with somebody: ${wall.slice(0, 12).filter(person).length}`);
  r = await p.search((await p.understand('photos with people')).q, { most: 2000 });
  console.log(`“With people”: ${r.all} photos, ${pct(mean(r.photos.map((x) => +person(index.get(x.name)))))} right`);
  if (bad.length) console.log(`\n${say ? 'Each' : 'Less than half right'}:\n${bad.join('\n')}`);

  if (process.argv.includes('--doubles')) await doubles();
  if (process.argv.includes('--faces')) await faces();
  p.close();
  await dark.close();

  /** Stand-ins: 100 of the photos once more in four versions each, as phones, messengers and editors make them. */
  async function doubles() {
    const { lookOf, same } = require('../src/main/photos/same'), rows = p.at.numbers.ready, seen = async (bytes) => { const got = await dark.photo({ bytes, most: 400 }); return { w: got.w, h: got.h, look: lookOf(got.gray), vector: await p.eyes.ask('see', { dir: p.models.dir, views: got.views }, 60e3), sure: false }; };
    const dot = (a, b) => a.reduce((n, x, i) => n + x * b[i], 0), VERSIONS = { 'smaller, as a messenger sends it': { most: 400, quality: 0.6 }, 'cut a little': { cut: 0.03 }, brighter: { light: 1.25 }, 'turned by two degrees': { turn: 2, cut: 0.03 } };
    const found = Object.fromEntries(Object.keys(VERSIONS).map((k) => [k, 0]));
    for (let i = 0; i < 100; i++) {
      const bytes = new Uint8Array(fs.readFileSync(path.join(pictures, file(ids[i * 19])))), a = await seen(bytes);
      for (const [name, how] of Object.entries(VERSIONS)) { const b = await seen(await dark.again(bytes, how)); found[name] += same(a, b, dot(a.vector, b.vector)); }
    }
    console.log(`\nNearly the same, of 100 photos in another version each: ${Object.entries(found).map(([k, n]) => `${k} ${n}`).join(', ')}`);
    const t0 = performance.now(), groups = await p.ask('alike', {}, 120e3);
    console.log(`Among the ${rows} photos themselves he finds ${groups.length} groups in ${ms(performance.now() - t0)}: ${groups.slice(0, 12).map((g) => g.map((x) => x.name.replace(/^0+|\.jpg$/g, '')).join('+')).join(', ')}`);
  }
  /** Stand-ins as well: there are no named faces here. Different photos nearly always show different people, and the same photo in
   *  another version the same ones; how he does with one person over the years is not measured by this. */
  async function faces() {
    const { Faces } = require('../src/main/photos/faces');
    await p.fetchModels('faces');
    if (!p.models.has('faces')) throw new Error(p.at.issue);
    const f = new Faces({ file: path.join(at, 'faces.bin'), safe: rig.safe }), look = async (bytes) => p.eyes.ask('faces', { dir: p.models.dir, big: (await dark.photo({ bytes, most: 400, faces: 1280, only: 'faces' })).big }, 60e3);
    f.clear();
    let n = 0, many = 0, took0 = 0, again = 0, tried = 0;
    const some = ids.filter((_, i) => person(i)).slice(0, 400);
    for (const id of some) { const bytes = new Uint8Array(fs.readFileSync(path.join(pictures, file(id)))), t0 = performance.now(), got = await look(bytes); took0 += performance.now() - t0; f.add(id, got); n += got.length; many += got.length > 0; }
    f.tidy();
    const wrong = f.list().filter((g) => g.n > 1), mixed = wrong.reduce((x, g) => x + g.n, 0);
    console.log(`\nFaces: ${n} on ${many} of ${some.length} photos with people, ${Math.round(took0 / some.length)} ms each. ${mixed} photos (${pct(mixed / many)}) share a group with another photo, where nearly every one should stand alone: ${wrong.slice(0, 8).map((g) => f.of(g.id).join('+')).join(', ')}`);
    for (const id of some.filter((x) => (f.photos.get(x) || []).length === 1).slice(0, 100)) {
      const got = await look(await dark.again(new Uint8Array(fs.readFileSync(path.join(pictures, file(id)))), { light: 0.75, turn: 8, cut: 0.04, most: 520 })), was = f.photos.get(id)[0].group;
      tried++;
      if (!got.length) continue;
      f.add(1e9 + id, got);
      again += f.photos.get(1e9 + id).some((x) => x.group === was);
      f.forget([1e9 + id]);
    }
    console.log(`The same face again, darker, turned by eight degrees and smaller: in its group ${again} of ${tried}`);
    f.clear();
  }
}
main().catch((e) => (console.error(e), process.exit(1)));
