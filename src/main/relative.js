'use strict';
// References that depend on direction or state. "Left of" is a constraint even when only one button has that name.
const { pick, plain, short, holds } = require('./outline');
const { owned, texted } = require('./which');

const ROLES = new Map([
  ['button', [50000, 50031]], ['link', [50005]], ['tab', [50019]], ['menu item', [50011]], ['item', [50007, 50011, 50024, 50029]],
  ['checkbox', [50002]], ['check box', [50002]], ['radio button', [50013]], ['switch', [50002, 50000]], ['toggle', [50002, 50000]],
  ['field', [50004, 50016]], ['text box', [50004]], ['dropdown', [50003]], ['drop down', [50003]], ['slider', [50015]],
]);
const ORDER = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, last: -1 };
const SIDE = '(?:(?:top|bottom|upper|lower) (?:left|right)|left|right|top|bottom)';
const EDGE = new RegExp(`^(.+?) (?:on|at|in) (?:the )?(?:far )?(${SIDE})(?: hand)?(?: side| corner)?$`);
const START = new RegExp(`^(?:far (left|right)|(left|right|top|bottom)most|((?:top|bottom|upper|lower) (?:left|right))) (.+)$`);
const NEXT = /^(.+?) (?:(?:that|which) is )?(?:just |immediately |directly )?((?:to (?:the )?)?(?:left|right) of|above|below|under|beneath|next to|beside) (?:the )?(.+)$/;
const STATE = /^(checked|unchecked|ticked|unticked|selected|expanded|collapsed|focused) (.+)$/;
const states = {
  checked: ['on', true], ticked: ['on', true], unchecked: ['on', false], unticked: ['on', false],
  selected: ['on', true], expanded: ['open', true], collapsed: ['open', false], focused: ['focused', true],
};

/** Read only explicit qualifiers. Literal names such as "Right arrow" and "Left align" stand on their own. */
function reference(name) {
  let what = plain(name).replace(/^the /, ''), edge, side, where, nth, state;
  const next = NEXT.exec(what), at = EDGE.exec(what), start = START.exec(what);
  const order = /^(first|second|third|fourth|fifth|last) (.+?) from (?:the )?(left|right|top|bottom)$/.exec(what);
  if (order) [, nth, what, edge] = order;
  else if (at) [, what, edge] = at;
  else if (start) edge = start[1] || start[2] || start[3], what = start[4];
  else if (next) {
    [, what, side, where] = next;
    side = side.replace(/^to (?:the )?/, '').replace(/ of$/, '').replace(/^(under|beneath)$/, 'below').replace(/^next to$/, 'beside');
  }
  const status = STATE.exec(what);
  if (status) [, state, what] = status;
  if (!state && !side && !edge) return null;
  return { what, side, where, state, edge: edge?.replace('upper', 'top').replace('lower', 'bottom'), nth: ORDER[nth] };
}

const sameLayer = (a, b) => !!a.front === !!b.front && !!a.frame === !!b.frame && a.layer === b.layer;
const span = (r, axis) => axis === 'x' ? r.w : r.h;
const aligned = (a, b, axis) => Math.abs(a[axis] - b[axis]) <= Math.max(5, Math.min(span(a, axis), span(b, axis)) / 2);
const axisOf = (side) => side === 'top' || side === 'bottom' ? 'y' : 'x';
const sign = (side) => side === 'top' || side === 'left' ? -1 : 1;

/** Keep a row or column together. An extreme shared by two controls doesn't tell them apart. */
function outer(many, edge, nth) {
  for (const side of edge.split(' ')) {
    const axis = axisOf(side);
    if (nth && !many.every((r) => aligned(r, many[0], axis === 'y' ? 'x' : 'y'))) return [];
    const sorted = [...many].sort((a, b) => sign(side) * (b[axis] - a[axis]));
    const one = sorted.at(nth ? (nth > 0 ? nth - 1 : nth) : 0);
    if (!one) return [];
    many = sorted.filter((r) => aligned(r, one, axis));
  }
  return many;
}

/** A fallback for identical buttons without unique row labels. */
function position(it, many) {
  const sides = ['top', 'bottom', 'left', 'right', 'top left', 'top right', 'bottom left', 'bottom right'];
  const edge = sides.find((s) => {
    const some = outer(many, s);
    return some.length === 1 && some[0] === it;
  });
  return edge ? `at the ${edge}` : `at ${Math.round(it.x)},${Math.round(it.y)}`;
}

function relativeTo(many, by, side) {
  const vertical = ['above', 'below'].includes(side), axis = vertical ? 'y' : 'x';
  const fitting = many.filter((r) => {
    if (!sameLayer(r, by) || holds(by, r) || holds(r, by)) return false;
    const distance = r[axis] - by[axis];
    if (side !== 'beside' && Math.sign(distance) !== (side === 'left' || side === 'above' ? -1 : 1)) return false;
    return Math.abs(distance) >= (span(r, axis) + span(by, axis)) / 2 - 4 && aligned(r, by, vertical ? 'x' : 'y');
  });
  if (!fitting.length) return [];
  const gap = (r) => Math.abs(r[axis] - by[axis]) - span(r, axis) / 2;
  const nearest = Math.min(...fitting.map(gap));
  return fitting.filter((r) => gap(r) <= nearest + 5);
}

/** Of several texts on one line, such as the names of the months, the one that a thing stands closest to. */
const nearest = (it, by, words) => !words.some((r) => r !== by && r.type === by.type && Math.abs(r.y - by.y) <= 6 && Math.abs(r.x - it.x) < Math.abs(by.x - it.x));

/** "April" for "April 2027": a name and nothing but numbers behind it. */
const dated = (said, name) => plain(name).startsWith(`${plain(said)} `) && /^[\d ]+$/.test(plain(name).slice(plain(said).length));

/** Return the one match, or the options to show. Never fill in an unknown state or guess which label was meant. */
function resolve(ref, all, { types, only } = {}) {
  const { what, edge, side, where, state, nth } = ref, roles = ROLES.get(what);
  const pool = (only || all.items).filter((r) => !r.password && !r.off && !r.away && (!types || types.has(r.type)));
  const hit = roles ? null : pick(pool, [what]);
  let many = roles ? pool.filter((r) => roles.includes(r.type)) : hit?.many || (hit ? [hit.item] : []);
  if (many.some((r) => r.front)) many = many.filter((r) => r.front);
  else if (many.some((r) => !r.frame)) many = many.filter((r) => !r.frame);
  const choices = many;
  let by, mark;
  if (state) {
    const [key, value] = states[state];
    many = many.filter((r) => r[key] === value);
    mark = `currently ${state}`;
  }
  if (side && many.length) {
    const words = texted(all).filter((r) => !r.password && !r.off && many.some((item) => sameLayer(item, r)));
    const label = pick(words, [where], { exact: true }) || pick(words, [where]);
    if (!label?.item || (label.near && !dated(where, label.item.name))) return { many: choices };
    by = label.item;
    // A section heading may start at the other side of the form from its buttons.
    if (side === 'below' && by.heading) {
      many = owned(by, many.filter((r) => sameLayer(r, by) && r.y > by.y), words);
    } else {
      // The days of a month are not in line with its name, but they are nobody else's.
      const near = relativeTo(many, by, side);
      many = near.length || side !== 'below' ? near : owned(by, many.filter((r) => sameLayer(r, by) && r.y > by.y && nearest(r, by, words)), words);
    }
    mark = `${['left', 'right'].includes(side) ? 'to the ' + side + ' of' : side} “${short(by.name, 30)}”`;
  }
  if (edge && many.length) {
    many = outer(many, edge, nth);
    mark = nth ? `${Object.keys(ORDER).find((n) => ORDER[n] === nth)} from the ${edge}` : `at the ${edge}`;
  }
  if (many.length !== 1) return { many: many.length ? many : choices };
  return { item: many[0], by, mark, near: !!hit?.near, check: states[state] };
}

module.exports = { reference, resolve, position };
