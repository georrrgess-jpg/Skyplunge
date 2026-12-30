'use strict';
// How a text with headings, lists and bold words is typed by hand: with the shortcuts of Word and
// Google Docs, as plain letters in Notepad, and elsewhere only the running text is typed while the
// rest goes in finished, as nobody knows what the program makes of it.
//
// Programs also make things of plain letters: a list of "a) ", a menu of "/", a message sent of enter, the
// next box of a tab. What would set that off goes in as one small paste, which none of them reacts to.
//
// Each stroke also says what it stands for in the text as it was written (`md`), so that what is left can
// be shown, changed and kept as a text at any moment.
const { toBlocks } = require('../markup');

const LINES = new Set(['notepad', 'notepadpp']);
const SENDS = new Set(['whatsapp', 'discord', 'slack', 'teams', 'telegram', 'signal', 'messenger', 'chatgpt', 'claude', 'gemini', 'copilot', 'perplexity', 'notebooklm', 'midjourney', 'suno', 'runway', 'v0', 'cursor', 'huggingface', 'zoom', 'steam', 'instagram', 'facebook', 'x', 'linkedin']); // there enter sends it
const PAGES = new Set(['gdocs', 'gmail', 'outlookweb', 'notion', 'word']); // in the browser, and made for writing
const WRITES = new Set(['word', 'gdocs', 'notepad', 'notepadpp', 'lowriter', 'outlook', 'outlookweb', 'gmail', 'notion', 'obsidian', 'powerpoint', 'gslides']);
const WRITERS = /^(?:wordpad|write|onenote\w*|notepad\+\+|notepad[23]|evernote|joplin|typora|thunderbird|scrivener|focuswriter|soffice.*|hxoutlook|olk|stikynot|microsoft\.notes|wps|bear|simplenote)$/i;
const TABBED = new Set(['word', 'notepad', 'notepadpp', 'lowriter']); // a tab is a tab there, at the start of a line
// Makes a list or a heading of it as soon as the space is typed.
const LISTS = new Set(['word', 'gdocs', 'notion', 'outlook', 'outlookweb', 'gmail', 'obsidian', 'powerpoint', 'gslides', 'teams', 'slack']);
const LISTING = /^[ \t]*(?:[-*+•>–—]|#{1,6}|\(?(?:\d{1,3}|[a-zA-Z]|[ivxIVX]{1,4})[.)]|\[[ x]?\])[ \t]+/;
// Makes one sign of several, a face of a colon or an arrow of a dash.
const MAKES = new Set(['word', 'gdocs', 'notion', 'outlook', 'outlookweb', 'powerpoint', 'gslides', 'teams', 'slack', 'discord', 'whatsapp']);
const MADE = /(\.{3,}|\((?:c|r|tm|e)\)|<?[-=]{1,3}>|<[-=]{1,3}|--+|[:;]-?[()|DPp](?![\p{L}\p{N}]))/iu;
// Opens a menu of people, channels, commands or emoji, and the next enter would take one.
const MENUS = { notion: /^(?:[@/+]|\[\[|:\w)/, slack: /^(?:[@#/]|:\w)/, teams: /^(?:[@/]|:\w)/, discord: /^(?:[@#/]|:\w)/, whatsapp: /^(?:@|:\w)/, outlook: /^@/, outlookweb: /^[@/]/, gmail: /^[@+]\w/, gdocs: /^:\w/, obsidian: /^(?:\[\[|\/|#)/, chatgpt: /^[@/]/, claude: /^[@/]/, gemini: /^[@/]/, copilot: /^[@/]/, perplexity: /^[@/]/, notebooklm: /^[@/]/, midjourney: /^[@/]/, suno: /^[@/]/, runway: /^[@/]/, v0: /^[@/]/, cursor: /^[@/]/, huggingface: /^[@/]/ };
const HERE = '\u2060'; // stands for the letters before, so that the rest of a line is not taken for the start of one
const TABLE = /^\s*\|.*\|\s*$/;
const NUMBER = /^\s*(\d{1,3})[.)]\s/;

/**
 * How this program is written in. @param english its shortcuts are the English ones; those of Word are others in other languages
 * @param exe its name, and @param careful whether enter may send something in a program that nobody knows: then a new line takes shift, too
 */
function handOf(app, { english = true, browser = false, exe = '', careful = false } = {}) {
  if (app === 'gdocs') return { app, keys: true, bullet: ['ctrl', 'shift', '8'], number: ['ctrl', 'shift', '7'], plain: ['ctrl', 'alt', '0'], levels: 6 };
  if (app === 'word' && english) return { app, keys: true, bullet: ['ctrl', 'shift', 'l'], number: null, plain: ['ctrl', 'shift', 'n'], levels: 3 };
  return { app, keys: false, lines: LINES.has(app), soft: SENDS.has(app) || (browser ? !PAGES.has(app) : careful && !WRITES.has(app) && !WRITERS.test(exe)) };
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

/** The words of a text apart from those that would open a menu, and tabs that would go to the next box. */
function apart(text, hand, first) {
  const menus = MENUS[hand.app], out = [];
  const add = (x) => {
    const last = out.at(-1);
    if (x.text !== undefined && last?.text !== undefined) last.text += x.text;
    else if (x.text !== '' && x.paste !== '') out.push(x);
  };
  const lead = first && LISTS.has(hand.app) ? LISTING.exec(text)?.[0] : '';
  if (lead) {
    add({ paste: lead, plain: true });
    text = text.slice(lead.length);
  }
  for (const [part] of text.matchAll(/\t+|[^\S\t]+|\S+/g)) {
    if (part[0] === '\t' && !(TABBED.has(hand.app) && first && !out.length)) add(hand.soft || !WRITES.has(hand.app) ? { text: '    ' } : { paste: part, plain: true });
    else if (menus?.test(part.replace(HERE, ''))) add({ paste: part, plain: true });
    else if (MAKES.has(hand.app) && MADE.test(part) && !part.includes('://')) part.split(MADE).forEach((x, i) => x && add(i % 2 ? { paste: x, plain: true } : { text: x }));
    else add({ text: part });
  }
  return out;
}

/** The letters of a line with the keys for bold and italic between them. Where there are none, a link keeps its address beside it. */
function inked({ text, marks = [] }, hand) {
  const out = [], cuts = [...new Set([0, text.length, ...marks.flatMap((m) => [m.from, m.to])])].sort((a, b) => a - b);
  let bold = false, italic = false;
  const turn = (b, i) => {
    if (hand.keys && i !== italic && !i) out.push({ keys: ['ctrl', 'i'], md: '*' });
    if (hand.keys && b !== bold) out.push({ keys: ['ctrl', 'b'], md: '**' });
    if (hand.keys && i !== italic && i) out.push({ keys: ['ctrl', 'i'], md: '*' });
    [bold, italic] = [b, i];
  };
  for (let k = 0; k + 1 < cuts.length; k++) {
    const here = marks.filter((m) => m.from <= cuts[k] && m.to >= cuts[k + 1]);
    turn(here.some((m) => m.b), here.some((m) => m.i));
    const words = text.slice(cuts[k], cuts[k + 1]);
    // Google Docs offers people and files after an @, and the next enter would take one.
    if (hand.app === 'gdocs') words.split(/(?<=(?:^|\s)@\S+)(?=\s|$)/).forEach((part, n) => part && out.push(...apart(part, hand, !k && !n), ...(/(?:^|\s)@\S+$/.test(part) ? [{ keys: ['esc'], md: '' }] : [])));
    else out.push(...apart(words, hand, !k));
    for (const m of marks) if (m.href && m.to === cuts[k + 1] && !text.slice(m.from, m.to).includes(m.href)) out.push({ text: ` (${m.href.replace(/^mailto:/, '')})` });
  }
  turn(false, false);
  return out.filter((x) => x.keys || x.text || x.paste);
}

/**
 * @param from where it goes on, when it is the rest of a text: { inside: in the middle of a line, list: { tag, level } it stands in, or null }
 * @returns what to do one after another: { text } to type, { keys } to press, { paste } to put in at once as `write` does, or { paste, plain } as it is.
 *   `md` is what it stands for in the source, `pre` the sign before a line, `first` begins one, `list` the list the cursor is in from then on
 */
function strokes(source, hand, from = {}) {
  const out = [], all = pieces(source), key = hand.soft ? ['shift', 'enter'] : ['enter'];
  const enter = (md = '\n') => ({ keys: key, md, line: true });
  let list = from.list || null; // { tag, level }
  let there = !!list && !from.inside; // the cursor stands on a new item already
  if (list && from.inside && all[0]) all[0] = { ...all[0], kind: 'li', tag: list.tag, level: list.level, again: true };
  const leave = () => {
    if (!list) return;
    if (!there) out.push({ keys: ['enter'], md: '\n', line: true });
    there = false;
    // An empty item ends the list in Google Docs, one level at a time. In Word the style is what makes it one.
    if (hand.app === 'gdocs') for (let i = 0; i < list.level; i++) out.push({ keys: ['enter'], md: '', line: true });
    else out.push({ keys: hand.plain, md: '', line: true });
    out.at(-1).list = list = null;
  };
  let fresh = true; // the cursor stands on a line of its own
  all.forEach((b, i) => {
    const typed = b.kind === 'p' || b.kind === 'quote' || (hand.keys && (b.kind === 'h' || (b.kind === 'li' && (b.tag === 'ul' || hand.number)))) || (!hand.keys && hand.lines && b.kind !== 'table' && b.kind !== 'hr');
    const listed = hand.keys && typed && b.kind === 'li', plain = hand.keys || hand.lines || hand.soft || !b.marks?.some((m) => m.b || m.i || m.code || m.href);
    if (list && !(listed && list.tag === b.tag)) (leave(), (fresh = true));
    const gap = b.gap ? '\n\n' : '\n';
    let brk = null;
    if (!fresh) out.push((brk = enter(b.gap && !hand.keys ? '\n' : gap)));
    if (b.gap && !fresh && !hand.keys) out.push((brk = enter()));
    if (b.gap && brk && hand.app === 'gdocs' && b.kind === 'p' && all[i - 1]?.kind === 'p') {
      brk.md = '\n';
      out.push(enter());
    }
    fresh = there = false;
    const start = out.length;
    if (!typed || !plain) {
      // Items of one list belong together, or each would begin at 1 again.
      const at = out.length - 1 - (brk ? 1 : 0);
      if (b.kind === 'li' && all[i - 1]?.kind === 'li' && out[at]?.paste && !out[at].plain) {
        out[at].paste += `\n${b.src}`;
        out[at].md = out[at].paste;
        out.length = at + 1;
      } else out.push({ paste: b.src, md: b.src, first: true });
      fresh = b.kind === 'table' && hand.keys; // the cursor stands below it
      if (fresh) Object.assign(out.at(-1), { md: `${b.src}\n`, line: true });
      return;
    }
    let sign = '';
    if (listed) {
      if (!list) out.push({ keys: b.tag === 'ul' ? hand.bullet : hand.number, md: '' });
      for (let l = list?.level || 1; l !== b.level; l += Math.sign(b.level - l)) out.push({ keys: b.level > l ? ['tab'] : ['shift', 'tab'], md: '' });
      list = { tag: b.tag, level: b.level };
      if (!b.again) sign = `${'  '.repeat(b.level - 1)}${b.tag === 'ul' ? '-' : `${b.no || 1}.`} `;
      if (out.length > start) out.at(-1).list = list;
    } else if (b.kind === 'h' && hand.keys) {
      out.push({ keys: ['ctrl', 'alt', String(Math.min(hand.levels, b.level))], md: '' });
      sign = `${'#'.repeat(b.level)} `;
    } else if (b.kind === 'li') out.push({ text: `${'  '.repeat(b.level - 1)}${b.tag === 'ul' ? '-' : `${b.no || 1}.`} ` });
    out.push(...inked(b, hand));
    if (out.length > start) {
      out[start].first = true;
      if (sign) out[start].pre = sign;
    }
  });
  // An empty line at the beginning or the end sets it off from what is there.
  const edge = (re) => Array.from({ length: Math.min(2, (re.exec(source.replace(/\r/g, ''))?.[0].match(/\n/g) || []).length) }, () => enter());
  const made = all.length ? [...edge(/^\s*\n/), ...out, ...edge(/\n\s*$/)] : out;
  for (const s of made) {
    if (s.md === undefined) s.md = s.text ?? s.paste;
    if (s.pre) s.md = s.pre + s.md;
  }
  return made;
}

/** The strokes for the rest of a text, from where the cursor stands. @param from as in strokes, and { bold, italic }: how the last letter looks */
function onward(rest, hand, from = {}) {
  if (!from.inside) return strokes(rest, hand, from);
  // Where bold or italic letters end right here, there is nothing in them any more: only their key.
  const ends = /^\*{1,3}/.exec(rest)?.[0].length || 0, shut = { 3: 'ib', 2: 'b', 1: 'i' }[ends] || '';
  if (shut && [...shut].every((k) => from[k === 'b' ? 'bold' : 'italic']) && hand.keys) {
    return [...[...shut].map((k) => ({ keys: ['ctrl', k], md: k === 'b' ? '**' : '*' })), ...onward(rest.slice(ends), hand, { ...from, ...(shut.includes('b') && { bold: false }), ...(shut.includes('i') && { italic: false }) })];
  }
  const open = `${from.bold ? '**' : ''}${from.italic ? '*' : ''}`;
  const list = strokes(HERE + open + rest, hand, from), at = list.findIndex((s) => (s.text ?? s.paste ?? '').includes(HERE));
  if (at >= 0) {
    const s = list[at], part = s.text !== undefined ? 'text' : 'paste';
    s[part] = s[part].replace(HERE, '');
    s.md = s.md.replace(HERE, '');
    if (!s[part]) list.splice(at, 1);
  }
  // Bold it is already; what would turn that on once more turns it off.
  const off = [from.bold && 'b', from.italic && 'i'].filter(Boolean);
  for (const k of off) {
    const i = list.findIndex((s) => s.text !== undefined || s.paste !== undefined || s.line), j = list.findIndex((s) => s.keys?.[1] === k && s.keys.length === 2);
    if (j >= 0 && (i < 0 || j < i)) list.splice(j, 1);
    else if (hand.keys) list.unshift({ keys: ['ctrl', k], md: '' });
  }
  return list;
}

/** How it stands before stroke `at`, of which something is typed when `begun`: { inside: in the middle of a line, list, bold, italic } */
function stateAt(list, at, begun = false, from = {}) {
  const now = { inside: begun || (at > 0 ? !list[at - 1].line && !list[at]?.first : !!from.inside), list: from.list || null, bold: !!from.bold, italic: !!from.italic };
  for (const s of list.slice(0, at)) {
    if (s.list !== undefined) now.list = s.list;
    if (s.keys?.length === 2 && s.keys[0] === 'ctrl' && s.keys[1] === 'b') now.bold = !now.bold;
    if (s.keys?.length === 2 && s.keys[0] === 'ctrl' && s.keys[1] === 'i') now.italic = !now.italic;
  }
  return now;
}

module.exports = { strokes, onward, stateAt, handOf, pieces };
