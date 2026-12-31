'use strict';
// What an honest opinion is wanted about: the file that they named, the words that they have selected, what Bob made a
// moment ago, what they dropped on him, or the window in front. A text goes to the judge as words, a picture as a picture,
// and a sheet as what the doctor finds in it and its rows. Password fields are blank and private windows are refused, as
// for everything else that he reads, see ../translation/target.js.
const fs = require('fs');
const path = require('path');
const { byFile } = require('./ask');
const { secretFile } = require('../code/hidden');

const LARGE = 40 << 20, WORDS = 60000, HEARD = new Set(['music', 'audio', 'film']);
const PICTURE = /\.(?:png|jpe?g|webp|gif|bmp)$/i, PLAIN = /\.(?:txt|md|markdown|py|js|mjs|ts|html?|css|java|c|cpp|h|cs|ino|tex|json|sql|rs|go|rb|php|csv)$/i;
const oops = (text) => Object.assign(new Error(text), { plain: true });
/** The title of a window is written by the page in it, so it is a name and nothing more. */
const named = (s) => String(s || '').replace(/["“”\n\r<>`]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'what is in front';
const joined = (blocks) => blocks.map((b) => (b.kind === 'h' ? `# ${b.text}` : b.text)).filter(Boolean).join('\n\n').slice(0, WORDS);

/** @returns { title, kind, words, pictures, files, file } */
async function ofFile(file, kind, signal) {
  const s = await fs.promises.stat(file).catch(() => null), name = path.basename(file);
  if (!s?.isFile()) throw oops(`I can’t find “${name}” any more.`);
  if (secretFile(file)) throw oops(`“${name}” holds keys or passwords, so I leave it alone.`);
  if (s.size > LARGE) throw oops(`“${name}” is too large for me to look at as a whole.`);
  const is = byFile(name), out = { title: name, kind: kind === 'any' || is === 'sheet' ? (is === 'any' ? kind : is) : kind, words: '', pictures: [], files: [{ path: file }], file };
  if (PICTURE.test(file)) return { ...out, pictures: [file], kind: ['text', 'any'].includes(out.kind) ? 'picture' : out.kind };
  if (/\.(?:pdf|docx)$/i.test(file)) {
    const doc = await require('../marker/files').read(file, signal);
    if (doc.scan) throw oops(`“${name}” is a scan without text in it. Open it, and I’ll judge the page that is in front.`);
    return { ...out, words: joined(doc.blocks) };
  }
  if (PLAIN.test(file)) return { ...out, words: (await fs.promises.readFile(file, 'utf8')).slice(0, WORDS) };
  const { extract, canRead, kindOf } = require('../library/extract');
  if (!canRead(file) || !kindOf(file)) throw oops(`I can’t look into “${name}” by itself. Open it, and I’ll judge what is in front.`);
  const { passages } = await extract(file);
  let head = '';
  return { ...out, words: passages.map((p) => { const h = [p.where, p.head].filter(Boolean).join(', '), first = h !== head; head = h; return `${first && h ? `# ${h}\n` : ''}${p.text}`; }).join('\n').slice(0, WORDS) };
}

/** @param picture (frame) => a data URL  @param reader the reader of ../marker/screen.js */
function front(ctx, { picture, reader }) {
  const front = () => ctx.agent.front?.() || null;

  async function ofWindow(kind, signal) {
    if (ctx.critic?.window) return ctx.critic.window(kind, signal);
    const w = front();
    if (!w || !ctx.isWin || (/^explorer$/i.test(w.exe || '') && /^(?:program manager)?$/i.test(w.title || ''))) throw Object.assign(oops('Tell me what to judge: open it, select the words, or drop the file on me.'), { which: true });
    // A file that is open is better than its window: then it is the whole of it.
    const file = await Promise.resolve(ctx.parts.spaces?.look?.shown?.({ id: w.id, title: w.title, exe: w.exe })).catch(() => ''), is = file ? byFile(file) : '';
    if (file && ['text', 'slides', 'sheet', 'picture', 'program'].includes(is) && (kind === 'any' || kind === is || (['design', 'photo'].includes(kind) && is === 'picture'))) {
      const got = await ofFile(file, kind, signal).catch(() => null);
      if (got && (got.words || got.pictures.length)) return is === 'slides' ? { ...got, pictures: await look(signal).then((p) => [p.url], () => []) } : got;
    }
    if (['text', 'any'].includes(kind)) {
      const got = await reader().text(signal).catch((e) => { if (kind === 'text') throw e.translation ? oops(e.message) : e; return null; }), words = got ? joined(got.blocks) : '';
      // A page of a shop has words too: only what reads like a text is judged as one.
      if (words.split(/\s+/).length >= (kind === 'text' ? 30 : 180)) return { title: got.title || 'the text in front', kind: 'text', words, pictures: [], files: got.file ? [{ path: got.file }] : [], file: got.file || '', part: got.part };
      if (kind === 'text') throw oops('I can’t find enough text there. Select it, and ask again.');
    }
    const { url, title } = await look(signal);
    return { title, kind: kind === 'any' ? 'design' : kind, words: '', pictures: [url], files: [], file: '', unheard: HEARD.has(kind) };
  }
  async function look(signal) {
    if (ctx.eyes?.restricted?.(null)) throw oops('Screen reading is paused, so I can’t see it.');
    const { current, snapshot } = require('../translation/target');
    try {
      const target = current(ctx), { frame } = await snapshot(ctx, target, signal, { boxes: true });
      return { url: picture(frame), title: target.title.replace(/ [-–—] [^-–—]*$/, '') };
    } catch (e) { throw e.translation ? oops(e.message) : e; }
  }

  /** @param wish see ./ask.js  @param made what Bob made last: { id, title, kind, … } or null */
  return async function find(wish, { made = null, signal } = {}) {
    if (wish.file) return { ...(await ofFile(wish.file, wish.kind, signal)), where: 'file' };
    if (wish.name) {
      const hit = (await ctx.files.find(wish.name).catch(() => []))[0]?.file;
      if (!hit) throw Object.assign(oops(`I couldn’t find “${wish.name}”. Open it, or drop it on me.`), { which: true });
      return { ...(await ofFile(hit, wish.kind, signal)), where: 'file' };
    }
    if (['text', 'any', 'program'].includes(wish.kind)) {
      const s = await ctx.parts.text?.inside?.selected?.take?.({ exact: wish.kind === 'any', signal }).catch(() => null);
      if (s?.no) throw oops('That is a password or private, so I didn’t read it.');
      if (s?.text && s.text.trim().split(/\s+/).length >= 8) return { title: 'the selected text', kind: wish.kind === 'program' ? 'program' : 'text', words: s.text, pictures: [], files: [], file: '', where: 'selected', editable: s.editable === true };
    }
    if (made) return { ...made, where: 'made' };
    const given = ctx.parts.toolkit?.last?.();
    if (given?.given && given.files?.length === 1) return { ...(await ofFile(given.files[0], wish.kind, signal)), where: 'file' };
    const got = await ofWindow(wish.kind, signal);
    return { ...got, title: named(got.title), where: 'window' };
  };
}

module.exports = { front, ofFile };
