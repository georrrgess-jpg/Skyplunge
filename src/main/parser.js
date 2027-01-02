'use strict';
// Bob's command language. The model writes one command per line and each line
// runs the moment its newline arrives, while the rest is still streaming.

const { pullStyle } = require('./ink');
const { isRange, isCell } = require('./markup');
const { OPS } = require('./ops');
const { stepOf } = require('./showme/steps');
const pointing = require('./pointing');
const { Feed } = require('./pen/feed');

function num(token) {
  const n = Number(token);
  if (!Number.isFinite(n)) throw new Error(`expected a number, got "${token}"`);
  return n;
}

function splitArgs(rest, count) {
  const parts = rest.trim().split(/[\s,]+/);
  if (parts.length < count || parts[0] === '') throw new Error(`expected ${count} numbers`);
  const nums = parts.slice(0, count).map(num);
  // Re-find the tail so that labels keep their original spacing.
  const tail = rest.trim().replace(new RegExp(`^(?:[^\\s,]+[\\s,]*){${count}}`), '').trim();
  return { nums, tail };
}

const namesOf = (s) => s.split('|').map((n) => n.trim().replace(/^["'“]|["'”]$/g, '')).filter(Boolean);
const { unescapeText } = require('./unescape');

const KEY_NAME = /^(?:(?:ctrl|alt|shift|win)\+\S+|enter|return|esc|escape|tab|f(?:[1-9]|1[0-2]))$/i; // "press Home" and "press Delete" mean a button

const NUMBERED = /^\s*#(\d{1,3})(?=\s|$)/; // "click #14": number 14 in the last list of what is on screen

// --- slips of the pen --------------------------------------------------------------------
// A line that does not follow the book to the letter but can mean only one thing is taken for that. Turned down,
// it would cost another call, and "key ctrl + s" would press ctrl and then type an s.
const KEYS = {
  control: 'ctrl', ctl: 'ctrl', option: 'alt', windows: 'win', super: 'win', meta: 'win', return: 'enter', escape: 'esc', del: 'delete', ins: 'insert', spacebar: 'space', bksp: 'backspace',
  pgup: 'pageup', pgdn: 'pagedown', pgdown: 'pagedown', arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right', prtsc: 'printscreen', printscrn: 'printscreen',
};
const MOVES = /^(?:up|down|left|right|pageup|pagedown|backspace|delete)$/; // "key down 5" is five times, "key tab 5" may well be a 5 in the next box
const MOST_TIMES = 50;

/** "Ctrl + Shift + T", "ctrl-s", "page down", "down x3" as the keys that they are. */
function combosOf(rest) {
  const text = rest.trim().toLowerCase().replace(/(?:\\n)+$/, '')
    .replace(/\s*\+\s*/g, '+').replace(/\+\+(?=\s|$)/g, '+plus')
    .replace(/\b(ctrl|control|alt|shift|win|cmd)-(?=\S)/g, '$1+')
    .replace(/\b(?:page|pg) ?(up|down)\b/g, 'page$1').replace(/\barrow (up|down|left|right)\b|\b(up|down|left|right) arrow\b/g, '$1$2')
    .replace(/\bspace bar\b/g, 'space').replace(/\bback space\b/g, 'backspace').replace(/\bprint screen\b/g, 'printscreen').replace(/\bcaps lock\b/g, 'capslock')
    .replace(/,(?=\s)|(?<=[^\s+]),$/g, '').replace(/\s+(?:and )?then\s+/g, ' ');
  const combos = [], again = (n) => {
    for (let i = 1; combos.length && i < Math.min(MOST_TIMES, n); i++) combos.push(combos.at(-1));
  };
  const words = text.split(/\s+/).filter((w) => w !== 'times');
  for (const [i, w] of words.entries()) {
    const times = /^(?:[x*×](\d+)|(\d+)[x×])$/.exec(w) || (i === 1 && words.length === 2 && MOVES.test(combos[0]?.join()) && /^()(\d{1,2})$/.exec(w));
    if (times) {
      again(Number(times[1] || times[2]));
      continue;
    }
    const [, one, n] = /^(.+?)[*×](\d+)$/.exec(w) || [null, w];
    const keys = one.split('+').filter(Boolean).map((k) => (Object.hasOwn(KEYS, k) ? KEYS[k] : k));
    if (!keys.length) throw new Error('no key given');
    if (keys.length > 1 && /^(?:cmd|command)$/.test(keys[0])) keys[0] = 'ctrl'; // a habit from the Mac
    combos.push(keys);
    if (n) again(Number(n));
  }
  if (!combos.length) throw new Error('no key given');
  return combos;
}

/** "(100, 200) Save" and "x=100 y=200 Save" as "100 200 Save". */
const barePlace = (rest) => rest.replace(/^\s*[([]?\s*(?:x\s*[=:]?\s*)?(-?\d+(?:\.\d+)?)\s*(?:[,;]\s*|\s+)(?:y\s*[=:]?\s*)?(-?\d+(?:\.\d+)?)(?:\s*[)\]])?[,:]?(?=\s|$)/i, '$1 $2');

/** "scroll down", "scroll up 5", "scroll 640 400 down 3". Without a place, it is the middle of the window. */
function scrollOf(rest) {
  const [, place = '', way = '', n = '', more = ''] = /^\s*(-?\d+(?:\.\d+)?[\s,]+-?\d+(?:\.\d+)?[\s,]+)?(up|down|left|right)?\s*(-?\d+)?\s*(.*)$/i.exec(barePlace(rest));
  if (!way && !n) return null;
  if (!way && !place && /\d/.test(more)) return null; // two numbers: a place without an amount, or the other way round
  const [x, y] = place ? place.split(/[\s,]+/).map(Number) : [null, null], back = /^(?:up|left)$/i.test(way);
  const amount = (back ? -1 : 1) * (way ? Math.abs(Number(n || 5)) : Number(n));
  return { x, y, amount, horizontal: /^(?:left|right)$/i.test(way) || /^h/i.test(more) };
}

/** Other names for a few commands, where the rest of the line leaves no doubt. */
function otherName(op, rest) {
  if (/^(?:goto|navigate|go|visit)$/.test(op) && /^(?:to\s+)?(?:https?:\/\/\S+|[\w-]+(?:\.[\w-]+)+(?:\/\S*)?)$/i.test(rest.trim())) return `open ${rest.trim().replace(/^to\s+/i, '')}`;
  if (op === 'hover' && rest.trim()) return `move ${rest.replace(/^\s*(?:over|on)\s+(?=\S)/i, '')}`;
  if (op === 'sleep' && /^\s*\d/.test(rest)) return `wait ${rest}`;
  if (/^(?:refresh|reload)$/.test(op) && !rest.trim()) return 'key f5';
  if (op === 'back' && !rest.trim()) return 'key alt+left';
  return null;
}

const NOWHERE = /^\s*(?:on )?(?:here|there|it|this|that|(?:the |this |that )?(?:button|link|icon|box|field|item|one))\s*[.!]?\s*$/i; // points at something without saying what

const drawn = (tail) => {
  const { style, text } = pullStyle(tail);
  return { ...style, label: unescapeText(text) };
};

function parseLine(raw) {
  const line = raw.replace(/\r$/, '');
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('```')) return null;
  const m = /^(\S+)(?:\s([\s\S]*))?$/.exec(line.trimStart());
  const op = m[1].toLowerCase().replace(/^done[.!]$/, 'done'); // "Done." as in a sentence
  const rest = m[2] || '';

  switch (op) {
    case 'click':
    case 'double':
    case 'right':
    case 'middle':
    case 'move': {
      const { mods, text } = pointing.pullKeys(rest), held = mods.length ? { mods } : {};
      const m = NUMBERED.exec(text);
      const called = m && text.trim().length > m[0].trim().length ? { called: text.trim() } : {};
      if (m) return op === 'move' ? { op, id: Number(m[1]), names: [m[0].trim()] } : { op: 'press', id: Number(m[1]), names: [m[0].trim()], how: op, ...called, ...held };
      const placed = barePlace(text);
      // "click Save": what is written on it will do. So will "7 Tage" and "+ Add file", which are no place.
      if ((/^\s*["'“]?\p{L}/u.test(placed) || (/\p{L}/u.test(placed) && !/^\s*-?[\d.]+[\s,]+-?[\d.]+(?=\s|$)/.test(placed))) && !/^\s*[xy]\s*[=:]?\s*\d/i.test(placed) && !NOWHERE.test(placed)) {
        const names = namesOf(placed.replace(/^\s*on\s+(?=\S)/i, ''));
        return op === 'move' ? { op, names: names.slice(0, 5) } : { op: 'press', names, how: op, ...held };
      }
      const { nums, tail } = splitArgs(placed, 2), after = pointing.pullKeys(tail);
      return { op, x: nums[0], y: nums[1], mods: [...new Set([...mods, ...after.mods])], label: after.text.replace(/^["']|["']$/g, '') };
    }
    case 'drag':
      return { op, ...pointing.drag(rest) };
    case 'scroll': {
      const [, words] = /^\s*(?:down\s+|up\s+)?(?:to|until)\s+(?![-\d])(.+)$/i.exec(rest) || [], end = /^(?:the\s+)?(?:very\s+)?(top|start|beginning|bottom|end)(?:\s+of\b.*)?$/i.exec(words?.trim() || '');
      if (words && !end) return { op, to: words.split('|').map((n) => n.trim().replace(/^["“]|["”]$/g, '')).filter(Boolean).slice(0, 4), x: null, y: null, amount: 0 };
      const inside = !end && pointing.scrolled(rest);
      if (inside) return { op, x: null, y: null, ...inside, amount: Math.max(-50, Math.min(50, inside.amount)) };
      const how = end ? { ...scrollOf('down'), amount: /^[tsb](?!ottom)/i.test(end[1]) ? -50 : 50 } : scrollOf(rest);
      if (!how) throw new Error('scroll needs X Y and how many notches, or a direction such as "scroll down 5"');
      return { op, ...how, amount: Math.max(-50, Math.min(50, how.amount)) };
    }
    case 'type':
      if (!rest) throw new Error('nothing to type');
      return { op, text: unescapeText(rest) };
    case 'key':
      if (!rest.trim()) throw new Error('no key given');
      return { op, combos: combosOf(rest) };
    case 'tab': {
      const name = rest.trim().replace(/^["']|["']$/g, '');
      const keys = { '': 'tab', next: 'ctrl+tab', previous: 'ctrl+shift+tab', last: 'ctrl+9', new: 'ctrl+t', close: 'ctrl+w', reopen: 'ctrl+shift+t' };
      const combo = /^[1-8]$/.test(name) ? `ctrl+${name}` : Object.hasOwn(keys, name.toLowerCase()) ? keys[name.toLowerCase()] : null;
      if (combo) return { op: 'key', combos: [combo.split('+')] };
      const close = /^close\s+(.+)$/i.exec(name);
      return { op, act: close ? 'close' : 'switch', name: close ? close[1] : name };
    }
    case 'cell': {
      const range = rest.trim();
      if (!isRange(range)) throw new Error('cell needs a place such as B7, A1:C10 or Sheet2!A1');
      return { op, range };
    }
    case 'fill': {
      const m = /^\s*('[^']+'![^\s\\|]+|[\p{L}\p{N}_ ]+![^\s\\|]+|[^\s\\|]+)\s([^]*)$/u.exec(rest);
      if (m && m[1].includes(':') && !isCell(m[1]) && isRange(m[1]) && !/^\d/.test(m[1])) throw new Error('fill needs the one cell to start in, such as B2');
      const at = m && isCell(m[1]) ? m[1] : null;
      const text = unescapeText(at ? m[2] : rest);
      if (!text.trim()) throw new Error('fill needs a cell and then what goes in it');
      return { op, at, text };
    }
    case 'write':
    case 'paste':
      if (op === 'paste' && !rest.trim()) return { op: 'key', combos: [['ctrl', 'v']] };
      if (!rest.trim()) throw new Error('nothing to write');
      return { op, text: unescapeText(rest) };
    case 'read': {
      const what = rest.trim().toLowerCase();
      const about = /^for\s+(?=\S)/i.test(what) ? rest.trim().slice(3).split('|').map((n) => n.trim().replace(/^["'“]|["'”]$/g, '')).filter(Boolean).slice(0, 8) : [];
      if (about.length) return { op, part: 1, selection: false, about };
      return { op, part: Math.max(1, Math.floor(Number(what)) || 1), selection: /^select/.test(what) };
    }
    case 'until': {
      const names = namesOf(rest);
      if (!names.length) throw new Error('until needs the words to wait for');
      return { op, names: names.slice(0, 5) };
    }
    case 'file':
      if (!rest.trim()) throw new Error('file needs a name');
      return { op, name: rest.trim() };
    case 'wait': {
      const [, n, unit = ''] = /^(?:for\s+)?(\d+(?:\.\d+)?)\s*(ms|milliseconds?|s|secs?|seconds?)?$/i.exec(rest.trim()) || [];
      if (n) return { op, ms: Math.min(10000, Number(n) * (/^s/i.test(unit) ? 1000 : 1)) };
      const words = /^(?:for|until)\s+(.+)$/i.exec(rest.trim());
      if (words) return { op: 'until', names: namesOf(words[1]).slice(0, 5) };
      return { op, ms: Math.max(0, Math.min(10000, num(rest.trim() || '500'))) };
    }
    case 'open':
    case 'focus':
      if (!rest.trim()) throw new Error(`nothing to ${op}`);
      return { op, target: rest.trim().replace(/^["']|["']$/g, '') };
    case 'press': {
      const keys = /^\s*\+|\s\+\s?\w+\s*$/.test(rest) ? pointing.pullKeys(rest) : { mods: [], text: rest };
      if (keys.mods.length) return parseLine(`click ${keys.mods.map((k) => `+${k}`).join(' ')} ${keys.text}`);
      const names = namesOf(rest);
      if (!names.length) throw new Error('press needs the name of a button');
      // "press enter" means the key.
      const m = names.length === 1 && /^(#?)(\d{1,3})$/.exec(NUMBERED.exec(rest)?.[0].trim() || names[0]);
      const rest1 = m?.[1] ? rest.trim().slice(m[0].length).trim() : ''; // "#51 Taxi 23.40" may be what stands on it
      if (m) return { op, id: Number(m[2]), names: [m[0]], bare: !m[1], ...(rest1 && { called: rest.trim() }) };
      if (names.length === 1 && KEY_NAME.test(names[0])) return { op: 'key', combos: combosOf(names[0]) };
      return { op, names: names.slice(0, 8) };
    }
    case 'plan': {
      const steps = rest.split('|').map((n) => n.trim()).filter(Boolean).slice(0, 8);
      if (!steps.length) throw new Error('plan needs steps separated by |');
      return { op, steps };
    }
    case 'step':
      return { op, index: num(rest.trim().split(/[\s:.]/)[0]) };
    case 'circle': {
      const { nums, tail } = splitArgs(rest, 3);
      return { op, x: nums[0], y: nums[1], r: nums[2], ...drawn(tail) };
    }
    case 'zoom':
    case 'box':
    case 'highlight': {
      const { nums, tail } = splitArgs(rest, 4);
      return { op, x: nums[0], y: nums[1], w: nums[2], h: nums[3], ...drawn(tail) };
    }
    case 'line':
    case 'arrow': {
      const { nums, tail } = splitArgs(rest, 4);
      return { op, x: nums[0], y: nums[1], x2: nums[2], y2: nums[3], ...drawn(tail) };
    }
    case 'pen':
    case 'stroke': {
      const m = /^(?:\s*-?\d+(?:\.\d+)?[\s,;]*)+/.exec(rest);
      const nums = m ? m[0].trim().split(/[\s,;]+/).map(num) : [];
      if (nums.length < 4 || nums.length % 2) throw new Error(`${op} needs pairs of X Y, at least two`);
      const points = [];
      for (let i = 0; i < nums.length; i += 2) points.push({ x: nums[i], y: nums[i + 1] });
      return { op, points: points.slice(0, 400), ...drawn(rest.slice(m[0].length)) };
    }
    case 'note':
      if (!/^\s*\d+[\s,]+\d+\s/.test(rest)) {
        if (!rest.trim()) throw new Error('note needs a fact');
        return { op, text: unescapeText(rest.trim()) };
      }
    // falls through: "note 100 200 words" is a bubble
    case 'bubble':
    case 'text': {
      const { nums, tail } = splitArgs(rest, 2);
      const d = drawn(tail);
      if (!d.label) throw new Error(`${op} needs some words`);
      return { op: op === 'text' ? op : 'bubble', x: nums[0], y: nums[1], ...d };
    }
    case 'style': {
      const [, which = 'last', options] = /^(all|last|words)?\s*([^]*)$/i.exec(rest.trim());
      const { style } = pullStyle(options.split(/\s+/).map((w) => (w.startsWith('+') ? w : `+${w}`)).join(' '));
      if (!Object.keys(style).length) throw new Error('style needs a colour or a size, such as +red +big');
      return { op, which: which.toLowerCase(), ...style };
    }
    case 'say':
    case 'done':
    case 'ask':
    case 'confirm':
      return { op, text: unescapeText(rest.trim()) };
    case 'watch': {
      const names = rest.split('|').map((n) => n.trim().replace(/^["'“]|["'”]$/g, '')).filter(Boolean).slice(0, 5);
      return { op, ...(names.length && { names }) };
    }
    case 'screen':
      return { op, index: num(rest.trim()) };
    case 'clear':
    case 'look':
    case 'screenshot':
    case 'ignore':
      return { op };
    default:
      if (OPS.has(op)) return { ...OPS.get(op).parse(rest, unescapeText), op };
      {
        // Written in lower case, as commands are: "1. Open Settings" is a line of a text that Bob was to write.
        // "1. open notepad", "- click 100 200 OK", "`type hello`" and "type: hello" are plain enough.
        const bare = trimmed.replace(/^(?:[-*•]|\d{1,2}[.)])\s+/, '').replace(/^`+([^`]+)`+$/, '$1').replace(/^([a-z]+):\s+/i, '$1 ');
        if (bare !== trimmed && (/^[a-z]/.test(bare) || /^(?:done|say|ask|confirm):\s/i.test(trimmed)) && isCommand(bare)) return parseLine(bare);
      }
      const other = otherName(op, rest);
      if (other) return parseLine(other);
      throw new Error(`unknown command "${op}"`);
  }
}

const COMMANDS = new Set('click double right middle move drag scroll type key tab cell fill write paste read until file wait open focus press plan step circle zoom box highlight line arrow pen stroke note bubble text style say done ask confirm screen clear look watch screenshot ignore'.split(' '));
const isCommand = (line, op = /^\S*/.exec(line)[0].toLowerCase()) => COMMANDS.has(op) || OPS.has(op);
const SPEAKING = /^(?:say|done|ask|confirm|type|write|live|fill|paste|note)$/; // what follows is free text, which may well hold an arrow
const ARROW = /-+>|→|=>/;
const COUNTING = /^(?:click|double|right|middle|move|drag|scroll|wait|step|circle|zoom|box|highlight|line|arrow|pen|stroke|bubble|text|screen)$/; // these begin with a number

/**
 * Whether a line that begins with a capital is meant for the user after all: "Say Here you go.", "Ask Which one?".
 * "Say sorry", "Ask the customer" and "Done 12" are part of a diagram.
 */
function spoken(op, rest) {
  if (/^[^\p{L}\d]*\d[\d.,]*[^\p{L}\d]*$/u.test(rest)) return false;
  if (op === 'say') return !/^[^\p{L}\d]*\p{Ll}/u.test(rest) && (!ARROW.test(rest) || /[.!?…]["'”’)]*$/.test(rest));
  return op === 'done' || (!ARROW.test(rest) && /\?["'”’)]*$/.test(rest));
}

/**
 * Whether a line under a diagram still belongs to it: the model may forget the
 * bar in front. "done Boil → steep" is a command, "Done -> Archive" and "Right side: 12" are not.
 */
function ofDiagram(line) {
  if (!line.trim() || /^\s|^[|+*•#-]/.test(line)) return true;
  const [, first, rest] = /^(\S+)\s*([^]*)$/.exec(line);
  if (/^(?:-+>|→|=>)/.test(rest)) return true;
  const op = first.toLowerCase().replace(/^done[.!]$/, 'done');
  if (/^(?:say|done|ask|confirm)$/.test(op) && (first === op || first === first.toUpperCase() || spoken(op, rest.trim()))) return false;
  if (OPS.has(first)) return false;
  if (!COMMANDS.has(first)) return true;
  if (COUNTING.test(first) && line !== 'wait') return !/^[#-]?\d/.test(rest) || (first === 'step' && /^\d+\W*\s\S/.test(rest));
  return ARROW.test(rest) && !SPEAKING.test(first);
}

const WRITES = /^\s*(?:else\s+)?(write|live|paste|fill)\s+\S/;
const IN_CODE = /^(?:if|else|open|read|list|set|repeat|end|type|unless|text|line|box|note|step|wait|file|move|drag|tab|cell|key|style|clear|close|undo)$/; // as likely the first word of a line of code

/**
 * Whether a line after `write`, `paste` or `fill` goes on with that text. The book says \\n, but now and then
 * a text comes on lines of its own. Taken for commands, all of it but its first line would be lost.
 */
function goesOn(line, writing) {
  if (!line.trim() || /^\s/.test(line)) return true;
  const [, first, rest] = /^(\S+)\s*([^]*)$/.exec(line), op = first.toLowerCase().replace(/^done[.!:]$/, 'done');
  if (/^(?:say|done|ask|confirm)$/.test(op) && (first === op || first === first.toUpperCase() || spoken(op, rest.trim()))) return false;
  if (!isCommand(first, first)) return true;
  if (first === 'change' && !line.includes('=>')) return true; // "change the date if you like" in a letter
  if (writing !== 'paste' || !IN_CODE.test(first)) return false;
  if (/^(?:move|drag)$/.test(first) && !/^\s*[([#\d]/.test(rest)) return true; // "move left" in a script
  try {
    return !parseLine(line);
  } catch {
    return true;
  }
}

// Turns streamed text into complete lines.
class LineStream {
  /**
   * @param onLong told once when a long piece of writing has begun
   * @param onFeed (line, feed) takes the beginning of a text that is to be typed live, and the rest as it comes, see pen/feed.js  @returns whether it did
   */
  constructor(onLine, onLong, onFeed) {
    this.buffer = '';
    this.onLine = onLine;
    this.onLong = onLong;
    this.onFeed = onFeed;
  }

  /** `live` begins with its first whole sentence, while the model is still writing the others. */
  feedLive() {
    const m = this.onFeed && !this.held && !this.drawing && !this.unfed && /^live\s+((?:\+(?:slow|fast|clean)\b\s*)*)(?=[^\s+])/i.exec(this.buffer);
    if (!m) return;
    this.trial ||= new Feed({ how: m[1] });
    this.trial.add(this.buffer.slice(m[0].length + this.trial.raw.length));
    if (!this.trial.all) return;
    const feed = this.trial;
    this.trial = null;
    if (!this.onFeed(`live ${m[1]}${feed.all.replace(/\\/g, '\\\\').replace(/\n/g, '\\n')}`, feed)) return void (this.unfed = true);
    Object.assign(this, { feed, buffer: '' });
  }

  // Long text starts appearing while the model is still writing it.
  flushTyping() {
    if (!/^type ./.test(this.buffer) || this.buffer.length < 45) return;
    // Hold back the last few characters: they may be half of an escape or an emoji.
    const cut = this.buffer.length - 4;
    let at = this.buffer.lastIndexOf(' ', cut);
    if (/\\n$/.test(this.buffer.slice(0, at))) at = this.buffer.lastIndexOf(' ', at - 1); // a break at the end of a piece would be the Enter that sends it
    if (at < 30) return;
    this.onLine(this.buffer.slice(0, at));
    this.buffer = `type ${this.buffer.slice(at)}`;
  }

  push(delta) {
    if (this.feed && !this.held) {
      // Still on the line of the text that is being typed.
      const end = delta.indexOf('\n');
      this.feed.add((end < 0 ? delta : delta.slice(0, end)).replace(/\r$/, ''));
      if (end < 0) return;
      Object.assign(this, { held: 'live', writing: 'live', gap: '' });
      delta = delta.slice(end + 1);
    }
    this.buffer += delta;
    let i;
    while ((i = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, i);
      this.buffer = this.buffer.slice(i + 1);
      this.trial = this.unfed = null;
      this.take(line);
    }
    this.feedLive();
    // The first word of the next line tells whether the text is over.
    if (this.held && /^\S+\s/.test(this.buffer) && !(this.writing === 'paste' && IN_CODE.test(/^\S+/.exec(this.buffer)[0])) && !goesOn(this.buffer, this.writing)) this.release();
    if (this.onLong && this.buffer.length > 60) {
      const m = /^(write|live|fill|paste) /.exec(this.buffer);
      if (m && this.told !== m[1]) this.onLong((this.told = m[1]));
    }
    this.flushTyping();
  }

  /** The reply broke off: what has come of a text is all there is of it. */
  breaks() {
    this.feed?.end(true);
    this.feed = null;
  }

  end() {
    const line = this.buffer;
    this.buffer = '';
    this.trial = this.unfed = null;
    if (line.trim()) this.take(line);
    this.release();
    this.close();
  }

  /** Keeps a piece of writing until it is certain that no more of it follows. */
  take(line) {
    if (this.held && goesOn(line, this.writing)) {
      if (!line.trim()) this.gap += '\\n';
      else if (!/^\s*```/.test(line)) {
        const more = `${this.gap}\\n${line.replace(/\r$/, '')}`;
        if (this.feed) this.feed.add(more);
        else this.held += more;
        this.gap = '';
      }
      return;
    }
    this.release();
    const writes = !this.drawing && WRITES.exec(line);
    if (!writes) return this.give(line);
    this.held = line.replace(/\r$/, '');
    this.writing = writes[1];
    this.gap = ''; // empty lines, which only count when more text follows
  }

  release() {
    const { held, feed } = this;
    this.held = '';
    if (feed) return void ((this.feed = null), feed.end());
    if (held) this.give(held);
  }

  /** The lines under a diagram are its content, whatever they look like; the end of it is said aloud. */
  give(line) {
    if (this.drawing && (ofDiagram(line) || (this.drawing === 'explain' && /^(?:say\b|(?:term|note)\s[^:]+:|without\s[^:]+:|gist\s|(?:ask|guess)\b.*\?\s*\|)/i.test(line)))) {
      if (line.trim() && !/^\s*```/.test(line)) this.onLine(`| ${line.replace(/^\s*\|[ \t]?/, '').replace(/\r$/, '')}`);
      return;
    }
    this.close();
    // "explain click Name: words" is a single line, see showme/steps.js.
    const [, op, rest] = /^\s*(diagram|hologram|explain)\s([^]*)/i.exec(line) || [];
    this.drawing = !!op && !(/^explain$/i.test(op) && stepOf(rest)) && OPS.has(op.toLowerCase()) && op.toLowerCase();
    this.onLine(line);
  }

  close() {
    if (this.drawing) this.onLine(`${this.drawing} end`);
    this.drawing = false;
  }
}

module.exports = { parseLine, LineStream };
