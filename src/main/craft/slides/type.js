'use strict';
// How wide and how high words become, without drawing them: so Bob knows before anything is shown whether a title takes two lines
// and how large the text of a box may be. The widths are those of the letters themselves, in hundredths of their size.

// Only typefaces that Windows, PowerPoint and Google Slides have, so that a deck looks the same wherever it is opened.
const FACES = {
  Calibri: { line: 1.221, up: 0.952, plain: '23 33 40 50 51 71 68 22 30 30 50 50 25 31 25 39 51 51 51 51 51 51 51 51 51 51 27 27 50 50 50 46 89 58 54 53 62 49 46 63 62 25 32 52 42 85 65 66 52 67 54 46 49 64 57 89 52 49 47 31 39 31 50 50 29 48 53 42 53 50 31 47 53 23 24 45 23 80 53 53 53 53 35 39 33 53 45 71 43 45 40 31 46 31 50', bold: '23 33 44 50 51 73 70 23 31 31 50 50 26 31 27 43 51 51 51 51 51 51 51 51 51 51 28 28 50 50 50 46 90 61 56 53 63 49 46 64 63 27 33 55 42 87 66 68 53 69 56 47 50 65 59 91 55 52 48 32 43 32 50 50 30 49 54 42 54 50 32 47 54 25 26 48 25 81 54 54 54 54 36 40 35 54 47 75 46 47 40 34 48 34 50' },
  Cambria: { line: 1.15, up: 0.9, plain: '22 29 39 62 51 89 69 24 38 38 43 55 20 33 21 49 52 36 47 46 49 48 47 47 48 48 26 26 55 55 55 42 88 60 58 52 62 54 51 54 70 34 30 63 50 89 69 60 53 60 61 45 56 69 60 89 57 56 51 35 49 35 55 37 15 47 52 42 52 44 31 46 55 28 26 52 27 81 56 48 52 50 40 39 32 55 47 72 48 48 43 39 32 39 71', bold: '22 34 42 62 54 98 74 25 41 41 45 59 23 31 23 50 53 46 51 51 55 52 54 49 56 53 28 28 59 59 59 45 92 65 63 55 66 56 53 59 72 36 34 68 54 84 69 65 59 65 64 47 59 70 63 96 62 59 55 37 50 37 59 37 18 52 57 45 57 51 34 51 60 31 30 59 31 89 60 53 57 56 45 44 36 61 52 78 52 52 46 39 32 39 59' },
  Georgia: { line: 1.136, up: 0.917, plain: '24 33 41 64 61 82 71 22 38 38 47 64 27 37 27 47 61 43 56 55 56 53 57 50 60 57 31 31 64 64 64 48 93 67 65 64 75 65 60 73 81 39 52 69 60 93 77 74 61 74 70 56 62 76 67 98 71 62 60 38 47 38 64 64 50 50 56 45 57 48 33 51 58 29 29 54 29 88 59 54 57 56 41 43 35 58 50 74 50 49 44 43 38 43 64', bold: '25 38 51 70 64 88 80 27 45 45 48 70 33 38 33 47 70 49 63 62 65 60 65 55 68 65 37 37 70 70 70 55 97 76 76 72 83 72 67 81 91 45 60 82 69 102 84 82 70 82 80 65 68 83 76 113 81 73 69 45 47 45 70 70 50 60 65 53 66 57 39 58 68 35 35 63 34 102 69 64 66 65 52 51 40 68 57 86 59 56 53 50 39 50 70' },
  Arial: { line: 1.15, up: 0.905, plain: '28 28 35 56 56 89 67 19 33 33 39 58 28 33 28 28 56 56 56 56 56 56 56 56 56 56 28 28 58 58 58 56 102 67 67 72 72 67 61 78 72 28 50 67 56 83 72 78 67 78 72 67 61 72 67 94 67 67 61 28 28 28 47 56 33 56 56 50 56 56 28 56 56 22 22 50 22 83 56 56 56 56 33 50 28 56 50 72 50 50 50 33 26 33 58', bold: '28 33 47 56 56 89 72 24 33 33 39 58 28 33 28 28 56 56 56 56 56 56 56 56 56 56 33 33 58 58 58 61 98 72 72 72 72 67 61 78 72 28 56 72 61 83 72 78 67 78 72 67 61 72 67 94 67 67 61 33 28 33 58 56 33 56 61 56 61 56 33 61 61 28 28 56 28 89 61 61 61 61 39 56 33 61 56 78 56 56 50 39 28 39 58' },
  'Century Gothic': { line: 1.226, up: 1.006, plain: '28 30 31 55 55 78 76 20 37 37 42 61 28 33 28 44 55 55 55 55 55 55 55 55 55 55 28 28 61 61 61 59 87 74 57 81 74 54 48 87 68 23 48 59 46 92 74 87 59 87 61 50 43 66 70 96 61 59 48 35 60 35 61 50 38 68 68 65 68 65 31 67 61 20 20 50 20 94 61 66 68 68 30 39 34 61 55 83 48 54 42 35 67 35 61', bold: '28 28 36 56 56 86 68 22 38 38 44 60 28 42 28 46 56 56 56 56 56 56 56 56 56 56 28 28 60 60 60 56 74 74 58 78 70 52 48 84 68 28 48 62 44 90 74 84 56 84 58 52 42 64 70 90 68 62 50 32 64 32 60 50 42 66 66 64 66 64 28 66 60 24 26 58 24 94 60 64 66 66 32 44 30 60 56 80 56 58 46 34 60 34 60' },
};
const MONO = { line: 1.17, up: 0.9, mono: 55 };
for (const f of Object.values(FACES)) for (const k of ['plain', 'bold']) f[k] = f[k].split(' ').map(Number);
const WIDE = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]|\p{Extended_Pictographic}/u;
const OTHERS = { '‘': 7, '’': 7, '“': 2, '”': 2, '–': 11, ' ': 0, '·': 14, '•': 10, '×': 11, '−': 11, '€': 21, '£': 21, '°': 10, 'ß': 66, 'ø': 79, 'Ø': 47 }; // as wide as this one of the first letters
const EM = { '—': 100, '…': 100, 'æ': 88, 'Æ': 100, 'œ': 94, '→': 100, '←': 100, '₂': 34, '²': 34, '³': 34 };

const faceOf = (font) => FACES[font] || (/consolas|courier|mono/i.test(font) ? MONO : FACES.Arial);

const known = new Map();
function letter(face, ch, bold) {
  if (face.mono) return WIDE.test(ch) ? 100 : face.mono;
  const code = ch.codePointAt(0), all = bold ? face.bold : face.plain;
  if (code >= 32 && code < 127) return all[code - 32];
  if (known.has(ch)) { const k = known.get(ch); return k < 0 ? -k : all[k]; }
  const base = ch.normalize('NFD').charCodeAt(0), at = OTHERS[ch] ?? (base >= 32 && base < 127 ? base - 32 : null), k = EM[ch] ? -EM[ch] : at ?? (WIDE.test(ch) ? -100 : ch === ch.toLowerCase() ? -57 : -68);
  known.set(ch, k);
  return k < 0 ? -k : all[k];
}

/** @returns the width of one line, in the measure of `size` */
function width(text, { font, size, bold = false, spacing = 0 }) {
  const face = faceOf(font);
  let n = 0;
  for (const ch of text) n += letter(face, ch, bold);
  return (n / 100) * size + spacing * text.length;
}

/** The lines that a paragraph is broken into. @param runs text, or [{ text, b }] */
function lines(runs, w, look) {
  const list = typeof runs === 'string' ? [{ text: runs }] : runs, out = [];
  let line = '', at = 0;
  // Pieces of words that belong together stay so, also where bold begins within one.
  const words = [];
  for (const r of list) for (const p of r.text.split(/(\s+)/)) {
    if (!p) continue;
    const wide = /^\s/.test(p), piece = { t: p, w: width(p, { ...look, bold: look.bold || r.b, size: look.size * (r.sub || r.sup ? 0.66 : 1) }) };
    if (!wide && words.length && !words.at(-1).space) { words.at(-1).t += p; words.at(-1).w += piece.w; } else words.push({ ...piece, space: wide });
  }
  for (const word of words) {
    // Chinese and Japanese may be broken anywhere, and so is what is longer than a line.
    const parts = !word.space && (WIDE.test(word.t) || word.w > w) ? [...word.t].map((t) => ({ t, w: width(t, look) })) : [word];
    for (const p of parts) {
      if (p.t.includes?.('\n')) { out.push({ t: line.trimEnd(), w: at }); line = ''; at = 0; continue; }
      if (!word.space && at + p.w > w + 0.01 && line.trim()) { out.push({ t: line.trimEnd(), w: at }); line = ''; at = 0; }
      if (word.space && !line) continue;
      line += p.t;
      at += p.w;
    }
  }
  if (line.trim() || !out.length) out.push({ t: line.trimEnd(), w: at });
  return out;
}

/** How high a line is. @param pct 1.1 for a tenth more than the typeface itself takes */
const leading = (font, size, pct = 1) => faceOf(font).line * size * pct;

const flat = (runs) => (typeof runs === 'string' ? runs : runs.map((r) => r.text).join(''));

module.exports = { FACES, width, lines, leading, faceOf, flat };
