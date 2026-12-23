// The cards of answers from the internet: a score, the games of a day, a sum of money, the news.
// Whatever stands on them comes from outside, so it goes in as text and never as markup.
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

const CARDS = { score, games, money, news };
/** Fills the place for it in the bar. @returns whether this is one of these cards */
export function drawLive(host, card) {
  const fn = Object.hasOwn(CARDS, card?.type || '') ? CARDS[card.type] : null;
  host.replaceChildren(...(fn ? [fn(card)] : []));
  return !!fn;
}
