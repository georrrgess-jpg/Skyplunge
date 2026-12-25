'use strict';
// How a text with headings, lists and bold words is typed by hand: with the shortcuts of Word and
// Google Docs, as plain letters in Notepad, and elsewhere only the running text is typed while the
// rest goes in finished, as nobody knows what the program makes of it.
const { toBlocks } = require('../markup');

const LINES = new Set(['notepad', 'notepadpp']);
const SENDS = new Set(['whatsapp', 'discord', 'slack', 'teams', 'telegram', 'signal', 'messenger']); // there enter sends it
const TABLE = /^\s*\|.*\|\s*$/;
const NUMBER = /^\s*(\d{1,3})[.)]\s/;

/** How this program is written in. @param english its shortcuts are the English ones; those of Word are others in other languages */
function handOf(app, { english = true, browser = false } = {}) {
  if (app === 'gdocs') return { app, keys: true, bullet: ['ctrl', 'shift', '8'], number: ['ctrl', 'shift', '7'], plain: ['ctrl', 'alt', '0'], levels: 6 };
  if (app === 'word' && english) return { app, keys: true, bullet: ['ctrl', 'shift', 'l'], number: null, plain: ['ctrl', 'shift', 'n'], levels: 3 };
  return { app, keys: false, lines: LINES.has(app), soft: SENDS.has(app) || (browser && !['gdocs', 'gmail', 'outlookweb', 'notion'].includes(app)) };
}

/** The lines of the text as blocks, each with its source and whether an empty line stood before it. */
function pieces(source) {
  const out = [], lines = source.replace(/\r/g, '').split('\n');
  let gap = false;
  for (let i = 0; i < lines.length; i++) {
    let src = lines[i];
    if (!src.trim()) {
      gap = out.length > 0;
      continue;
    }
    while (TABLE.test(lines[i]) && TABLE.test(lines[i + 1] || '')) src += `\n${lines[++i]}`;
    const [b] = toBlocks(src);
    if (!b) continue;
    out.push({ ...b, src: src.trimStart() === src || b.kind !== 'li' ? src : `  ${src.trim()}`, no: Number(NUMBER.exec(src)?.[1]) || 0, gap });
    gap = false;
  }
  return out;
}

/** The letters of a line with the keys for bold and italic between them. Where there are none, a link keeps its address beside it. */
function inked({ text, marks = [] }, hand) {
  const out = [], cuts = [...new Set([0, text.length, ...marks.flatMap((m) => [m.from, m.to])])].sort((a, b) => a - b);
  let bold = false, italic = false;
  const turn = (b, i) => {
    if (hand.keys && b !== bold) out.push({ keys: ['ctrl', 'b'] });
    if (hand.keys && i !== italic) out.push({ keys: ['ctrl', 'i'] });
    [bold, italic] = [b, i];
  };
  for (let k = 0; k + 1 < cuts.length; k++) {
    const here = marks.filter((m) => m.from <= cuts[k] && m.to >= cuts[k + 1]);
    turn(here.some((m) => m.b), here.some((m) => m.i));
    const words = text.slice(cuts[k], cuts[k + 1]);
    // Google Docs offers people and files after an @, and the next enter would take one.
    if (hand.app === 'gdocs') words.split(/(?<=(?:^|\s)@\S+)(?=\s|$)/).forEach((part) => part && out.push({ text: part }, ...(/(?:^|\s)@\S+$/.test(part) ? [{ keys: ['esc'] }] : [])));
    else out.push({ text: words });
    for (const m of marks) if (m.href && m.to === cuts[k + 1] && !text.slice(m.from, m.to).includes(m.href)) out.push({ text: ` (${m.href.replace(/^mailto:/, '')})` });
  }
  turn(false, false);
  return out.filter((x) => x.keys || x.text);
}

const ENTER = { keys: ['enter'] };

/** @returns what to do one after another: { text } to type, { keys } to press, { paste } to put in at once as `write` does */
function strokes(source, hand) {
  const out = [], all = pieces(source), enter = hand.soft ? { keys: ['shift', 'enter'] } : ENTER;
  let list = null; // { tag, level }
  const leave = () => {
    if (!list) return;
    out.push(ENTER);
    // An empty item ends the list in Google Docs, one level at a time. In Word the style is what makes it one.
    if (hand.app === 'gdocs') for (let i = 0; i < list.level; i++) out.push(ENTER);
    else out.push({ keys: hand.plain });
    list = null;
  };
  let fresh = true; // the cursor stands on a line of its own
  all.forEach((b, i) => {
    const typed = b.kind === 'p' || b.kind === 'quote' || (hand.keys && (b.kind === 'h' || (b.kind === 'li' && (b.tag === 'ul' || hand.number)))) || (!hand.keys && hand.lines && b.kind !== 'table' && b.kind !== 'hr');
    const listed = hand.keys && typed && b.kind === 'li', plain = hand.keys || hand.lines || hand.soft || !b.marks?.some((m) => m.b || m.i || m.code || m.href);
    if (list && !(listed && list.tag === b.tag)) (leave(), (fresh = true));
    if (!fresh) out.push(enter);
    if (b.gap && !fresh && !hand.keys) out.push(enter);
    if (b.gap && hand.app === 'gdocs' && b.kind === 'p' && all[i - 1]?.kind === 'p') out.push(ENTER);
    fresh = false;
    if (!typed || !plain) {
      // Items of one list belong together, or each would begin at 1 again.
      const prior = out.at(-1), at = out.length - 1 - (prior === enter ? 1 : 0);
      if (b.kind === 'li' && all[i - 1]?.kind === 'li' && out[at]?.paste) {
        out[at].paste += `\n${b.src}`;
        out.length = at + 1;
      } else out.push({ paste: b.src });
      fresh = b.kind === 'table' && hand.keys; // the cursor stands below it
      return;
    }
    if (listed) {
      if (!list) out.push({ keys: b.tag === 'ul' ? hand.bullet : hand.number });
      for (let l = list?.level || 1; l !== b.level; l += Math.sign(b.level - l)) out.push({ keys: b.level > l ? ['tab'] : ['shift', 'tab'] });
      list = { tag: b.tag, level: b.level };
    } else if (b.kind === 'h' && hand.keys) out.push({ keys: ['ctrl', 'alt', String(Math.min(hand.levels, b.level))] });
    else if (b.kind === 'li') out.push({ text: `${'  '.repeat(b.level - 1)}${b.tag === 'ul' ? '-' : `${b.no || 1}.`} ` });
    out.push(...inked(b, hand));
  });
  // An empty line at the beginning or the end sets it off from what is there.
  const edge = (re) => Array(Math.min(2, (re.exec(source.replace(/\r/g, ''))?.[0].match(/\n/g) || []).length)).fill(enter);
  return all.length ? [...edge(/^\s*\n/), ...out, ...edge(/\n\s*$/)] : out;
}

module.exports = { strokes, handOf, pieces };
