'use strict';
// Cuts a document into passages: a few sentences each, that stay within one page,
// sheet or section and can be shown and quoted by themselves.

const FULL = 560; // letters; five of these are what a question may cost
const MOST = 700;
const SMALL = 200; // a section shorter than this shares its passage with the next one
const LETTERS = 400000; // of one document; a thick book

/** Collects what is read from a document: out.where('page 3'), out.head('Deposit'), out.para('The deposit is ...') */
class Reader {
  constructor() {
    this.title = '';
    this.blocks = [];
    this.at = '';
    this.section = '';
    this.letters = 0;
  }

  get full() {
    return this.letters > LETTERS;
  }

  where(place) {
    this.at = place;
  }

  head(text) {
    const t = text.replace(/\s+/g, ' ').trim();
    if (!t) return;
    if (t.length > 140) return this.para(t);
    this.section = t;
    this.blocks.push({ where: this.at, head: t, text: '' });
  }

  para(text) {
    const t = text.replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').trim();
    if (!t || this.full) return;
    this.letters += t.length;
    this.blocks.push({ where: this.at, head: this.section, text: t });
  }
}

/** Long paragraphs end at a sentence, or at least at a word. */
function pieces(text) {
  if (text.length <= MOST) return [text];
  const out = [];
  let now = '';
  for (const s of text.match(/[^.!?\n]+(?:[.!?]+(?=\s|$)|\n|$)|[.!?\n]+/g) || [text]) {
    if (now && now.length + s.length > FULL) out.push(now), (now = '');
    now += s;
    while (now.length > MOST) {
      const cut = now.lastIndexOf(' ', FULL) > 200 ? now.lastIndexOf(' ', FULL) : FULL;
      out.push(now.slice(0, cut));
      now = now.slice(cut);
    }
  }
  if (now.trim()) out.push(now);
  return out.map((s) => s.trim()).filter(Boolean);
}

/** @returns [{ where, head, text }] */
function passages(blocks) {
  const out = [];
  let now = null;
  const close = () => {
    if (now?.text) out.push(now);
    now = null;
  };
  for (const b of blocks) {
    if (now && now.where !== b.where) close();
    if (!b.text) { // a heading
      if (now?.text && now.text.length < SMALL) now.text += `\n${b.head}`;
      else close();
      continue;
    }
    for (const text of pieces(b.text)) {
      if (now && now.text.length + text.length > FULL && now.text.length >= SMALL / 2) close();
      if (now && now.text.length + text.length > MOST) close();
      if (!now) now = { where: b.where, head: b.head, text: '' };
      now.text += (now.text && '\n') + text;
    }
  }
  close();
  return out;
}

module.exports = { Reader, passages, LETTERS };
