'use strict';
// The strict look at a deck: what a designer sees at once and a ruler can prove. The deck is laid out once more from its source,
// so that every box, size and colour is known. What only an eye and an ear can tell stands in the rubric.
const { build, filled } = require('../../craft/slides/deck');
const { plain } = require('../../craft/slides/source');
const { contrast, mix } = require('../../craft/slides/themes');

const TOPIC = /^(?:(?:the|our|a|an|die|der|das|unser[e]?|le|la|les|el|los|las)\s+)?(?:introduction|intro|overview|background|agenda|contents?|motivation|problem|solution|market|team|product|results?|findings|methods?|methodology|data|analysis|discussion|conclusions?|summary|outlook|costs?|numbers|figures|timeline|history|facts|advantages|disadvantages|pros and cons|next steps|goals?|status|einleitung|überblick|übersicht|hintergrund|inhalt|ergebnisse?|methoden?|methodik|fazit|zusammenfassung|ausblick|kosten|zahlen|geschichte|fakten|ziele?|vorteile|nachteile|vor- und nachteile|markt|lösung|introducción|resumen|resultados|conclusión|conclusiones|résultats|contexte|méthode)$/i;
const FREE = new Set(['cover', 'section', 'agenda', 'team', 'sources', 'close', 'quote', 'picture', 'poster', 'plan', 'formula', 'quiz', 'statement']); // here a short title is right
const QUIET = new Set(['foot', 'source', 'mark', 'axis', 'art', 'icon', 'small', 'credit']);
const THANKS = /^(?:thank(?:s| you)\b.{0,30}|(?:any )?questions\??|vielen dank.{0,30}|danke.{0,30}|fragen\??|merci.{0,30}|(?:muchas )?gracias.{0,30}|the end)[!.?]*$/i;

const count = (t) => plain(t).split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
const said = (e) => e.paras.map((p) => p.runs.map((r) => r.text).join('')).join(' ');
const list = (n) => (n.length > 5 ? `${n.slice(0, 5).join(', ')} and ${n.length - 5} more` : n.join(', '));

/** The place that the words of a text really take. */
function ink(e) {
  const h = Math.min(e.h, e.textH ?? e.h), y = e.valign === 'b' ? e.y + e.h - h : e.valign === 'm' ? e.y + (e.h - h) / 2 : e.y;
  return { x: e.x, y, w: e.w, h };
}
const meet = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 4 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 4;
const within = (a, x, y) => x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + a.h;

/** What a text stands on: the last full shape drawn under it, otherwise the slide. */
function under(s, e, at) {
  const p = ink(e), x = p.x + Math.min(p.w / 2, 30), y = p.y + p.h / 2;
  let back = s.c0.ground.hex;
  for (const k of s.all.slice(0, at)) if (k.t === 'shape' && k.fill && within(k, x, y)) back = mix(back, k.fill.hex, k.fill.alpha ?? 1);
  return back;
}

/** Every text of a slide, with the cells of its tables. */
function texts(s) {
  const out = [];
  s.all.forEach((e, at) => {
    if (e.t === 'text') out.push({ role: e.role, size: e.size * Math.min(1, ...e.paras.map((p) => p.k || 1)), hex: e.color, text: said(e), e, at });
    else if (e.t === 'table') out.push({ role: 'table', size: e.size * Math.min(1, ...e.rows.slice(e.head ? 1 : 0).flatMap((r) => r.cells.flatMap((c) => c.paras.map((p) => p.k || 1)))), text: e.rows.flatMap((r) => r.cells.map((c) => said(c))).join(' '), e, at });
  });
  return out.filter((t) => t.text.trim());
}

function measure({ request = '', source = '', made = null } = {}) {
  let deck;
  try { deck = made?.deck?.slides ? made.deck : build(source, { allowed: `${request}\n${source}` }); } catch { return []; } // what does not build is told by the tool
  const out = [], { slides, source: read } = deck, seen = { over: [], tiny: [], small: [], many: [], pale: [], out: [], meet: [], off: [], topic: [], long: [], source: [], label: [], points: [], empty: [], same: [], half: [] };
  const poster = read[0]?.layout === 'poster', least = poster ? slides[0].W / 100 * 0.95 : 14;
  slides.forEach((s, i) => {
    const n = i + 1, d = read[i], all = texts(s), body = all.filter((t) => !QUIET.has(t.role) && t.role !== 'place');
    if (s.all.some((e) => e.over && e.role !== 'mark')) seen.over.push(n);
    const least1 = d.layout === 'sources' || d.layout === 'code' ? 11.5 : least;
    const low = Math.min(99, ...body.map((t) => t.size));
    if (low < least1 * 0.86) seen.tiny.push(n); else if (low < least1 - 0.3) seen.small.push(n);
    const words = body.reduce((k, t) => k + count(t.text), 0);
    if (!poster && !['sources', 'table', 'code'].includes(d.layout) && words > (d.layout === 'plan' ? 85 : 65)) seen.many.push([n, words]);
    for (const t of all) {
      if (t.e.t !== 'text' || t.role === 'art' || t.role === 'credit') continue;
      const back = under(s, t.e, t.at), c = t.e.color, front = mix(back, c.hex, c.alpha ?? 1);
      if (contrast(front, back) < (t.size >= 24 ? 2.9 : 4.4)) { seen.pale.push(n); break; }
    }
    if (s.all.some((e) => e.role !== 'art' && e.w !== undefined && !e.turn && (e.x < -1 || e.y < -1 || e.x + e.w > s.W + 1 || e.y + e.h > s.H + 1))) seen.out.push(n);
    const boxes = all.filter((t) => t.e.t === 'text' && !t.e.turn && t.role !== 'mark' && t.role !== 'credit').map((t) => ink(t.e)).concat(s.all.filter((e) => e.t === 'chart' || e.t === 'table'));
    if (boxes.some((a, k) => boxes.slice(k + 1).some((b) => meet(a, b)))) seen.meet.push(n);
    // Two left edges that nearly agree look like a slip.
    const lefts = [...new Set(s.all.filter((e) => e.t === 'text' && e.align !== 'c' && e.align !== 'r' && !e.turn && e.role !== 'mark').map((e) => Math.round(e.x)))].sort((a, b) => a - b);
    if (lefts.some((x, k) => k && x - lefts[k - 1] > 1 && x - lefts[k - 1] < 6)) seen.off.push(n);
    const title = plain(d.title || ''), t = s.all.find((e) => e.role === 'title');
    if (title && !FREE.has(d.layout) && (TOPIC.test(title.replace(/[:.!]$/, '')) || (count(title) <= 2 && !/[?!]$/.test(title)))) seen.topic.push(n);
    if (title.length > 80 || (t?.lines > 2 && !['cover', 'statement', 'close', 'quote', 'section'].includes(d.layout))) seen.long.push(n);
    if (['points', 'columns', 'compare', 'figures', 'steps', 'timeline', 'plan', 'table', 'chart'].includes(d.layout) && filled(s) < 0.42) seen.half.push(n);
    const charts = d.layout === 'chart' ? [d] : [];
    if (charts.length && !d.source) seen.source.push(n);
    if (charts.length && d.rows.length > 1 && (!/pie|doughnut/.test(d.kind || '') && !d.unit && !d.y && d.rows[0].length < 3 && !plain(d.rows[0][1] || ''))) seen.label.push(n);
    if (d.items.length > 6 && d.layout === 'points') seen.points.push(n);
    if (!body.some((x) => x.role !== 'title') && !['cover', 'section', 'statement', 'quote', 'close', 'picture'].includes(d.layout) && !s.all.some((e) => ['chart', 'table', 'place', 'picture'].includes(e.t))) seen.empty.push(n);
    if (title && read.slice(0, i).some((x) => plain(x.title || '').toLowerCase() === title.toLowerCase()) && d.layout !== 'quiz') seen.same.push(n);
  });
  const on = (n) => (n.length === 1 ? `Slide ${n[0]}` : `Slides ${list(n)}`), put = (n, what, fix, grave = false) => n.length && out.push({ what: poster ? what.replace(/^/, 'The poster: ') : `${on(n)}: ${what}`, fix, grave });
  put(seen.over, 'the text does not fit its box, even at the smallest size', 'Say it in fewer words, or split it in two slides', true);
  put(seen.out, 'something reaches over the edge of the slide', 'Shorten it', true);
  put(seen.meet, 'texts or charts lie on top of each other', 'Shorten the longer one, or take another layout', true);
  put(seen.pale, 'the text hardly stands out from what is behind it', 'Take another accent colour or leave out look:', true);
  put(seen.tiny, `the text is far too small to be read from the back row`, 'Cut it down to half; the rest goes into notes:', true);
  put(seen.small, `text under ${Math.round(least)} points`, 'Use fewer words or fewer items');
  if (seen.many.length) put(seen.many.map(([n]) => n), `${Math.max(...seen.many.map(([, w]) => w))} words are too many to read while somebody speaks`, 'Keep up to 30 words, the rest goes into notes:', seen.many.some(([, w]) => w > 90));
  put(seen.empty, 'nothing stands there but a title', 'Show the evidence, or make it a statement slide', true);
  put(seen.half, 'half of the slide is empty', 'Give each point its reason or an example, or make it one large sentence', seen.half.length > 2);
  put(seen.topic, 'the title names only the topic', 'Say the message in a short sentence with a verb', seen.topic.length > Math.max(1, slides.length / 3));
  put(seen.long, 'the title is too long', 'Up to 9 words');
  put(seen.same, 'the title has been there before', 'Each slide has its own message');
  put(seen.source, 'the chart does not say where its numbers come from', 'Add source:, honestly also "Sample data"');
  put(seen.label, 'the chart does not say what is measured', 'Name the second column, or add y: or unit:');
  put(seen.points, 'too many points', 'Up to five, or two slides');
  put(seen.off, 'left edges that nearly agree', 'Take another layout');
  if (poster) return out;

  // The deck as a whole.
  const whole = (what, fix, grave = false) => out.push({ what, fix, grave }), inner = read.filter((d) => !['cover', 'section', 'close', 'sources'].includes(d.layout)), kinds = read.map((d) => d.layout);
  const lists = inner.filter((d) => d.layout === 'points').length;
  if (inner.length >= 4 && lists > inner.length / 2) whole(`${lists} of ${inner.length} slides are lists`, 'Turn some into a chart, a comparison, steps or figures', lists === inner.length);
  const row = kinds.findIndex((k, i) => i > 1 && k !== 'chart' && k !== 'section' && k === kinds[i - 1] && k === kinds[i - 2]);
  if (row > 0) whole(`Slides ${row - 1} to ${row + 1} all have the layout ${kinds[row]}`, 'Vary, so that they stay awake');
  if (read.length > 3 && read[0].layout !== 'cover') whole('The deck begins without a cover', 'Begin with == cover');
  const lit = read.filter((d) => d.look).length;
  if (lit > 2 && lit > read.length / 3) whole('The ground changes too often from slide to slide', 'Keep look: for one or two slides');
  read.forEach((d, i) => { const icons = d.groups.filter((g) => g.icon).length; if (d.layout === 'columns' && icons && icons < d.groups.length) whole(`Slide ${i + 1}: some columns have an icon, others not`, 'All or none'); });
  const last = read.at(-1), end = last?.layout === 'sources' ? read.at(-2) : last;
  if (read.length > 3 && end && THANKS.test(plain(end.title || end.text || ''))) whole('The last slide only says thank you', 'End with what they should remember or do');
  const places = slides.filter((s) => s.all.some((e) => e.t === 'place')).length;
  if (places > 2 && places > slides.length / 3) whole(`${places} slides wait for a photograph`, 'Use a chart, icons or art: for some of them');
  if (/lorem ipsum|\bxxx+\b|\bTODO\b|\bTBD\b/i.test(source)) whole('There is filler text in it', 'Write the real text', true);
  const open = (source.match(/\[[^\]\n]{2,60}\](?!\()/g) || []).length;
  if (open > 6) whole(`${open} gaps in square brackets are left`, 'Fill in what you can, and ask for less');
  const asked = Number(/\b(\d{1,2})[- ](?:slides?|folien|diapositivas?|diapositives?)\b/i.exec(request)?.[1] || 0);
  if (asked > 1 && Math.abs(asked - slides.length) > (asked > 9 ? 1 : 0)) whole(`They asked for ${asked} slides, there are ${slides.length}`, 'Make it that many', true);
  const spoken = read.reduce((n, d) => n + count(d.notes || ''), 0), minutes = Number(/\b(\d{1,2})[- ]?min/i.exec(request)?.[1] || 0);
  if (/\bnotes?\b|\bnotizen\b/i.test(request) && !/\bnotes? (?:from|in|of|below|i|we)\b/i.test(request) && !spoken) whole('They asked for speaker notes, and there are none', 'Add notes: to each slide', true);
  else if (minutes && spoken > 60 && /note|speak|talk|say/i.test(request) && Math.abs(spoken / 130 - minutes) > minutes * 0.3) whole(`The notes last about ${Math.max(1, Math.round(spoken / 130))} minutes, they asked for ${minutes}`, `About ${minutes * 130} words in all`);
  return out;
}

const rubric = `You see the contact sheet of the deck. Judge it as a presentation coach and as a designer would who has to put their name to it.
1. The story: read only the titles, in order. Do they tell it, each with one message, from something that wakes interest to what follows from it? Is a slide missing, or one too many?
2. The proof: does each chart, number or example prove the title above it? Is anything claimed that nobody has shown? Is the right kind of picture of the numbers chosen, and is the one thing that matters lifted out?
3. Few words: can each slide be taken in within five seconds? What could the speaker say instead?
4. The look: one clear thing to see first on each slide, room around it, equal things equally treated, no slide that looks empty or crammed beside its neighbours, a rhythm of dense and quiet slides, a theme that suits the subject.
5. The audience: right level, right length, right language? An end that is remembered?
9 or more means: a good designer and an experienced speaker would present it tomorrow without touching it. Name slides by their number.`;

module.exports = { measure, rubric };
