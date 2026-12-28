'use strict';
// Fills in what they typed: real fields, with the look that each of them had in mind, and forms that are only lines and boxes.
// Only what is empty is written on; what is printed already is never written over.
const { pdfLib, said } = require('./open');
const { N, Walker } = require('./walk');
const { notes } = require('./notes');
const { frame } = require('./frame');
const { blanks } = require('./blanks');
const { Pen } = require('./pen');
const { typeface, common } = require('./typeface');
const { number, write, Text } = require('./content');

const text = (v) => { try { return v?.decodeText?.() ?? ''; } catch { return ''; } };
/** From a box up to the field it belongs to. */
function line(d) {
  const { PDFDict } = pdfLib(), out = [];
  for (let i = 0; d instanceof PDFDict && i < 12; i++, d = d.lookup(N('Parent'))) out.push(d);
  return out;
}
const up = (chain, key) => { for (const d of chain) { const v = d.lookup(N(key)); if (v !== undefined) return v; } return undefined; };
const top = (chain) => chain.find((d) => d.has(N('T'))) || chain.at(-1);
const states = (d) => { const { PDFDict } = pdfLib(), n = d.lookup(N('AP'))?.lookup?.(N('N')); return n instanceof PDFDict && !n.dict ? n.keys().map((k) => k.decodeText()).filter((k) => k !== 'Off') : []; };

/** @returns [{ id, page, x, y, w, h, kind, label, value, options, many, most, locked }] */
function fields(doc) {
  const { PDFArray, PDFName } = pdfLib(), out = [], groups = new Map();
  for (const [i, page] of doc.getPages().entries()) {
    const f = frame(page);
    let words = null;
    for (const n of notes(page)) {
      if (n.kind !== 'Widget' || n.hidden) continue;
      const chain = line(n.dict), type = up(chain, 'FT')?.decodeText?.(), flags = up(chain, 'Ff')?.asNumber?.() || 0, own = top(chain), r = f.rectToView(n.rect);
      if (r.w < 3 || r.h < 3 || !type) continue;
      const kind = type === 'Tx' ? 'text' : type === 'Ch' ? (flags & 131072 ? 'choice' : 'list') : type === 'Sig' ? 'sign' : flags & 65536 ? '' : flags & 32768 ? 'radio' : 'check';
      if (!kind || flags & 8192) continue; // a button, or a password
      const v = up(chain, 'V'), id = `${n.ref?.tag || ''}:${i + 1}:${n.index}`;
      const names = chain.map((d) => text(d.lookup(N('T')))).filter(Boolean).reverse().join('.'), tip = text(up(chain, 'TU'));
      const opt = up(chain, 'Opt'), options = opt instanceof PDFArray && kind !== 'check' && kind !== 'radio' ? Array.from({ length: opt.size() }, (_, k) => { const o = opt.lookup(k); return o instanceof PDFArray ? [text(o.lookup(0)), text(o.lookup(1))] : [text(o), text(o)]; }) : [];
      let label = tip;
      if (!label) {
        words ??= blanks(page).words;
        const near = words.filter((w) => (Math.abs(w.y + w.h / 2 - r.y - r.h / 2) < r.h / 2 + 3 && (kind === 'check' || kind === 'radio' ? w.x >= r.x + r.w - 2 && w.x - r.x - r.w < 30 : w.x + w.w <= r.x + 6 && r.x - w.x - w.w < 170)) || (kind !== 'check' && kind !== 'radio' && w.y + w.h <= r.y + 3 && r.y - w.y - w.h < 14 && Math.abs(w.x - r.x) < 30));
        label = near.sort((a, b) => Math.abs(a.x + a.w - r.x) - Math.abs(b.x + b.w - r.x))[0]?.text.replace(/[\s:*]+$/, '') || names.split('.').at(-1)?.replace(/\[\d+\]/g, '').replace(/([a-z])([A-Z])/g, '$1 $2') || '';
      }
      const on = states(n.dict)[0] || 'Yes', value = kind === 'check' || kind === 'radio' ? n.dict.lookup(N('AS')) instanceof PDFName && text(n.dict.lookup(N('AS'))) !== 'Off' : text(v instanceof PDFArray ? v.lookup(0) : v);
      out.push({ id, page: i + 1, ...r, kind, label: label.slice(0, 120), name: names, value, options, on, many: kind === 'text' && !!(flags & 4096), most: up(chain, 'MaxLen')?.asNumber?.() || 0, locked: !!(flags & 1) || kind === 'sign' });
      if (kind === 'radio') { if (!groups.has(own)) groups.set(own, groups.size + 1); out.at(-1).group = groups.get(own); }
    }
  }
  return out;
}

/** What stands in "DA": how large and in which color the field wants its letters. */
function style(doc, chain) {
  const form = doc.catalog.lookup(N('AcroForm')), da = text(up(chain, 'DA')) || text(form?.lookup?.(N('DA'))), size = /([\d.]+)\s+Tf/.exec(da), color = /((?:[\d.]+\s+){1,4}(?:g|rg|k))\b/.exec(da.replace(/.*Tf/, '')) || /((?:[\d.]+\s+){1,4}(?:g|rg|k))\b/.exec(da);
  return { size: size ? +size[1] : 0, color: color ? color[1] : '0 g', bold: /bold/i.test(da), family: /cour/i.test(da) ? 'mono' : /tim|serif/i.test(da) ? 'serif' : 'sans' };
}
function wrap(value, wide, w) {
  const out = [];
  for (const part of value.split(/\r\n|\r|\n/)) {
    let now = '';
    for (const word of part.split(/(?<=\s)/)) { if (now && wide((now + word).trimEnd()) > w) out.push(now.trimEnd()), (now = ''); now += word; }
    out.push(now.trimEnd());
  }
  return out;
}

/** How a field looks with this in it. */
function look(doc, n, chain, value, { many, comb, most }) {
  const { PDFDict, PDFRawStream } = pdfLib(), { context } = doc, s = style(doc, chain), mk = n.dict.lookup(N('MK')), turn = mk instanceof PDFDict ? ((mk.lookup(N('R'))?.asNumber?.() || 0) + 360) % 360 : 0;
  const W = n.rect.x1 - n.rect.x0, H = n.rect.y1 - n.rect.y0, [w, h] = turn % 180 ? [H, W] : [W, H], face = typeface(doc, s, value.replace(/[\r\n\t]/g, ' ')), pad = Math.min(2 + (n.dict.lookup(N('BS'))?.lookup?.(N('W'))?.asNumber?.() || 1), h / 5);
  let size = s.size, rows = [value];
  const wide = (t) => face.widthOf(t) * size;
  if (many) {
    size ||= Math.min(12, Math.max(6, h * 0.7));
    rows = wrap(value, wide, w - pad * 2);
    while (!s.size && size > 5 && rows.length * size * 1.16 > h - pad) (size -= 0.5), (rows = wrap(value, wide, w - pad * 2));
  } else {
    rows = [value.replace(/[\r\n]+/g, ' ')];
    size ||= Math.min(14, Math.max(4, (h - 2) * 0.72));
    size = Math.min(size, Math.max(4, h * 0.95));
    if (!comb) while (size > 4.5 && wide(rows[0]) > w - pad * 2) size -= 0.25;
  }
  const q = up(chain, 'Q')?.asNumber?.() || 0, first = many ? h - pad - size * 0.9 : (h - size * 0.72) / 2, orders = [];
  const back = [], color = (k, op) => { const c = mk instanceof PDFDict && mk.lookup(N(k)), a = c?.size?.() ? Array.from({ length: c.size() }, (_, i) => c.lookup(i)?.asNumber?.() || 0) : []; return a.length ? `${a.map(number).join(' ')} ${{ 1: ['g', 'G'], 3: ['rg', 'RG'], 4: ['k', 'K'] }[a.length]?.[op] || 'g'}` : ''; };
  const ground = color('BG', 0), edge = color('BC', 1), thick = n.dict.lookup(N('BS'))?.lookup?.(N('W'))?.asNumber?.() ?? 1;
  if (ground) back.push(`${ground} 0 0 ${number(w)} ${number(h)} re f`);
  if (edge && thick) back.push(`${edge} ${number(thick)} w ${number(thick / 2)} ${number(thick / 2)} ${number(w - thick)} ${number(h - thick)} re S`);
  if (comb && most) [...rows[0]].slice(0, most).forEach((c, i) => orders.push(`1 0 0 1 ${number((w / most) * (i + 0.5) - wide(c) / 2)} ${number(first)} Tm ${write(new Text(face.encode(c)))} Tj`));
  else rows.forEach((t, i) => orders.push(`1 0 0 1 ${number(q === 1 ? (w - wide(t)) / 2 : q === 2 ? w - pad - wide(t) : pad)} ${number(first - i * size * 1.16)} Tm ${write(new Text(face.encode(t)))} Tj`));
  const body = `${back.length ? `q ${back.join(' ')} Q\n` : ''}/Tx BMC\nq\n${number(Math.min(1, thick))} ${number(Math.min(1, thick))} ${number(w - 2)} ${number(h - 2)} re W n\nBT\n${s.color}\n/BobF ${number(size)} Tf\n${orders.join('\n')}\nET\nQ\nEMC`;
  const dict = context.obj({ Type: 'XObject', Subtype: 'Form', BBox: [0, 0, w, h], Resources: { Font: { BobF: face.ref } } });
  if (turn) dict.set(N('Matrix'), context.obj({ 90: [0, 1, -1, 0, h, 0], 180: [-1, 0, 0, -1, w, h], 270: [0, -1, 1, 0, 0, w] }[turn]));
  return context.register(PDFRawStream.of(dict, new Uint8Array(Buffer.from(body, 'latin1'))));
}
/** A tick for a box that brought none along. */
function tick(doc, n, on, round) {
  const { PDFRawStream } = pdfLib(), { context } = doc, w = n.rect.x1 - n.rect.x0, h = n.rect.y1 - n.rect.y0, s = Math.min(w, h), t = s * 0.22;
  const mark = round ? `${number(w / 2 - t)} ${number(h / 2 - t)} ${number(t * 2)} ${number(t * 2)} re f` : `${number(s * 0.12)} w ${number(w * 0.22)} ${number(h * 0.5)} m ${number(w * 0.42)} ${number(h * 0.26)} l ${number(w * 0.8)} ${number(h * 0.76)} l S`;
  const form = (b) => context.register(PDFRawStream.of(context.obj({ Type: 'XObject', Subtype: 'Form', BBox: [0, 0, w, h] }), new Uint8Array(Buffer.from(b, 'latin1'))));
  const frameOf = `0 G 1 w 0.5 0.5 ${number(w - 1)} ${number(h - 1)} re S`;
  n.dict.set(N('AP'), context.obj({ N: { [on]: form(`${frameOf} ${mark}`), Off: form(frameOf) } }));
}

/** @param answers [{ id, value }] */
function fields_(doc, answers) {
  const { PDFHexString, PDFName, PDFDict, PDFArray } = pdfLib(), all = new Map(), form = doc.catalog.lookup(N('AcroForm'));
  for (const [i, page] of doc.getPages().entries()) for (const n of notes(page)) if (n.kind === 'Widget') all.set(`${n.ref?.tag || ''}:${i + 1}:${n.index}`, n);
  const kin = (own) => [...all.values()].filter((n) => line(n.dict).includes(own));
  let count = 0;
  for (const { id, value } of answers) {
    const n = all.get(id);
    if (!n) throw said('The form has changed since I read it. Open it again', 'moved');
    const chain = line(n.dict), own = top(chain), type = up(chain, 'FT')?.decodeText?.(), flags = up(chain, 'Ff')?.asNumber?.() || 0;
    if (flags & 1) throw said(`“${text(own.lookup(N('T')))}” is locked by the form`, 'locked field');
    count++;
    if (type === 'Btn') {
      const names = states(n.dict), on = names[0] || 'Yes';
      if (!names.length) tick(doc, n, on, !!(flags & 32768));
      if (flags & 32768) for (const k of kin(own)) k.dict.set(N('AS'), PDFName.of('Off'));
      // Boxes of the same name with the same meaning go together.
      for (const k of flags & 32768 ? [n] : kin(own).filter((x) => x === n || states(x.dict)[0] === on)) k.dict.set(N('AS'), PDFName.of(value ? on : 'Off'));
      own.set(N('V'), PDFName.of(value ? on : 'Off'));
      continue;
    }
    let v = String(value ?? ''), shown = v;
    const most = up(chain, 'MaxLen')?.asNumber?.() || 0;
    if (type === 'Ch') {
      const opt = up(chain, 'Opt');
      if (opt instanceof PDFArray) for (let k = 0; k < opt.size(); k++) { const o = opt.lookup(k); if (o instanceof PDFArray && (text(o.lookup(0)) === v || text(o.lookup(1)) === v)) (v = text(o.lookup(0))), (shown = text(o.lookup(1))), own.set(N('I'), doc.context.obj([k])); else if (text(o) === v) own.set(N('I'), doc.context.obj([k])); }
    } else if (most && [...v].length > most) throw said(`“${v}” is too long. That box takes ${most} letters`, 'long');
    own.set(N('V'), PDFHexString.fromText(v));
    own.delete(N('RV'));
    for (const k of kin(own)) k.dict.set(N('AP'), doc.context.obj({ N: look(doc, k, line(k.dict), shown, { many: !!(flags & 4096) && type === 'Tx', comb: !!(flags & (1 << 24)) && !(flags & 4096), most }) }));
  }
  if (count && form instanceof PDFDict) form.delete(N('XFA')), form.delete(N('NeedAppearances')); // the second copy of the answers would still say the old ones
  return count;
}

/**
 * On lines and boxes that are only printed, or wherever they clicked.
 * @param list [{ page, x, y, w, h, how: 'line' | 'box' | 'check' | 'free', text, size }] as it is seen
 */
function printed(doc, list) {
  const pen = new Pen(doc), pages = doc.getPages(), walker = new Walker(doc), there = new Map();
  for (const it of list) {
    const page = pages[it.page - 1], value = (it.text || '').trim();
    if (!page || (!value && it.how !== 'check')) continue;
    if (it.how === 'check') {
      const s = Math.min(it.w, it.h) * 0.95;
      pen.text(page, { text: 'X', x: it.x + (it.w - pen.widthOf('X', { size: s, bold: true })) / 2, y: it.y + it.h / 2 + s * 0.36, size: s, bold: true });
      continue;
    }
    const lines = value.split(/\r?\n/), free = it.how === 'free';
    let size = it.size || Math.min(11, it.h * 0.78);
    const wide = () => Math.max(...lines.map((l) => pen.widthOf(l, { size })));
    if (!free) while (size > 5 && wide() > it.w - 5) size -= 0.25;
    if (!free && wide() > it.w - 2) throw said(`“${value}” is too long for the room beside “${it.label || 'that line'}”`, 'long');
    const x = free ? it.x : it.x + 3, base = free ? it.y : it.how === 'box' ? it.y + (it.label && it.side === 'inside' ? it.h - size * 0.4 : it.h / 2 + size * 0.36) : it.y + it.h - size * 0.24;
    if (free) {
      if (!there.has(it.page)) there.set(it.page, blanks(page, walker).words);
      lines.forEach((l, i) => {
        const y = base + i * size * 1.2, w = pen.widthOf(l, { size });
        if (there.get(it.page).some((o) => Math.min(o.x + o.w, x + w) - Math.max(o.x, x) > 2 && Math.min(o.y + o.h, y) - Math.max(o.y, y - size * 0.7) > size * 0.3)) throw said('Something is printed there already. I only write where it is empty', 'taken');
      });
    }
    lines.forEach((l, i) => pen.text(page, { text: l, x, y: base + i * size * 1.2, size }));
  }
  pen.finish();
}

module.exports = { fields, fill: fields_, printed, common };
