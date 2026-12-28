'use strict';
// Reads the small language in which visuals are described:
//
//   diagram flow Coffee order
//   | Order -> In stock?
//   | In stock? -> Make coffee: yes
//
// It is forgiving on purpose. A model that writes Mermaid, bullets or colons
// where a bar was expected still gets its diagram; what makes no sense is left
// out and reported in one line.
const { iconFor } = require('./icons');
const { COLOURS } = require('../ink');
const { nearest } = require('./theme');
const { readNumber } = require('./text');

const KINDS = {
  flow: 'flowchart flow-chart decision workflow state statechart userflow', net: 'network architecture arch system systems infrastructure topology dataflow deployment component map',
  mind: 'mindmap mind-map brainstorm concept conceptmap spider', tree: 'org orgchart org-chart hierarchy family organisation organization breakdown wbs taxonomy sitemap', sequence: 'seq interaction messages',
  timeline: 'time history milestones roadmap chronology', cycle: 'loop circle circular lifecycle', pyramid: 'triangle levels', funnel: 'conversion', venn: 'overlap euler',
  matrix: '2x2 quadrant quadrants matrix2x2 priority', swot: '', table: 'compare comparison versus vs grid', cards: 'card pricing', steps: 'process stages step phases procedure chevron pipeline journey', gantt: 'schedule plan project',
  bar: 'bars chart graph column columns hbar horizontal barchart histogram ranking', stacked: 'stack stackedbar stacked-bar', line: 'lines linechart trend', area: '', pie: 'share', donut: 'doughnut ring', scatter: 'points xy bubble', progress: 'meter goals bullet', kpi: 'kpis metrics numbers tiles stats figures scorecard dashboard',
  sankey: 'alluvial moneyflow', heat: 'heatmap heat-map calendar', sparks: 'spark sparkline sparklines sparktable', decide: 'decision-tree decisiontree outcomes', layers: 'layer layered onion',
  waterfall: '', before: 'beforeafter before-after', calc: 'calculator whatif what-if simulator', formula: 'equation', code: 'snippet', shot: 'screenshot',
  zoom: 'closeup inside', worked: 'solution solve', plot: 'function curve', cause: 'causes why', scale: 'ruler magnitude', spectrum: 'continuum', myth: 'misconception mistake', like: '', effect: '', recap: 'summary takeaways',
  holo: 'hologram', photo: 'photograph',
  info: 'infographic poster facts page onepager one-pager', parts: 'label labels labelled labeled callout callouts anatomy annotate annotated',
};
const KIND = new Map(Object.entries(KINDS).flatMap(([k, also]) => [k, ...also.split(' ').filter(Boolean)].map((w) => [w, k])));

// Words that also begin a plain title, "Scale of the problem": these name a kind only as they are written there, small.
const QUIET = new Set(['zoom', 'worked', 'plot', 'cause', 'scale', 'spectrum', 'myth', 'like', 'effect', 'recap', 'holo', 'photo']);

const strip = (s) => s.trim().replace(/^["“'](.*)["”']$/, '$1').trim();
const RAISED = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', n: 'ⁿ' };
/** "x^2" in a title or a name is x². */
const powers = (s) => s.replace(/(?<=[\p{L}\d)])\^([\dn])(?![\p{L}\d^])/gu, (_, n) => RAISED[n]);
/** What makes two names the same: "Pay now." and "pay now" are. */
const keyOf = (s) => s.toLowerCase().replace(/[“”"'`]/g, '').replace(/[.,;:!]+$/, '').replace(/\s+/g, ' ').trim();

/** "Pay online (Visa) @card +green" to { label, sub, icon, color } */
function item(text) {
  const out = { label: '', sub: '', icon: null, color: undefined };
  let s = ` ${text} `;
  s = s.replace(/\s\+(#[0-9a-f]{6}|[a-z]+)(?=\s)/gi, (all, c) => {
    const hex = COLOURS[c.toLowerCase()] || (c.startsWith('#') ? c : null);
    if (!hex) return all;
    out.color = nearest(hex) || 'grey';
    return ' ';
  });
  let odd = '';
  s = s.replace(/\s@([a-z][\w-]*)(?=\s)/gi, (all, name) => {
    const found = iconFor(name);
    if (found) out.icon = found;
    else odd = all;
    return found ? ' ' : ' \u0000 ';
  });
  // An icon that Bob does not have is left out, but "@anna" on its own is a name.
  s = s.replace(/\u0000/g, s.replace(/\u0000/g, '').trim() ? '' : odd);
  s = strip(s.replace(/\s+/g, (w) => (w.includes('\n') ? '\n' : ' ')));
  const m = /^([^]*?\S)\s+\(([^()]+)\)$/.exec(s);
  if (m) [, s, out.sub] = m;
  out.label = powers(strip(s.replace(/\*\*/g, '')).replace(/([?!])\s*:$/, '$1'));
  return out;
}

const HEADS = [
  [/\s*(?:<-{1,2}>|<=>|↔|⇄)\s*/y, () => ({ both: true })],
  [/\s*(?:-{1,3}|={2}|-\.-?)>\s*\|\s*([^|]{1,60}?)\s*\|\s*/y, (m) => ({ label: m[1] })],
  [/\s+(?:-{1,2}|={2}|-\.)\s*([^<>|=\n-][^<>|\n]{0,40}?)\s*(?:-{1,2}|={2}|\.-)>\s*/y, (m) => ({ label: m[1] })],
  [/\s*(?:-\.+-?>|\.{2,}>)\s*/y, () => ({ dash: true })],
  [/\s*(-{2,3}|={1,2}|-|—|–)>\s*/y, (m) => ({ long: m[1].length > 1 && m[1][0] === '-' })],
  [/\s*(?:→|⇒|➜|➔|⟶|►|▶)\s*/y, () => ({})],
  [/\s*(?:<-{1,2}|←)(?=[\s\w])\s*/y, () => ({ reverse: true })],
  [/\s+(?:-{2,3}|—)\s+/y, () => ({ plain: true })],
];

/** Takes "A -> B -> C" apart. @returns { parts, arrows } */
function arrows(line) {
  const parts = [], found = [];
  let from = 0;
  for (let i = 0; i < line.length; ) {
    let hit = null;
    for (const [re, make] of HEADS) {
      re.lastIndex = i;
      const m = re.exec(line);
      if (m && m[0].length) {
        hit = { m, arrow: make(m) };
        break;
      }
    }
    if (!hit) {
      i++;
      continue;
    }
    parts.push(line.slice(from, i));
    found.push({ ...hit.arrow, ...(hit.arrow.label ? { label: strip(hit.arrow.label) } : {}) });
    i = from = i + hit.m[0].length;
  }
  parts.push(line.slice(from));
  return { parts: parts.map((p) => p.trim()), arrows: found };
}

/** The comma in "1.299,50 €" and in "12,5 %" is a decimal point. */
const DECIMAL = (before, after) => (/(?<!\d)\d{1,3}(?:\.\d{3})+$/.test(before) && /^\d{1,2}(?!\d)/.test(after)) || (/(?<![\d.,])\d{1,3}$/.test(before) && /^\d{1,2}\s?(?:[%€£$°]|eur\b|kr\b)/i.test(after));

/** Splits at commas that are not inside brackets or numbers. */
function list(text, by = /[,;]/) {
  const out = [''];
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if ('([{'.includes(c)) depth++;
    if (')]}'.includes(c)) depth = Math.max(0, depth - 1);
    if (!depth && by.test(c) && !(c === ',' && /\d/.test(text[i - 1] || '') && (/^\d{3}(?!\d)/.test(text.slice(i + 1)) || DECIMAL(out.at(-1), text.slice(i + 1))))) out.push('');
    else out[out.length - 1] += c;
  }
  return out.map((s) => s.trim()).filter(Boolean);
}

/** "Name: the rest" at the first colon that is followed by a space, or [name, null]. Times such as 9:30 stay whole. */
function pair(line) {
  const m = /^((?:[^:]|:(?=\S))+?)\s*:(?:\s+([^]*))?$/.exec(line) || /^([^:\d][^:]*?)\s*:([^]+)$/.exec(line);
  if (m) return [m[1].trim(), (m[2] || '').trim()];
  const dash = /^(.{1,60}?)\s+[–—]\s+([^]+)$/.exec(line) || /^([^=]{1,60}?)\s*=\s*([^]+)$/.exec(line);
  return dash ? [dash[1].trim(), dash[2].trim()] : [line.trim(), null];
}

/** The body: each line with its depth, by indentation, dashes or number of #, and what is said about the whole. */
function body(lines, { meta = [], keep = false } = {}) {
  const about = {}, rows = [];
  for (const raw of lines) {
    const full = raw.replace(/\t/g, '    ').replace(/^\s*```.*$/, '').trimEnd();
    if (!full.trim()) continue;
    let text = full.trimStart();
    const indent = full.length - text.length;
    if (!keep) text = text.replace(/^\|\s*(?=\S)/, ''); // "| Do first: ..." is a line, the stroke only says so
    const bullet = /^(-{1,6}|\*{1,3}(?!\*?\w)|•|–|#{1,4}(?=\s))\s*(?=\S)/.exec(keep ? '' : text);
    const dashes = bullet && !/^-{1,3}[^-]*>/.test(text) ? bullet[1].length : 0;
    if (dashes) text = text.slice(bullet[0].length);
    const m = /^([a-z][a-z -]{0,14}?)\s*[:=]\s*([^]*)$/i.exec(text);
    const word = m && m[1].toLowerCase().replace(/[ -]?axis$/, '');
    if (m && ['source', 'sources', 'subtitle', ...meta].includes(word) && !dashes) {
      about[word === 'sources' ? 'source' : word] = strip(m[2]);
      continue;
    }
    rows.push({ text, indent, dashes, raw });
  }
  return { about, rows };
}

// One number as people write it: 12, 1,200, $5, 40%, 3.5k, ~60, 38 million.
const ONE = String.raw`(?:[~≈]\s?)?[-+−]?[$€£¥]?[-+−]?\d[\d.,]*(?:\s?(?:%|(?:[kmbt]n?|thousand|million|billion|trillion)\b))?`;
const TAIL = new RegExp(String.raw`^(?:(\S.*?)[\s,;]+)??(${ONE}(?:[\s,;]+${ONE})*)(\s*[^\d\s~+−-][^\d]{0,13})?$`, 'i');
const EACH = new RegExp(ONE, 'gi');

/**
 * Names that a list of values starts with, and the values. "Q1: 12, 14" or "Q1 | 12 | 14" or "Q1 12 14".
 * Without a colon a number may belong to the name, as in "iPhone 15 40": such a row is `loose`, see fasten().
 */
function valueRow(text) {
  if (text.includes('|')) {
    const cells = text.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map((c) => c.trim());
    return { name: cells[0], cells: cells.slice(1) };
  }
  const [name, rest] = pair(text);
  // Nothing between two commas is a gap, and the numbers after it keep their places.
  if (rest !== null) return { name, cells: list(rest.replace(/,(?=\s*,)/g, ', –')) };
  const [plain, marks = ''] = /^([^]*?)((?:\s+[@+]#?[a-z][\w-]*)*)$/i.exec(text).slice(1); // an icon or a colour at the end
  const year = /^((?:1[5-9]|20|21)\d\d|\d{1,2}:\d\d)\s+(\S.*)$/.exec(plain);
  const m = TAIL.exec(year ? year[2] : plain);
  if (m && (!m[1] || !year)) {
    const cells = m[2].match(EACH).map((c) => c.replace(/[.,]$/, ''));
    if (m[3]) cells[cells.length - 1] += m[3];
    const own = year ? year[1] : (m[1] || '').replace(/\s*[-–=~]$/, '');
    return { name: own + (own ? marks : ''), cells, ...(!year && cells.length > 1 ? { loose: true } : {}) };
  }
  const cells = list(text);
  return cells.length > 1 && !readNumber(cells[0]) ? { name: cells[0], cells: cells.slice(1) } : { name: '', cells: cells.length > 1 ? cells : [text] };
}

/**
 * Decides for rows without a colon which numbers are values and which belong to the name.
 * Several are values only where that many series are named, or where every row has as many
 * and is still called something of its own.
 */
function fasten(rows, series = 0) {
  const loose = rows.filter((r) => r.loose), counts = new Set(rows.filter((r) => r.cells.length).map((r) => r.cells.length));
  const same = counts.size === 1 && new Set(rows.map((r) => keyOf(r.name))).size === rows.length && (rows.length > 1 || [...counts][0] > 2);
  const dated = same && rows.every((r) => /^(?:19|20)\d\d$/.test(r.cells[0])) ? 1 : 0; // "Q1 2024 12"
  const keep = Math.max(1, series || (same ? [...counts][0] - dated : 1));
  for (const r of loose) while (r.cells.length > keep) r.name = `${r.name} ${r.cells.shift()}`.trim();
  return rows;
}

/** Lines such as "Harvest: pick the ripe cherries @leaf", for steps, cycles, levels and the like. */
function entries(lines, { most = 12, meta } = {}, problems = []) {
  const { about, rows } = body(lines, { meta });
  let texts = rows.map((r) => r.text);
  if (texts.length === 1) {
    const cut = arrows(texts[0]);
    if (cut.arrows.length) texts = cut.parts;
    else if (list(texts[0]).length > 2 && pair(texts[0])[1] === null) texts = list(texts[0]);
  } else texts = texts.map((t) => t.replace(/\s*(?:->|→)\s*$/, ''));
  if (texts.length > most) problems.push(`only the first ${most} of ${texts.length} lines fit`);
  const out = texts.slice(0, most).map((t) => {
    // "1. Plan" loses its number, as the picture counts by itself.
    const [name, rest] = pair(t.replace(/^\(?\d{1,2}[.)]\s+/, '').replace(/^(?:step|stage|phase)\s+\d+\s*[:.\-–]\s+/i, ''));
    const a = item(name), b = rest ? item(rest) : null;
    const sub = [b?.label, b?.sub && `(${b.sub})`].filter(Boolean).join(' ');
    return { label: a.label, sub: sub || a.sub, icon: a.icon || b?.icon || null, color: a.color ?? b?.color, extra: sub ? a.sub : '' };
  });
  return { about, list: out.filter((e) => e.label) };
}

/**
 * The first line: "flow +blue Coffee order".
 * @returns { kind, title, color, icon, right, given } kind is null when it names none
 */
function header(text) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const out = { kind: null, title: '', color: undefined, right: undefined, given: '' };
  let i = 0;
  const known = (w) => { const kind = KIND.get((w || '').toLowerCase().replace(/[:,]$/, '')); return QUIET.has(kind) && w !== kind ? null : kind; };
  // "bar chart Sales", "mind map Ideas", "org chart Team"
  if (known(words[0]) || known(`${words[0]}${words[1] || ''}`)) {
    out.given = words[0].toLowerCase();
    out.kind = known(`${words[0]}${words[1] || ''}`) || known(words[0]);
    if (!known(words[0]) || /^(?:mind|org|flow|bar|line|pie|donut|area|stacked|scatter|gantt|venn|swot|sequence|network|tree|column|2x2|kpi|heat|decision|spark|waterfall)$/i.test(words[0])) {
      if (/^(?:chart|map|diagram|graph|plot|matrix|tree)$/i.test(words[1] || '') || !known(words[0])) i = 1;
    }
    i++;
  }
  const rest = [];
  for (; i < words.length; i++) {
    const w = words[i].toLowerCase();
    if (/^\+/.test(w)) {
      const colour = COLOURS[w.slice(1)] || (/^\+#[0-9a-f]{6}$/.test(w) && w.slice(1));
      if (colour) out.color = nearest(colour) || undefined;
      else if (/^\+(?:right|across|horizontal|sideways|lr)$/.test(w)) out.right = true;
      else if (/^\+(?:down|vertical|td|tb)$/.test(w)) out.right = false;
      else rest.push(words[i]);
    } else if (/^@[a-z][\w-]*$/.test(w) && iconFor(w.slice(1))) out.icon = iconFor(w.slice(1));
    else rest.push(words[i]);
  }
  out.title = powers(strip(rest.join(' ').replace(/^[:\-–]\s*/, '')));
  return out;
}

/** What a body without a kind looks like. */
function guessKind(lines) {
  const text = lines.map((l) => l.trim()).filter(Boolean);
  if (text.some((l) => /^=\s*\S[^:]*:/.test(l))) return 'calc';
  if (text.some((l) => arrows(l).arrows.length)) {
    const ends = text.map((l) => ({ name: pair(l)[1] === null ? '' : pair(l)[0], cut: arrows(pair(l)[1] ?? l), tail: pair(arrows(l).parts.at(-1))[1] }));
    // "Commute: 50 min -> 20 min" is a change, "Salary -> Rent: 1100" an amount that flows.
    if (ends.every((e) => e.name && !arrows(e.name).arrows.length && e.cut.parts.length === 2 && e.cut.parts.every((p) => readNumber(p)))) return 'before';
    if (text.length > 2 && ends.every((e) => e.tail && readNumber(e.tail) && !/[a-z]{4,}/i.test(e.tail))) return 'sankey';
    return 'flow';
  }
  const rows = text.map(valueRow).filter((r) => r.cells.length && r.cells.every((c) => readNumber(c)));
  if (text.length && rows.length >= text.length * 0.6) return 'bar';
  if (text.some((l) => l.includes('|'))) return 'table';
  return lines.some((l) => /^\s{2,}|^\s*-{2,}/.test(l)) || text.some((l) => /:\s.*,/.test(l)) ? 'mind' : 'steps';
}

module.exports = { KIND, header, body, item, arrows, list, pair, valueRow, fasten, guessKind, keyOf, strip, entries, powers };
