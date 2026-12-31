'use strict';
// Values that belong together: a picture "beach.jpg" was saved as "beach small.png", so next time "sea.jpg" becomes
// "sea small.png" without anybody saying so. Works on what a skill keeps of its values, and fills in what follows.
const path = require('path');

const base = (v) => { const f = String(v).split(/[\\/]/).at(-1), e = path.posix.extname(f); return /^\.[a-z0-9]{2,5}$/i.test(e) ? f.slice(0, -e.length) : f; };
const extOf = (v) => /\.([a-z0-9]{2,5})$/i.exec(String(v))?.[1] || '';
const safe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const SAME = { jpg: 'jpeg', jpeg: 'jpg', tif: 'tiff', tiff: 'tif' };
const sameKind = (a, b) => a.toLowerCase() === b.toLowerCase() || SAME[a.toLowerCase()] === b.toLowerCase();

/** What a value of a choice says about the ending of a file: "PNG", "PNG (*.png)", "JPEG picture". */
const endingIn = (v) => (/\.([a-z0-9]{2,5})\b/i.exec(v)?.[1] || /\b(png|jpe?g|webp|gif|bmp|tiff?|pdf|docx?|xlsx?|csv|txt|svg|heic|avif|mp3|wav|mp4)\b/i.exec(v)?.[1] || '').toLowerCase();

const whole = (v) => new RegExp(`(?<![\\p{L}\\p{N}])${safe(v)}(?![\\p{L}\\p{N}])`, 'u'), within = (text, v) => whole(v).test(text);

/** Marks what follows from what. @param params as settle() gives them, in the order in which they are used */
function relate(params) {
  const out = params.map((p) => ({ ...p }));
  out.forEach((p, i) => {
    if (p.kind === 'date' || !p.value || p.src) return; // what stands in a list of its own is looked up there
    // Only from what was there earlier: the file that was opened, the name that was typed first.
    // The one that explains the most of it: a certificate for “Dana Miller” is called after her, and not after the template “Certificate”.
    const long = (s) => (s.kind === 'file' ? base(s.value || '') : s.value || '').length;
    for (const src of out.slice(0, i).sort((a, b) => long(b) - long(a))) {
      if (src.of || src.kind === 'choice' || src.kind === 'date' || !src.value) continue;
      const v = src.kind === 'file' ? base(src.value) : src.value;
      if (v.length < 3 || !new RegExp(`(?<![\\p{L}\\p{N}])${safe(v)}(?![\\p{L}\\p{N}])`, 'iu').test(p.value) || p.value === src.value) continue;
      const as = new RegExp(safe(v), 'i').exec(p.value)[0]; // "garden.png" became "Garden web"
      Object.assign(p, { of: src.key, like: p.value.replace(as, '{}'), ...(as !== v && as.charAt(0) !== v.charAt(0) && as.slice(1) === v.slice(1) ? { cap: true } : {}), ask: false, ...(p.ask && !src.source ? { was: true } : {}) });
      if (p.was) { src.ask = true; delete p.was; } // what was surely another one each time is told by the one that it follows from
      // The town of the form stands in the greeting as well: both change in it.
      const and = out.slice(0, i).filter((o) => o !== src && !o.of && o.kind === 'text' && !o.source && (o.value || '').length > 3 && !within(src.value, o.value) && within(p.like, o.value));
      if (and.length) { p.and = and.map((o) => o.key); for (const o of and) p.like = p.like.replace(whole(o.value), `{${o.key}}`); }
      break;
    }
  });
  // And the other way round: a scan was called "Invoice Miller" before it went into the folder "Miller".
  out.forEach((p, i) => {
    if (p.of || p.src || p.source || ['date', 'choice'].includes(p.kind) || !p.value) return;
    for (const src of out.slice(i + 1)) {
      if (src.of || src.kind !== 'text' || !src.value || src.value.length < 3 || src.value.length >= p.value.length || out.some((x) => x.of === p.key)) continue;
      const re = new RegExp(`(?<![\\p{L}\\p{N}])${safe(src.value)}(?![\\p{L}\\p{N}])`, 'iu');
      if (!re.test(p.value)) continue;
      Object.assign(p, { of: src.key, like: p.value.replace(re, '{}'), ask: false });
      src.ask = true;
      break;
    }
  });
  // The ending goes with the format that is chosen.
  for (const p of out) {
    const e = extOf(p.value || '');
    if (!e || p.kind === 'choice') continue;
    const f = out.find((c) => c.kind === 'choice' && endingIn(c.value) && sameKind(endingIn(c.value), e));
    if (f) p.ends = f.key;
  }
  return out;
}

/** What follows from the values that were given. @param given { key: value }  @returns the same with what follows in it */
function follows(params, given) {
  const out = { ...given };
  for (const p of params) {
    const src = p.of && params.find((x) => x.key === p.of);
    if (src && out[p.key] === undefined && out[src.key] !== undefined) out[p.key] = (p.and || []).reduce((t, k) => t.replace(`{${k}}`, () => String(out[k] ?? params.find((x) => x.key === k)?.value ?? '')), p.like).replace('{}', () => { const v = src.kind === 'file' ? base(out[src.key]) : String(out[src.key]); return p.cap ? v.charAt(0).toUpperCase() + v.slice(1) : v; });
    const f = p.ends && params.find((x) => x.key === p.ends);
    if (!f) continue;
    const v = out[p.key] ?? p.value, now = endingIn(out[f.key] ?? f.value);
    if (v && now && extOf(v) && !sameKind(extOf(v), now)) out[p.key] = `${v.slice(0, -extOf(v).length)}${now}`;
    else if (v && now && !extOf(v) && out[p.key] !== undefined && extOf(p.value)) out[p.key] = `${v}.${extOf(p.value)}`;
  }
  // A name without its ending is meant with the one it had: "as summer" is summer.png.
  for (const p of params) if (out[p.key] !== undefined && given[p.key] !== undefined && p.kind === 'file' && !extOf(out[p.key]) && extOf(p.value) && !params.some((x) => x.of === p.key)) out[p.key] = `${out[p.key]}.${endingIn(out[p.ends] ?? '') || extOf(p.value)}`;
  return out;
}

module.exports = { relate, follows, base, extOf, endingIn, sameKind };
