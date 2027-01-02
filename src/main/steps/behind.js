'use strict';
// Windows that came up where nobody sees them. An older program opens its next window behind the one in front: the picture stays
// as it was, and without a word about it he would take the program for dead and press again. Costs no request.
const { short } = require('../outline');

const all = (bob) => { try { return bob.input.listWindows() || []; } catch { return []; } };
/** What is open now, to hold a later moment against. */
const openNow = (bob) => new Set(all(bob).map((w) => String(w.id)));
const told = new WeakMap(); // bob -> { front, ids }: he has heard of these, and they are still not in front
/** Windows that have come since then and are not in front. */
function came(bob, then) {
  const list = then ? all(bob) : [], front = String(list.find((w) => w.front)?.id || ''), known = told.get(bob), again = known?.front === front ? known.ids : new Set();
  const back = list.filter((w) => !w.front && w.title && (!then.has(String(w.id)) || again.has(String(w.id))));
  told.set(bob, { front, ids: new Set(back.map((w) => String(w.id))) });
  return back;
}

/** @returns what to tell him of them, as sentences, or '' */
function behind(bob, then, name = '') {
  const list = came(bob, then).slice(0, 3);
  if (!list.length) return '';
  const names = list.map((w) => `“${short(w.title, 60)}”`).join(' and ');
  return `The window in front looks as before${name ? `, but since “${short(name, 40)}” was pressed` : ', but since then'} ${names} ${list.length > 1 ? 'have' : 'has'} opened behind it. \`focus ${short(list.at(-1).title, 60)}\` brings ${list.length > 1 ? 'the last one' : 'it'} to the front; do not press again.`;
}

module.exports = { openNow, behind };
