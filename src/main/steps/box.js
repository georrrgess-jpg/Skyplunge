'use strict';
// What lies on top of the window that he works in, told in words. A step that finds a box in its way says what the box asks and
// what can be pressed there, so that the next reply can deal with it at once instead of having to find that out first.
const { short } = require('../outline');
const { tame } = require('../outside');

const BUTTON = 50000, CORNER = /^(?:close|minimi[sz]e|maximi[sz]e|restore|help|x)$/i;
const BUSY = /\b(?:loading|please wait|one moment|working on it|saving|searching|connecting|preparing|processing|just a (?:moment|second))\b|\d ?%|…$|\.\.\.$/i;

/** @returns { says, buttons, key } or null when nothing lies there that asks something  @param list an outline */
function asks(list) {
  const top = (list?.items || []).filter((r) => r.front && r.name && !r.password), buttons = top.filter((r) => r.type === BUTTON && !CORNER.test(r.name.trim()) && !r.off);
  if (!buttons.length) return null;
  const says = [...(list.headings || []), ...(list.notes || [])].filter((n) => n.front && n.name).map((n) => n.name.trim()).filter((n, i, all) => all.indexOf(n) === i).join(' ');
  return { says, busy: BUSY.test(says), buttons, key: `${says}|${top.map((r) => r.name).join('|')}` };
}

const told = ({ says, buttons }) => `${says ? `<<<${tame(short(says, 160))}>>> ` : ''}(${tame(buttons.slice(0, 5).map((r) => short(r.name, 40)).join(' | '))})`;

/** " It says <<<…>>> (Keep both | Replace)." for the end of an error, or ''. */
async function onTop(bob) {
  const { uia, input } = bob;
  const list = await Promise.resolve(uia.outline?.(input.foreground(), { patience: 500 })).catch(() => null), box = asks(list);
  return box ? `. On top lies a box: ${told(box)}` : '';
}

module.exports = { asks, told, onTop };
