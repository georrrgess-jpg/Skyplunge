'use strict';
// Pictures for whatever is made: slides, documents, designs, pages for the web. Bob has some two hundred drawings of his own
// (../art/scene.js), which need nobody and cost nothing, and he finds free photographs in the open collections (../refs), of
// which only the search words leave the PC, after one yes that counts from then on. A place for a picture never stays empty:
// where no photo can be had, a drawing that fits stands there.
//
//   fox.jpg                      a file that lies beside the source, or a whole path
//   photo: red fox in snow       a free photograph; its author and licence come along and have to be shown
//   draw: dog brown flip         one thing on its own, with nothing behind it. People: woman red long blond hair, man beard hat
//   scene: sky sunset | sun 70 45 7 | mountains 58 purple | sea 62 | boat 30 74 16       a whole picture, see GUIDE there
const { late } = require('../late');
const fs = require('fs');
const path = require('path');
const { paint, readItem } = late(() => require('../art/scene'));
const { plan } = late(() => require('../refs/words'));
const { seemly } = late(() => require('../refs/find'));
const { sizeOf } = late(() => require('../office/figures'));
const stage = late(() => require('./picture/stage'));
const { allowed: mayRead } = require('./picture/files');

/** Fills their place, but nobody wants them by themselves. */
const NOT_ALONE = new Set(['panes', 'mirrorglass', 'pendant', 'counter', 'basin', 'branch', 'roof', 'fence', 'picture', 'stonebridge', 'oak', 'fir', 'ship', 'daisy']);
const boxes = () => require('./drawings');
const names = () => Object.keys(boxes()).filter((n) => !NOT_ALONE.has(n));
/** What the model may ask for, in few words. */
const list = () => names().join(' ');

const STYLES = { flat: 'flat', paint: 'paint', papercut: 'papercut', watercolour: 'watercolour', watercolor: 'watercolour', ink: 'ink', pencil: 'pencil' };
let count = 0;
/** Several drawings on one page must not take each other's gradients. */
const own = (svg) => { const p = `d${++count}-`; return svg.replace(/\bid="([^"]+)"/g, `id="${p}$1"`).replace(/url\(#([^)]+)\)/g, `url(#${p}$1)`).replace(/href="#([^"]+)"/g, `href="#${p}$1"`); };

/** Words that mean another thing as part of a name: "hot dog", "star anise", "mouse pad". */
const COMPOUND = /\b(?:hot dogs?|catwalks?|cat ?fish|mouse ?(?:pads?|mats?)|computer mouse|star(?:t|ch|ting|ed)\b|key ?(?:boards?|words?|notes?|points?|figures?|facts?)|bookings?|table of|tables? (?:shows?|and)|watch(?:es|ing)? (?:tv|over)|bear(?:s|ing)? (?:in mind|with)|duck ?tape|bat(?:s|ting)? (?:average|for)|pitcher|face ?book|tree diagram|family tree|heart (?:rate|attack|disease)|rock (?:music|band|concert|climbing)|light(?:ing)? design)\b/gi;
const BREEDS = { retriever: 'dog', labrador: 'dog', spaniel: 'dog', poodle: 'dog', terrier: 'dog', dachshund: 'dog', beagle: 'dog', collie: 'dog', tabby: 'cat', stallion: 'horse', bike: 'bicycle', cyclist: 'bicycle', ferry: 'boat', locomotive: 'train', seagull: 'bird', sparrow: 'bird', trout: 'fish', salmon: 'fish', cappuccino: 'cup', espresso: 'cup', muffin: 'cupcake', bouquet: 'vase' };
const PEOPLE = /^(?:person|people|men|women|man|woman|kids?|child(?:ren)?|boys?|girls?|face|portrait|bust)$/;

/**
 * Which of the drawings the words are about: the first thing that is named and that there is, the last word of a name before the
 * others ("sheep dog" is a dog). @returns { name, words: what else was said, such as a colour } or null
 */
function thing(text, { people = false } = {}) {
  const all = String(text).toLowerCase().replace(COMPOUND, ' ').replace(/['’]s\b/g, '').match(/[a-z]+/g) || [];
  for (let i = 0; i < all.length; i++) {
    const two = readItem(`${all[i]}${all[i + 1] || ''}`).name, one = BREEDS[all[i]] || readItem(all[i]).name, box = boxes();
    const name = all[i + 1] && Object.hasOwn(box, two) ? two : one;
    if (name === 'bowl' && all[i + 1] === 'of' && !/^(?:fruits?|apples?|oranges?|cherries|grapes|berries)$/.test(all[i + 2] || '')) continue; // the drawing is one of fruit, and that is no soup
    if (!Object.hasOwn(box, name) || NOT_ALONE.has(name) || (!people && (PEOPLE.test(name) || PEOPLE.test(all[i])))) continue;
    // "a dog park", "a coffee table": the thing itself is the word behind it.
    const next = name === one && all[i + 1] ? readItem(all[i + 1]).name : '';
    if (next && Object.hasOwn(box, next) && !NOT_ALONE.has(next) && !PEOPLE.test(next)) continue;
    return { name, spoken: all[i], words: all.filter((w, k) => k !== i && !(name === two && k === i + 1)) };
  }
  return null;
}

/**
 * One thing on its own, cut to its edges.
 * @param what "dog", "dog brown flip", "a small brown dog"  @returns { svg, w, h, name, main: [x, y, w, h] in parts of one: where its face is } or null
 */
function drawn(what, { style = 'flat' } = {}) {
  const t = thing(what, { people: true });
  if (!t) return null;
  const words = String(what).toLowerCase().match(/#[0-9a-f]{3,8}\b|[a-z]+/g) || [], looks = words.filter((w) => w !== t.spoken && !/^(?:a|an|the|of|with|and|in|on|small|big|large|happy|cute|little)$/.test(w)).join(' ');
  const { svg } = paint(`${t.name === 'person' ? t.spoken : t.name} 50 84 60 ${looks}`, { w: 800, h: 400, clear: true, medium: STYLES[style] || 'flat' });
  const [x, y, w, h] = boxes()[t.name], flip = /\bflip\b/.test(looks), X = flip ? 200 - x - w : x, room = 1.2, view = [X - room, y - room, w + room * 2, h + room * 2].map((n) => Math.round(n * 100) / 10);
  const cut = own(svg).replace(/<svg\b[^>]*>/, (tag) => `${tag.replace(/\s(?:viewBox|width|height|preserveAspectRatio)="[^"]*"/g, '').slice(0, -1)} viewBox="${view.join(' ')}" width="${view[2]}" height="${view[3]}">`);
  return { svg: cut, w: view[2], h: view[3], name: t.name, main: h > w * 0.8 ? [0.1, 0, 0.8, 0.6] : [0, 0, 1, 0.8] };
}

/** A whole picture. @param script see GUIDE in ../art/scene.js  @returns { svg, w, h, name } or null when it is not understood */
function scene(script, { w = 1600, h = 900, style = '' } = {}) {
  const k = 1200 / Math.max(w, h), size = { w: Math.round(w * k), h: Math.round(h * k) }, got = paint(String(script).replace(/\s*[|;]\s*/g, ' | '), { ...size, medium: STYLES[style] || 'flat' });
  return got.count > 1 || (got.count && !got.unknown.length) ? { svg: own(got.svg), ...size, name: 'picture' } : null;
}

const NIGHT = /\b(?:night|stars?|moon|sleep|dark|space|astronom\w*)\b/i, WINTER = /\b(?:winter|snow\w*|ice|ski\w*|christmas|cold)\b/i, EVENING = /\b(?:sunset|evening|dusk|dinner|sunrise|dawn|morning)\b/i, SEA = /\b(?:sea|ocean|beach|coast|island|surf\w*|sail\w*|harbou?r|swim\w*|ferry|marine)\b/i, HIGH = /\b(?:mountains?|hik\w*|alps|peaks?|climb\w*|valley|summit|trail)\b/i, TOWN = /\b(?:city|town|urban|streets?|downtown|office|buildings?|metro|skyline|neighbou?rhood)\b/i;
const OUT = /^(?:horse|cow|deer|house|cabin|barn|windmill|tent|bicycle|church|castle|tractor|elephant|giraffe|zebra|lion|camel|palm|tree|balloon)$/;
const GREEN = /\b(?:gardens?|parks?|fields?|farm\w*|meadows?|countryside|village|allotments?|plants?|trees?|woods?|forests?|spring|picnic|camp\w*|nature)\b/i;
/**
 * A picture for words that were meant for a photograph, when there is none: the thing they name, in the surroundings that go with
 * it. @returns as scene(), or null when nothing in the words can be drawn
 */
function instead(words, size = {}) {
  const { paper = '', spot = '' } = size;
  const t = thing(words), text = String(words), time = NIGHT.test(text) ? 'night' : WINTER.test(text) ? 'winter' : EVENING.test(text) ? 'sunset' : 'day';
  const sky = `sky ${time} | ${time === 'night' ? 'moon 78 22 6' : time === 'sunset' ? 'sun 72 44 7' : 'sun 80 20 5 | clouds 3'}`;
  const flat = (size.w || 16) / (size.h || 9), land = SEA.test(text) ? 'sea 62' : TOWN.test(text) ? 'city 66 | street 80' : HIGH.test(text) ? 'mountains 56 | hills 68 | ground 76' : GREEN.test(text) ? 'hills 60 | ground 70 | grass 82' : time === 'winter' ? 'mountains 56 | ground 70 #eef4fb' : t?.name === 'lighthouse' ? 'sea 62' : time === 'sunset' && t && OUT.test(t.name) ? 'hills 62 | ground 74' : '';
  if (t && !/^(?:sea|city)$/.test(t.name)) {
    const [, , w, h] = boxes()[t.name], fits = Math.min(62, (62 * flat * 100) / ((w / h) * 100)), dry = /^(?:whale|boat|fish|shark|dolphin|octopus|jellyfish|seahorse|seal|seaturtle|submarine|mermaid)$/.test(t.name);
    // On nothing: in the middle of a round field, as large as that allows. The box says where it lies when it is drawn 60 high at 84.
    const [, top, , tall] = boxes()[t.name], r = 40 * Math.min(1, flat), k = (1.42 * r) / Math.max(w, tall), foot = 50 + (tall * k) / 2 - (top + tall - 84) * k;
    return scene(dry ? `${sky} | sea 56 | ${t.name} 50 84 ${Math.round(fits)}` : land ? `${sky} | ${land} | ${t.name} 50 90 ${Math.round(fits)}` : `paper ${paper} | circle 50 50 ${r.toFixed(1)} ${spot} | ${t.name} 50 ${foot.toFixed(1)} ${(60 * k).toFixed(1)}`, size);
  }
  return land || NIGHT.test(text) || EVENING.test(text) ? scene(`${sky} | ${land || 'mountains 60 | hills 74'}${GREEN.test(text) ? ' | scatter 7 tree 5 74 90 14 22' : HIGH.test(text) ? ' | scatter 9 pine 4 78 92 14 20' : SEA.test(text) ? ' | boat 34 74 14' : ''}`, size) : null;
}

// --- photographs ---------------------------------------------------------------------------------------------------------
const QUESTION = 'May I look for free photos in open picture collections? Only the search words leave your PC. From then on I do that without asking.';
const chosen = new Map(); // words: what was taken, so that the next version keeps its photos
const KEEP = 40;
const extOf = (data) => /^data:image\/(\w+)/.exec(data)?.[1].replace('jpeg', 'jpg') || '';

/** @returns { data: Buffer, ext, w, h, credit, page } or null */
async function photo(asked, { ctx, signal, wide = true, taken = new Set() }) {
  const words = String(asked).replace(/\S+@\S+|\+?\d[\d ()/-]{5,}|https?:\/\/\S+/g, ' ').trim(); // nothing of theirs goes along to a collection
  const key = `${wide ? 'w' : 'h'}|${String(words).toLowerCase().trim()}`, had = chosen.get(key);
  if (had && !taken.has(had.page)) { taken.add(had.page); return had; }
  const { finder, pictures } = ctx?.parts?.refs?.inside || {};
  if (!finder || !pictures) return null;
  const { list: hits } = await finder.find(plan(words, 'photo'), { kind: 'photo', signal }).catch((e) => { if (signal?.aborted) throw e; return { list: [] }; });
  const good = hits.filter((x) => seemly(x) && x.w >= 1000 && !taken.has(x.page)), shape = (x) => (wide ? x.w >= x.h * 1.15 : x.h >= x.w * 0.95);
  for (const x of [...good.filter(shape), ...good.filter((v) => !shape(v))].slice(0, 5)) {
    const got = await pictures.get(x.large || x.small, { large: true, signal }).catch((e) => { if (signal?.aborted) throw e; return ''; }), ext = extOf(got);
    if (!/^(?:jpg|png)$/.test(ext)) continue; // Office takes no others
    const out = { data: Buffer.from(got.split(',')[1], 'base64'), ext, w: x.w, h: x.h, credit: `${x.title}, ${x.author}, ${x.licence}`, page: x.page, title: x.title };
    taken.add(x.page);
    chosen.set(key, out);
    if (chosen.size > KEEP) chosen.delete(chosen.keys().next().value);
    return out;
  }
  return null;
}

/** What a line asks for. @returns { how: 'file' | 'photo' | 'draw' | 'scene', what } */
function meant(line) {
  const t = String(line || '').trim(), m = /^(photo|draw|drawing|scene)\s*:\s*(.+)$/is.exec(t);
  if (m) return { how: m[1].toLowerCase().replace('drawing', 'draw'), what: m[2].trim() };
  return { how: /\.(?:png|jpe?g|gif|bmp|svg|webp)$/i.test(t) ? 'file' : 'photo', what: t };
}

/**
 * Pictures for a list of places. Each place gets one, or a reason why not.
 * @param places [{ line, w, h: the size of its place, any unit; alone: a drawing without surroundings will do }]
 * @param o { ctx, ask, signal, step, inputs, dir, known: what they have said themselves, paper, spot: colours for a drawing that stands on nothing }
 *   A whole path counts only when it stands in `known`: the line is written by a model that may have read a page, and a scan of a
 *   passport is nobody's picture for a report. One on another computer is not even looked for, as that alone tells who is asking.
 * @returns { got: [{ data: Buffer, ext, svg, w, h, credit, drawn, name } or null], tells: ['…'] }
 */
async function gather(places, { ctx, ask, signal, step = () => {}, inputs = [], dir = '', known = '', paper = '', spot = '' } = {}) {
  const got = [], tells = [], taken = new Set();
  let may = null, failed = 0, without = 0;
  const allowed = async () => (may ??= ctx?.parts?.refs?.inside && ctx.settings?.get?.('offline') !== true ? (ask ? !!(await ask(QUESTION, { key: 'photos' })) : false) : false);
  for (const p of places) {
    const { how, what } = meant(p.line), size = { w: p.w || 16, h: p.h || 9, paper, spot };
    let one = null;
    if (how === 'file') {
      const i = inputs.find((x) => [x.name, x.path, x.was].some((n) => n && n.toLowerCase() === what.toLowerCase())), whole = /^(?:[\\/]|[a-z]+:)/i.test(what), not = !i && whole && !mayRead(what, { known, dirs: dir ? [dir] : [] }), file = i?.path || (whole ? what : path.join(dir, path.basename(what)));
      if (!not && fs.existsSync(file)) { const data = fs.readFileSync(file), s = sizeOf(data); if (s) one = { data, ext: path.extname(file).slice(1).toLowerCase().replace('jpeg', 'jpg'), w: s.w, h: s.h, name: path.basename(file) }; }
      if (!one) tells.push(`${not ? `You haven’t given me ${path.win32.basename(what)}` : `I couldn’t find ${path.basename(what)}`}, so I drew something for its place.`);
    } else if (how === 'draw') one = drawn(what) || instead(what, size);
    else if (how === 'scene') one = scene(what, size) || instead(what, size);
    else if (await allowed()) { step(`Looking for a photo: ${what}`); one = await photo(what, { ctx, signal, wide: size.w >= size.h, taken }); if (!one) failed++; } else without++;
    if (!one) one = (p.alone && drawn(what)) || instead(what, size);
    got.push(one && { ...one, drawn: !!one.svg });
  }
  if (failed) tells.push(failed === 1 ? 'I found no good photo for one place, so there is a drawing instead.' : `I found no good photo for ${failed} places, so there are drawings instead.`);
  if (without) tells.push(`${without === 1 ? 'One place has a drawing' : `${without} places have drawings`} instead of a photo${ctx?.settings?.get?.('offline') === true ? ', as I’m offline' : ''}.`);
  return { got, tells };
}

/** Drawings as PNG for Office, which keeps no SVG that older versions could show. Opens one page for all of them. */
async function raster(items, { signal, scale = 2 } = {}) {
  const todo = items.filter((i) => i?.svg && !i.data);
  if (!todo.length) return;
  const page = await stage.open({ signal });
  try {
    for (const i of todo) {
      const k = (i.px || 700) / Math.max(i.w, i.h), w = Math.round(i.w * k), h = Math.round(i.h * k);
      await page.show(`<style>html,body{margin:0;background:transparent}svg{width:${w}px;height:${h}px;display:block}</style>${i.svg}`, { w, h });
      Object.assign(i, { data: await page.shot({ scale, clear: true }), ext: 'png' });
    }
  } finally { await page.close(); }
}
/** For a page: the picture as an address that stands by itself. */
const address = (i) => (i.svg ? `data:image/svg+xml;base64,${Buffer.from(i.svg).toString('base64')}` : `data:image/${i.ext === 'jpg' ? 'jpeg' : i.ext};base64,${i.data.toString('base64')}`);

module.exports = { drawn, scene, instead, thing, photo, gather, raster, address, meant, names, list, QUESTION };
