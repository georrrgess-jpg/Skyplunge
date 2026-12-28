'use strict';
// What lies on top of a page: fields, notes, stamps, links. How each of them looks, and where, so that it can be read, printed
// into the page itself, or taken off.
const { pdfLib } = require('./open');
const { N, mul, quad, bounds, I } = require('./walk');

const HIDDEN = 1 | 2 | 32;
const nums = (a, or) => { const { PDFArray } = pdfLib(); return a instanceof PDFArray && a.size() >= or.length ? or.map((_, i) => a.lookup(i)?.asNumber?.() ?? or[i]) : or; };

/** @returns [{ dict, ref, index, kind, rect, look, m, hidden }], `look` the form that shows it and `m` how that comes onto the page */
function notes(page) {
  const { PDFDict, PDFArray, PDFStream, PDFNumber, PDFName } = pdfLib(), list = page.node.lookup(N('Annots')), out = [];
  if (!(list instanceof PDFArray)) return out;
  for (let index = 0; index < list.size(); index++) {
    const dict = list.lookup(index);
    if (!(dict instanceof PDFDict)) continue;
    const r = nums(dict.lookup(N('Rect')), [0, 0, 0, 0]), rect = { x0: Math.min(r[0], r[2]), y0: Math.min(r[1], r[3]), x1: Math.max(r[0], r[2]), y1: Math.max(r[1], r[3]) };
    const f = dict.lookup(N('F')), flags = f instanceof PDFNumber ? f.asNumber() : 0, kind = dict.lookup(N('Subtype'))?.decodeText?.() || '';
    let look = dict.lookup(N('AP')), ref = null;
    if (look instanceof PDFDict) { ref = look.get(N('N')); look = look.lookup(N('N')); }
    if (look instanceof PDFDict && !(look instanceof PDFStream)) {
      const as = dict.lookup(N('AS'));
      ref = as instanceof PDFName ? look.get(as) : null;
      look = as instanceof PDFName ? look.lookup(as) : null;
    }
    const at = { dict, ref: list.get(index), index, kind, rect, hidden: !!(flags & HIDDEN) || kind === 'Popup', look: look instanceof PDFStream ? look : null, lookRef: ref };
    if (at.look) {
      const b = nums(at.look.dict.lookup(N('BBox')), [0, 0, 1, 1]), own = nums(at.look.dict.lookup(N('Matrix')), I), t = bounds(quad(own, b[0], b[1], b[2], b[3]));
      const w = t.x1 - t.x0, h = t.y1 - t.y0, sx = w > 0 ? (rect.x1 - rect.x0) / w : 1, sy = h > 0 ? (rect.y1 - rect.y0) / h : 1;
      at.m = [sx, 0, 0, sy, rect.x0 - t.x0 * sx, rect.y0 - t.y0 * sy];
      at.empty = !(w > 0 && h > 0) || rect.x1 - rect.x0 <= 0 || rect.y1 - rect.y0 <= 0;
    }
    out.push(at);
  }
  return out;
}

/** What it says without showing it: the text of a note, what a field holds, where a link goes. */
function saysOf(dict) {
  const { PDFDict } = pdfLib(), text = (v) => { try { return v?.decodeText?.() || ''; } catch { return ''; } }, out = [];
  for (const k of ['Contents', 'V', 'DV', 'RC', 'Subj', 'TU', 'MK']) {
    const v = dict.lookup(N(k));
    if (k === 'MK') { if (v instanceof PDFDict) for (const c of ['CA', 'RC', 'AC']) out.push(text(v.lookup(N(c)))); } else out.push(text(v));
  }
  const a = dict.lookup(N('A'));
  if (a instanceof PDFDict) out.push(decodeURIComponentSafe(text(a.lookup(N('URI')))));
  // A box of a field may leave what it says to the one above it.
  for (let up = dict.lookup(N('Parent')), i = 0; up instanceof PDFDict && i < 6; up = up.lookup(N('Parent')), i++) for (const k of ['V', 'DV', 'TU', 'RV']) out.push(text(up.lookup(N(k))));
  return out.filter((s) => s && s.trim());
}
const decodeURIComponentSafe = (s) => { try { return decodeURIComponent(s.replace(/^mailto:|^tel:/i, '')); } catch { return s; } };

/** Takes it off the page, and what is behind it out of the form. */
function takeOff(doc, page, list) {
  const { PDFArray, PDFDict, PDFRef } = pdfLib(), have = page.node.lookup(N('Annots')), gone = new Set(list.map((n) => n.dict));
  for (const n of list) { const pop = n.dict.lookup(N('Popup')); if (pop instanceof PDFDict) gone.add(pop); }
  const keep = doc.context.obj([]);
  for (let i = 0; i < have.size(); i++) {
    const d = have.lookup(i);
    // An answer to a note goes with the note.
    if (!(d instanceof PDFDict) || gone.has(d) || gone.has(d.lookup(N('IRT'))) || gone.has(d.lookup(N('Parent'))) && d.lookup(N('Subtype')) === N('Popup')) { if (d) gone.add(d); continue; }
    keep.push(have.get(i));
  }
  page.node.set(N('Annots'), keep);
  const form = doc.catalog.lookup(N('AcroForm'));
  if (!(form instanceof PDFDict)) return;
  const seen = new Set(), prune = (holder, key) => {
    const kids = holder.lookup(N(key));
    if (!(kids instanceof PDFArray)) return 0;
    for (let i = kids.size() - 1; i >= 0; i--) {
      const kid = kids.lookup(i);
      if (!(kid instanceof PDFDict) || seen.has(kid)) continue;
      seen.add(kid);
      if (gone.has(kid) || (kid.has(N('Kids')) && prune(kid, 'Kids') === 0)) kids.remove(i);
    }
    return kids.size();
  };
  prune(form, 'Fields');
  prune(form, 'CO');
}

/** Orders that print notes into the page. @param name(ref) gives a form a name on this page */
function printed(list, name) {
  return list.filter((n) => n.look && !n.hidden && !n.empty).map((n) => `q ${n.m.map((v) => +v.toFixed(6)).join(' ')} cm /${name(n)} Do Q\n`).join('');
}

module.exports = { notes, saysOf, takeOff, printed, nums, mul };
