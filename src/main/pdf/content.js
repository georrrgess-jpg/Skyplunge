'use strict';
// What a page says to the printer: read into single orders, each with the place where it stands, so that one can be changed
// and all the others stay byte for byte as they are.
const SPACE = new Uint8Array(256), STOP = new Uint8Array(256);
for (const c of [0, 9, 10, 12, 13, 32]) SPACE[c] = STOP[c] = 1;
for (const c of '()<>[]{}/%') STOP[c.charCodeAt(0)] = 1;
const HEX = new Int8Array(256).fill(-1);
for (let i = 0; i < 22; i++) HEX['0123456789abcdefABCDEF'.charCodeAt(i)] = i < 16 ? i : i - 6;

class Name { constructor(name) { this.name = name; } }
class Text { constructor(bytes, hex = false) { this.bytes = bytes; this.hex = hex; } }

const ABBREVIATED = { BPC: 'BitsPerComponent', CS: 'ColorSpace', D: 'Decode', DP: 'DecodeParms', F: 'Filter', H: 'Height', IM: 'ImageMask', I: 'Interpolate', W: 'Width', L: 'Length' };

/**
 * @param b Buffer  @param most values that may stand before one order
 * @returns { ops: [{ op, args, start, end, dict, data }], hurt } `hurt` when something in it could not be understood
 */
function read(b, most = 60) {
  const n = b.length, ops = [];
  let i = 0, hurt = false, args = [], start = -1;
  const blank = () => {
    for (; i < n; i++) {
      if (b[i] === 37) while (i < n && b[i] !== 10 && b[i] !== 13) i++;
      if (i < n && !SPACE[b[i]]) return;
    }
  };
  const text = () => {
    const out = [];
    let depth = 1;
    for (i++; i < n; i++) {
      let c = b[i];
      if (c === 40) depth++;
      else if (c === 41 && !--depth) return i++, new Text(Buffer.from(out));
      else if (c === 92) {
        c = b[++i];
        if (c >= 48 && c <= 55) {
          let v = c - 48;
          for (let k = 0; k < 2 && b[i + 1] >= 48 && b[i + 1] <= 55; k++) v = v * 8 + b[++i] - 48;
          out.push(v & 255);
          continue;
        }
        if (c === 13) { if (b[i + 1] === 10) i++; continue; }
        if (c === 10) continue;
        c = { 110: 10, 114: 13, 116: 9, 98: 8, 102: 12 }[c] ?? c;
      } else if (c === 13) { if (b[i + 1] === 10) i++; c = 10; }
      out.push(c);
    }
    hurt = true;
    return new Text(Buffer.from(out));
  };
  const hex = () => {
    const out = [];
    let high = -1;
    for (i++; i < n && b[i] !== 62; i++) {
      const v = HEX[b[i]];
      if (v < 0) continue;
      if (high < 0) high = v;
      else out.push(high * 16 + v), (high = -1);
    }
    i++;
    if (high >= 0) out.push(high * 16);
    return new Text(Buffer.from(out), true);
  };
  const name = () => {
    let s = '';
    for (i++; i < n && !STOP[b[i]]; i++) {
      if (b[i] === 35 && HEX[b[i + 1]] >= 0 && HEX[b[i + 2]] >= 0) (s += String.fromCharCode(HEX[b[i + 1]] * 16 + HEX[b[i + 2]])), (i += 2);
      else s += String.fromCharCode(b[i]);
    }
    return new Name(s);
  };
  const dict = (depth) => {
    const out = {};
    for (;;) {
      blank();
      if (i >= n) return (hurt = true), out;
      if (b[i] === 62) return (i += b[i + 1] === 62 ? 2 : 1), out;
      if (b[i] !== 47) { if (thing(depth) === undefined) return out; continue; }
      const k = name().name;
      blank();
      if (b[i] === 62) return (i += 2), out;
      out[k] = thing(depth);
    }
  };
  /** @returns a value, { word } for an order, or undefined at the end of a list */
  const thing = (depth = 0) => {
    blank();
    if (i >= n) return undefined;
    const c = b[i];
    if (depth > 40) { hurt = true; i = n; return undefined; }
    if (c === 40) return text();
    if (c === 47) return name();
    if (c === 60) return b[i + 1] === 60 ? ((i += 2), dict(depth + 1)) : hex();
    if (c === 91) {
      const out = [];
      for (i++; ;) {
        blank();
        if (i >= n) return (hurt = true), out;
        if (b[i] === 93) return i++, out;
        const at = i, v = thing(depth + 1);
        if (v === undefined) { if (i === at) i++; continue; }
        out.push(v && v.word !== undefined ? null : v);
      }
    }
    if (c === 93 || c === 62 || c === 41 || c === 123 || c === 125) return i++, (hurt = true), undefined;
    const from = i;
    while (i < n && !STOP[b[i]]) i++;
    const s = b.latin1Slice(from, i);
    if ((c >= 48 && c <= 57) || c === 45 || c === 46 || c === 43) {
      const v = Number(s);
      if (Number.isFinite(v)) return v;
      // "--12", "1.2.3" and "12-34": as other readers take them.
      const m = /^[+-]*(\d*\.?\d*)/.exec(s), x = Number(m[1] || 0);
      // An order may stand right behind its number: "1w".
      const tail = s.slice(m[0].length);
      if (/^[A-Za-z*]/.test(tail)) i = from + m[0].length;
      return Number.isFinite(x) ? (s[0] === '-' ? -x : x) : 0;
    }
    if (s === 'true') return true;
    if (s === 'false') return false;
    if (s === 'null') return null;
    return { word: s };
  };
  for (;;) {
    blank();
    if (i >= n) break;
    const at = i, v = thing();
    if (v === undefined) { if (i === at) i++; continue; }
    if (start < 0) start = at;
    if (v === null || v.word === undefined) {
      args.push(v);
      if (args.length > most) args.shift(), (hurt = true);
      continue;
    }
    if (v.word === 'BI') {
      const short = {};
      for (;;) {
        blank();
        if (i >= n) { hurt = true; break; }
        if (b[i] === 47) { const k = name().name; short[ABBREVIATED[k] || k] = thing(); continue; }
        const w = thing();
        if (w?.word === 'ID' || w === undefined) break;
      }
      if (SPACE[b[i]]) i++;
      const from = i, close = endOf(b, i, short);
      ops.push({ op: 'BI', args: [], start, dict: short, data: b.subarray(from, close.data), end: close.end });
      if (close.lost) hurt = true;
      i = close.end;
    } else ops.push({ op: v.word, args, start, end: i });
    args = [];
    start = -1;
  }
  if (args.length) hurt = true;
  return { ops, hurt };
}

/** Where a picture that stands in the text itself is over: at an EI after which orders go on. */
function endOf(b, from, d) {
  const n = b.length, one = (v) => (Array.isArray(v) ? v[0] : v)?.name;
  let at = from;
  if (d.Filter === undefined || (Array.isArray(d.Filter) && !d.Filter.length)) {
    const cs = one(d.ColorSpace), per = { G: 1, DeviceGray: 1, RGB: 3, DeviceRGB: 3, CMYK: 4, DeviceCMYK: 4, I: 1, Indexed: 1 }[cs] || (d.ImageMask ? 1 : 0);
    if (per) at = Math.min(n, from + Math.ceil((d.Width * per * (d.ImageMask ? 1 : d.BitsPerComponent || 8)) / 8) * d.Height);
  }
  for (let k = at; k < n - 1; k++) {
    if (b[k] !== 69 || b[k + 1] !== 73 || !(k === from || SPACE[b[k - 1]] || k === at) || !(k + 2 >= n || SPACE[b[k + 2]])) continue;
    let odd = false;
    for (let j = k + 2; j < Math.min(n, k + 14); j++) if (b[j] > 126 || (b[j] < 32 && !SPACE[b[j]])) { odd = true; break; }
    if (!odd) return { data: k > from && SPACE[b[k - 1]] && k > at ? k - 1 : k, end: k + 2 };
  }
  return { data: n, end: n, lost: true };
}

const number = (v) => (Number.isInteger(v) ? String(v) : Math.abs(v) < 1e-5 ? '0' : String(Math.round(v * 1e5) / 1e5).replace(/e-?\d+$/, ''));
const safe = (s) => s.replace(/[^!-~]|[#()<>[\]{}/%]/g, (c) => `#${(c.charCodeAt(0) & 255).toString(16).padStart(2, '0')}`);
function write(v) {
  if (typeof v === 'number') return number(v);
  if (v instanceof Name) return `/${safe(v.name)}`;
  if (v instanceof Text) return `<${v.bytes.toString('hex')}>`;
  if (Array.isArray(v)) return `[${v.map(write).join(' ')}]`;
  if (v && typeof v === 'object') return `<<${Object.entries(v).map(([k, x]) => `/${safe(k)} ${write(x)}`).join(' ')}>>`;
  return String(v);
}
const order = (op, ...args) => `${args.map(write).join(' ')}${args.length ? ' ' : ''}${op}\n`;

/**
 * The same page with some orders written differently.
 * @param changed Map: index of the order => what stands there now, '' for nothing
 */
function compose(b, ops, changed, { before = '', after = '' } = {}) {
  const out = [Buffer.from(before, 'latin1')];
  let from = 0;
  for (const k of [...changed.keys()].sort((x, y) => x - y)) {
    out.push(b.subarray(from, ops[k].start), Buffer.from(`${changed.get(k)}\n`, 'latin1'));
    from = ops[k].end;
  }
  out.push(b.subarray(from), Buffer.from(after, 'latin1'));
  return Buffer.concat(out);
}

module.exports = { read, write, order, compose, number, Name, Text };
