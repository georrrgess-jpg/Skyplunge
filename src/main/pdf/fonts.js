'use strict';
// The type in a PDF, as far as it has to be known to say where each letter stands and which letter it is: how many bytes make
// one, how wide it is, and what it means. `sure` is false when that is only a guess; whoever takes letters away must know.
const { pdfLib } = require('./open');
const { read, Name, Text } = require('./content');
const { plain } = require('./filters');

const N = (s) => pdfLib().PDFName.of(s);
let byName = null, std = null;
const MORE = 'fi ﬁ fl ﬂ ff ﬀ ffi ﬃ ffl ﬄ dotlessi ı Lslash Ł lslash ł Scaron Š scaron š Zcaron Ž zcaron ž Ccaron Č ccaron č Cacute Ć cacute ć Rcaron Ř rcaron ř Ecaron Ě ecaron ě Ncaron Ň ncaron ň Dcaron Ď dcaron ď Tcaron Ť tcaron ť Uring Ů uring ů Aogonek Ą aogonek ą Eogonek Ę eogonek ę Sacute Ś sacute ś Zacute Ź zacute ź Zdotaccent Ż zdotaccent ż Nacute Ń nacute ń Ohungarumlaut Ő ohungarumlaut ő Uhungarumlaut Ű uhungarumlaut ű Gbreve Ğ gbreve ğ Idotaccent İ Scedilla Ş scedilla ş Tcommaaccent Ţ tcommaaccent ţ Abreve Ă abreve ă Dcroat Đ dcroat đ Amacron Ā amacron ā Emacron Ē emacron ē Imacron Ī imacron ī Omacron Ō omacron ō Umacron Ū umacron ū Racute Ŕ racute ŕ Lacute Ĺ lacute ĺ Lcaron Ľ lcaron ľ minus − fraction ⁄ notequal ≠ lessequal ≤ greaterequal ≥ infinity ∞ partialdiff ∂ summation ∑ product ∏ radical √ integral ∫ approxequal ≈ Delta Δ lozenge ◊ Omega Ω pi π mu µ mu1 µ nbspace   nonbreakingspace   sfthyphen ­ softhyphen ­ hyphenminus - arrowright → arrowleft ← arrowup ↑ arrowdown ↓ check ✓ checkmark ✓ blacksquare ■ filledbox ■ H18533 ■ Gamma Γ Theta Θ Lambda Λ Xi Ξ Pi Π Sigma Σ Phi Φ Psi Ψ alpha α beta β gamma γ delta δ epsilon ε theta θ lambda λ sigma σ tau τ phi φ omega ω'.split(' ');

function names() {
  if (byName) return byName;
  const map = new Map(), { StandardFontEmbedder } = pdfLib(), put = (font) => {
    const { encoding } = StandardFontEmbedder.for(font);
    for (const cp of encoding.supportedCodePoints) map.set(encoding.encodeUnicodeCodePoint(cp).name, String.fromCodePoint(cp));
  };
  put('ZapfDingbats'), put('Symbol'), put('Helvetica');
  for (let i = 0; i + 1 < MORE.length; i += 2) map.set(MORE[i], MORE[i + 1] || ' ');
  map.set('nbspace', ' ').set('nonbreakingspace', ' ');
  return (byName = map);
}
/** "a", "uni0041", "u1F600", "f_i", "a.alt" */
function meaning(name) {
  const all = names();
  if (all.has(name)) return all.get(name);
  const bare = name.replace(/\..*$/, '');
  if (bare && bare !== name) return meaning(bare);
  if (/^uni(?:[0-9A-F]{4})+$/i.test(name)) return name.slice(3).match(/.{4}/g).map((h) => String.fromCharCode(parseInt(h, 16))).join('');
  if (/^u[0-9A-F]{4,6}$/i.test(name)) return String.fromCodePoint(Math.min(0x10ffff, parseInt(name.slice(1), 16)));
  if (name.includes('_')) return name.split('_').map(meaning).join('');
  return '';
}

const HIGH = 'exclamdown cent sterling fraction yen florin section currency quotesingle quotedblleft guillemotleft guilsinglleft guilsinglright fi fl  endash dagger daggerdbl periodcentered  paragraph bullet quotesinglbase quotedblbase quotedblright guillemotright ellipsis perthousand  questiondown  grave acute circumflex tilde macron breve dotaccent dieresis  ring cedilla  hungarumlaut ogonek caron emdash'.split(' ');
/** Which letter a byte is, in the usual tables. */
function table(name) {
  std ??= {};
  if (std[name]) return std[name];
  const out = Array(256).fill('');
  if (name === 'MacRomanEncoding' || name === 'WinAnsiEncoding') {
    const d = new TextDecoder(name === 'WinAnsiEncoding' ? 'windows-1252' : 'macintosh');
    for (let i = 32; i < 256; i++) out[i] = d.decode(Uint8Array.of(i));
    if (name === 'WinAnsiEncoding') for (const i of [0x7f, 0x81, 0x8d, 0x8f, 0x90, 0x9d]) out[i] = '•';
  } else {
    for (let i = 32; i < 127; i++) out[i] = String.fromCharCode(i);
    (out[39] = '’'), (out[96] = '‘');
    HIGH.forEach((n, i) => (out[161 + i] = n ? meaning(n) : ''));
    for (const [i, n] of Object.entries({ 225: 'AE', 227: 'ordfeminine', 232: 'Lslash', 233: 'Oslash', 234: 'OE', 235: 'ordmasculine', 241: 'ae', 245: 'dotlessi', 248: 'lslash', 249: 'oslash', 250: 'oe', 251: 'germandbls' })) out[i] = meaning(n);
  }
  return (std[name] = out);
}

const wide = (b) => { let s = ''; for (let i = 0; i + 1 < b.length; i += 2) s += String.fromCharCode(b[i] * 256 + b[i + 1]); return b.length === 1 ? String.fromCharCode(b[0]) : s; };
const num = (b) => b.reduce((n, x) => n * 256 + x, 0);
/** The tables that some fonts bring along: which bytes make a letter, its number in the font, or what it means. */
function cmap(bytes) {
  const { ops } = read(bytes, 1200), out = { spaces: [], ranges: [], chars: new Map(), text: new Map(), texts: [], sure: true, vertical: false };
  for (const { op, args } of ops) {
    const t = (i) => args[i] instanceof Text ? args[i].bytes : null;
    if (op === 'endcodespacerange') for (let i = 0; i + 1 < args.length; i += 2) t(i) && t(i + 1) && out.spaces.push({ n: t(i).length, low: t(i), high: t(i + 1) });
    else if (op === 'endcidrange') for (let i = 0; i + 2 < args.length; i += 3) t(i) && t(i + 1) && out.ranges.push({ n: t(i).length, low: num(t(i)), high: num(t(i + 1)), cid: args[i + 2] });
    else if (op === 'endcidchar') for (let i = 0; i + 1 < args.length; i += 2) t(i) && out.chars.set(num(t(i)), args[i + 1]);
    else if (op === 'endbfchar') for (let i = 0; i + 1 < args.length; i += 2) t(i) && t(i + 1) && out.text.set(num(t(i)), wide(t(i + 1)));
    else if (op === 'endbfrange') {
      for (let i = 0; i + 2 < args.length; i += 3) {
        if (!t(i) || !t(i + 1)) continue;
        const low = num(t(i)), high = Math.min(num(t(i + 1)), low + 65535), to = args[i + 2];
        if (Array.isArray(to)) to.forEach((x, k) => x instanceof Text && low + k <= high && out.text.set(low + k, wide(x.bytes)));
        else if (to instanceof Text) out.texts.push({ low, high, to: wide(to.bytes) });
      }
    } else if (op === 'usecmap' && !(args[0] instanceof Name && /^Identity|^Adobe-Identity/.test(args[0].name))) out.sure = false;
    else if (op === 'def' && args[0] instanceof Name && args[0].name === 'WMode') out.vertical = args[1] === 1;
  }
  out.means = (code) => {
    if (out.text.has(code)) return out.text.get(code);
    const r = out.texts.find((x) => code >= x.low && code <= x.high);
    if (!r) return undefined;
    const last = r.to.length - 1;
    return r.to.slice(0, last) + String.fromCharCode(r.to.charCodeAt(last) + code - r.low);
  };
  return out;
}

const STANDARD = [[/courier/i, 'Courier'], [/times|roman|serif(?!.*sans)/i, 'Times'], [/symbol/i, 'Symbol'], [/dingbats/i, 'ZapfDingbats'], [/^/, 'Helvetica']];
/** The one of the fourteen that every reader has, which is closest to this name. */
function standard(name, flags = 0) {
  const bare = name.replace(/^[A-Z]{6}\+/, ''), bold = /bold|black|heavy|semibold|demi|,b/i.test(bare) || !!(flags & 0x40000), lean = /italic|oblique|,i|,bi/i.test(bare) || !!(flags & 64);
  let kind = STANDARD.find(([r]) => r.test(bare))[1];
  if (kind === 'Helvetica' && !/helvet|arial|sans|calibri|verdana|tahoma|segoe/i.test(bare)) kind = flags & 1 ? 'Courier' : flags & 2 || /garamond|georgia|cambria|palatino|book|minion|caslon|cmr|cmb|century|nimbusrom/i.test(bare) ? 'Times' : kind;
  if (kind === 'Symbol' || kind === 'ZapfDingbats') return kind;
  if (kind === 'Times') return `Times-${bold ? (lean ? 'BoldItalic' : 'Bold') : lean ? 'Italic' : 'Roman'}`;
  return `${kind}${bold || lean ? '-' : ''}${bold ? 'Bold' : ''}${lean ? 'Oblique' : ''}`;
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** @param dict the font as it stands in the file  @returns what ./walk.js needs of it */
function font(dict) {
  const { PDFDict, PDFArray, PDFNumber, PDFName, PDFStream, StandardFontEmbedder } = pdfLib();
  const get = (d, k, type) => { const v = d.lookup(N(k)); return !type || v instanceof type ? v : undefined; };
  const n = (d, k, or) => get(d, k, PDFNumber)?.asNumber() ?? or, nameOf = (v) => (v instanceof PDFName ? v.decodeText() : '');
  const bytesOf = plain;
  const list = (a) => (a ? Array.from({ length: a.size() }, (_, i) => a.lookup(i)) : []);
  const kind = nameOf(get(dict, 'Subtype')), base = nameOf(get(dict, 'BaseFont')) || nameOf(get(dict, 'Name'));
  const out = { base, kind: kind === 'Type0' ? 'cid' : kind === 'Type3' ? 'type3' : 'simple', sure: true, vertical: false, size: 1, embedded: false };
  let unicode = null;
  try {
    const u = get(dict, 'ToUnicode');
    if (u instanceof PDFStream) unicode = cmap(bytesOf(u));
  } catch {}
  const real = (s) => (s && !/^[\u0000-\u001f\ufffd\ue000-\uf8ff]*$/.test(s) ? (s === '\u00ad' ? '-' : s) : ''); // one that is drawn is no soft one
  let desc = get(dict, 'FontDescriptor', PDFDict);

  if (out.kind === 'cid') {
    const child = get(dict, 'DescendantFonts', PDFArray)?.lookup(0), enc = get(dict, 'Encoding');
    if (!(child instanceof PDFDict)) return Object.assign(out, { sure: false, decode: () => [], ascent: 0.9, descent: -0.25 });
    desc = get(child, 'FontDescriptor', PDFDict);
    let map = null, two = true;
    if (enc instanceof PDFStream) {
      try { map = cmap(bytesOf(enc)); } catch { out.sure = false; }
      if (map) {
        out.vertical = map.vertical || n(enc.dict, 'WMode', 0) === 1;
        if (!map.sure) out.sure = false;
        if (enc.dict.has(N('UseCMap')) && !/^Identity/.test(nameOf(get(enc.dict, 'UseCMap')))) out.sure = false;
        two = !map.spaces.length;
      }
    } else {
      const name = nameOf(enc);
      out.vertical = /-V$/.test(name);
      if (!/^Identity-[HV]$/.test(name)) out.sure = false;
      out.two = /UCS2|UTF16/.test(name);
    }
    const widths = new Map(), whole = n(child, 'DW', 1000), w = list(get(child, 'W', PDFArray));
    for (let i = 0; i < w.length;) {
      const from = w[i]?.asNumber?.(), next = w[i + 1];
      if (from === undefined || !next) break;
      if (next instanceof PDFArray) (list(next).forEach((x, k) => widths.set(from + k, x?.asNumber?.() ?? whole)), (i += 2));
      else {
        const to = Math.min(next.asNumber?.() ?? from, from + 70000), v = w[i + 2]?.asNumber?.() ?? whole;
        for (let c = from; c <= to; c++) widths.set(c, v);
        i += 3;
      }
    }
    const cidOf = (code, len) => {
      if (!map) return code;
      if (map.chars.has(code)) return map.chars.get(code);
      const r = map.ranges.find((x) => x.n === len && code >= x.low && code <= x.high);
      return r ? r.cid + code - r.low : map.ranges.length || map.chars.size ? 0 : code;
    };
    const length = (b, i) => {
      if (two) return 2;
      for (let len = 1; len <= 4; len++) if (map.spaces.some((s) => s.n === len && i + len <= b.length && s.low.every((x, k) => b[i + k] >= x && b[i + k] <= s.high[k]))) return len;
      return Math.min(...map.spaces.map((s) => s.n));
    };
    const vertical = n({ lookup: (k) => { const a = get(child, 'DW2', PDFArray); return k && a?.size() > 1 ? a.lookup(1) : undefined; } }, 'x', -1000);
    out.decode = (b) => {
      const all = [];
      for (let i = 0; i < b.length;) {
        const len = Math.min(length(b, i), b.length - i), code = num(b.subarray(i, i + len)), cid = cidOf(code, len);
        all.push({ code, at: i, len, width: (widths.get(cid) ?? whole) / 1000, up: vertical / 1000, text: real(unicode?.means(code)) || (out.two ? String.fromCharCode(code) : ''), space: len === 1 && code === 32 });
        i += len;
      }
      return all;
    };
    out.unicode = unicode;
    out.encoded = 2;
  } else {
    const enc = get(dict, 'Encoding'), flags = desc ? n(desc, 'Flags', 0) : 0, own = !!desc && ['FontFile', 'FontFile2', 'FontFile3'].some((k) => desc.has(N(k)));
    const baseName = enc instanceof PDFDict ? nameOf(get(enc, 'BaseEncoding')) : nameOf(enc);
    const symbols = /symbol|dingbat/i.test(base) && !own, letters = table(baseName || (kind === 'TrueType' && !(flags & 4) ? 'WinAnsiEncoding' : 'StandardEncoding')).slice(), glyphs = Array(256).fill('');
    if (enc instanceof PDFDict) {
      let at = 0;
      for (const v of list(get(enc, 'Differences', PDFArray))) {
        if (v instanceof PDFNumber) at = v.asNumber();
        else if (v instanceof PDFName) { const g = v.decodeText(); if (at < 256) (glyphs[at] = g), (letters[at] = meaning(g)); at++; }
      }
    }
    // Without a table of its own, what a byte means in a font that came along is only a guess.
    out.guess = !unicode && !enc && own;
    const first = n(dict, 'FirstChar', 0), widths = list(get(dict, 'Widths', PDFArray)).map((x) => x?.asNumber?.()), missing = desc ? n(desc, 'MissingWidth', 0) : 0;
    let stdWidth = null;
    if (!widths.length && out.kind === 'simple') {
      const f = StandardFontEmbedder.for(standard(base, flags)), code = (c) => { try { return f.encoding.encodeUnicodeCodePoint(c.codePointAt(0)).name; } catch { return ''; } };
      stdWidth = (c) => { const g = glyphs[c] || (symbols ? f.font.CharMetrics.find((m) => m.C === c)?.N : code(letters[c] || ' ')); return f.font.CharWidths?.[g] ?? f.widthOfTextAtSize(' ', 1000); };
      if (own) out.sure = false;
    }
    let scale = 0.001;
    if (out.kind === 'type3') {
      const m = list(get(dict, 'FontMatrix', PDFArray)).map((x) => x?.asNumber?.() ?? 0);
      out.matrix = m.length === 6 ? m : [0.001, 0, 0, 0.001, 0, 0];
      scale = out.matrix[0] || 0.001;
      const box = list(get(dict, 'FontBBox', PDFArray)).map((x) => x?.asNumber?.() ?? 0), tall = box.length === 4 && box[3] !== box[1];
      // Which way up they are drawn is in the matrix.
      const [a, b] = tall ? [box[1] * out.matrix[3], box[3] * out.matrix[3]] : [-0.3, 1];
      (out.descent = Math.min(a, b)), (out.ascent = Math.max(a, b));
      if (!tall || out.ascent - out.descent > 4 || out.ascent - out.descent < 0.05) (out.descent = -0.3), (out.ascent = 1);
    }
    out.decode = (b) => Array.from(b, (code, at) => ({ code, at, len: 1, width: (widths[code - first] ?? (stdWidth ? stdWidth(code) : missing)) * scale, text: real(unicode?.means(code)) || (letters[code] === '\u00ad' ? '-' : letters[code]) || (code > 32 && code < 127 ? String.fromCharCode(code) : ''), space: code === 32 }));
    out.letters = letters;
    out.embedded = own;
    out.unicode = unicode;
    out.widthOf = (code) => (widths[code - first] ?? (stdWidth ? stdWidth(code) : missing)) * scale;
    out.encoded = 1;
  }
  if (out.kind !== 'type3') {
    out.ascent = clamp((desc ? n(desc, 'Ascent', 0) : 0) / 1000 || 0.8, 0.72, 0.98);
    out.descent = clamp(-Math.abs(desc ? n(desc, 'Descent', 0) : 0) / 1000 || -0.22, -0.32, -0.18);
  }
  out.flags = desc ? n(desc, 'Flags', 0) : 0;
  if (out.kind === 'cid') out.embedded = !!desc && ['FontFile', 'FontFile2', 'FontFile3'].some((k) => desc.has(N(k)));
  return out;
}

module.exports = { font, standard, meaning, table, cmap };
