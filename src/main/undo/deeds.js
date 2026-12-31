'use strict';
// What was changed on the cards and in the task list, told apart from how it was before: so that he can say what he
// takes back, and only touches that. What they have changed by hand since then stays theirs.
const { isDeepStrictEqual } = require('util');

const listed = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const small = (s) => (/^(?:\p{Lu}{2}|I\b)/u.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const cut = (s, n = 40) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const some = (texts) => (texts.length > 4 ? `${texts.length} things` : listed(texts.map((t) => cut(small(t)))));
const are = (texts) => (texts.length > 1 || /[^s]s$/i.test(texts[0] || '') ? 'are' : 'is');
/** What they would call the same card: where it stands and when it was used last are no change of theirs. */
const same = (w) => (w ? JSON.stringify([w.kind, w.title, w.data, w.open]) : '');
const face = (w) => w && JSON.stringify({ ...w, used: 0, tucked: 0 });

/**
 * @param was, now the cards before and after, as clones  @param name (card) → "your shopping list"
 * @returns [{ id, was, now, label, told }] for each card that was changed
 */
function cards(was, now, name) {
  const old = new Map(was.map((w) => [w.id, w])), out = [];
  for (const w of now) {
    const o = old.get(w.id);
    if (o && face(o) === face(w)) continue;
    out.push({ id: w.id, was: o || null, now: w, ...(o ? told(o, w, name(w)) : { label: `take ${name(w)}${holds(w)} away again`, told: `${cap(name(w))}${holds(w)} is gone again.` }) });
  }
  for (const o of was) if (!now.some((w) => w.id === o.id)) out.push({ id: o.id, was: o, now: null, label: `bring back ${name(o)}`, told: `${cap(name(o))} is back.` });
  return out;
}
function told(o, w, name) {
  const texts = (all) => all.map((i) => i.text);
  if (w.kind === 'list') {
    const a = o.data.items, b = w.data.items, more = texts(b.filter((i) => !a.some((x) => x.id === i.id))), less = texts(a.filter((i) => !b.some((x) => x.id === i.id)));
    const ticked = texts(b.filter((i) => i.done && a.some((x) => x.id === i.id && !x.done))), open = texts(b.filter((i) => !i.done && a.some((x) => x.id === i.id && x.done)));
    const word = b.find((i) => a.some((x) => x.id === i.id && x.text !== i.text));
    if (more.length && !less.length) return { adds: true, label: `take ${some(more)} off ${name}`, told: `Took ${some(more)} off ${name}.` };
    if (less.length && !more.length) return { label: `put ${some(less)} back on ${name}`, told: `${cap(some(less))} ${are(less)} back on ${name}.` };
    if (ticked.length) return { label: `untick ${some(ticked)}`, told: `${cap(some(ticked))} ${are(ticked)} open again on ${name}.` };
    if (open.length) return { label: `tick ${some(open)} again`, told: `${cap(some(open))} ${are(open)} ticked again on ${name}.` };
    if (word) return { label: `change “${cut(word.text)}” back`, told: `It says “${cut(a.find((x) => x.id === word.id).text)}” again on ${name}.` };
  }
  if (w.kind === 'note' && o.data.text !== w.data.text) return { label: 'change the note back', told: o.data.text ? `Your note says “${cut(o.data.text.replace(/\s+/g, ' '), 60)}” again.` : 'Your note is empty again.' };
  if (w.kind === 'counter' && !isDeepStrictEqual(o.data.rows, w.data.rows)) return { label: `set ${name} back`, told: `Back to ${listed(o.data.rows.map((r) => [r.name, r.n].filter((x) => x !== '').join(' ')))}.` };
  if (o.open !== w.open) return w.open ? { label: `put ${name} away again`, told: `${cap(name)} is put away again.` } : { label: `show ${name} again`, told: `${cap(name)} is back on your screen.` };
  return { label: `put ${name} back as it was`, told: `${cap(name)} ${/s$/.test(name) && w.kind === 'habits' ? 'are' : 'is'} as before.` };
}

/** A new list with what was put on it, which goes along with it. */
const holds = (w) => (w.kind === 'list' && w.data.items.length ? ` with ${some(w.data.items.map((i) => i.text))} on it` : '');

/** Takes them back, or does them again. @returns what he says */
function turnCards(store, all, again = false) {
  const said = [], left = [];
  for (const c of all) {
    const [from, to] = again ? [c.was, c.now] : [c.now, c.was], here = store.get(c.id);
    if (same(from) !== same(here)) { left.push(c); continue; }
    if (!to) store.remove(c.id);
    else if (here) Object.assign(here, structuredClone(to));
    else store.items.push(structuredClone(to));
    said.push(again ? '' : c.told);
  }
  if (said.length) store.changed();
  if (!said.length) return 'You’ve changed that since, so I left it.';
  return again ? 'Done again.' : [...said.slice(0, 3), ...(left.length ? ['The rest has been changed since, so I left it.'] : [])].join(' ');
}

/** What a change in the task list was. @param about { name(task) → "the reminder to call mum", when(rule) → "tomorrow at 9 AM" } */
function tasks(did, { name, when }) {
  const { made = [], gone = [], changed = [] } = did, after = did.after || [], first = (made.length ? after.filter((t) => made.includes(t.id)) : [])[0];
  if (gone.length && !made.length) return { label: gone.length > 1 ? `bring back those ${gone.length}` : `bring back ${did.goneName || 'what I deleted'}`, told: gone.length > 1 ? `All ${gone.length} are back.` : `${cap(did.goneName || 'It')} is back.` };
  if (made.length) {
    const what = made.length > 1 ? `those ${made.length}` : name(first);
    return { label: first?.when ? `cancel ${what}` : `take ${what} off your list`, told: made.length > 1 ? `Those ${made.length} are gone again.` : `${cap(what)} is ${first?.when?.type === 'timer' ? 'off' : 'gone'} again.` };
  }
  const [t] = changed, now = after.find((x) => x.id === t?.id);
  if (changed.length > 1) return { label: `change those ${changed.length} back`, told: `Those ${changed.length} are as before.` };
  if (now && now.done !== t.done) return { label: `${t.done ? 'tick' : 'untick'} ${name(t)}`, told: `${cap(name(t))} is ${t.done ? 'done' : 'open'} again.` };
  if (now && now.on !== t.on) return { label: `turn ${name(t)} ${t.on ? 'on' : 'off'} again`, told: `${cap(name(t))} is ${t.on ? 'on' : 'off'} again.` };
  if (now && now.title !== t.title) return { label: `change ${name(t)} back`, told: `${cap(name(t))} is called that again.` };
  return { label: `change ${name(t)} back`, told: `${cap(name(t))} is ${t.when && t.when.type !== 'timer' ? `${when(t.when)} again` : 'as before'}.` };
}

module.exports = { cards, turnCards, tasks };
