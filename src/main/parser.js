'use strict';
// Bob's command language. The model writes one command per line and each line
// runs the moment its newline arrives, while the rest is still streaming.

const { pullStyle } = require('./ink');
const { isRange, isCell } = require('./markup');
const { OPS } = require('./ops');

const MODIFIERS = new Set(['ctrl', 'shift', 'alt', 'win']);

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

function pullModifiers(tail) {
  const mods = [];
  let text = tail;
  for (;;) {
    const m = /^\+?(ctrl|shift|alt|win)\b\s*/i.exec(text);
    if (!m || !MODIFIERS.has(m[1].toLowerCase()) || !text.startsWith('+')) break;
    mods.push(m[1].toLowerCase());
    text = text.slice(m[0].length);
  }
  return { mods, text };
}

const unescapeText = (s) => s.replace(/\\(n|t|\\)/g, (_, c) => (c === 'n' ? '\n' : c === 't' ? '\t' : '\\'));

const KEY_NAME = /^(?:(?:ctrl|alt|shift|win)\+(?:\S+\+)*\S+|enter|return|esc|escape|tab)$/i; // "press Home" and "press Delete" mean a button

const NUMBERED = /^\s*#(\d{1,3})(?=\s|$)/; // "click #14": number 14 in the last list of what is on screen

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
      const m = op !== 'move' && NUMBERED.exec(rest);
      if (m) return { op: 'press', id: Number(m[1]), names: [m[0].trim()], how: op };
      const { nums, tail } = splitArgs(rest, 2);
      const { mods, text } = pullModifiers(tail);
      return { op, x: nums[0], y: nums[1], mods, label: text.replace(/^["']|["']$/g, '') };
    }
    case 'drag': {
      const { nums, tail } = splitArgs(rest, 4);
      return { op, x: nums[0], y: nums[1], x2: nums[2], y2: nums[3], label: tail };
    }
    case 'scroll': {
      const { nums, tail } = splitArgs(rest, 3);
      const horizontal = /^h/i.test(tail);
      return { op, x: nums[0], y: nums[1], amount: Math.max(-50, Math.min(50, nums[2])), horizontal };
    }
    case 'type':
      if (!rest) throw new Error('nothing to type');
      return { op, text: unescapeText(rest) };
    case 'key':
      if (!rest.trim()) throw new Error('no key given');
      return { op, combos: rest.trim().split(/\s+/).map((c) => c.toLowerCase().split('+').filter(Boolean)) };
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
      const names = rest.split('|').map((n) => n.trim().replace(/^["'“]|["'”]$/g, '')).filter(Boolean);
      if (!names.length) throw new Error('until needs the words to wait for');
      return { op, names: names.slice(0, 5) };
    }
    case 'file':
      if (!rest.trim()) throw new Error('file needs a name');
      return { op, name: rest.trim() };
    case 'wait':
      return { op, ms: Math.max(0, Math.min(10000, num(rest.trim() || '500'))) };
    case 'open':
    case 'focus':
      if (!rest.trim()) throw new Error(`nothing to ${op}`);
      return { op, target: rest.trim().replace(/^["']|["']$/g, '') };
    case 'press': {
      const names = rest.split('|').map((n) => n.trim().replace(/^["'“]|["'”]$/g, '')).filter(Boolean);
      if (!names.length) throw new Error('press needs the name of a button');
      // "press enter" means the key.
      const m = names.length === 1 && /^(#?)(\d{1,3})$/.exec(NUMBERED.exec(rest)?.[0].trim() || names[0]);
      if (m) return { op, id: Number(m[2]), names: [m[0]], bare: !m[1] };
      if (names.length === 1 && KEY_NAME.test(names[0])) return { op: 'key', combos: [names[0].toLowerCase().split('+')] };
      return { op, names: names.slice(0, 8) };
    }
    case 'plan': {
      const steps = rest.split('|').map((n) => n.trim()).filter(Boolean).slice(0, 8);
      if (!steps.length) throw new Error('plan needs steps separated by |');
      return { op, steps };
    }
    case 'step':
      return { op, index: num(rest.trim().split(/\s/)[0]) };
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
    case 'screen':
      return { op, index: num(rest.trim()) };
    case 'clear':
    case 'look':
    case 'watch':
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
      throw new Error(`unknown command "${op}"`);
  }
}

const COMMANDS = new Set('click double right middle move drag scroll type key tab cell fill write paste read until file wait open focus press plan step circle zoom box highlight line arrow pen stroke note bubble text style say done ask confirm screen clear look watch screenshot ignore'.split(' '));
const isCommand = (line, op = /^\S*/.exec(line)[0].toLowerCase()) => COMMANDS.has(op) || OPS.has(op);
const SPEAKING = /^(?:say|done|ask|confirm|type|write|fill|paste|note)$/; // what follows is free text, which may well hold an arrow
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

// Turns streamed text into complete lines.
class LineStream {
  /** @param onLong told once when a long piece of writing has begun */
  constructor(onLine, onLong) {
    this.buffer = '';
    this.onLine = onLine;
    this.onLong = onLong;
  }

  // Long text starts appearing while the model is still writing it.
  flushTyping() {
    if (!/^type ./.test(this.buffer) || this.buffer.length < 45) return;
    // Hold back the last few characters: they may be half of an escape or an emoji.
    const cut = this.buffer.length - 4;
    const at = this.buffer.lastIndexOf(' ', cut);
    if (at < 30) return;
    this.onLine(this.buffer.slice(0, at));
    this.buffer = `type ${this.buffer.slice(at)}`;
  }

  push(delta) {
    this.buffer += delta;
    let i;
    while ((i = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, i);
      this.buffer = this.buffer.slice(i + 1);
      this.give(line);
    }
    if (this.onLong && this.buffer.length > 60) {
      const m = /^(write|fill|paste) /.exec(this.buffer);
      if (m && this.told !== m[1]) this.onLong((this.told = m[1]));
    }
    this.flushTyping();
  }

  end() {
    const line = this.buffer;
    this.buffer = '';
    if (line.trim()) this.give(line);
    this.close();
  }

  /** The lines under a diagram are its content, whatever they look like; the end of it is said aloud. */
  give(line) {
    if (this.drawing && (ofDiagram(line) || (this.drawing === 'explain' && /^say\b/i.test(line)))) {
      if (line.trim() && !/^\s*```/.test(line)) this.onLine(`| ${line.replace(/^\s*\|[ \t]?/, '').replace(/\r$/, '')}`);
      return;
    }
    this.close();
    // "explain click Name: words" is a single line, see packs/explain.js.
    const [, op] = /^\s*(diagram|hologram|explain(?!\s+click\s[^]*:))\s/i.exec(line) || [];
    this.drawing = !!op && OPS.has(op.toLowerCase()) && op.toLowerCase();
    this.onLine(line);
  }

  close() {
    if (this.drawing) this.onLine(`${this.drawing} end`);
    this.drawing = false;
  }
}

module.exports = { parseLine, LineStream };
