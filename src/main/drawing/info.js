'use strict';
// A page of facts: large figures, small charts, steps and short texts, put together under one title.
//
//   | 2.25B cups a day @coffee            a figure (several in a row stand side by side)
//   | donut How people drink it: Milk 65, Black 35      a small chart; also bar, line, area, pie, progress, steps, timeline
//   | # Did you know?                     a heading
//   | Decaf: still has a little caffeine  a text
const { KIND, body, item, list, pair, valueRow, fasten } = require('./parse');
const { guessIcon } = require('./icons');
const { readNumber } = require('./text');
const { Scene } = require('./scene');
const charts = require('./charts');
const flows = require('./flows');
const { formula } = require('./closeup');
const { icon, rect, text, words, wrap, widthOf } = require('./page');

const HALF = { bar: charts.bars, stacked: (s, l, h, p, o) => charts.bars(s, l, h, p, { ...o, stacked: true }), line: charts.line, area: (s, l, h, p, o) => charts.line(s, l, h, p, { ...o, area: true }), pie: charts.pie, donut: charts.pie, progress: charts.progress };
const FULL = { steps: flows.steps, timeline: flows.timeline, formula };
const GENERIC = /^(?:fact|text|note|tip|did you know|info|quote|summary)$/i;
const W = 840, GAP = 16, PAD = 22, HEADING = /^#(?!\d)/; // "#1 cause of accidents" is a fact

/** "iPhone 15 40" in such a row is the iPhone 15 with 40: each has one value, the last number. */
const single = (text) => {
  if (pair(text)[1] !== null) return text;
  const [{ name, cells }] = fasten([valueRow(text)], 1);
  return name && cells.length === 1 ? `${name}: ${cells[0]}` : text;
};

/** A line such as "bar Where it grows: Brazil 38, Vietnam 17", or null. */
function small(row, next) {
  const m = /^([a-z0-9]+)(?:\s+(?:chart|graph))?\b\s*([^]*)$/i.exec(row.text), kind = m && KIND.get(m[1].toLowerCase());
  if (!kind || !(HALF[kind] || FULL[kind])) return null;
  const inside = [];
  while (next[inside.length] && !HEADING.test(next[inside.length].raw.trim()) && next[inside.length].indent + next[inside.length].dashes > row.indent + row.dashes) inside.push(next[inside.length]);
  const [title, rest] = /^:/.test(m[2]) ? ['', m[2].slice(1).trim()] : pair(m[2]);
  if (kind === 'formula' && (rest || inside.length)) return { kind, given: kind, title: item(title).label, lines: rest ? [rest] : inside.map((r) => r.text), used: rest ? 0 : inside.length };
  if (rest && !inside.length) {
    const data = list(rest);
    if (data.length < (kind === 'progress' ? 1 : 2)) return null;
    return { kind, given: m[1].toLowerCase(), title: item(title).label, lines: HALF[kind] && kind !== 'progress' ? data.map(single) : data, used: 0 };
  }
  return inside.length > 1 ? { kind, given: m[1].toLowerCase(), title: item(m[2].replace(/:\s*$/, '')).label, lines: inside.map((r) => r.text), used: inside.length } : null;
}

function info(scene, lines, head, problems) {
  const t = scene.theme, { about, rows } = body(lines, { keep: false });
  const parts = [];
  const put = (kind, v) => {
    let last = parts.at(-1);
    // Figures and short texts that take turns are sorted: the figures in one row, the texts below.
    if (/^(?:figure|fact)$/.test(kind) && /^(?:figure|fact)$/.test(last?.kind) && last.kind !== kind) {
      const before = parts.at(-2);
      if (before?.kind === kind) last = before;
      else if (kind === 'figure') return void parts.splice(-1, 0, { kind, all: [v] });
    }
    if (last?.kind === kind) last.all.push(v);
    else parts.push({ kind, all: [v] });
  };
  // "kpi: Cost $15,000, Saves $1,900" are several figures.
  for (let i = 0; i < rows.length; i++) {
    const m = /^([a-z]+)[^:]{0,40}:\s*(\S.*)$/i.exec(rows[i].text), some = m && KIND.get(m[1].toLowerCase()) === 'kpi' ? list(m[2]) : null;
    const told = (t) => t.replace(/^([^\d:$€£]+?)\s+([$€£]?\d[\d.,]*\s?(?:%|[kmb]n?\b|years?|months?|weeks?|days?|hours?|minutes?)?)(\s+\D+)?$/i, (_, name, n, after = '') => `${name}${after}: ${n.trim()}`);
    if (some) rows.splice(i, 1, ...some.map(told).map((text) => ({ ...rows[i], text, raw: text })));
  }
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i], raw = r.raw.trim();
    if (HEADING.test(raw)) {
      parts.push({ kind: 'heading', all: [item(r.text)] });
      continue;
    }
    const s = small(r, rows.slice(i + 1));
    if (s) {
      i += s.used;
      put(FULL[s.kind] ? 'full' : 'half', s);
      continue;
    }
    const f = charts.readFigure(r.text), number = f && (charts.TOLD.test(f.value) || readNumber(f.value));
    if (number && f.value.length <= 14 && f.label.length <= 60) put('figure', f);
    else {
      const [name, rest] = pair(r.text), a = item(name), b = rest ? item(rest) : null;
      put('fact', { label: b && !GENERIC.test(a.label) ? a.label : '', sub: b ? `${b.label}${b.sub ? ` (${b.sub})` : ''}` : a.sub ? `${a.label} (${a.sub})` : a.label, icon: a.icon || b?.icon, color: a.color ?? b?.color });
    }
  }
  if (!parts.some((p) => p.kind !== 'heading')) throw new Error('an infographic needs lines such as "| 2.25B cups a day @coffee" or "| donut How people drink it: Milk 65, Black 35"');
  let y = 0, n = 0;
  const card = (s, x, w, h) => {
    const id = `card${n++}`;
    scene.item(id, { x, y, enter: 'fade' }, [rect(0, 0, w, h, 18, { fill: t.paper, stroke: t.line, sw: 1.6 }), ...(s.title ? words(s.head, PAD, 18 + s.head.h / 2, { a: 'start', fill: t.ink }) : [])]);
    scene.add(s.scene, x + PAD + (w - PAD * 2 - s.w) / 2, y + (s.title ? 18 + s.head.h + 16 : PAD) + (h - s.tall) / 2);
  };
  const make = (s, w) => {
    const sub = new Scene(t, `${parts.length}${n}${s.kind}${s.title.length}${s.lines[0].length}-`), draw = HALF[s.kind] || FULL[s.kind];
    const kind = s.kind === 'bar' && s.lines.some((l) => pair(l)[0].length > 12) ? 'hbar' : s.given;
    try {
      const got = draw(sub, s.lines, { title: '', given: kind }, problems, { width: w - PAD * 2, small: true, donut: s.kind !== 'pie' });
      const headline = wrap(s.title, { max: w - PAD * 2, size: 16, weight: 850, lines: 2 });
      return { ...s, scene: sub, w: got.w, h: got.h, head: headline, tall: got.h + (s.title ? 18 + headline.h + 16 : PAD) + PAD };
    } catch (e) {
      problems.push(`"${s.title || s.kind}": ${e.message}`);
      return null;
    }
  };
  for (const p of parts) {
    if (p.kind === 'heading') {
      y += y ? 12 : 0;
      scene.item(`h${n++}`, { x: 0, y }, [text(p.all[0].label, 0, 13, 20, { a: 'start', b: 850, fill: t.ink })]);
      y += 26 + 12;
    } else if (p.kind === 'figure' && p.all.length === 1 && !p.all[0].delta && p.all[0].trend.length < 2) {
      // One figure alone is a line across the page: a large card with a lone number in its corner looks unfinished.
      const f = p.all[0], hue = f.color ?? 0, sign = f.icon || guessIcon(f.label), x = sign ? 84 : 26, vw = widthOf(f.value, 38, 850), words1 = wrap(f.label, { max: W - x - vw - 50, size: 17.5, weight: 750, lines: 2 }), h = Math.max(84, words1.h + 36);
      scene.item(`f${n++}`, { x: 0, y, enter: 'up' }, [rect(0, 0, W, h, 18, { fill: t.tint(hue, 0.85) }), ...(sign ? [rect(20, h / 2 - 23, 46, 46, 13, { fill: t.chip(hue) }), icon(sign, 43, h / 2, 26, '#ffffff')] : []), text(f.value, x, h / 2, 38, { a: 'start', b: 850, fill: t.ink }), ...words(words1, x + vw + 20, h / 2, { a: 'start', fill: t.soft })]);
      y += h + GAP;
    } else if (p.kind === 'figure') {
      const c = p.all.length, cols = c <= 4 ? c : c === 5 || c === 6 || c === 9 ? 3 : 4;
      if (p.all.some((f) => f.icon)) p.all.forEach((f) => (f.icon ||= guessIcon(f.label) || 'chart'));
      const sub = new Scene(t, `f${n++}-`), h = charts.tiles(sub, p.all.slice(0, 12), { width: W, cols, plain: true, gap: GAP });
      scene.add(sub, 0, y);
      y += h + GAP;
    } else if (p.kind === 'half') {
      for (let i = 0; i < p.all.length; i += 2) {
        const two = p.all.slice(i, i + 2);
        let w = two.length === 2 ? (W - GAP) / 2 : W, done = two.map((s) => make(s, w)).filter(Boolean);
        if (!done.length) continue;
        if (done.length < two.length) done = [make(done[0], (w = W))];
        const h = Math.max(...done.map((s) => s.tall));
        done.forEach((s, k) => card(s, k * (w + GAP), w, h));
        y += h + GAP;
      }
    } else if (p.kind === 'full') {
      for (const s of p.all.map((q) => make(q, W)).filter(Boolean)) {
        if (s.kind === 'formula') scene.add(s.scene, (W - s.w) / 2, y);
        else card(s, 0, W, s.tall);
        y += (s.kind === 'formula' ? s.h : s.tall) + GAP;
      }
    } else {
      const cols = p.all.length === 1 ? 1 : p.all.length % 3 === 0 && p.all.every((f) => f.sub.length < 110) ? 3 : 2;
      const signs = p.all.map((f) => f.icon || guessIcon(f.label) || guessIcon(f.sub) || 'idea');
      for (let i = 0; i < p.all.length; i += cols) {
        const some = p.all.slice(i, i + cols), w = (W - GAP * (some.length - 1)) / some.length;
        const row = some.map((f) => ({ f, a: f.label ? wrap(f.label, { max: w - 92, size: 15.5, weight: 850, lines: 2 }) : null, b: wrap(f.sub, { max: w - 92, size: 14, weight: 650, lines: 6, lead: 1.32 }) }));
        const h = Math.max(66, ...row.map((q) => (q.a ? q.a.h + 3 : 0) + q.b.h + 30));
        row.forEach((q, k) => {
          const hue = q.f.color ?? i + k, own = (q.a ? q.a.h + 3 : 0) + q.b.h, top = (h - own) / 2;
          scene.item(`t${n++}`, { x: k * (w + GAP), y, enter: 'up' }, [rect(0, 0, w, h, 18, { fill: t.card }), rect(16, h / 2 - 19, 38, 38, 11, { fill: t.chip(hue) }), icon(signs[i + k], 35, h / 2, 22, '#ffffff'), ...(q.a ? words(q.a, 70, top + q.a.h / 2, { a: 'start', fill: t.ink }) : []), ...words(q.b, 70, top + own - q.b.h / 2, { a: 'start', fill: q.a ? t.soft : t.ink })]);
        });
        y += h + GAP;
      }
    }
  }
  return { ...about, title: head.title, w: W, h: y - GAP };
}

module.exports = { info };
