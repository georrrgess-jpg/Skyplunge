'use strict';
// Lists that only make, or only fetch, what is in view: contacts, songs, mails, files in the cloud. What is further down has no name
// yet, so nobody finds it by name. Here the wheel is turned page by page as long as new names come, looking after each, instead of
// asking the model what to do next. When it is nowhere the list goes back to where it was.
const { plain } = require('./outline');
const { Aborted, sleep } = require('./input');

const PAGES = 24, MOST_MS = 6000, COMES_MS = 500; // so far, so long, and so long for what is still loading
const ROWS = 5; // fewer things below one another are no list
// Buttons, which stand in view or are not there. Nobody turns a list for them.
const COMMANDS = /^(?:ok|okay|yes|no|save|open|close|cancel|done|next|back|previous|continue|submit|send|delete|remove|add|new|create|edit|apply|accept|agree|search|find|share|download|upload|print|log ?in|sign ?(?:in|up|out)|menu|more|settings|options|help|home|play|pause|stop|start|try again|retry|refresh|reload|allow|deny|skip|install|update|finish|select all|copy|paste|undo|redo|reply|forward|archive|checkout|buy|pay|order)\b/;

const TURNS = new Set([50003, 50004, 50015, 50016]); // the wheel changes what these say, or they are boxes to write in

const middle = (some) => {
  const x0 = Math.min(...some.map((r) => r.x - r.w / 2)), x1 = Math.max(...some.map((r) => r.x + r.w / 2)), y0 = Math.min(...some.map((r) => r.y - r.h / 2)), y1 = Math.max(...some.map((r) => r.y + r.h / 2));
  return { x: Math.round((x0 + x1) / 2), y: Math.round((y0 + y1) / 2), h: y1 - y0 };
};

/** The rows of the longest list in view: things of one kind, one below the other, with the same left edge. */
function rowsOf(list) {
  const groups = new Map();
  for (const r of list?.items || []) {
    if (r.frame || !r.name || r.password || TURNS.has(r.type)) continue;
    const key = `${r.type} ${Math.round((r.x - r.w / 2) / 12)} ${r.front ? 1 : 0}`;
    groups.set(key, [...(groups.get(key) || []), r]);
  }
  const rows = [...groups.values()].filter((g) => g.length >= ROWS && new Set(g.map((r) => Math.round(r.y))).size >= ROWS).sort((a, b) => Number(!!b[0].front) - Number(!!a[0].front) || b.length * b[0].w - a.length * a[0].w)[0];
  return rows ? rows.sort((a, b) => a.y - b.y) : null;
}

/** Whether what is looked for would come before the first of them: -1, after the last: 1, or 0 when they are in no order. */
function order(rows, name) {
  const by = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }), names = rows.map((r) => r.name);
  const sorted = names.every((n, i) => !i || by(names[i - 1], n) <= 0);
  return !sorted ? 0 : by(name, names[0]) < 0 ? -1 : by(name, names.at(-1)) > 0 ? 1 : 0;
}

/** Whether it may be worth while to turn a list for these names. */
const worth = (list, names) => !!rowsOf(list) && names.every((n) => plain(n).length > 2 && !COMMANDS.test(plain(n)));

/**
 * @param look () => the thing, null when it is not there yet; throws when there are several
 * @param words also counts running text, for `scroll to`  @param list what is in view now
 * @returns { hit } or { told: how far he looked }
 */
async function further(bob, hwnd, names, look, { signal, list, words = false }) {
  const { uia, input } = bob, begun = Date.now(), end = begun + MOST_MS, rows = rowsOf(list), area = input.area?.(hwnd);
  if (!input.scroll || (!rows && !(words && area))) return { told: '' };
  const spot = rows ? middle(rows) : { x: Math.round(area.x + area.w / 2), y: Math.round(area.y + area.h / 2), h: area.h * 0.8 };
  const scale = input.windowInfo?.(hwnd)?.scale || 1, roomy = Math.max(1, Math.min(15, Math.round((spot.h * 0.8) / (100 * scale))));
  if (TURNS.has((await uia.at?.(spot.x, spot.y))?.type)) return { told: '' };
  const known = new Set(), theirs = () => (input.lastUserAt || 0) > begun, home = String(input.foreground());
  const read = async () => {
    uia.seen = null; // nothing is where it was
    const now = words ? await uia.surroundings?.(hwnd) : await uia.outline(hwnd, { patience: 700 });
    if (signal?.aborted) throw new Aborted();
    let fresh = 0;
    for (const r of now ? [...now.items, ...(words ? now.notes : [])] : []) if (!known.has(r.name)) known.add(r.name), fresh++;
    return { fresh, now, names: new Set((rowsOf(now) || []).map((r) => r.name)) };
  };
  const way = rows ? order(rows, names[0]) : 0;
  let last = '', pages = 0, page = roomy, was = await read();
  for (const turn of way < 0 ? [-1] : way > 0 ? [1] : [1, -1]) {
    let gone = 0;
    while (pages < PAGES && Date.now() < end) {
      if (theirs() || String(input.foreground()) !== home) return { told: `I stopped looking further ${turn > 0 ? 'down' : 'up'}, as the mouse was moved` };
      await input.scroll(spot.x, spot.y, turn * page, false, signal);
      input.mark?.();
      gone += turn * page;
      let got = null;
      for (const until = Date.now() + COMES_MS; !got?.fresh && Date.now() < until; ) await sleep(got ? 90 : 50), (got = await read());
      let hit = await look();
      if (!hit && page > 1 && got.fresh && was.names.size && got.names.size && ![...got.names].some((n) => was.names.has(n))) {
        // One notch goes further here than elsewhere, and some were passed over.
        const back = Math.ceil(page / 2);
        await input.scroll(spot.x, spot.y, -turn * back, false, signal);
        gone -= turn * back;
        page -= back;
        await sleep(60);
        got = { ...(await read()), fresh: 1 };
        hit = await look();
      }
      if (hit) return { hit };
      if (!got?.fresh) {
        if ([...(got?.names || [])].join() === [...was.names].join()) gone -= turn * page; // it stood at its end and has not moved
        break;
      }
      was = got;
      pages++;
      last = (rowsOf(got.now) || []).at(turn > 0 ? -1 : 0)?.name || last;
    }
    if (theirs()) break;
    if (gone) await input.scroll(spot.x, spot.y, -gone, false, signal), await sleep(60), (was = await read());
  }
  return { told: pages ? `I turned ${pages} page${pages > 1 ? 's' : ''} of the list${last ? `, as far as “${last.slice(0, 40)}”` : ''}, and went back; use its search box` : '' };
}

module.exports = { further, worth, rowsOf, order };
