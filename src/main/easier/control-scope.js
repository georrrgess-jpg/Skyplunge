'use strict';
// Direct control requests run on a fresh, complete label list. Keep even
// disabled matches, since hiding one can make the wrong one look unique.
const { holds, tidyName, stateOf, rowKey } = require('../outline');
const { nameOf } = require('../icons');
const { TYPES, named, safe } = require('./lens');

const WORDS = 50020, DOCUMENT = 50030, EDIT = 50004;
const NAMES = new Set([WORDS, 50005, 50007, 50024, 50029]);
const ROWS = new Set([50007, 50024, 50029]);
const REGIONS = new Set([50008, 50023, 50028, 50036]);
const ICONS = new Set([50000, 50031, 50011, 50019, 50007]);
const exact = (s) => tidyName(s).normalize('NFC').replace(/[‘’]/g, "'").toLowerCase();
const area = (r) => r.w * r.h;
const centerIn = (r, box) => !box || (r.x >= box.x && r.x < box.x + box.width && r.y >= box.y && r.y < box.y + box.height);
const sameLayer = (a, b) => a.layer === b.layer && !!a.front === !!b.front && !!a.frame === !!b.frame;

// The control may sit inside a named list item, or alongside text in a
// flat layout. Never join different table rows, even in side-by-side panes.
function related(a, b, side, scale) {
  if (a === b || !sameLayer(a, b) || a.container !== b.container || a.region !== b.region) return false;
  if (a === b.container) return !side && holds(a, b);
  if (Math.abs(a.y - b.y) > Math.min(a.h / 2, b.h / 2, 16 * scale)) return false;
  return Math.abs(a.x - b.x) >= (a.w + b.w) / 2 - 2 && (!side || Math.sign(b.x - a.x) === side);
}

function lookup({ items, box, browser }, { label, role, act, scope }, identity = () => '') {
  const front = items.some((r) => r.front), scale = box?.scale || 1;
  if (browser && front && scope.page) return { problem: 'A menu or dialog is in front of the page. Close it or ask for a control in this window.' };
  const page = browser && !front && items.filter((r) => r.type === DOCUMENT).sort((a, b) => area(b) - area(a))[0];
  if (browser && !front && !page) return null;
  const visible = [];
  for (const r of items) {
    if (!!r.front !== front || r.away || r.password || !centerIn(r, box)) continue;
    const frame = !!page && !holds(page, r);
    if (frame && scope.page) continue;
    visible.push({ ...r, name: tidyName(r.name), frame });
  }
  const words = visible.filter((r) => r.type === WORDS && named(r));
  const rows = visible.filter((r) => ROWS.has(r.type)).sort((a, b) => area(a) - area(b));
  const regions = visible.filter((r) => REGIONS.has(r.type)).sort((a, b) => area(a) - area(b));
  const labels = visible.filter((r) => NAMES.has(r.type) && named(r));
  function place(r) {
    // This relation is local to the lookup. No parent, child or raw tree
    // travels with the result, even when a user asks to show all choices.
    r.container = rows.find((row) => sameLayer(row, r) && holds(row, r));
    r.region = regions.find((region) => sameLayer(region, r) && holds(region, r));
    return r;
  }
  const row = exact(scope.row), wanted = exact(label);
  let anchor;
  if (row) {
    const matches = labels.filter((r) => exact(r.name) === row);
    // A named row and the caption nested inside it may have the same name.
    const distinct = matches.filter((r) => !matches.some((a) => a !== r && sameLayer(a, r) && holds(a, r) &&
      ((ROWS.has(a.type) && area(a) > area(r)) || (r.type === WORDS && a.type !== WORDS))));
    if (distinct.length > 1) return { problem: 'More than one row has that name. Use a label that identifies just one row.' };
    if (!distinct.length) return { problem: 'I couldn’t find that exact row label in the window in front.' };
    anchor = place(distinct[0]);
  }
  const hits = [];
  for (const r of visible) {
    if ((role && !TYPES[role].includes(r.type)) || (act === 'focus' && r.type !== EDIT)) continue;
    if (role === 'switch' && r.type !== 50002 && ![0, 1].includes(r.toggle)) continue;
    if (!r.name && ICONS.has(r.type)) {
      // An explicit tooltip or text drawn inside the icon is evidence.
      // An author ID alone can be an implementation detail or a guess.
      r.name = tidyName(nameOf(r, words.filter((w) => sameLayer(w, r))));
      r.own = '';
    }
    if (!safe(r)) continue;
    const name = exact(r.name);
    if (wanted && name !== wanted) {
      if (scope.literal) continue;
      // Windows labels fields with the preceding caption, colon included.
      // A trailing ellipsis can distinguish two *actions*. Offer a numbered
      // choice for that case. Only the user may select it.
      if (role === 'field' && r.type === EDIT) {
        if (name !== wanted + ':' && !(wanted === 'search' && /^(?:search (?:bar|box|field)|type here to search):?$/.test(name))) continue;
      } else if ([50000, 50011, 50031].includes(r.type) && name.replace(/\s*(?:…|\.\.\.)$/, '') === wanted) r.suggested = true;
      else continue;
    }
    if (anchor && !related(anchor, place(r), scope.side, scale)) continue;
    hits.push(r);
  }
  if (!hits.length) return { problem: anchor ? 'I couldn’t match that control in this row.' : 'I couldn’t find that exact control in the window in front.' };
  hits.sort((a, b) => a.y - b.y || a.x - b.x);
  const enabled = hits.filter((r) => !r.off);
  const chosen = enabled.length ? enabled.slice(0, 8) : hits.slice(0, 1);
  if (chosen.some((r) => hits.some((q) => q !== r && Math.hypot(r.x - q.x, r.y - q.y) < 5))) {
    return { problem: 'Those controls overlap. I can’t tell which one would receive the click.' };
  }
  labels.forEach(place);
  const rowRuntime = anchor && identity(anchor);
  const result = chosen.map((r) => {
    const { name, type, x, y, w, h, front, layer, frame, automationId, own, help, focused, off, toggle, selected, open } = place(r);
    // Keep the whole visible context stable through approval. A record
    // can keep its invoice number while the amount beside it changes.
    const nearby = labels.filter((a) => related(a, r, 0, scale));
    const item = { name, type, x, y, w, h, front, layer, frame, automationId, own, help, focused, off, runtime: identity(r),
      ...stateOf({ type, toggle, selected, open }), rowKey: rowKey(nearby, true) };
    if (anchor) {
      const { type, name, x, y, w, h, layer, automationId } = anchor;
      Object.assign(item, { rowLabel: name, rowRuntime, beside: { type, name, x, y, w, h, layer, automationId } });
    }
    return item;
  });
  return { items: result, total: hits.length, enabled: enabled.length, suggested: chosen.some((r) => !!r.suggested) };
}

module.exports = { lookup };
