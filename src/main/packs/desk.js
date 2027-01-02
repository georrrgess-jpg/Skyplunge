'use strict';
// Lets the model put windows and tabs where they belong with one line instead of dragging
// them. What people usually say, such as "put Chrome on the left monitor", never gets this
// far: ../desk/skill.js does that on this PC.
const { placeOf } = require('../desk/places');

const WAYS = /^(?:bigger|smaller|wider|narrower|taller|shorter|restore)$/i;
const parts = (s) => s.split('|').map((x) => x.trim()).filter(Boolean);
const TABS = { out: 'tabout', join: 'tabjoin', beside: 'tabside', others: 'tabs', duplicates: 'tabs', pin: 'tabs', unpin: 'tabs', mute: 'tabs', unmute: 'tabs', move: 'tabs' };

/** Finds the windows that a line names. @returns things as in ../desk/phrases.js */
const named = (names) => names.map((name) => {
  if (/^(?:this|front|it)$/i.test(name)) return { here: true };
  const w = pack.desk.find(name);
  if (!w) throw new Error(`no window called "${name}" is open; open it first`);
  return w;
});
async function told(cmd, r, { batch, signal }) {
  if (!pack.desk) throw new Error('windows cannot be moved here');
  const done = await pack.desk.run(r, signal);
  batch.notes.push(done?.answer || 'There was nothing to put back.');
  batch.touched = true;
}

const pack = (module.exports = {
  desk: null, // { find(name), run(r, signal) }, from ../parts/desk
  order: 44,
  when: /\bother way (?:a)?round\b|\bsee (?:them )?both(?: windows| of them)?[.!]?$|\bboth windows\b|\bwindow\b.{0,40}\b(?:small|smaller|big|bigger|wide|wider|gone)\b|\b(?:more|bit of) (?:room|space) for\b|\b(?:monitors?|displays?|(?:other|left|right|second|third|main|laptop|big) (?:screen|one)|screens|side by side|split|next to (?:each|it|this|that)|beside|snap|(?:move|arrange|resize|swap|tile|put|drag) .{0,40}\b(?:windows?|tabs?|left|right|corner|half|screen)|(?:windows?|tabs?) .{0,30}(?:move|arrange|next to|beside|bigger|smaller)|compare|multitask|(?:duplicate|other) tabs?|(?:pin|mute|separate|own) .{0,20}(?:tab|window))\b/i,
  section: `# Windows, monitors and tabs
Exact and at once, so never drag a window or tab for these and never use win+arrows.
open NAME on main                     or left, right, 2, other, cursor (where they were pointing); pages too
arrange NAME | right half, main       also thirds, two thirds, corners, centre, max, min, restore, bigger, smaller; NAME this: the one in front; part or monitor may be left out
arrange split NAME | NAME | on 2      2 to 4 windows side by side
arrange swap NAME | NAME
arrange grid on 2                     all windows there; also only NAME | NAME, the rest put away; top NAME, always in front, untop NAME
arrange back                          undo it
tabs out NAME | left                  into its own window; also join, beside NAME | NAME, others, duplicates, pin, mute
tabs move NAME | first                also last, 3, before NAME, after NAME: its place in the row; first is behind the pinned ones`,
  ops: {
    arrange: {
      hands: true,
      parse(rest) {
        // Things that Bob has made himself are written with a colon.
        if (/^[^|:]+: *\S/.test(rest) && !rest.includes('|')) throw new Error('arrange is for windows: arrange NAME | left half, main. For what you have made yourself: place NAME: left');
        const said = rest.trim(), how = /^(split|swap)\s+(.+)$/i.exec(said);
        if (/^(?:back|undo)$/i.test(said)) return { how: 'back' };
        const all = /^(grid|only|top|untop)\b\s*(.*)$/i.exec(said), way = all?.[1].toLowerCase();
        if (all && !/^\|/.test(all[2]) && !(way !== 'only' && all[2].includes('|'))) {
          const names = parts(all[2]), to = way === 'grid' && all[2] ? placeOf(all[2])?.to : undefined;
          if (way === 'grid' ? all[2] && !to : !names.length) throw new Error('arrange grid on 2, arrange only NAME | NAME, arrange top NAME');
          return { how: way, names: way === 'grid' ? [] : names, to };
        }
        const list = parts(how ? how[2] : said), at = list.length > 1 && /^(?:on|to|at) /i.test(list.at(-1)) ? placeOf(list.at(-1)) : null;
        if (how) {
          const names = at ? list.slice(0, -1) : list;
          if (names.length < 2 || names.length > 4 || (/swap/i.test(how[1]) && names.length > 2)) throw new Error('arrange split NAME | NAME, with 2 to 4 windows');
          return { how: how[1].toLowerCase(), names, to: at?.to };
        }
        const [name, where = ''] = list;
        if (list.length !== 2) throw new Error('write it like: arrange NAME | left half, main');
        if (WAYS.test(where)) return { how: 'size', names: [name], way: where.toLowerCase() };
        const place = placeOf(where, pack.desk?.names() || []) || (/^min(?:imi[sz]e)?$/i.test(where) ? { spot: 'min' } : null);
        if (!place) throw new Error(`"${where}" is no place; say left half, top right, right third, centre, max, and main, left, 2, other or cursor for the monitor`);
        return { how: 'put', names: [name], ...place };
      },
      describe: ({ how, names = [] }) => ({ split: 'Putting them side by side', swap: 'Swapping them', back: 'Putting it back', grid: 'Laying out your windows', only: 'Putting the others away' }[how] || `Moving ${/^(?:this|it|front)$/i.test(names[0]) ? 'the window' : names[0]}`),
      async run(agent, cmd, about) {
        const { how, names = [], to, spot, way } = cmd;
        if (how === 'back') return told(cmd, { act: 'undo' }, about);
        if (how === 'grid') return told(cmd, { act: 'grid', to }, about);
        const things = named(names);
        if (how === 'only') return told(cmd, { act: 'only', keep: things }, about);
        if (/top$/.test(how)) return told(cmd, { act: 'top', on: how === 'top', what: things[0] }, about);
        if (how === 'size') return told(cmd, { act: 'size', way, what: things[0] }, about);
        return told(cmd, how === 'put' ? { act: 'put', things: [{ ...things[0], to, spot }] } : { act: how, things, to }, about);
      },
    },
    tabs: {
      hands: true,
      parse(rest) {
        const [, how = '', more = ''] = /^(\w+)\s*(.*)$/s.exec(rest.trim()) || [], act = TABS[how.toLowerCase()], list = parts(more);
        if (!act) throw new Error('tabs out, join, beside, others, duplicates, pin, unpin, mute, unmute or move');
        if (/^move$/i.test(how)) {
          const where = (list[1] || '').replace(/^(?:to )?(?:the )?/i, ''), by = /^(before|after|behind)\s+(.+)$/i.exec(where), place = by ? { [/^before/i.test(by[1]) ? 'before' : 'after']: by[2] } : /^(?:first|front|start)/i.test(where) ? 'first' : /^(?:last|end)/i.test(where) ? 'last' : Number(where) || null;
          if (!place) throw new Error('tabs move NAME | first, or last, 3, before NAME, after NAME');
          return { act, how: 'move', name: (list[0] || '').replace(/^this(?: tab)?$/i, ''), place };
        }
        if (act === 'tabside') {
          if (list.length !== 2) throw new Error('tabs beside NAME | NAME');
          return { act, a: list[0].replace(/^this$/i, ''), b: list[1].replace(/^this$/i, '') };
        }
        const place = act === 'tabout' && list[1] ? placeOf(list[1]) : null;
        if (act === 'tabout' && list[1] && !place) throw new Error(`"${list[1]}" is no place`);
        return { act, how: how.toLowerCase(), name: (list[0] || '').replace(/^this(?: tab)?$/i, ''), ...place };
      },
      describe: ({ act, how }) => (act === 'tabs' ? `Tabs: ${how}` : 'Moving the tab'),
      run: (agent, cmd, about) => told(cmd, cmd, about),
    },
  },
});
