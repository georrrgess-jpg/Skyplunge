'use strict';
// Where what is to be learned comes from: a document, what they have selected or copied, a deck of cards, or a topic alone.
const path = require('path');
const { extract, canRead, PICTURE } = require('../library/extract');
const { layout } = require('../ocr/layout');

const SCANS = 12; // pages of pictures that are read for one thing
const LONGEST = 400000; // letters that are taken from a page or the clipboard
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const nameOf = (file) => path.basename(file).replace(/\.\w+$/, '').replace(/[_-]+/g, ' ').trim();

module.exports = ({ agent, clipboard, clip, files, parts = {} }) => {
  /** @returns { text, left: what of it was not read } */
  async function readFile(file, signal) {
    const reader = parts.ocr?.reader, picture = PICTURE.test(file);
    if (!picture && !canRead(file)) throw new Error(`I can’t read ${path.basename(file)}. Word, PDF, PowerPoint and text files work.`);
    const seen = new Map();
    const got = await extract(file).catch((e) => { throw new Error(e.code === 'ENOENT' ? 'That file is not there any more.' : `I couldn’t read ${path.basename(file)}. It may be damaged or need a password.`); });
    if (got.large) throw new Error(`${path.basename(file)} is too large for me.`);
    const scans = got.scans || [];
    if (scans.length && reader?.able) {
      for (const page of scans.slice(0, SCANS)) {
        if (signal?.aborted) return { text: '', left: '' };
        const read = await reader.read({ file, page, full: true, signal }).catch(() => null);
        if (read) seen.set(page, layout(read).blocks);
      }
    }
    const { passages } = seen.size ? await extract(file, { seen }) : got;
    let head = '';
    const text = passages.map((p) => (p.head && p.head !== head && !p.text.startsWith(p.head) ? `${(head = p.head)}\n${p.text}` : p.text)).join('\n\n');
    const missed = scans.length - seen.size;
    if (!text.trim()) throw new Error(`There is no text in ${path.basename(file)} that I can read.`);
    return { text, left: missed > 0 ? `${many(missed, 'page is a scan', 'pages are scans')} that I did not read` : '' };
  }

  /** The part of a guide they are reading, or what Bob has just told them. "That" is hardly something copied an hour ago. */
  function atHand({ guides = true } = {}) {
    const open = guides && parts['study-guides']?.reads?.();
    if (open) return open;
    const { asked = '', answer = '' } = agent?.explainer?.lastTold?.() || {};
    if (answer.length < 160) return null;
    const name = asked.replace(/\s+/g, ' ').replace(/[?.!]+$/, '').trim().slice(0, 60);
    return { text: `${asked}\n\n${answer}`, name: name ? name[0].toUpperCase() + name.slice(1) : 'What Bob told you', from: 'what I just told you' };
  }

  /** What is selected in front, else what was just said or read, else what they have copied. @returns { text, name, from } */
  async function copied({ copied: only = false, that = false, guides = true } = {}) {
    const s = only ? null : await parts.text?.inside?.selected.take().catch(() => null);
    if (s?.text?.trim().length > 40) return { text: s.text.slice(0, LONGEST), name: 'Selected notes', from: 'what you selected' };
    const hand = only ? null : atHand({ guides });
    if (hand && (that || (await clip.isSecret()))) return hand;
    if (await clip.isSecret()) throw new Error('What you copied is marked as private, so I leave it alone.');
    const text = await clipboard.readText();
    if (hand && String(text || '').trim().length < 200) return hand; // a word or a link on the clipboard is not what they mean
    if (!text?.trim()) throw new Error('I see no text that is selected or copied. Select your notes and ask me again.');
    return { text: text.slice(0, LONGEST), name: 'Copied notes', from: 'what you copied' };
  }

  /** The document that "my biology notes" is, or null. @param about { file, name } */
  async function noteFile(about) {
    const usable = (list) => list.filter((h) => canRead(h.file) || (PICTURE.test(h.file) && parts.ocr?.reader?.able));
    for (const name of [...new Set([about.file, about.name].filter(Boolean))]) {
      const [hit] = usable((await files.find(name).catch(() => [])) || []);
      if (hit) return hit.file;
    }
    return null;
  }

  return { readFile, copied, noteFile, nameOf, LONGEST };
};
