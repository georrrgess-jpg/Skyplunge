'use strict';
// OCR knows the place of every word. Keep that link while grouping a wrapped
// sentence, so a translation never floats over another column or a button.
const { LOOK, changes } = require('../sight');
const { isSecret, blot } = require('../memory/secrets');
const { CREDENTIAL } = require('./target');

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const LAST = /[.!?…。！？:;][»"'”’）)]*$/u;
const LETTERS = /\p{L}/u;
const LINK = /(?:\b(?:https?|file|mailto)\s*:|[@＠]|\bwww\s*\.|\p{L}\s+\.\s*\p{L}|(?:[\p{L}0-9-]+\.)+[\p{L}]{2,20}(?:[/?#\s,.:;!?"')\]]|$)|\b(?:\d{1,3}\.){3}\d{1,3}\b|[a-z]:[\\/])/iu;
const CODE = /(?:\b(?:api[ _-]?key|secret|authorization|otp|ssn|passkey|seed phrase)\b|[•●*]{3}|\d(?:[\s-]?\d){8,}|[\p{Cf}\p{Cs}\x00-\x1f])/iu;
const privateLine = (s) => CREDENTIAL.test(s) || CODE.test(s) || LINK.test(s) || isSecret(s) || blot(s) !== s;
const keyOf = (s) => s.normalize('NFC').replace(/\s+/gu, ' ').trim();
const middle = (a) => [...a].sort((a, b) => a - b)[a.length >> 1];
const valid = (b, frame) => typeof b?.text === 'string' && b.text.length <= 500 && [b.x, b.y, b.w, b.h].every(Number.isFinite) &&
  b.w > 0 && b.h >= 3 && b.x >= 0 && b.y >= 0 && b.x < frame.w && b.x + b.w <= frame.w + 1 && b.y + b.h <= frame.h + 1;
const overlaps = (a, b) => a.x + a.w > b.x && b.x + b.w > a.x && a.y + a.h > b.y && b.y + b.h > a.y;
const glue = (a, t) => a && !(CJK.test(a.at(-1)) && CJK.test(t[0])) && !/^[,.:;!?，。！？]/u.test(t) ? a + ' ' + t : a + t;

// One fixed-size grey view for sight.changes. Sample both light and dark
// parts of a cell so slender text counts even on a high-resolution screen.
function look({ w, h, bits }) {
  const seen = new Uint8Array(LOOK.w * LOOK.h), xScale = w / LOOK.w, yScale = h / LOOK.h;
  for (let y = 0, j = 0; y < LOOK.h; y++) {
    const a = 4 * w * Math.floor((y + 0.22) * yScale), b = 4 * w * Math.floor((y + 0.78) * yScale);
    for (let x = 0; x < LOOK.w; x++) {
      const i = a + 4 * Math.floor((x + 0.22) * xScale), k = b + 4 * Math.floor((x + 0.78) * xScale);
      seen[j++] = (bits[i] + bits[i + 1] * 2 + bits[i + 2] + bits[k] + bits[k + 1] * 2 + bits[k + 2]) >> 3;
    }
  }
  return seen;
}

function compare(before, frame) {
  const gray = look(frame);
  return { gray, areas: changes(before, gray) ?? [{ x: 0, y: 0, w: 1, h: 1 }] };
}

// While Bob works on a changed region, do not blink out the translations
// elsewhere. Grow the sampled rectangles by one cell for thin letters.
function unchanged(rows, areas, { w, h }) {
  const changes = areas.map((r) => ({
    x: (r.x - 1 / LOOK.w) * w, y: (r.y - 1 / LOOK.h) * h,
    w: (r.w + 2 / LOOK.w) * w, h: (r.h + 2 / LOOK.h) * h,
  }));
  return rows.filter((row) => !changes.some((r) => overlaps(row, r)));
}

// An ink color from the high-contrast pixels, a background from the most
// common edge color and an estimate of stroke weight from the ink coverage.
function style(frame, box) {
  const { w, h, bits } = frame;
  const left = Math.max(0, Math.floor(box.x)), top = Math.max(0, Math.floor(box.y));
  const right = Math.min(w - 1, Math.ceil(box.x + box.w)), bottom = Math.min(h - 1, Math.ceil(box.y + box.h));
  const color = (x, y) => 4 * (w * y + x);
  const channels = (i) => [bits[i + 2], bits[i + 1], bits[i]];
  const shade = (p) => (p[0] * 3 + p[1] * 6 + p[2]) / 10;
  const edge = [];
  for (let x = left; x <= right; x += 1 + Math.floor(box.w / 80)) {
    edge.push(channels(color(x, Math.max(0, top - 1))), channels(color(x, bottom)));
  }
  const bg = [0, 1, 2].map((c) => middle(edge.map((p) => p[c]))), base = shade(bg);
  let total = 0, distance = 0, ink = 0, fg = null;
  // Sampling inside each word keeps wide spaces from making bold text look light.
  for (const word of box.words) {
    const end = Math.min(w, word.x + word.w), stop = Math.min(h, word.y + word.h);
    const step = Math.max(1, Math.floor(word.h / 19), Math.floor(word.w / 100));
    for (let y = Math.floor(word.y); y < stop; y += step) for (let x = Math.floor(word.x); x < end; x += step) {
      const i = color(x, y), d = Math.abs((bits[i + 2] * 3 + bits[i + 1] * 6 + bits[i]) / 10 - base);
      if (d > distance) { distance = d; fg = channels(i); }
      if (d > 76) ink++;
      total++;
    }
  }
  if (!fg || distance < 88) fg = base < 135 ? [251, 251, 251] : [21, 21, 23];
  const rgb = (p) => `rgb(${p.join(', ')})`;
  return { bg: rgb(bg), fg: rgb(fg), weight: ink > total * 0.36 ? 700 : ink > total * 0.26 ? 550 : 400 };
}

function linesOf(lines, frame, redactions = []) {
  const out = [];
  for (const raw of lines) {
    if (!Array.isArray(raw) || !raw.length || raw.length > 500) continue;
    const words = raw.filter((w) => valid(w, frame));
    if (words.length !== raw.length || words.some((w) => redactions.some((r) => overlaps(w, r))) ||
        privateLine(words.map((w) => w.text).join(' '))) continue;
    const rtl = words[0].x > words.at(-1).x, gap = Math.max(14, 1.8 * middle(words.map((b) => b.h)));
    let run = [];
    const emit = () => {
      const x = run[0].x, y = Math.min(...run.map((b) => b.y));
      const w = Math.max(...run.map((b) => b.x + b.w)) - x, h = Math.max(...run.map((b) => b.y + b.h)) - y;
      const text = keyOf((rtl ? [...run].reverse() : run).map((b) => b.text).reduce(glue, ''));
      if (text.length <= 500 && LETTERS.test(text) && !privateLine(text) && w > 4 && h < 160) {
        out.push({ x, y, w, h, text, rtl, size: Math.round(middle(run.map((b) => b.h)) * 1.22), ...style(frame, { x, y, w, h, words: run }) });
      }
      run = [];
    };
    for (const word of words.sort((a, b) => a.x - b.x)) {
      const last = run.at(-1);
      if (last && word.x - last.x - last.w > gap) emit();
      run.push(word);
    }
    if (run.length) emit();
    if (out.length >= 240) break;
  }
  return out.sort((a, b) => a.y - b.y || a.x - b.x);
}

// A wrapped line shares an edge and a baseline rhythm. Do not join short
// menu entries or the two halves of a table row as though they were prose.
function sentences(lines) {
  const groups = [];
  for (const line of lines) {
    const join = groups.findLast((group) => {
      const prev = group.at(-1), dy = line.y - (prev.y + prev.h);
      const shift = line.rtl ? prev.x + prev.w - line.x - line.w : prev.x - line.x;
      return group.length < 6 && line.rtl === prev.rtl && prev.w > prev.h * 5 && !LAST.test(prev.text) &&
        !/^[•●▪·–—*]|^\d+[.)] /u.test(line.text) && Math.abs(shift) < line.h * 1.3 &&
        Math.abs(prev.size - line.size) <= line.size * 0.36 && dy >= -line.h * 0.18 && dy < line.h * 0.94;
    });
    if (join) join.push(line);
    else groups.push([line]);
  }
  return groups;
}

module.exports = { compare, unchanged, linesOf, sentences, keyOf, privateLine };
