'use strict';
// A design as a strict art director measures it: whether each word can be read, whether it holds together, and whether what
// it says is true. The numbers come from ../../craft/picture/render.js, which has looked at every word on the finished page.
const { withFigures } = require('../facts');
const PT = 72 / 96;
const round = (n) => Math.round(n * 10) / 10;
const quote = (t) => `“${(t.own || t.text).slice(0, 36)}”`;

/** The smallest type that is still read where the thing is seen, in pixels of the page. */
function smallest(size, w, h) {
  if (/^(?:logo|icon|product|etsy|desktop|phone|cover|book|cd)$/.test(size.name)) return 0;
  if (size.mm) { const long = Math.max(...size.mm); return (long <= 100 ? 5.8 : long <= 215 ? 6.8 : long <= 300 ? 7.8 : 10.5) / PT; }
  if (size.name === 'thumbnail') return h * 0.055;
  return Math.min(w, h * 1.6) * 0.0195;
}

const FACT = /\b[\w.+-]+@[\w-]+\.[\w.]+\b|\b(?:https?:\/\/|www\.)[^\s"“”]+|\b(?:[\w-]+\.)+(?:com|org|net|io|co|de|fr|uk|ca|au|shop|app)\b(?:\/[^\s"“”]*)?|[$€£]\s?\d[\d.,]*|\+?\d[\d ()-]{6,}\d|\b\d[\d:.,]*\b/gi;
const bare = (s) => s.toLowerCase().replace(/^https?:\/\/(?:www\.)?|^www\.|[\s()$€£-]|[.,:]+$|\/$/g, '').replace(/[.:]00$/, '');
const facts = (s) => [...new Set((s.match(FACT) || []).map((x) => x.trim().replace(/[.,:]+$/, '')))];
// A file that was named is a file, not something to print.
const PATHS = /(?:\b[a-z]:\\|(?<![\w:/])\/)[^"“”\n]*?\.(?:png|jpe?g|webp|gif|svg|pdf|psd)\b|[\w-]+\.(?:png|jpe?g|webp|gif|svg|pdf|psd)\b/gi;
const SIZES = /\b(?:a[0-6]|\d+\s*(?:x|×|by)\s*\d+(?:\s*(?:px|mm|cm|in\w*))?|\d+:\d+(?= (?:format|ratio|shape))|\d+ (?:versions?|variants?|options?|ideas|designs|sizes|dpi|px|pixels|posters?|flyers?|logos?|posts?|pages?|slides?|words|colou?rs?))\b/gi;

function truth(request, known, all) {
  const out = [], page = bare(all), wish = request.replace(PATHS, ' ').replace(SIZES, ' '), told = bare(withFigures(known.replace(/#[\da-f]{3,8}\b/gi, ' ')));
  for (const f of facts(wish)) if (/\d{2}|[$€£@]|\.[a-z]/i.test(f) && !page.includes(bare(f))) out.push({ what: `They gave “${f}”, and it is not on the design`, fix: 'Put it where it is looked for, unless it was only said about the job', grave: true });
  // Only what somebody could act on is checked the other way round: an address, a price, a number to call.
  const made = facts(all).filter((f) => (/[@$€£]|\.[a-z]{2}/i.test(f) || f.replace(/\D/g, '').length > 6) && !told.includes(bare(f)));
  if (made.length) out.push({ what: `Made up, they never said it: ${made.slice(0, 4).join(', ')}`, fix: 'Take it out', grave: true });
  if (/\b(?:lorem ipsum|your (?:text|logo|name|photo) here|placeholder|xxx+|\[[a-z ]+\]|tbd|123 (?:main|example) st)/i.test(all)) out.push({ what: 'There is a placeholder in it', fix: 'Leave out what is not known', grave: true });
  return out;
}

/** The corner in which least is going on, in words. */
function roomFor({ w, h, texts, things, keeps = [] }, k) {
  const spots = [['to the top left', 0, 0], ['to the top right', 1, 0], ['to the bottom left', 0, 1], ['to the bottom right', 1, 1]], size = Math.min(w, h) * 0.3, box = (t) => Math.max(0, t);
  const load = ([, right, low]) => { const X = right ? w - size : 0, Y = low ? h - size : 0, on = (r, much) => (much * box(Math.min(r.x + r.w, X + size) - Math.max(r.x, X)) * box(Math.min(r.y + r.h, Y + size) - Math.max(r.y, Y))) / size ** 2; return texts.reduce((n, t) => n + on(t, 3), 0) + keeps.reduce((n, t) => n + on(t, 3), 0) + things.filter((t) => t.w * t.h < w * h * 0.7).reduce((n, t) => n + on(t, 1), 0); };
  const best = spots.map((s) => [load(s), s[0]]).sort((a, b) => a[0] - b[0])[0];
  return best[0] < 0.5 && k ? ` ${best[1]}, where there is room` : '';
}

function onePage(p) {
  const out = [], { texts, w, h, size } = p, live = texts.filter((t) => !t.deco), add = (what, fix, grave = false) => out.push({ what: p.many ? `${p.page}: ${what}` : what, fix, grave }), short = Math.min(w, h), least = smallest(size, w, h);
  const cut = live.filter((t) => t.cut);
  if (cut.length) add(`${cut.slice(0, 3).map((t) => `${quote(t)} is cut off ${t.cut}`).join('; ')}`, 'Make it smaller, give it more room, break it, or use data-fit. If it is cut on purpose as decoration, mark it data-deco', true);
  // Words that cannot be told from what is behind them.
  const large = (t) => t.size >= short * 0.045 || (t.weight >= 700 && t.size >= short * 0.034), pale = live.filter((t) => !t.cut && t.contrast < (large(t) ? 3 : 4.5));
  for (const t of pale.sort((a, b) => a.contrast - b.contrast).slice(0, 4)) add(t.contrast <= 1.05 ? `${quote(t)} can’t be seen: it is hidden or has the colour of its ground` : `${quote(t)} has a contrast of only ${round(t.contrast)}:1`, t.contrast <= 1.05 ? 'Bring it to the front (z-index) or change its colour' : 'Change its colour, or put a calm ground under it', t.contrast < (large(t) ? 2.2 : 3.2));
  for (const t of live.filter((x) => !x.cut && !pale.includes(x) && x.lost?.length > (x.own.length > 60 ? 1 : 0)).slice(0, 3)) add(`${quote(t)} gets lost at “${t.lost.slice(0, 6).join('')}”, where what is behind it has nearly its colour or something covers it`, 'Move one of them, or change a colour', true);
  const torn = live.flatMap((t) => t.torn || []);
  if (torn.length) add(`“${torn[0]}” is broken over two lines`, 'Give it class="nb" and room for it');
  const tiny = live.filter((t) => t.size < least * 0.985 && t.text.length > 1);
  if (tiny.length) { const t = tiny.sort((a, b) => a.size - b.size)[0], unit = (n) => (size.mm ? `${round(n * PT)} pt` : `${Math.round(n)} px (${round((n / short) * 100)}cqmin)`); add(`${tiny.length === 1 ? `${quote(t)} is` : `${tiny.length} texts are`} too small, down to ${unit(t.size)}`, `At least ${unit(least)}, or leave it out`, t.size < least * 0.78); }
  const close = live.find((t) => t.tight < (/^(?:Anton|Oswald|Impact)$/.test(t.family) ? -0.012 : -0.055));
  if (close) add(`The letters of ${quote(close)} are so tight that they grow together`, /^(?:Anton|Oswald)$/.test(close.family) ? `${close.family} needs letter-spacing 0 or more` : 'letter-spacing no tighter than -.04em');
  const touch = live.find((t) => t.touch);
  if (touch) add(`In ${quote(touch)} the ${touch.touch[0]} of one line runs into the ${touch.touch.slice(1)} below it`, 'A larger line-height, or all capitals');
  // Words on words.
  const flat = live.filter((t) => !t.turned), hit = [];
  for (let i = 0; i < flat.length; i++) for (let j = i + 1; j < flat.length; j++) {
    const a = flat[i], b = flat[j];
    if (a.path === b.path || a.path.startsWith(`${b.path}.`) || b.path.startsWith(`${a.path}.`)) continue;
    // The room of a line is larger than its letters: only the middle of it counts.
    const inset = (t) => { const c = Math.min(t.size * 0.24, t.h * 0.24); return { l: t.x, r: t.x + t.w, t: t.y + c, b: t.y + t.h - c }; }, A = inset(a), B = inset(b), ox = Math.min(A.r, B.r) - Math.max(A.l, B.l), oy = Math.min(A.b, B.b) - Math.max(A.t, B.t);
    if (ox > short * 0.012 && oy > Math.min(a.size, b.size) * 0.16) hit.push([a, b]);
  }
  if (hit.length) add(`${quote(hit[0][0])} and ${quote(hit[0][1])} run into each other${hit.length > 1 ? `, and ${hit.length - 1} more` : ''}`, 'Give each its own room; let the layout flow in one column instead of placing by hand', true);
  // Something lies over the face of a drawing, or over much of a hero.
  for (const k of p.keeps || []) {
    if (k.face && k.away > 0.14) add(`The edge of the page cuts off ${Math.round(k.away * 100)}% of the face or main part of the ${k.name}`, 'Move it in; feet and tails may be cut, faces not');
    if (k.covered < (k.face ? 0.1 : 0.2)) continue;
    add(`${k.by === 'words' ? 'Words lie' : `“${k.by}” lies`} over ${Math.round(k.covered * 100)}% of ${k.face ? `the face or main part of the ${k.name}` : `what matters in the drawing (${k.name})`}`, `Move it${roomFor(p, k)}, or move the ${k.face ? k.name : 'drawing'}`, k.face);
  }
  // The edge of the page, and what the app or the knife covers.
  const edge = size.mm ? 5 * (96 / 25.4) * (Math.max(...size.mm) <= 100 ? 0.8 : 1) : short * 0.03, near = live.filter((t) => !t.cut && !t.turned && Math.min(t.x, t.y + t.size * 0.15, w - t.x - t.w, h - t.y - t.h + t.size * 0.15) < edge * 0.94 && t.size < short * 0.2);
  if (near.length) add(`${quote(near[0])} is too near the edge`, size.mm ? 'Keep 5 mm at least, a printer’s knife is not exact' : 'Keep the same margin on all sides', size.mm && near.some((t) => Math.min(t.x, w - t.x - t.w) < edge * 0.5));
  if (size.safe) { const under = live.filter((t) => t.y < h * size.safe * 0.8 || t.y + t.h > h * (1 - size.safe * 0.8)); if (under.length) add(`${quote(under[0])} stands where the app shows its own things`, `Keep the top and bottom ${Math.round(size.safe * 100)}% free of text`); }
  if (size.name === 'thumbnail') { const c = live.find((t) => t.x + t.w > w * 0.87 && t.y + t.h > h * 0.87); if (c) add(`${quote(c)} is where YouTube shows the time`, 'Keep the lower right corner free'); const n = live.reduce((k, t) => k + t.own.split(/\s+/).filter(Boolean).length, 0); if (n > 7) add(`${n} words are too many for a thumbnail`, 'Two to four, enormous'); }
  // Edges that nearly line up look like a mistake.
  const lefts = flat.filter((t) => !/center|middle|right|end/.test(t.align) && t.size < short * 0.2).map((t) => t.x).sort((a, b) => a - b), off = [];
  for (let i = 1; i < lefts.length; i++) { const d = lefts[i] - lefts[i - 1]; if (d > short * 0.0035 && d < short * 0.016) off.push(d); }
  if (off.length > 1) add('Some left edges nearly line up, but not quite', 'Put them on the same line, or clearly apart');
  const families = new Set(live.map((t) => t.family)), sizes = [...new Set(live.map((t) => Math.round((t.size / short) * 200)))].sort((a, b) => a - b).filter((s, i, all) => !i || s > all[i - 1] * 1.04), colours = new Set(live.map((t) => t.color.replace(/,\s*[\d.]+\)$/, ')')));
  if (families.size > 3) add(`${families.size} typefaces are too many: ${[...families].join(', ')}`, 'Two');
  if (sizes.length > 8) add(`${sizes.length} sizes of type are too many`, 'Three to five, clearly apart');
  if (colours.size > 5) add(`Words come in ${colours.size} colours`, 'Ink, one accent, and that inverted');
  const letters = live.reduce((n, t) => n + t.own.length, 0), big = Math.max(0, ...live.map((t) => t.size)), first = live.find((t) => t.size === big);
  // A headline whose lines are each made as wide as the page has several sizes, and still is one.
  const headline = new Set([first]);
  for (let more = true; more;) { more = false; for (const t of live) if (!headline.has(t) && t.family === first?.family && t.size > big * 0.3 && [...headline].some((o) => o && t.y < o.y + o.h + o.size * 0.25 && o.y < t.y + t.h + t.size * 0.25 && Math.abs(t.w - o.w) < w * 0.06 && Math.abs(t.x - o.x) < w * 0.03)) { headline.add(t); more = true; } }
  const rest = live.filter((t) => t.own.length > 2 && !headline.has(t) && t.size < big * 0.72).map((t) => t.size), next = Math.max(0, ...rest);
  if (live.length > 3 && (!rest.length || big < next * 1.7) && !/^(?:logo|icon|card|uscard|product)$/.test(size.name)) add('Nothing leads: the largest words are hardly larger than the rest', 'One headline, at least three times as large as what follows');
  if (letters > (size.mm ? 1400 : 420) && size.name !== 'slide') add(`${letters} letters are a lot to read here`, 'Say half of it');
  // Where nothing happens at all, and where too much does.
  const { cols, rows, busy } = p.tones, filled = busy.map((b, i) => { const x = ((i % cols) + 0.5) * (w / cols), y = (Math.floor(i / cols) + 0.5) * (h / rows); return b > 0.015 || texts.some((t) => x > t.x - w / cols / 2 && x < t.x + t.w + w / cols / 2 && y > t.y - h / rows / 2 && y < t.y + t.h + h / rows / 2) || p.things.some((t) => t.w * t.h < w * h * 0.8 && x > t.x && x < t.x + t.w && y > t.y && y < t.y + t.h); }), row = (r) => filled.slice(r * cols, (r + 1) * cols).some(Boolean);
  if (!/^(?:logo|icon|product|etsy|desktop|phone|card|uscard|channel)$/.test(size.name)) {
    let top = 0, bottom = 0;
    while (top < rows && !row(top)) top++;
    while (bottom < rows && !row(rows - 1 - bottom)) bottom++;
    if (bottom / rows > 0.32 && bottom > top * 2) add('The lower part of the page is empty and looks forgotten', 'Let the hero fill the page, or anchor the details at the bottom (.push)');
    if (filled.filter(Boolean).length > cols * rows * 0.97 && live.length > 7) add('It is full to the edges, the eye finds no rest', 'Take something out and keep one large calm area');
  }
  for (const i of p.pictures) { const need = i.fit === 'cover' ? Math.max(i.w / i.real[0], i.h / i.real[1]) : i.w / i.real[0], dpi = size.mm ? 96 / need : 0; if (size.mm ? dpi < 150 : need > 1.35) add(size.mm ? `A photo has only ${Math.round(dpi)} dpi at this size and will look soft in print` : 'A photo is blown up beyond its size and looks soft', 'Show it smaller, or as a duotone with grain'); if (i.fit === 'fill' && Math.abs(i.w / i.h / (i.real[0] / i.real[1]) - 1) > 0.03) add('A photo is stretched', 'class="photo", or give only its width', true); }
  for (const q of p.codes) if (size.mm ? q.w < 18 * (96 / 25.4) : q.w < short * 0.13) add('The QR code is too small to be scanned', size.mm ? '20 mm at least' : '16cqmin at least', true);
  return out;
}

function measure({ request = '', made }) {
  const seen = made?.seen || [];
  if (!seen.length) return [];
  const all = seen.flatMap((p) => p.texts.map((t) => t.text)).join(' \n'), once = new Set();
  return [...truth(request, `${made.known || ''}\n${request}`, all), ...seen.flatMap((p) => onePage({ ...p, many: seen.length > 1 }))].filter((f) => !once.has(f.what) && once.add(f.what));
}

const rubric = `Look at the picture as the art director who has to sign it off, first small as if from across the street, then close.
1 From afar: is the one thing that matters taken in within a second, and is it the right thing?
2 Idea: is it about this subject, or could any name stand there? A bare layout with a gradient is a 5 at most.
3 Type: spacing of big letters, line breaks by sense, clear steps between sizes, nothing crammed, no orphan word.
4 Space: even margins, edges that line up, groups that belong together, one large calm area and no dead corner.
5 Colour: few, on purpose, right for the mood; every word easy to read.
6 Drawing: does each drawn thing look like what it is meant to be, well made, right in its proportions? If it looks amateurish, make it simpler and larger, or take it out.
7 Craft: nothing touching by accident, cut off, blurred or left over. Every fact of the wish there and right.
Under 8, change what is worst, boldly: scale the hero up, take things out, move whole blocks. Small shifts of a few pixels are not worth a round.`;

module.exports = { measure, rubric, facts, smallest };
