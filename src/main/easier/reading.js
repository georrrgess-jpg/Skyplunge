'use strict';
// Read one verified window. Only geometry and a match count reach the click-through surface.
const { Composer } = require('../translation/composer');
const { current, still, inspect, snapshot, read } = require('../translation/target');
const { isSecret } = require('../memory/secrets');
const { compare, unchanged } = require('../translation/layout');

function request(text, recent) {
  if (typeof text !== 'string' || text.length > 220) return null;
  const t = text.trim().replace(/[’]/g, "'").replace(/[.!?]+$/, '')
    .replace(/^(?:(?:hey|okay|ok|oh|bob|please|could you|can you|would you|just)[, ]+)+/i, '').replace(/,? please$/i, '').trim();
  if (/^(?:hide|clear|remove|stop|dismiss) (?:the |my |that )?(?:reading light|text highlights?|spotlight|highlighter)$/i.test(t)) return { mode: 'off' };
  if (recent) {
    if (/^(?:i (?:still )?(?:can't|cannot|can not|don't) (?:see|find|spot) (?:it|that)(?: yet)?|help (?:me )?(?:a little )?more|make (?:it|that) (?:clearer|stand out|easier to see|more obvious)|(?:zoom in on|spotlight|highlight|point (?:to|at)) (?:it|that)(?: again)?|show me (?:again|where)|where exactly|show (?:it|me that) again)$/i.test(t)) return { mode: 'focus' };
    if (/^(?:highlight|show|light up|mark) (?:the |that |this )?(?:whole |entire )?(?:line|sentence|surrounding text|context)$/i.test(t)) return { mode: 'line' };
    if (/^(?:(?:go to|show(?: me)?|find|highlight) (?:the )?)?(?:next|previous|last|first) (?:one|occurrence|result|match|highlight)$/i.test(t)) return { move: t.match(/\b(next|previous|last|first)\b/i)[1].toLowerCase() };
    if (/^(?:show|mark|highlight) (?:all (?:of )?(?:them|the matches|matches|occurrences)|every match)$/i.test(t)) return { mode: 'all' };
  }
  const m = /^(highlight|point out|point (?:to|at)|spotlight|underline|show me where|light up|mark)(?: for me)? (.+)$/i.exec(t);
  if (!m) return null;
  const name = /^(?:(?:all|every) (?:the )?(?:match(?:es)?|instances?|occurrences?) of |(?:the )?(?:words?|phrase|text|term) )/i;
  const scope = /(?: (?:is )?(?:on|in) (?:this|the|my|your|current) (?:wikipedia |web ?)?(?:article|page|screen|window|document)| (?:here|on screen))$/i;
  const literal = name.test(m[2]) || scope.test(m[2]) || /^["“].+["”]$/.test(m[2]);
  if (!literal && !/^(?:point out|spotlight|highlight)$/i.test(m[1])) return null;
  if (!literal && /\b(?:next|previous|last|first|url|address bar|search bar|address field|search field|above|below|near|cursor|pointer|selected|selection|field|buttons?|controls?|links?|rows?|columns?|cells?|paragraphs?|lines?|text|matches|everything|all|whole|in (?:red|yellow|blue|green|word|excel))\b/i.test(m[2])) return null;
  const q = m[2].replace(name, '').replace(scope, '').replace(/^["“](.+)["”]$/, '$1').trim();
  if (!q || q.length > 96 || !/[\p{L}\p{N}]/u.test(q) || /^(?:it|this|that|everything|all|something|anything|me|the|the whole thing)$/i.test(q) ||
      /\b(?:and then|then (?:type|send|click)|and (?:click|press|open|send|type|delete))\b/i.test(q)) return null;
  return { query: q, mode: /^(?:all|every) /i.test(m[2]) ? 'all' : /^underline$/i.test(m[1]) ? 'underline' : /^spotlight$/i.test(m[1]) ? 'focus' : 'mark' };
}

const tokens = (s) => String(s).normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu)?.map((t) => t.replaceAll('’', "'")) || [];
const union = (a, b) => {
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
};
const rect = ({ x, y, w, h }) => ({ x, y, w, h });
function matches(lines, query, frame, masks = []) {
  const wanted = tokens(query);
  if (!wanted.length) return [];
  const stream = [], found = [];
  let prior;
  for (const line of lines) {
    if (!Array.isArray(line)) continue;
    let row;
    for (const box of line) {
      const { x, y, w, h, text } = box;
      if (!text || ![x, y, w, h].every(Number.isFinite) || x < 0 || y < 0 || w <= 0 || h <= 0 || x + w > frame.w || y + h > frame.h ||
          masks.some((r) => r.x < x + w && r.y < y + h && x < r.x + r.w && y < r.y + r.h)) {
        stream.push(null);
        row = prior = null;
        continue;
      }
      // A wide gap separates columns. A wrapped phrase can span adjacent lines of the same column.
      if (!row || x - row.bounds.x - row.bounds.w > 2.3 * h) {
        if (prior && !(y > prior.y + prior.h * .5 && y < prior.y + 2 * prior.h && Math.abs(x - prior.x) < 2.2 * h)) stream.push(null);
        row = { bounds: rect(box) };
      }
      row.bounds = union(row.bounds, box);
      prior = row.bounds;
      for (const word of tokens(text)) stream.push({ word, box, row });
    }
  }
  for (let i = 0; i <= stream.length - wanted.length; i++) {
    if (!wanted.every((word, j) => stream[i + j]?.word === word)) continue;
    const byRow = new Map();
    for (const { row, box } of stream.slice(i, i + wanted.length)) byRow.set(row, byRow.has(row) ? union(byRow.get(row), box) : rect(box));
    found.push({ marks: [...byRow.values()], lines: [...byRow.keys()].map((r) => r.bounds) });
    if (found.length === 100) break;
    i += wanted.length - 1;
  }
  return found;
}

function project(ctx, target, frame, hits, index, mode) {
  const { area } = target, groups = new Map();
  const selected = mode === 'all' ? hits : [hits[index]];
  const point = (x, y) => ({ x: Math.round(area.x + area.w * x / frame.w), y: Math.round(area.y + area.h * y / frame.h) });
  for (const hit of selected) for (const r of mode === 'line' ? hit.lines : hit.marks) {
    const a = point(r.x, r.y), b = point(r.x + r.w, r.y + r.h);
    const center = point(r.x + r.w / 2, r.y + r.h / 2);
    if (String(ctx.input.windowAt(center.x, center.y)) !== String(target.id)) continue;
    const d = ctx.screen.getDisplayNearestPoint(ctx.toDip(center)), bounds = d.bounds;
    const start = ctx.toDip(a), end = ctx.toDip(b);
    const x = Math.max(0, start.x - bounds.x), y = Math.max(0, start.y - bounds.y);
    const w = Math.min(bounds.width, end.x - bounds.x) - x, h = Math.min(bounds.height, end.y - bounds.y) - y;
    if (w < 2 || h < 2) continue;
    if (!groups.has(d.id)) groups.set(d.id, { d, boxes: [] });
    groups.get(d.id).boxes.push({ x, y, w, h });
  }
  return [...groups.values()];
}

function reading(ctx, { now = Date.now, later = setTimeout } = {}) {
  let last, timer, handoff, generation = 0;
  function composer(on, win) {
    if (!last) return;
    try {
      if (!on) return handoff?.leave(win);
      handoff?.close();
      handoff = new Composer(ctx, win, last, hide);
      ctx.parts.signals?.clear('reading');
    } catch { hide(); }
  }
  function activity() {
    const raw = ctx.input.raw;
    return raw?.inputStamp && raw?.cursor ? { stamp: raw.inputStamp(), ...raw.cursor() } : {};
  }
  function remember(target, data) {
    last = { target, ...data, expires: now() + 30000, account: ctx.talk.account, input: activity() };
    follow();
  }
  // A previous point is only geometry. Never perform another click or move.
  async function point(x, y, width = 84, height = 40) {
    if (!ctx.isWin || ![x, y, width, height].every(Number.isFinite)) return;
    try {
      const target = current(ctx);
      if (String(ctx.input.windowAt(x, y)) !== String(target.id)) return;
      hide();
      const id = generation, account = ctx.talk.account;
      if (target.browser) await inspect(ctx, target);
      if (generation === id && ctx.talk.account === account) remember(target, { spot: { x, y, width, height } });
    } catch { /* private or unavailable */ }
  }
  function hide() {
    clearTimeout(timer);
    handoff?.close();
    handoff = null;
    if (last) ctx.parts.signals?.clear('reading');
    last = null;
    generation++;
  }
  function follow() {
    if (!last) return;
    try {
      if (ctx.eyes?.restricted?.(null) || now() >= last.expires || ctx.talk.account !== last.account) return hide();
      if (handoff) {
        if (handoff.check()) {
          handoff.close();
          handoff = null;
          last.input = activity();
        }
        if (!last) return;
      } else {
        still(ctx, last.target);
        // Windows includes wheel turns in the input timestamp. Retire the
        // overlay after stationary input without repeatedly capturing a page.
        const a = last.input, b = last.input = activity();
        if (b.stamp != null && b.stamp !== a.stamp && a.x === b.x && a.y === b.y) {
          if (last.spot) return hide();
          ctx.parts.signals?.clear('reading');
        }
      }
      timer = later(follow, 250);
      timer.unref?.();
    } catch { hide(); }
  }
  function match(text) {
    const wish = request(text, last && now() < last.expires);
    if (last?.spot && wish && !wish.query && !['focus', 'off'].includes(wish.mode)) return null;
    return wish && { act: 'reading', ...wish };
  }
  async function run(wish, signal) {
    const old = last;
    hide();
    if (wish.mode === 'off') return 'Text highlights cleared.';
    if (!ctx.isWin || !ctx.parts.signals) return 'Reading light needs a Windows desktop.';
    const query = wish.query || old?.query, id = generation;
    if (old?.spot && !wish.query && wish.mode === 'focus') {
      const { spot, target } = old;
      try {
        still(ctx, target, signal);
        const { x, y, width, height } = spot;
        if ((wish.anchor && String(target.id) !== String(wish.anchor)) || now() >= old.expires || old.account !== ctx.talk.account || ctx.eyes?.restricted?.(null) ||
            String(ctx.input.windowAt(x, y)) !== String(target.id)) throw Error();
        if (target.browser) await inspect(ctx, target, signal);
        if (signal.aborted || generation !== id) return;
        const p = ctx.toDip({ x, y }), d = ctx.screen.getDisplayNearestPoint(p);
        const w = Math.max(42, Math.min(width, d.bounds.width / 2)), h = Math.max(24, Math.min(height, d.bounds.height / 3));
        const box = { x: p.x - d.bounds.x - w / 2, y: p.y - d.bounds.y - h / 2, w, h };
        ctx.parts.signals.show(d, 'reading', { boxes: [box], mode: 'focus', pointer: true, ink: ctx.settings.get('styleKit')?.marker });
        remember(target, { spot });
        return 'I put a spotlight around the last place I pointed.';
      } catch { return 'The view changed. Ask me to point again.'; }
    }
    if (!query || isSecret(query)) return 'Choose a short, non-private phrase to highlight.';
    const valid = () => !signal.aborted && id === generation && !ctx.eyes?.restricted?.(null);
    try {
      if (!valid()) return 'Screen reading is paused.';
      const target = wish.query ? current(ctx) : old.target;
      if (wish.anchor && String(target.id) !== String(wish.anchor)) return 'The window changed. Please ask again.';
      const shot = await snapshot(ctx, target, signal);
      if (!valid()) return;
      const { frame, redactions } = shot, gray = compare(null, frame).gray;
      const lines = await read(ctx, frame, signal);
      frame.bits = null;
      if (!valid()) return;
      still(ctx, target, signal);
      const hits = matches(lines, query, frame, redactions);
      if (!hits.length) return 'I can’t see that phrase in the visible part. Scroll or zoom in, then ask again.';
      const index = wish.move === 'last' ? hits.length - 1 : wish.move === 'first' || wish.query ? 0 :
        ((old.index % hits.length) + hits.length + (wish.move === 'next' ? 1 : wish.move === 'previous' ? -1 : 0)) % hits.length;
      const mode = wish.mode || (old.mode === 'all' ? 'mark' : old.mode);
      const check = await snapshot(ctx, target, signal);
      if (!valid()) return;
      const { areas } = compare(gray, check.frame);
      const boxes = (mode === 'all' ? hits : [hits[index]]).flatMap((h) => mode === 'line' ? h.lines : h.marks);
      if (unchanged(boxes, areas, frame).length !== boxes.length) return 'The text moved. Let the page settle and ask again.';
      const groups = project(ctx, target, frame, hits, index, mode);
      const shown = groups.reduce((n, g) => n + g.boxes.length, 0);
      if (!groups.length) return 'Bring the text fully into view and ask again.';
      still(ctx, target, signal);
      remember(target, { query, index, mode });
      if (!last) return;
      for (const { d, boxes } of groups) ctx.parts.signals.show(d, 'reading', { boxes, mode, index, count: hits.length, ink: ctx.settings.get('styleKit')?.marker });
      const count = hits.length === 100 ? 'the first 100' : hits.length;
      if (mode === 'all') return shown < boxes.length ? 'I marked the matches I could see. Some text is covered.' :
        'I marked ' + count + (hits.length === 1 ? ' visible match.' : ' visible matches.');
      return (hits.length > 1 ? 'Match ' + (index + 1) + ' of ' + count + '. ' : '') +
        (mode === 'focus' ? 'I dimmed the rest. Say “highlight the whole line” for context.' :
          mode === 'line' ? 'I marked the full line.' : 'I marked the words. Say “help more” for a spotlight.');
    } catch (e) {
      if (!valid()) return;
      hide();
      return e.translation && !/translation/i.test(e.message) ? e.message : 'I couldn’t safely read that window. Bring an ordinary document or page to the front.';
    }
  }
  return { hide, match, run, composer, point };
}
module.exports = { request, matches, project, reading };
