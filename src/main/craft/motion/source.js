'use strict';
// The text of a moving picture, as the model writes it, turned into plain data: a few lines on how it looks, then scene after scene.
// The model names what happens and never writes a frame, so it can not get a movement wrong, only choose a dull one.
//
//   size: 9:16
//   palette: midnight
//   == title 4s cut=circle
//   head: How *vaccines* train your body
//   == points 8s
//   - [shield] It learns | in about two weeks
const { FONTS, PALETTES, SHAPES } = require('../picture/kit');
const { read: readPage } = require('../picture/page');

const SIZES = { '16:9': [1920, 1080], '9:16': [1080, 1920], '1:1': [1080, 1080], '4:5': [1080, 1350] };
const SAME = { wide: '16:9', landscape: '16:9', youtube: '16:9', vertical: '9:16', portrait: '9:16', upright: '9:16', story: '9:16', reel: '9:16', tiktok: '9:16', shorts: '9:16', square: '1:1', post: '1:1' };
const LOOKS = ['shapes', 'glow', 'grid', 'paper', 'rays', 'plain'];
const INS = ['rise', 'drop', 'left', 'right', 'pop', 'zoom', 'wipe', 'type', 'letters', 'words', 'blur', 'spin', 'flip', 'swing', 'fade', 'draw'];
const CUTS = ['cut', 'fade', 'push', 'up', 'wipe', 'circle', 'panels', 'zoom', 'slices'];
const ONS = ['ground', 'quiet', 'ink', 'accent', 'second'];
const LOOPS = ['bounce', 'float', 'spin', 'swing', 'pulse', 'wiggle', 'orbit', 'blink', 'shadow'];
const HEAD = { size: 1, palette: 1, fonts: 1, look: 1, music: 1, fps: 1, loop: 1, as: 1, voice: 1, ground: 1, ink: 1, accent: 1, second: 1, quiet: 1, 'on-accent': 1 };

const ALL = ['head', 'kicker', 'say', 'fx', 'in', 'art']; // what every scene may have
/** What each scene may say, what it can not do without, and how long it is when nothing is said. */
const KINDS = {
  title: { has: ['sub'], needs: ['head'], sec: 4 },
  words: { has: ['fit'], items: [1, 24], sec: 5 },
  points: { has: ['sub'], items: [1, 7], sec: 7 },
  steps: { has: ['sub'], items: [2, 6], sec: 8 },
  number: { has: ['value', 'label', 'note', 'from', 'of'], needs: ['value'], sec: 5 },
  chart: { has: ['kind', 'unit', 'note', 'source'], items: [2, 14], sec: 7 },
  race: { has: ['years', 'unit', 'source', 'table', 'top'], sec: 16 },
  compare: { has: ['left', 'right'], items: [0, 12], needs: ['left', 'right'], sec: 7 },
  quote: { has: ['by', 'role'], needs: ['head'], sec: 6 },
  picture: { has: ['sub', 'move'], needs: ['art'], sec: 5 },
  logo: { has: ['name', 'line'], sec: 4 },
  row: { has: ['sub'], items: [2, 6], sec: 6 },
  timeline: { has: [], items: [2, 8], sec: 9 },
  stage: { has: ['sub', 'side'], sec: 6 },
  end: { has: ['sub', 'line'], needs: ['head'], sec: 4 },
};
const ALSO = { intro: 'title', cover: 'title', text: 'words', kinetic: 'words', list: 'points', bullets: 'points', process: 'steps', stat: 'number', counter: 'number', figure: 'number', bars: 'chart', photo: 'picture', image: 'picture', icons: 'row', outro: 'end', close: 'end', cta: 'end', draw: 'stage', drawing: 'stage', svg: 'stage', versus: 'compare', vs: 'compare' };
const NEAR = { title: 'head', heading: 'head', headline: 'head', text: 'head', subtitle: 'sub', author: 'by', tagline: 'line', image: 'art', picture: 'art', photo: 'art', shape: 'art', icon: 'art', mark: 'art', logo: 'art', narration: 'say', voice: 'say', caption: 'sub', effect: 'fx', years: 'years', labels: 'years' };

/** "12,400", "$8.1 billion" or "−3 %" as { pre, v, post, digits }, or null */
function number(said) {
  const s = String(said ?? '').trim().replace(/[−–](?=\d)/g, '-'), m = /^([^\d-]{0,6}?)\s*(-?)\s*([^\d\s-]{0,3}?)(\d[\d.,' ]*\d|\d)(\s?.{0,24})$/.exec(s);
  if (!m) return null;
  let raw = m[4].replace(/[' ]/g, '');
  // 1.234.567 and 1,234,567 are thousands, 3,5 is three and a half.
  if (/^\d{1,3}(?:([.,])\d{3})(?:\1\d{3})*$/.test(raw) && !/^0/.test(raw) && !(raw.split(/[.,]/).length === 2 && raw.includes('.'))) raw = raw.replace(/[.,]/g, '');
  else if (/^\d{1,3}(?:,\d{3})+\.\d+$/.test(raw)) raw = raw.replace(/,/g, '');
  else raw = raw.replace(',', '.');
  const v = Number(raw);
  if (!Number.isFinite(v)) return null;
  return { pre: (m[1] + m[3]).trim() + (/\s$/.test(m[1]) ? ' ' : ''), v: m[2] ? -v : v, post: m[5], digits: (raw.split('.')[1] || '').length, plain: /^\d{4}$/.test(m[4]) && !m[5].trim() };
}

const sec = (s) => { const m = /^(\d+(?:\.\d+)?)\s*(?:s|sec|seconds?)?$/i.exec(s); return m ? Number(m[1]) : null; };

/** One line under a heading: "[dog brown] What | more about it @3.5" */
function item(line) {
  let t = line.trim(), art = '', at = null;
  t = t.replace(/^\[([^\]]{1,80})\]\s*/, (_, a) => { art = a.trim(); return ''; }).replace(/\s@(\d+(?:\.\d+)?)s?$/, (_, n) => { at = Number(n); return ''; });
  const bits = t.split(/\s*\|\s*/);
  return { text: bits[0], more: bits.slice(1).join(' | '), art, at };
}

/** A value of a chart: "- Name | 12 %" or "- Name: 12 %" */
function row(it) {
  const m = it.more ? [0, it.text, it.more] : /^(.*?)[:=]\s*([^:=]*\d[^:=]*)$/.exec(it.text);
  if (!m) return null;
  const n = number(m[2]);
  return n && { name: m[1].replace(/\*/g, '').trim(), mark: /\*/.test(m[1]), ...n };
}

/** "0-0.6 y 0 520 turn 0 90 in": part of a drawing that goes from one place to another */
function move(line) {
  const m = /^([\w-]+)\s*:\s*(.+)$/.exec(line.trim());
  if (!m) return { wrong: 'write it as “move ID: 0-0.6 y 0 520, turn 0 90 in”' };
  const w = m[2].replace(/,/g, ' ').replace(/(\d)\s*(?:->|→|to|–)\s*(?=-?\d)/g, '$1 ').split(/\s+/).filter(Boolean), out = { id: m[1], from: 0, to: null, ease: 'both', set: [] }, time = /^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)s?$/.exec(w[0] || '');
  if (!time) return { wrong: `“${w[0] || ''}” is no time; begin with from-to in seconds, such as 0.4-1.2` };
  [out.from, out.to] = [Number(time[1]), Number(time[2])];
  if (out.to <= out.from) return { wrong: `it ends at ${out.to} s, before it begins` };
  for (let i = 1; i < w.length; i++) {
    const k = w[i].toLowerCase();
    if (/^(?:x|y|turn|size|show|draw|wide|high)$/.test(k)) {
      const a = Number(w[i + 1]), b = Number(w[i + 2]);
      if (!Number.isFinite(a) || !Number.isFinite(b)) return { wrong: `${k} needs two numbers, where it is at first and at last` };
      out.set.push([k, a, b]); i += 2;
    } else if (/^(?:in|out|both|line|spring|bounce)$/.test(k)) out.ease = k; else return { wrong: `“${w[i]}” is not known; there are x, y, turn, size, wide, high, show, draw, and at the end in, out, both, line, spring or bounce` };
  }
  return out.set.length ? out : { wrong: 'it says nothing that changes' };
}
/** "ball: bounce 300 0.9": something that goes on all the time */
function loop(line) {
  const m = /^([\w-]+)\s*:\s*([a-z]+)((?:\s+-?[\d.]+s?)*)$/i.exec(line.trim()), n = (m?.[3].match(/-?[\d.]+/g) || []).map(Number);
  if (!m || !LOOPS.includes(m[2].toLowerCase())) return { wrong: `write it as “loop ID: ${LOOPS.join('|')} HOW-FAR SECONDS”` };
  return { id: m[1], kind: m[2].toLowerCase(), far: n[0] ?? null, sec: n[1] ? Math.max(0.1, n[1]) : null, late: n[2] || 0 };
}

/** Every drawing is read as a design is: nothing in it can run or load anything. */
function drawing(text) {
  const { wrong, pages } = readPage(`<page>${text}</page>`);
  return { html: pages[0]?.html || '', wrong };
}

/** @returns { size: [w, h], shape, palette, fonts, look, music, fps, loop, scenes: [{ kind, sec, cut, on, items, … }], wrong: ['…'] } */
function read(source) {
  const wrong = [], film = { shape: '', palette: '', fonts: '', look: '', music: '', fps: 30, loop: false, as: '', voice: '', own: {}, scenes: [] }, say = (s) => { if (wrong.length < 12 && !wrong.includes(s)) wrong.push(s); };
  let scene = null, svg = null;
  const where = () => (scene ? `scene ${film.scenes.length} (${scene.kind})` : 'at the top');
  for (const line of String(source).replace(/\r\n?/g, '\n').split('\n')) {
    const t = line.trim();
    if (svg) { svg.push(line); if (/<\/svg\s*>/i.test(t)) { const d = drawing(svg.join('\n')); d.wrong.forEach((w) => say(`${where()}: ${w}`)); scene.svg = d.html; svg = null; } continue; }
    if (!t || /^(?:#|\/\/)/.test(t)) continue;
    const begins = /^==+\s*([a-z]+)\b\s*(.*?)\s*=*$/i.exec(t);
    if (begins) {
      const said = begins[1].toLowerCase(), kind = Object.hasOwn(KINDS, said) ? said : ALSO[said];
      scene = { kind: kind || 'title', sec: null, cut: '', on: '', items: [], moves: [], loops: [], data: {} };
      film.scenes.push(scene);
      if (!kind) say(`scene ${film.scenes.length}: there is no kind “${begins[1]}”, only ${Object.keys(KINDS).join(', ')}`);
      for (const w of begins[2].split(/[\s,]+/).filter(Boolean)) {
        const n = sec(w), [, k, v] = /^(cut|on|in)=([\w-]+)$/i.exec(w) || [], val = v?.toLowerCase();
        if (n) scene.sec = n;
        else if (k === 'cut') { if (CUTS.includes(val)) scene.cut = val; else say(`${where()}: there is no cut “${v}”, only ${CUTS.join(', ')}`); }
        else if (k === 'on') { if (ONS.includes(val)) scene.on = val; else say(`${where()}: on= is one of ${ONS.join(', ')}`); }
        else if (k === 'in') scene.data.in = val;
        else say(`${where()}: “${w}” in the line of the scene is not known; there are 5s, cut=, on= and in=`);
      }
      continue;
    }
    if (/^<svg\b/i.test(t)) {
      if (!scene) { say('an <svg> belongs into a scene'); svg = []; scene = { kind: 'stage', items: [], moves: [], loops: [], data: {} }; film.scenes.push(scene); }
      svg = [line];
      if (/<\/svg\s*>/i.test(t)) { const d = drawing(line); d.wrong.forEach((w) => say(`${where()}: ${w}`)); scene.svg = d.html; svg = null; }
      continue;
    }
    if (scene && /^[-•*]\s+\S/.test(t)) { scene.items.push(item(t.replace(/^[-•*]\s+/, ''))); continue; }
    if (scene && /^(move|loop)\s+/i.test(t)) { const which = /^move/i.test(t), m = (which ? move : loop)(t.replace(/^\w+\s+/, '')); if (m.wrong) say(`${where()}, “${t.slice(0, 50)}”: ${m.wrong}`); else (which ? scene.moves : scene.loops).push(m); continue; }
    const field = /^([a-z][a-z-]*)\s*:\s*(.*)$/i.exec(t);
    if (!field) { say(`${where()}: “${t.slice(0, 50)}” is no line that is known here; write “name: text”, or “- text” for one of several`); continue; }
    let k = field[1].toLowerCase(); const v = field[2].trim();
    if (!scene) {
      if (k === 'title') continue; // said twice does no harm
      if (!Object.hasOwn(HEAD, k)) { say(`at the top: “${k}” is not known, only ${Object.keys(HEAD).slice(0, 8).join(', ')}, or colours`); continue; }
      if (k === 'size') { const s = v.toLowerCase().replace(/\s+/g, ''), it = SIZES[s] ? s : SAME[s]; if (it) film.shape = it; else say(`size: one of ${Object.keys(SIZES).join(', ')}`); }
      else if (k === 'palette') { if (Object.hasOwn(PALETTES, v.toLowerCase())) film.palette = v.toLowerCase(); else say(`there is no palette “${v}”; there are ${Object.keys(PALETTES).join(', ')}`); }
      else if (k === 'fonts') { const f = v.split(/\s*\+\s*/).map((x) => Object.keys(FONTS).find((n) => n.toLowerCase() === x.toLowerCase())); if (f[0] && (f.length < 2 || f[1])) film.fonts = [f[0], f[1] || f[0]].join(' + '); else say(`fonts: two of ${Object.keys(FONTS).join(', ')}, with + between them`); }
      else if (k === 'look') { if (LOOKS.includes(v.toLowerCase())) film.look = v.toLowerCase(); else say(`look: one of ${LOOKS.join(', ')}`); }
      else if (k === 'fps') { const n = Number(v); if ([12, 15, 24, 25, 30, 50, 60].includes(n)) film.fps = n; else say('fps: 24, 25, 30, 50 or 60'); }
      else if (k === 'loop') film.loop = /^(?:yes|true|on)$/i.test(v);
      else if (k === 'as') { if (/^(?:mp4|gif|web)$/i.test(v)) film.as = v.toLowerCase(); else say('as: mp4, gif or web'); }
      else if (k === 'music' || k === 'voice') film[k] = v;
      else if (/^#[\da-f]{6}$/i.test(v)) film.own[k] = v.toLowerCase(); else say(`${k}: a colour such as #e4431b`);
      continue;
    }
    if (![...KINDS[scene.kind].has, ...ALL].includes(k) && NEAR[k]) k = NEAR[k];
    if (scene.kind === 'chart' && k === 'chart') k = 'kind';
    if (![...KINDS[scene.kind].has, ...ALL].includes(k)) { say(`${where()} has no “${k}”; it has ${[...KINDS[scene.kind].has, ...ALL].join(', ')}${KINDS[scene.kind].items ? ' and lines with “- ”' : ''}`); continue; }
    scene.data[k] = scene.data[k] && /^(?:left|right)$/.test(k) ? `${scene.data[k]}\n${v}` : v;
  }
  if (svg) say('an <svg> is never closed');
  if (!film.scenes.length) say('there is no scene in it. Each begins with a line such as “== title 4s”');
  if (film.scenes.length > 40) say('forty scenes at most');
  film.scenes.forEach((s, i) => checked(s, i, film, say));
  film.size = SIZES[film.shape || '16:9'];
  film.shape ||= '';
  const long = film.scenes.reduce((n, s) => n + s.sec, 0);
  if (long > 300) say(`it is ${Math.round(long)} seconds long; five minutes at most`);
  film.seconds = long;
  return { ...film, wrong };
}

function checked(s, i, film, say) {
  const k = KINDS[s.kind], at = `scene ${i + 1} (${s.kind})`, d = s.data;
  s.sec = Math.round((s.sec || k.sec) * 100) / 100;
  if (s.sec < 0.4 || s.sec > 90) say(`${at}: ${s.sec} seconds is not possible, from 0.4 to 90`);
  if (d.in && !INS.includes(d.in = d.in.toLowerCase())) say(`${at}: there is no entrance “${d.in}”, only ${INS.join(', ')}`);
  if (d.fx && !/^(?:confetti|snow|sparks|bubbles|none)$/i.test(d.fx)) say(`${at}: fx is confetti, snow, sparks or bubbles`);
  for (const n of k.needs || []) if (!d[n] && !(n === 'head' && s.kind === 'end' && d.line)) say(`${at} needs “${n}:”`);
  if (k.items && s.items.length < k.items[0]) say(`${at} needs at least ${k.items[0]} lines that begin with “- ”`);
  if (k.items && s.items.length > k.items[1]) say(`${at}: ${s.items.length} lines are too many to be read, ${k.items[1]} at most; make two scenes of it`);
  for (const it of s.items) if (it.at !== null && it.at >= s.sec - 0.3) say(`${at}: “${it.text.slice(0, 30)}” would come at ${it.at} s, but the scene ends at ${s.sec} s`);
  if (s.kind === 'number') { s.value = number(d.value); if (d.value && !s.value) say(`${at}: value: a number, with what stands before and after it, such as “$8.1 billion”`); s.from = d.from ? number(d.from)?.v ?? 0 : 0; s.of = d.of ? number(d.of)?.v || 0 : 0; }
  if (s.kind === 'chart') {
    d.kind = { bar: 'bars', bars: 'bars', column: 'columns', columns: 'columns', line: 'line', lines: 'line', donut: 'donut', doughnut: 'donut', pie: 'donut' }[(d.kind || 'bars').toLowerCase()] || say(`${at}: kind is bars, columns, line or donut`);
    s.rows = s.items.map(row);
    s.rows.forEach((r, n) => { if (!r) say(`${at}: “${s.items[n].text.slice(0, 40)}” has no number; write “- Name | 12 %”`); });
    s.rows = s.rows.filter(Boolean);
    if (d.kind !== 'line' && s.rows.some((r) => r.v < 0)) say(`${at}: only a line can show what is below zero`);
    if (s.rows.length && !s.rows.some((r) => r.v)) say(`${at}: every number in it is zero`);
  }
  if (s.kind === 'race' && !d.table) {
    s.years = (d.years || '').split(/[\s,|]+/).filter(Boolean);
    s.rows = s.items.map((it) => { const m = it.more || it.text.replace(/^[^:]*:/, ''), name = it.more ? it.text : it.text.split(':')[0]; return { name: name.replace(/\*/g, '').trim(), art: it.art, v: m.split(/[\s|]+/).filter(Boolean).map((x) => (/^[-–?]$/.test(x) ? 0 : number(x)?.v ?? NaN)) }; });
    if (s.years.length < 2) say(`${at} needs “years: 1990 2000 2010”, the moments that the numbers belong to`);
    for (const r of s.rows) if (r.v.length !== s.years.length || r.v.some((x) => !Number.isFinite(x))) say(`${at}: “${r.name}” has ${r.v.length} numbers for ${s.years.length} years; write “- Name | 12 15 19”, with - where there is none`);
    if (s.rows.length < 2) say(`${at} needs at least two lines “- Name | 12 15 19”`);
  }
  if (s.kind === 'stage') {
    if (!s.svg) say(`${at} needs a drawing: <svg viewBox="0 0 1600 900">…</svg>, with an id for each part that moves`);
    const ids = new Set([...String(s.svg).matchAll(/\bid="([\w-]+)"/g)].map((m) => m[1]));
    for (const m of [...s.moves, ...s.loops]) if (s.svg && !ids.has(m.id)) say(`${at}: nothing in the drawing has id="${m.id}"`);
    for (const m of s.moves) if (m.to > s.sec + 0.01) say(`${at}: “move ${m.id}” goes on to ${m.to} s, but the scene ends at ${s.sec} s`);
  } else if (s.moves.length || s.loops.length) say(`${at}: move and loop are for a stage`);
  if (s.kind === 'logo' && !d.name && !d.art && !s.svg) say(`${at} needs “name:”, or “art:” with the mark, or an <svg> of it`);
}

module.exports = { read, number, row, SIZES, SAME, LOOKS, INS, CUTS, ONS, LOOPS, KINDS };
