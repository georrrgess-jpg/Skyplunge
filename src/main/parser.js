'use strict';
// Bob's command language. The model writes one command per line and each line
// runs the moment its newline arrives, while the rest is still streaming.

const { pullStyle } = require('./ink');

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

const KEY_NAME = /^(?:(?:ctrl|alt|shift|win)\+)*(?:enter|return|esc|escape|tab|space|backspace|delete|home|end|up|down|left|right|pageup|pagedown|f\d{1,2})$/i;

const drawn = (tail) => {
  const { style, text } = pullStyle(tail);
  return { ...style, label: unescapeText(text) };
};

function parseLine(raw) {
  const line = raw.replace(/\r$/, '');
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('```')) return null;
  const m = /^(\S+)(?:\s([\s\S]*))?$/.exec(line.trimStart());
  const op = m[1].toLowerCase();
  const rest = m[2] || '';

  switch (op) {
    case 'click':
    case 'double':
    case 'right':
    case 'middle':
    case 'move': {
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
      throw new Error(`unknown command "${op}"`);
  }
}

// Turns streamed text into complete lines.
class LineStream {
  constructor(onLine) {
    this.buffer = '';
    this.onLine = onLine;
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
      this.onLine(line);
    }
    this.flushTyping();
  }

  end() {
    const line = this.buffer;
    this.buffer = '';
    if (line.trim()) this.onLine(line);
  }
}

module.exports = { parseLine, LineStream };
