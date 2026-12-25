// The card of what has come of files: each with a sheet in the colour of its kind, how large it is and how much that
// is of the rest. Names come from outside, so they go in as text and never as markup.
import { ICONS } from './icons.js';

const make = (tag, className, ...inside) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  el.append(...inside.filter((x) => x !== null && x !== undefined && x !== ''));
  return el;
};
const KINDS = new Set(['pdf', 'picture', 'sheet', 'csv', 'zip', 'folder', 'file']);

function sign(paths) {
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  for (const d of paths) svg.appendChild(document.createElementNS(NS, 'path')).setAttribute('d', d);
  return svg;
}

/** The end of a name tells the most, so a long one is cut before it. */
function name(said) {
  const s = String(said), dot = s.lastIndexOf('.'), at = dot > 0 && s.length - dot <= 6 ? dot : s.length, tail = Math.max(0, at - 5);
  const el = make('b', '', make('span', 'head', s.slice(0, tail)), make('span', 'tail', s.slice(tail)));
  el.title = s;
  return el;
}

export function files(card) {
  const row = (r, i) => {
    const kind = KINDS.has(r.kind) ? r.kind : 'file', part = Number(r.share);
    const el = make('li', `${kind}${r.from ? ' new' : ''}`,
      kind === 'folder' ? make('i', 'leaf', sign(ICONS.folder)) : make('i', 'leaf', make('span', '', String(r.ext || '').slice(0, 4))),
      make('div', 'what', name(r.name), r.about || r.from ? make('small', '', r.from ? `was ${r.from}` : r.about) : null),
      r.value || part > 0 ? make('div', 'much', r.value ? make('strong', '', r.value) : null, part > 0 ? make('i', 'share') : null) : null);
    el.querySelector('.leaf').setAttribute('aria-hidden', 'true');
    el.style.setProperty('--n', i);
    if (part > 0) el.style.setProperty('--share', Math.min(1, Math.max(0.02, part)));
    return el;
  };
  return make('div', `files${card.way === 'less' ? ' less' : ''}`, make('ul', '', ...card.rows.map(row)), card.more ? make('footer', '', `and ${card.more.toLocaleString('en-US')} more`) : null);
}
