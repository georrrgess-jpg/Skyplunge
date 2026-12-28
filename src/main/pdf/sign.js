'use strict';
// Where a document is signed, and with it the date and the place. A line that says so comes first; without one, the lower part
// of the last page, for them to drag it where it belongs.
const { pdfLib } = require('./open');
const { Walker, N } = require('./walk');
const { blanks } = require('./blanks');
const { notes } = require('./notes');
const { frame } = require('./frame');
const { Pen } = require('./pen');

const SIGN = /\b(?:signatures?|signed(?: by)?|sign here|sign|undersigned|unterschrift(?:en)?|unterzeichnet|signature du|firma|handtekening|podpis)\b/i;
const OTHER = /\b(?:witness|notary|employer|landlord|lessor|seller|supervisor|manager|guardian|parent|physician|officer|authori[sz]ed by|company|representative|co-?signer|spouse|zeuge|arbeitgeber|vermieter)\b/i;
const DATE = /\b(?:dated?|datum|fecha|le)\b/i, PLACE = /\b(?:place|city|location|ort|lieu|lugar)\b/i;
const NOT = /\b(?:digital signature|signature (?:page|required|block|policy)|electronic signature|design)\b/i;

/**
 * @param name of the one who signs, if it is known: the line with that name beside it is theirs
 * @returns { spots: [{ page, x, y, w, h, label, how }], date: rect|null, place: rect|null, both: date and place on one line }
 */
function where(doc, { name = '' } = {}) {
  const walker = new Walker(doc), spots = [], near = new Map(), pages = doc.getPages(), last = name.trim().split(/\s+/).at(-1)?.toLowerCase();
  for (const [i, page] of pages.entries()) {
    walker.budget = 1e6;
    const f = frame(page), { blanks: list, words } = blanks(page, walker);
    near.set(i + 1, list);
    for (const n of notes(page)) {
      const { PDFDict } = pdfLib();
      let d = n.dict;
      while (d instanceof PDFDict && !d.has(N('FT'))) d = d.lookup(N('Parent'));
      if (n.kind !== 'Widget' || !(d instanceof PDFDict) || d.lookup(N('FT')) !== N('Sig') || d.has(N('V'))) continue;
      const r = f.rectToView(n.rect);
      if (r.w > 10 && r.h > 6) spots.push({ page: i + 1, ...r, label: d.lookup(N('TU'))?.decodeText?.() || 'Signature', how: 'field', score: 10 + i * 0.01 });
    }
    for (const b of list) {
      if (b.how === 'check') continue;
      const text = `${b.label} ${b.side === 'left' ? words.filter((w) => w !== b.at && w.y >= b.y + b.h - 3 && w.y - b.y - b.h < 14 && w.x < b.x + b.w && w.x + w.w > b.x).map((w) => w.text).join(' ') : ''}`;
      const x = /^x$/i.test(b.label);
      if ((!SIGN.test(text) && !x) || (DATE.test(b.label) && !SIGN.test(b.label)) || NOT.test(text) || b.w < 45) continue;
      const around = words.filter((w) => Math.abs(w.y - b.y) < 40 && w.x < b.x + b.w + 40 && w.x + w.w > b.x - 160).map((w) => w.text).join(' ').toLowerCase();
      spots.push({ page: i + 1, x: b.x, y: b.y, w: b.w, h: b.h, label: b.label, how: 'line', score: 6 + (b.label.length < 30 ? 1 : 0) - (OTHER.test(text) ? 2.5 : 0) + (last && last.length > 2 && around.includes(last) ? 3 : 0) + i * 0.02 });
    }
    // The word alone, with nothing drawn to write on.
    if (!spots.some((s) => s.page === i + 1)) for (const w of words) if (SIGN.test(w.text) && w.text.length < 34 && !NOT.test(w.text) && /[:_]\s*$|^(?:signature|unterschrift|signed)\W*$/i.test(w.text)) spots.push({ page: i + 1, x: Math.min(w.x + w.w + 8, f.w - 150), y: w.y + w.h - 26, w: 140, h: 28, label: w.text.replace(/[:\s]+$/, ''), how: 'word', score: 3 + i * 0.02 });
  }
  spots.sort((a, b) => b.score - a.score);
  if (!spots.length) {
    const i = pages.length - 1, f = frame(pages[i]), { words } = blanks(pages[i], walker), end = Math.max(0, ...words.map((w) => w.y + w.h).filter((y) => y < f.h * 0.93));
    spots.push({ page: i + 1, x: Math.max(40, f.w * 0.1), y: Math.min(f.h - 90, end + 34), w: Math.min(170, f.w * 0.4), h: 34, label: '', how: 'none', score: 0 });
  }
  const extras = (s) => {
    const list = (near.get(s.page) || []).filter((b) => b.how !== 'check' && !(Math.abs(b.x - s.x) < 3 && Math.abs(b.y - s.y) < 3)), close = (b) => Math.abs(b.y + b.h - s.y - s.h) < 90, far = (b) => Math.abs(b.y + b.h - s.y - s.h) * 2 + Math.max(0, b.x - s.x - s.w, s.x - b.x - b.w) * 0.3;
    const pick = (r) => list.filter((b) => r.test(b.label) && close(b) && !/birth|geburt/i.test(b.label)).sort((a, b) => far(a) - far(b))[0], rect = (b) => b && { page: s.page, x: b.x, y: b.y, w: b.w, h: b.h };
    const date = pick(DATE), place = pick(PLACE), both = date && place && date === place;
    return { date: rect(date) || null, place: both ? null : rect(place) || null, both: !!both };
  };
  return { spots: spots.slice(0, 12).map(({ score, ...s }) => ({ ...s, ...extras(s), sure: score >= 3 })) };
}

/** Where the picture of a signature sits on a line: as wide as it fits, a little over the line, with its lower loops below. */
function seat(spot, ratio) {
  const most = spot.how === 'field' ? spot.h * 0.94 : Math.max(26, Math.min(48, spot.h * 2.3)), w = Math.min(spot.w * (spot.how === 'field' ? 0.94 : 0.86), most * ratio, 200), h = w / ratio;
  return { page: spot.page, x: spot.x + Math.min(8, (spot.w - w) / 2), y: spot.how === 'field' ? spot.y + (spot.h - h) / 2 : spot.y + spot.h - h * 0.86, w, h };
}

/**
 * Puts it on.
 * @param items [{ kind: 'signature', page, x, y, w, h } | { kind: 'text', text, page, x, y, size }], y of a text is its foot
 */
async function sign(doc, { image, items }) {
  const pen = new Pen(doc), pages = doc.getPages();
  for (const it of items) {
    const page = pages[it.page - 1];
    if (!page) continue;
    if (it.kind === 'signature') await pen.picture(page, image, it);
    else if (it.text?.trim()) pen.text(page, { text: it.text.trim(), x: it.x, y: it.y, size: it.size || 11 });
  }
  pen.finish();
}

module.exports = { where, seat, sign, SIGN };
