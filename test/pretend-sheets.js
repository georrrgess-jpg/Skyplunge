'use strict';
// The part for worksheets with everything around it pretended: the model's replies are scripted, and what is printed or
// told is kept. For sheets.test.js and pages-open.test.js.
const fs = require('fs');
const os = require('os');
const path = require('path');
const EventEmitter = require('events');
const { subject, figure } = require('../src/main/learn/look');
const { plain, spoken } = require('../src/main/learn/words');

/** Asks like learn's: replies come one after the other, and a text comes piece by piece as a real one does. */
const scripted = (...replies) => {
  const asked = [];
  return { asked, data: async (brief, material, ask, { signal, onText, read: reads } = {}) => {
    asked.push({ brief, material, ask, all: [brief, material, ask].map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join('\n') });
    const r = replies.shift();
    if (r instanceof Error) throw r;
    if (typeof r === 'function') return r(signal);
    const text = typeof r === 'string' ? r : JSON.stringify(r ?? {});
    if (onText) for (let i = 0; i < text.length + 40; i += 40) onText(text.slice(0, i));
    return reads ? reads(text) : typeof r === 'string' ? null : structuredClone(r);
  } };
};
function part({ key = true, once = scripted(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-sheets-')), text = {} } = {}) {
  const talk = Object.assign(new EventEmitter(), { active: true, epoch: 1, skills: [], wishes: [], use(s) { this.skills.push(s); }, submit(t) { this.wishes.push(t); } }), pages = new Map(), told = [], said = [], quits = [], printed = [];
  talk.on('caption', (c) => said.push(c.text));
  const decks = { decks: [{ id: 'd1', name: 'Biology', cards: [{ q: 'What holds the DNA?', a: 'the nucleus', topic: 'Cells', from: 'The nucleus holds the DNA.' }] }], topics: () => [{ topic: 'Cells', weak: true }], get: (id) => decks.decks.find((d) => d.id === id), named: () => null, add: (d) => (decks.decks.push({ id: 'new', ...d }), decks.decks.at(-1)), extend: () => 0 };
  const ctx = {
    app: { getPath: () => dir }, agent: {}, talk, settings: { key: () => (key ? 'k' : '') }, clipboard: {}, shell: { openExternal() {}, showItemInFolder() {} }, onQuit: (fn) => quits.push(fn),
    home: { page: (n, h) => pages.set(n, h), tell: (n, d) => told.push(d), open() {}, window: () => ({ isVisible: () => true, isMinimized: () => false }) },
    paper: { pdf: async (html) => Buffer.from(`%PDF ${html.length}`), print: async (html, o) => printed.push({ html, ...o }), pictures: async (l) => l.map(() => null), size: () => 'A4' },
    parts: { learn: { once, subject, figure, plain, spoken, source: { LONGEST: 4e5, readFile: async () => ({ text: 'x' }), copied: async () => ({ text: text.copied || '', name: 'Copied', from: 'what you copied' }), noteFile: async () => null, nameOf: (f) => path.basename(f) } }, study: { decks, quiz: { going: false } } },
  };
  const api = require('../src/main/parts/sheets')(ctx), call = async (name, data) => pages.get('sheets')[name](data);
  const say = async (t) => { const m = api.skill.match(t, {}); return m ? { care: m.care, ...(await m.run()) } : null; };
  return { api, call, say, talk, told, said, dir, printed, decks, once, quit: () => (quits.forEach((f) => f()), fs.rmSync(dir, { recursive: true, force: true })) };
}

module.exports = { part, scripted };
