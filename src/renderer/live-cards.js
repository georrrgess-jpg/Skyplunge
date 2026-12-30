// The cards of answers from the internet: a score, the games of a day, a sum of money, the news. What jobs have brought.
// And what Bob has changed about himself.
// Whatever stands on them comes from outside, so it goes in as text and never as markup.
import { sign } from './signs.js';
import { svg } from './icons.js';
import { files } from './file-cards.js';

const make = (tag, className, ...inside) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  el.append(...inside.filter((x) => x !== null && x !== undefined && x !== ''));
  return el;
};

const hex = (c) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : '');
/** Dark or light letters, whichever can be read on it. */
export function onColour(c) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.24 ? '#141519' : '#ffffff';
}

function badge(team) {
  const el = make('span', 'crest', String(team.short || '').slice(0, 4)), c = hex(team.colour);
  if (c) Object.assign(el.style, { background: c, color: onColour(c) });
  el.setAttribute('aria-hidden', 'true');
  return el;
}

const known = (n) => n !== null && n !== undefined;
function score(card) {
  const side = (key) => {
    const t = card[key], lost = card.won && card.won !== key;
    return make('div', `side ${key}${lost ? ' lost' : ''}`, badge(t), make('div', 'who', make('b', '', t.name), make('small', '', t.record)), known(t.score) ? make('span', 'points', String(t.score)) : null);
  };
  const live = card.state === 'live', what = make('span', 'when', live ? make('i', 'lamp') : null, card.detail);
  const el = make('div', `score ${card.state}`, side('away'), make('div', 'middle', known(card.home.score) ? null : make('span', 'at', 'at'), what, make('small', '', card.league)), side('home'));
  for (const key of ['away', 'home']) if (hex(card[key].colour)) el.style.setProperty(`--${key}`, hex(card[key].colour));
  return el;
}

function games(card) {
  const row = (g) => {
    const side = (key) => make('span', `team${g.won && g.won !== key ? ' lost' : ''}`, badge(g[key]), make('b', '', g[key].name), known(g[key].score) ? make('span', 'points', String(g[key].score)) : null);
    return make('li', g.state, side('away'), side('home'), make('span', 'when', g.state === 'live' ? make('i', 'lamp') : null, g.detail));
  };
  return make('div', 'games', make('header', '', make('b', '', card.league), card.more ? make('small', '', `and ${card.more} more`) : null), make('ul', '', ...card.games.map(row)));
}

const money = (card) => make('div', 'money', make('div', 'from', make('b', '', card.from), make('small', '', card.fromName)), make('i', 'to', '='), make('div', 'into', make('b', '', card.to), make('small', '', card.toName)), make('span', 'source', card.source));

const news = (card) => make('div', 'news', make('ol', '', ...card.items.map((t) => make('li', '', t))), make('span', 'source', card.source));

/** Something he made: its picture, with what, and how good it is */
function thing(item) {
  const img = /^data:image\/(?:png|jpeg);base64,/.test(item.picture || '') ? make('img') : null, rated = Number.isFinite(item.score);
  if (img) {
    img.onload = () => img.classList.toggle('whole', img.naturalWidth < img.naturalHeight * 1.45); // a poster is not cut
    Object.assign(img, { src: item.picture, alt: '' });
  }
  return make('div', 'thing', img, item.about || rated ? make('footer', '', make('span', '', item.about || ''), rated ? make('strong', '', `${Number.isInteger(item.score) ? item.score : item.score.toFixed(1)} out of 10`) : null) : null);
}

/** What jobs have brought: the heart of one, or a line for each of several */
function jobs(card) {
  const line = (l) => make('div', `brought${l.best ? ' best' : ''}`, make('span', '', l.text), l.best ? make('em', '', l.best) : null, l.more ? make('strong', '', l.more) : null);
  return make('div', 'jobs-done', ...card.items.map((item, i) => {
    const el = make('section', item.state === 'done' ? '' : 'bad', make('header', '', sign(item.state === 'done' ? 'done' : 'failed'), make('b', '', item.title)), ...(item.kind === 'craft' ? [thing(item)] : []), ...item.lines.map(line));
    el.dataset.kind = item.kind;
    el.style.setProperty('--n', i);
    return el;
  }));
}

/** What Bob has changed about himself: how it was, how it is. Or how he is set, or a look that is only shown. */
function changed(card) {
  const dot = (c) => {
    const el = make('i', 'dot');
    el.style.background = hex(c);
    el.setAttribute('aria-hidden', 'true');
    return el;
  };
  if (card.look) {
    const el = make('div', 'changed trying', make('span', 'dots', ...(card.colours || []).filter(hex).map(dot)), make('div', '', make('b', '', card.look), make('small', '', 'Just trying it on')));
    if (card.ms) {
      const left = make('i', 'left');
      left.style.animationDuration = `${card.ms}ms`;
      left.setAttribute('aria-hidden', 'true');
      el.append(left);
    }
    return el;
  }
  const value = (words, colour, className) => make('span', className, hex(colour) ? dot(colour) : null, words);
  const row = (r, i) => {
    const arrow = make('span', 'to');
    arrow.innerHTML = svg('chevron');
    arrow.setAttribute('aria-label', 'now');
    arrow.setAttribute('role', 'img');
    const el = make('div', 'row', make('span', 'name', r.name), make('span', 'values', r.was === undefined ? null : value(r.was, r.from, 'was'), r.was === undefined ? null : arrow, value(r.now, r.to, 'now')));
    el.style.setProperty('--n', i);
    return el;
  };
  return make('div', `changed${card.rows.length === 1 ? ' one' : ''}`, ...card.rows.map(row), card.more ? make('small', '', `and ${card.more} more`) : null);
}

/** What a critic says of a thing: the number, a bar for each point, what to better first, and the versions side by side. */
function critic(card) {
  const bar = (p, i) => {
    const track = make('i', 'track', make('i')), el = make('li', p.score < 5 ? 'low' : p.score >= 8 ? 'high' : '', make('span', '', p.name), track, make('b', '', p.words));
    track.setAttribute('aria-hidden', 'true');
    track.firstChild.style.width = `${Math.max(3, Math.min(100, p.score * 10))}%`;
    el.style.setProperty('--n', i);
    if (p.why) el.title = p.why;
    return el;
  };
  const picture = (p) => {
    const img = Object.assign(document.createElement('img'), { src: /^data:image\/(?:png|jpeg|webp);base64,/.test(p.url) ? p.url : '', alt: p.label || card.title || '' });
    return make('figure', '', img, p.label || p.score ? make('figcaption', '', make('span', '', p.label), p.score ? make('b', '', p.score) : null) : null);
  };
  const wrong = (f) => make('li', '', f.place ? make('b', '', `${f.place}: `) : null, f.what, f.fix ? make('small', '', f.fix) : null);
  return make('div', 'critic',
    make('header', '', make('div', '', make('b', '', card.title), make('small', '', card.note)), card.score ? make('strong', '', card.score, make('small', '', '/10')) : null),
    card.pictures?.length ? make('div', `versions${card.pictures.length === 1 ? ' one' : ''}`, ...card.pictures.map(picture)) : null,
    card.points?.length ? make('ul', 'points', ...card.points.map(bar)) : null,
    card.findings?.length ? make('ol', 'wrong', ...card.findings.map(wrong)) : null);
}

const CARDS = { score, games, money, news, jobs, files, changed, critic };
/** Fills the place for it in the bar. @returns whether this is one of these cards */
export function drawLive(host, card) {
  const fn = Object.hasOwn(CARDS, card?.type || '') ? CARDS[card.type] : null;
  host.replaceChildren(...(fn ? [fn(card)] : []));
  return !!fn;
}
