'use strict';
// The page of a moving picture: each scene of ./source.js laid out as an art director would for lying, square and standing
// pictures. What moves is only marked here (data-…); ./play.js moves it.
const { late } = require('../../late');
const { FONTS, SHAPES, faces } = require('../picture/kit');
const { CSS, dressed, tone, grounds, mix, contrast } = require('./look');
const { art } = late(() => require('./art'));
const icons = require('./icons');

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const words = (s) => esc(s).replace(/\*([^*]+)\*/g, '<b class="hi">$1</b>').replace(/\s*\\n\s*|\s+\/\/\s+/g, '<br>');
const plain = (s) => String(s ?? '').replace(/\*/g, '');
const r2 = (n) => Math.round(n * 100) / 100;
/** How something comes in: kind, when, for how long. */
const comes = (kind, at, long = 0.8) => ` data-a="${kind} ${r2(at)} ${r2(long)}"`;
const tab = ' class="num"';

// What the ground of a scene is made of: large quiet shapes that reach over the edge, small bright ones near it.
// [shape, x, y in percent, size in u, colour, turn]
const SETS = [
  [['circle', 96, 6, 62, 'soft', 0], ['quarter', 3, 98, 34, 'soft', 270], ['ring', 93, 90, 13, 'other', 0], ['circle', 7, 9, 5, 'block', 0]],
  [['blob', 4, 4, 66, 'soft', 20], ['half', 97, 100, 40, 'soft', 180], ['asterisk', 94, 9, 9, 'block', 0], ['circle', 5, 92, 6, 'other', 0]],
  [['arch', 97, 98, 44, 'soft', 0], ['circle', 0, 0, 44, 'soft', 0], ['zigzag', 9, 93, 14, 'other', -8], ['ring', 95, 8, 8, 'block', 0]],
  [['flower', 100, 100, 58, 'soft', 10], ['pill', 2, 6, 34, 'soft', 35], ['spark', 93, 10, 9, 'block', 0], ['circle', 5, 94, 7, 'other', 0]],
  [['blob2', 98, 3, 60, 'soft', 0], ['ring', 0, 100, 42, 'soft', 0], ['circle', 95, 92, 7, 'block', 0], ['spark', 6, 8, 8, 'other', 0]],
];
function behind(look, i) {
  if (look === 'shapes') return SETS[i % SETS.length].map(([s, x, y, size, c, turn], n) => `<i data-b="${n} ${turn} pop" style="position:absolute;left:${x}%;top:${y}%;width:calc(var(--u)*${size});height:calc(var(--u)*${size});margin:calc(var(--u)*${-size / 2});color:var(--${c})"><svg viewBox="0 0 100 100" style="width:100%;height:100%">${SHAPES[s]}</svg></i>`).join('');
  if (look === 'glow') return [[12, 8, 120, 'glow1', 0.6], [92, 88, 130, 'glow2', 0.55], [70, 10, 80, 'soft', 0.6]].map(([x, y, size, c, o], n) => { const X = i % 2 ? 100 - x : x; return `<i data-b="${n} 0 drift" style="position:absolute;left:${X}%;top:${y}%;width:calc(var(--u)*${size});height:calc(var(--u)*${size});margin:calc(var(--u)*${-size / 2});border-radius:50%;opacity:${o};background:radial-gradient(closest-side,var(--${c}),color-mix(in oklab,var(--${c}) 45%,transparent) 45%,transparent)"></i>`; }).join('');
  if (look === 'grid') return `<i data-b="0 0 slide" style="position:absolute;inset:calc(var(--u)*-12);background:linear-gradient(var(--soft) calc(var(--u)*.3),transparent 0) 0 0/calc(var(--u)*12) calc(var(--u)*12),linear-gradient(90deg,var(--soft) calc(var(--u)*.3),transparent 0) 0 0/calc(var(--u)*12) calc(var(--u)*12)"></i><i data-b="1 0 pop" style="position:absolute;left:${i % 2 ? 4 : 96}%;top:${i % 3 ? 8 : 92}%;width:calc(var(--u)*7);height:calc(var(--u)*7);margin:calc(var(--u)*-3.5);color:var(--block)"><svg viewBox="0 0 100 100" style="width:100%;height:100%">${SHAPES.plus || SHAPES.cross}</svg></i>`;
  if (look === 'rays') return `<i data-b="0 0 turn" style="position:absolute;left:50%;top:50%;width:260vmax;height:260vmax;width:calc(var(--u)*320);height:calc(var(--u)*320);margin:calc(var(--u)*-160);background:repeating-conic-gradient(var(--soft) 0 7.5deg,transparent 7.5deg 15deg);border-radius:50%"></i>`;
  if (look === 'paper') return `<i style="position:absolute;inset:0;opacity:.5;background:radial-gradient(circle at 20% 15%,var(--soft),transparent 42%),radial-gradient(circle at 84% 82%,var(--soft),transparent 46%)"></i>${[['leaf', 97, 6, 40, 20], ['blob2', 0, 98, 46, 0], ['underline', 91, 92, 20, -4]].map(([s, x, y, size, turn], n) => `<i data-b="${n} ${turn} pop" style="position:absolute;left:${i % 2 ? 100 - x : x}%;top:${y}%;width:calc(var(--u)*${size});height:calc(var(--u)*${size});margin:calc(var(--u)*${-size / 2});color:var(--${n === 2 ? 'other' : 'soft'})"><svg viewBox="0 0 100 100" style="width:100%;height:100%">${SHAPES[s]}</svg></i>`).join('')}`;
  return '';
}

/** Moments at which several things come, one after the other, so that each can be read; those with a time of their own keep it. */
function moments(items, sec, { first = 0.5, most = 1.25, rest = 1.3 } = {}) {
  const gap = Math.max(0.09, Math.min(most, (sec - first - rest) / Math.max(1, items.length)));
  return items.map((it, i) => (it.at ?? null) !== null ? it.at : r2(first + i * gap));
}

const BADGES = ['scallop', 'blob', 'circle', 'seal', 'blob2'];
const COLOURS = (t) => [t.block, t.other, mix(t.block, t.fg, 0.42), mix(t.other, t.bg, 0.35), mix(t.block, t.other, 0.5), mix(t.other, t.fg, 0.45), mix(t.block, t.bg, 0.4), t.mute, mix(t.block, t.fg, 0.7), mix(t.other, t.fg, 0.75)].map((x) => { let y = x; for (let k = 0.15; contrast(y, t.bg) < 1.7 && k < 1; k += 0.15) y = mix(x, t.fg, k); return y; });
const show = (n, v) => { const s = n.plain ? String(Math.round(v)) : Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: n.digits, maximumFractionDigits: n.digits }); return `${v < 0 && !n.plain ? '−' : ''}${n.pre}${s}${n.post}`; };
const counts = (n, from, at, long, cls = 'num') => `<span class="${cls}" data-n="${esc(JSON.stringify({ from, to: n.v, digits: n.digits, plain: n.plain, pre: n.pre, post: n.post, at: r2(at), long: r2(long) }))}">${esc(show(n, n.v))}</span>`;

/** Everything of one scene that is on top of its ground. */
function inside(s, i, film, pick) {
  const d = s.data, enter = d.in || '', wide = film.size[0] > film.size[1] * 1.2, up = film.size[1] > film.size[0] * 1.1, sec = s.sec;
  const head = (kind = 'rise', at = 0.1, cls = '') => (d.head ? `<div class="h${cls}"${comes(enter || kind, at, 0.9)}>${words(d.head)}</div>` : '');
  const kick = (at = 0) => (d.kicker ? `<div class="kick"${comes('fade', at, 0.5)}>${words(d.kicker)}</div>` : ''), sub = (at = 0.55) => (d.sub ? `<div class="p" style="--s:4.6"${comes('up', at, 0.8)}>${words(d.sub)}</div>` : '');
  const see = (said, o) => { const a = pick(said, o); return a.html ? a : null; };
  const pic = (said, kind, at, cls = '', o = {}) => { const a = said ? see(said, o) : null; if (!a) return '';
    // A sign alone is too thin to be the hero: it stands on a shape, and draws itself there.
    if (a.sign) return `<div class="art badge${cls}"><i${comes('pop', at, 1)}><svg viewBox="0 0 100 100">${SHAPES[BADGES[i % BADGES.length]]}</svg></i>${a.html.replace('<svg ', `<svg${comes('draw', at + 0.3, 1.1)} `)}</div>`;
    return `<div class="art${a.photo ? ' photo' : ''}${cls}"${comes(kind || 'pop', at, 1)}>${a.html}</div>`; };
  const top = d.head || d.sub || d.kicker ? `<div class="txt" style="--s0:8">${kick()}${head('rise', 0.1).replace('class="h', 'style="--s:8.6" class="h')}${sub()}</div>` : '';
  const at = moments(s.items, sec, { first: top ? 0.6 : 0.25 });
  const disc = (it, n, when, cls = '') => { const a = it.art ? see(it.art, { small: true }) : null; return `<div class="disc${cls}"${comes('pop', when, 0.8)}>${a ? (a.sign ? a.html.replace('<svg ', `<svg${comes('draw', when + 0.15, 0.7)} `) : a.html) : `<span class="h">${n + 1}</span>`}</div>`; };

  if (s.kind === 'title') {
    const a = pic(d.art, d.art && 'pop', 0.35, '', { w: 1200, h: 1200 });
    return `<div class="body title ${a ? 'two stack2' : up ? '' : 'solo'}">${a && up ? a : ''}<div class="txt">${kick()}${head('rise', 0.12).replace('class="h', `style="--s:${a ? 14 : 19}" class="h`)}${sub(0.7).replace('--s:4.6', '--s:5.2')}</div>${a && !up ? a : ''}</div>`;
  }
  if (s.kind === 'end') return `<div class="body end mid">${pic(d.art, '', 0.05)}${kick()}${head('rise', 0.15)}${sub(0.6)}${d.line ? `<div class="pill"${comes('pop', 0.95, 0.8)}>${words(d.line)}</div>` : ''}</div>`;
  if (s.kind === 'words') {
    const stack = d.fit ? /stack/i.test(d.fit) : s.items.length <= (wide ? 3 : 6) && s.items.every((x) => plain(x.text).length < 26), kinds = ['rise', 'left', 'pop', 'right', 'drop', 'zoom'];
    const weight = s.items.map((x) => 1 + plain(x.text).split(/\s+/).length * 0.55), all = weight.reduce((a, b) => a + b, 0), long = sec - (stack ? 1.6 : 0.2);
    let t = 0.1; const when = s.items.map((x, n) => { const v = x.at ?? t; t = v + (weight[n] / all) * Math.max(0.3, long); return v; });
    if (stack) return `<div class="body"><div class="stackup" data-stack>${s.items.map((x, n) => `<div class="h"${comes(enter || ['rise', 'left', 'rise', 'right'][n % 4], when[n], 0.7)}>${words(x.text)}</div>`).join('')}</div></div>`;
    return `<div class="body"><div class="ones" data-ones>${s.items.map((x, n) => `<div class="h" data-until="${r2(when[n])} ${n + 1 < s.items.length ? r2(when[n + 1]) : 999}"><span${comes(enter || kinds[(n + i) % kinds.length], when[n], 0.45)}>${words(x.text)}</span></div>`).join('')}</div></div>`;
  }
  if (s.kind === 'points') return `<div class="body ${top ? 'two stack2' : ''} points">${top}<div class="list" data-focus="${r2(Math.min(sec - 0.8, at.at(-1) + 1.4))}">${s.items.map((it, n) => `<div class="li" data-t="${at[n]}">${disc(it, n, at[n])}<div style="min-width:0"><div class="h"${comes('up', at[n] + 0.08, 0.7)}>${words(it.text)}</div>${it.more ? `<div class="p"${comes('up', at[n] + 0.2, 0.7)}>${words(it.more)}</div>` : ''}</div></div>`).join('')}</div></div>`;
  if (s.kind === 'steps') return `<div class="body">${top.replace('class="txt"', `class="txt${wide ? ' mid' : ''}"`)}<div class="steps" style="--n:${s.items.length};margin-top:calc(var(--z)*2)"><div class="thread"><i data-thread="${up || !wide ? 'y' : 'x'} ${at[0] + 0.2} ${r2(Math.max(0.5, at.at(-1) - at[0]))}"></i></div>${s.items.map((it, n) => `<div class="step">${disc(it, n, at[n])}<div style="min-width:0"><div class="h"${comes('up', at[n] + 0.1, 0.7)}>${words(it.text)}</div>${it.more ? `<div class="p" style="margin-top:.35em"${comes('up', at[n] + 0.2, 0.7)}>${words(it.more)}</div>` : ''}</div></div>`).join('')}</div></div>`;
  if (s.kind === 'row') return `<div class="body mid">${top.replace('class="txt"', 'class="txt mid"')}<div class="row" style="--n:${s.items.length};--d:calc(var(--z)*${wide ? Math.min(26, 96 / s.items.length) : 24})">${s.items.map((it, n) => { const a = it.art ? see(it.art, {}) : null; return `<div class="cell"><div class="disc${a?.sign ? '' : ' big'}"${comes('pop', at[n], 0.9)}>${a ? (a.sign ? a.html.replace('<svg ', `<svg${comes('draw', at[n] + 0.15, 0.8)} `) : a.html) : `<span class="h">${n + 1}</span>`}</div><div><div class="h"${comes('up', at[n] + 0.15, 0.7)}>${words(it.text)}</div>${it.more ? `<div class="p" style="margin-top:.3em"${comes('up', at[n] + 0.25, 0.7)}>${words(it.more)}</div>` : ''}</div></div>`; }).join('')}</div></div>`;
  if (s.kind === 'number') {
    const long = Math.min(2.2, sec * 0.45), n = s.value || { v: 0, pre: '', post: '', digits: 0 }, a = pic(d.art, '', 0.3), big = `<div class="h num big"${comes('up', 0.05, 0.5)}>${counts(n, s.from, 0.15, long)}</div>`;
    const ring = s.of ? `<div class="dial"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="none" stroke="var(--mid)" stroke-width="8"/><circle cx="50" cy="50" r="44" fill="none" stroke="var(--hi)" stroke-width="8" stroke-linecap="round" pathLength="1" data-arc="0 ${r2(Math.min(1, n.v / s.of))} 0.15 ${r2(long)}"/></svg>${big}</div>` : '';
    const text = `${kick()}${ring ? '' : big}${d.head ? `<div class="h label"${comes('rise', 0.35, 0.8)}>${words(d.head)}</div>` : ''}${d.label ? `<div class="h label"${comes('rise', 0.45, 0.8)}>${words(d.label)}</div>` : ''}${d.note ? `<div class="p"${comes('up', 0.9, 0.8)}>${words(d.note)}</div>` : ''}`;
    return ring || a ? `<div class="body number two ${ring ? '' : 'stack2'} ${up ? 'mid' : ''}">${ring || (up ? a : '')}<div class="txt">${text}</div>${ring || up ? '' : a.replace('class="art', 'style="width:calc(var(--u)*46);height:calc(var(--u)*46)" class="art')}</div>` : `<div class="body number mid">${text}</div>`;
  }
  if (s.kind === 'chart') return chart(s, film, top, at, { wide, up });
  if (s.kind === 'race') {
    const n = Math.min(Number(d.top) || (up ? 10 : wide ? 8 : 8), s.rows.length, 12);
    return `<div class="body">${top}<div class="race" data-race="${esc(JSON.stringify({ years: s.years, n, unit: d.unit || '', rows: s.rows.map((r, k) => ({ name: r.name, v: r.v, c: COLOURS(s.tone)[k % 10] })), from: 0.6, to: r2(sec - 1.8) }))}">${s.rows.map((r) => `<div class="rr"><span class="nm">${esc(r.name)}</span><span class="bar"></span><span class="num"></span></div>`).join('')}<div class="when num"></div></div></div>${d.source ? `<div class="src">${esc(d.source)}</div>` : ''}`;
  }
  if (s.kind === 'compare') {
    const T = [tone('quiet', film.set.c), tone(contrast(film.set.c.ink, film.set.c.quiet) > 3 ? 'ink' : 'accent', film.set.c)], sides = [d.left, d.right].map((x) => { const m = /^\[([^\]]+)\]\s*(.*)$/s.exec(x || ''); return { art: m?.[1] || '', head: (m ? m[2] : x || '').split('\n')[0] }; });
    const lines = [0, 1].map((k) => s.items.map((it) => (k ? it.more : it.text)).filter(Boolean));
    return `<div class="versus">${sides.map((x, k) => `<div class="half ${T[k].mark}" style="${vars(T[k])}"${comes(up ? (k ? 'fromdown' : 'fromup') : k ? 'fromright' : 'fromleft', 0, 0.9)}>${x.art ? pic(x.art, '', 0.5) : ''}<div class="h"${comes('rise', 0.45, 0.8)}>${words(x.head)}</div>${lines[k].map((l, n) => `<div class="p"${comes('up', at[n] + k * 0.18 + 0.2, 0.7)}><i class="dot"></i><span>${words(l)}</span></div>`).join('')}</div>`).join('')}</div>${d.head ? `<div class="disc vs"${comes('pop', 0.7, 0.9)}><span class="h">${words(d.head)}</span></div>` : ''}`;
  }
  if (s.kind === 'quote') {
    const a = pic(d.art, '', 0.2);
    return `<div class="body quote ${a ? 'two stack2' : ''}">${a.replace('class="art', 'style="width:calc(var(--u)*40);height:calc(var(--u)*40)" class="art')}<div class="txt"><svg class="open" viewBox="0 0 100 100"${comes('pop', 0, 0.7)}>${SHAPES.quote}</svg><div class="h" data-read="${r2(Math.min(sec * 0.55, 3.6))}"${comes('words', 0.25, 0.7)}>${words(d.head)}</div>${d.by ? `<div class="by"${comes('up', Math.min(sec - 1.6, sec * 0.55 + 0.4), 0.7)}>${words(d.by)}${d.role ? `<span>${words(d.role)}</span>` : ''}</div>` : ''}</div></div>`;
  }
  if (s.kind === 'picture') {
    const a = pick(d.art || '', { w: film.size[0], h: film.size[1] });
    if (a.photo) return `<div class="wall"><div class="art photo" data-pan="${/^(?:in|out|left|right|up|down)$/i.test(d.move || '') ? d.move.toLowerCase() : ['in', 'left', 'out', 'right'][i % 4]}">${a.html}</div></div>${d.head || d.sub ? `<div class="shade"${comes('fade', 0, 0.8)}></div><div class="over">${kick()}${head('rise', 0.25).replace('class="h', 'style="--s:12" class="h')}${sub(0.7)}</div>` : ''}`;
    return `<div class="body mid">${pic(d.art, '', 0.1, ' free')}${d.head || d.sub ? `<div class="txt mid">${kick()}${head('rise', 0.5).replace('class="h', 'style="--s:9" class="h')}${sub(0.9)}</div>` : ''}</div>`;
  }
  if (s.kind === 'logo') {
    const mark = s.svg || (d.art ? pick(d.art, {}).html : ''), kind = enter || 'spin', land = mark ? 0.62 : 0.05, lines = d.name ? `<div class="h"${comes(mark ? 'rise' : enter || 'letters', mark ? land + 0.25 : 0.1, 0.8)}>${words(d.name)}</div>` : '';
    const strokes = kind === 'draw' ? comes('draw', 0.05, 1.1) : comes(kind === 'spin' ? 'land' : kind, 0.05, 1.1);
    return `<div class="body"><div class="mark1">${mark ? `<div class="art"><svg class="burst" viewBox="0 0 100 100" data-burst="${land}">${Array.from({ length: 14 }, (_, n) => { const a = (n / 14) * 2 * Math.PI; return `<line x1="${r2(50 + 33 * Math.cos(a))}" y1="${r2(50 + 33 * Math.sin(a))}" x2="${r2(50 + 46 * Math.cos(a))}" y2="${r2(50 + 46 * Math.sin(a))}" stroke="currentColor" stroke-width="${n % 2 ? 1.6 : 2.6}" stroke-linecap="round"/>`; }).join('')}</svg><div class="art"${strokes}>${mark}</div></div>` : ''}<div class="txt mid" style="gap:calc(var(--z)*2)">${lines}${d.line ? `<div class="p"${comes('up', land + 0.75, 0.8)}>${words(d.line)}</div>` : ''}</div></div></div>`;
  }
  if (s.kind === 'timeline') {
    const wait = moments(s.items, sec, { first: 0.5, most: 3, rest: 0.6 });
    return `<div class="body">${top}<div class="time"><div class="rail" data-rail="${up ? 'none' : wait.join(' ')}"><div class="thread"><i data-thread="${up ? 'y' : 'x'} ${wait[0]} ${r2(Math.max(0.5, wait.at(-1) - wait[0]))}"></i></div>${s.items.map((it, n) => `<div class="when1"><i class="dot"${comes('pop', wait[n], 0.6)}></i><div class="h"${comes('rise', wait[n] + 0.08, 0.7)}>${words(it.text)}</div><div class="p"${comes('up', wait[n] + 0.22, 0.7)}>${words(it.more)}</div></div>`).join('')}</div></div></div>`;
  }
  // stage: a drawing of its own, whose parts move
  const draw = `<div class="draw" data-moves="${esc(JSON.stringify(s.moves))}" data-loops="${esc(JSON.stringify(s.loops))}">${(s.svg || '').replace('<svg', d.side || !(d.head || d.sub) ? '<svg preserveAspectRatio="xMidYMid slice"' : '<svg')}</div>`;
  if (!d.side) return `<div class="body stage full" style="${d.head || d.sub ? 'inset:0' : ''}">${draw}${d.head || d.sub || d.kicker ? `<div class="top">${kick()}${head('rise', 0.1)}${sub(0.5)}</div>` : ''}</div>`;
  return `<div class="body two stage">${top}<div class="draw" style="flex:1.4 1 0;height:100%">${draw}</div></div>`;
}

function chart(s, film, top, at, { wide, up }) {
  const d = s.data, rows = s.rows, most = Math.max(...rows.map((r) => Math.abs(r.v)), 1e-9), marked = rows.some((r) => r.mark), of = (r) => (!marked || r.mark ? 'var(--block)' : 'var(--mid)'), grow = Math.min(1.3, s.sec * 0.22), first = at[0];
  const step = Math.min(0.28, (s.sec - 2.6) / rows.length), when = (n) => r2(first - 0.2 + n * step), foot = d.note || d.source ? `<div class="src">${words([d.note, d.source].filter(Boolean).join(' · '))}</div>` : '';
  if (d.kind === 'columns') return `<div class="body">${top}<div class="cols" style="--n:${rows.length}">${rows.map((r, n) => `<div class="colm">${counts(r, 0, when(n), grow)}<div class="bar" style="--c:${of(r)}" data-grow="height ${r2((Math.abs(r.v) / most) * 74)}% ${when(n)} ${r2(grow)}"></div><div class="p"${comes('fade', when(n), 0.5)}>${esc(r.name)}</div></div>`).join('')}</div></div>${foot}`;
  if (d.kind === 'line') {
    const W = wide ? 170 : 100, H = wide ? 66 : up ? 112 : 66, L = 4, R = 12, T = 13, B = 11, low = Math.min(0, ...rows.map((r) => r.v)), near = Math.min(...rows.map((r) => r.v)), floor = low < 0 ? low : near > most * 0.75 ? near - (most - near) * 0.6 : 0; // filled down to the ground only where the ground is zero
    const x = (n) => r2(L + (n / Math.max(1, rows.length - 1)) * (W - L - R)), y = (v) => r2(T + (1 - (v - floor) / Math.max(1e-9, most - floor)) * (H - T - B)), pts = rows.map((r, n) => [x(n), y(r.v)]);
    const path = pts.map(([a, b], n) => { if (!n) return `M${a} ${b}`; const [p, q] = pts[n - 1], m = r2((a - p) * 0.42); return `C${r2(p + m)} ${q} ${r2(a - m)} ${b} ${a} ${b}`; }).join(''), long = Math.min(3.4, s.sec * 0.5), every = Math.ceil(rows.length / (wide ? 9 : 5)), last = rows.at(-1), tip = rows.findIndex((r) => r.mark), end = r2(first + long);
    const lines = [0, 0.5, 1].map((k) => `<line x1="${L}" x2="${W - R}" y1="${r2(T + k * (H - T - B))}" y2="${r2(T + k * (H - T - B))}" stroke="var(--mid)" stroke-width=".28"/>`).join('');
    const spot = (r, n) => `<g${comes('pop', n === rows.length - 1 ? end : r2(first + (long * n) / Math.max(1, rows.length - 1)), 0.6)}><circle cx="${x(n)}" cy="${y(r.v)}" r="1.7" fill="var(--hi)" stroke="var(--bg)" stroke-width=".7"/><text class="num" x="${x(n)}" y="${r2(y(r.v) - 4)}" text-anchor="${n > rows.length * 0.8 ? 'middle' : 'middle'}" font-size="5.6">${esc(show(r, r.v))}</text></g>`;
    return `<div class="body">${top}<svg class="plot" viewBox="0 0 ${W} ${H}">${lines}${floor ? '' : `<path d="${path}L${x(rows.length - 1)} ${H - B}L${L} ${H - B}Z" fill="var(--hi)" opacity=".14" data-sweep="${first} ${r2(long)} ${L} ${W - R}"/>`}<path d="${path}" fill="none" stroke="var(--hi)" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" pathLength="1" data-arc="0 1 ${first} ${r2(long)} line"/>${rows.map((r, n) => (n % every && n !== rows.length - 1 ? '' : n !== rows.length - 1 && rows.length - 1 - n < every * 0.6 ? '' : `<text x="${x(n)}" y="${H - 3.4}" text-anchor="middle" font-size="3.9">${esc(r.name)}</text>`)).join('')}${spot(rows[0], 0)}${tip > 0 && tip < rows.length - 1 ? spot(rows[tip], tip) : ''}${spot(last, rows.length - 1)}</svg></div>${foot}`;
  }
  if (d.kind === 'donut') {
    const sum = rows.reduce((n, r) => n + r.v, 0), C = COLOURS(s.tone); let from = 0;
    return `<div class="body ${wide && top ? 'two' : ''}">${top}<div class="donut" style="flex:1.5 1 0"><div class="ring"><svg viewBox="0 0 100 100">${rows.map((r, n) => { const part = r.v / sum, a = from; from += part; return `<circle cx="50" cy="50" r="38" fill="none" stroke="${C[n % 10]}" stroke-width="20" pathLength="1" data-arc="${a.toFixed(4)} ${Math.max(0.001, part - 0.006).toFixed(4)} ${r2(first - 0.3)} ${r2(Math.min(2, s.sec * 0.35))} ring"/>`; }).join('')}</svg></div><div class="key">${rows.map((r, n) => `<i style="--c:${C[n % 10]}"${comes('pop', when(n) + 0.2, 0.5)}></i><div class="p"${comes('up', when(n) + 0.25, 0.6)}>${esc(r.name)}</div>${counts(r, 0, when(n) + 0.2, grow)}`).join('')}</div></div></div>${foot}`;
  }
  return `<div class="body ${wide && top && rows.length < 7 ? 'two' : ''}">${top}<div class="bars" style="flex:1.7 1 0;--nw:calc(var(--z)*${r2(Math.max(...rows.map((r) => show(r, r.v).length)) * 4.6 * 0.64 + 2.4)})">${rows.map((r, n) => `<div class="p"${comes('left', when(n), 0.6)}>${esc(r.name)}</div><div class="track"><div class="bar" style="--c:${of(r)}" data-grow="width ${r2((r.v / most) * 100)}% ${when(n)} ${r2(grow)}"></div>${counts(r, 0, when(n), grow)}</div>`).join('')}</div></div>${foot}`;
}

const vars = (t) => Object.entries(t).filter(([k]) => k !== 'mark').map(([k, v]) => `--${k}:${v}`).join(';') ;
const CUTS = { shapes: ['circle', 'push', 'panels', 'up', 'wipe'], glow: ['zoom', 'fade', 'up', 'circle'], grid: ['slices', 'push', 'wipe', 'panels'], paper: ['up', 'fade', 'push', 'circle'], rays: ['panels', 'circle', 'slices', 'push'], plain: ['fade', 'wipe', 'up', 'push'] };
const LONG = { cut: 0, fade: 0.6, push: 0.75, up: 0.75, wipe: 0.8, circle: 0.85, panels: 1, zoom: 0.7, slices: 0.95 };

/**
 * @param film from ./source.js  @param o { inputs, known }: which pictures there are
 * @returns { film: with colours and times, html: the inside of the page, css, wrong }
 */
function build(film, o = {}) {
  const set = dressed(film), [W, H] = film.size, u = Math.min(W, H) / 100, wrong = [], up = H > W * 1.1, sq = !up && W < H * 1.2;
  film.set = set;
  grounds(film.scenes, set);
  let t = 0, c = 0;
  const one = film.scenes.length === 1, cuts = CUTS[set.look];
  film.scenes.forEach((s, i) => {
    s.tone = tone(s.on, set.c);
    s.at = r2(t); t += s.sec;
    s.cut = i || (film.loop && !one) ? s.cut || (s.sec < 1.6 ? 'cut' : cuts[c++ % cuts.length]) : 'cut';
    // Never longer than half of the shorter of the two scenes that it joins.
    const before = film.scenes[(i || film.scenes.length) - 1];
    s.cutLong = i || film.loop ? r2(Math.min(LONG[s.cut], s.sec * 0.45, before.sec * 0.45)) : 0;
  });
  film.seconds = r2(t);
  const safe = up ? [14, 8, 19, 8] : sq ? [9, 8, 9, 8] : [9, 11, 9, 11]; // in u; standing, the lowest part belongs to the buttons of the app
  if (up) safe[0] = (H / u) * 0.1, safe[2] = (H / u) * 0.16;
  const html = film.scenes.map((s, i) => {
    const pick = (said, how = {}) => { const a = art(said, { ...o, ...how }); if (a.wrong) wrong.push(`scene ${i + 1} (${s.kind}): ${a.wrong}`); return a; };
    const deco = s.kind === 'stage' && !s.data.side || s.kind === 'compare';
    const body = inside(s, i, film, pick), wall = /class="(?:wall|versus)/.test(body), fx = s.data.fx && !/none/i.test(s.data.fx) ? `<canvas class="fx" data-fx="${s.data.fx.toLowerCase()}"></canvas>` : ''; // behind the words, but before a picture
    return `<section class="sc ${s.tone.mark}${s.data.say ? ' said' : ''}" data-i="${i}" style="${vars(s.tone)}" hidden><div class="back">${deco ? '' : behind(set.look, i)}</div>${fx && !wall ? fx : ''}<div class="cam">${body}</div>${fx && wall ? fx : ''}${s.data.say ? `<div class="say"${comes('fade', 0.2, 0.4)}>${words(s.data.say)}</div>` : ''}</section>`;
  }).join('\n');
  const family = (f) => `"${f}",${FONTS[f].as}`;
  const root = `--w:${W}px;--h:${H}px;--u:${u}px;--safe:${safe.map((x) => `${r2(x * u)}px`).join(' ')};--safe-l:${r2(safe[3] * u)}px;--safe-b:${r2(safe[2] * u)}px;--display:${family(set.display)};--text:${family(set.text)};--weight:${set.weight};--space:${set.space}em;--high:${set.high};--tightline:${r2(set.high * (set.caps ? 0.98 : 0.98))};--large:${set.large};--caps:${set.caps ? 'uppercase' : 'none'};${Object.entries(set.c).map(([k, v]) => `--${k}:${v}`).join(';')}`;
  return { film, wrong, css: `${faces(`${set.display} ${set.text}`)}\n${CSS}`, html: `<div id="film" class="${up ? 'up' : sq ? 'sq' : 'wide'}" style="${esc(root)}">${html}</div>` };
}
/** What the player has to know besides what stands in the page. */
const times = (film) => ({ w: film.size[0], h: film.size[1], fps: film.fps, seconds: film.seconds, loop: film.loop, scenes: film.scenes.map((s) => ({ at: s.at, sec: s.sec, kind: s.kind, cut: s.cut, cutLong: s.cutLong, a: s.tone.block, b: s.tone.other })) });

module.exports = { build, times, plain };
