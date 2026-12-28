'use strict';
// The search box that a site or a program has itself. "Search for lamps" with a shop in front means the box of the
// shop, and not the browser's address bar, which would ask Google. Here is what that box is called, which shortcut
// leads into it, and how he gets there: he only says that he is in it once he has seen the cursor there.
const { isBrowser, ofSite } = require('./apps');
const { pageTitle } = require('./guides');
const { plain, short } = require('./outline');
const { Aborted, sleep } = require('./input');

const EDIT = 50004, LIST = 50003, BUTTON = 50000;
const BOXES = new Set([EDIT, LIST]);
const typed = (r) => !!r && BOXES.has(r.type) && !r.password;
const missing = (text) => Object.assign(new Error(text), { missing: true, waited: true });

/**
 * box: what the box may be called, plainly written; `names` is what it is looked for by.
 * keys: a shortcut that leads there, and `inApp` another one in the program of that name. The bare "/" is only pressed while no box has the cursor, or it would be typed.
 * live: it finds while one types, and Enter would open the first of them.
 * find: this one looks through the page or document that is open, and not through all there are.
 */
const PLACES = [
  { key: 'youtube', name: 'YouTube', host: /(?:^|\.)youtube\.com$/, box: /^search$/, names: ['Search'], keys: '/' },
  { key: 'amazon', name: 'Amazon', host: /(?:^|\.)amazon\.[a-z.]+$/, title: /^amazon\b|(?:^|[-–—|:] )amazon(?:\.[a-z.]+)?$/i, box: /^search(?: amazon\b.*)?$/, names: ['Search Amazon', 'Search'] },
  { key: 'gmail', name: 'Gmail', host: /^mail\.google\.com$/, box: /^search (?:in )?mail/, names: ['Search mail', 'Search in mail'], keys: '/' },
  { key: 'google drive', name: 'Google Drive', host: /^drive\.google\.com$/, box: /^search in drive|^search$/, names: ['Search in Drive'], keys: '/' },
  { key: 'google docs', name: 'this document', host: /^docs\.google\.com$/, title: /[-–] Google (?:Docs|Sheets|Slides)$/i, box: /^find\b|^search (?:in|for|this)/, names: ['Find in document', 'Find in sheet', 'Find in slides'], keys: 'ctrl+f', find: true },
  { key: 'google maps', name: 'Google Maps', host: /(?:^|\.)google\.[a-z.]+$/, box: /^search google maps/, names: ['Search Google Maps'] },
  { key: 'google', name: 'Google', host: /(?:^|\.)google\.[a-z.]+$/, title: /^google$|[-–] google search$/i, box: /^search\b/, names: ['Search'], keys: '/' },
  { key: 'github', name: 'GitHub', host: /(?:^|\.)github\.com$/, title: /^github\b|[·|] github$/i, box: /^search\b/, names: ['Search or jump to'], keys: '/' },
  { key: 'reddit', name: 'Reddit', host: /(?:^|\.)reddit\.com$/, title: /^reddit\b|: reddit$|[-–|] reddit$/i, box: /^search\b|^find anything/, names: ['Search Reddit', 'Find anything', 'Search'] },
  { key: 'wikipedia', name: 'Wikipedia', host: /(?:^|\.)wikipedia\.org$/, box: /^search\b/, names: ['Search Wikipedia'] },
  { key: 'netflix', name: 'Netflix', host: /(?:^|\.)netflix\.com$/, box: /^search\b|^titles people genres/, names: ['Search', 'Titles, people, genres'] },
  { key: 'ebay', name: 'eBay', host: /(?:^|\.)ebay\.[a-z.]+$/, box: /^search\b/, names: ['Search for anything'] },
  { key: 'spotify', name: 'Spotify', exe: /^spotify$/, host: /^open\.spotify\.com$/, title: /^spotify\b|[-–|•] spotify\b/i, box: /what do you want to (?:play|listen)|^search\b/, names: ['What do you want to play?', 'Search'], keys: 'ctrl+k', inApp: 'ctrl+l' },
  { key: 'linkedin', name: 'LinkedIn', host: /(?:^|\.)linkedin\.com$/, box: /^search\b/, names: ['Search'], keys: '/' },
  { key: 'twitter', name: 'X', host: /^(?:x|twitter)\.com$/, title: /\/ (?:x|twitter)$/i, box: /^search\b/, names: ['Search query', 'Search'], keys: '/' },
  { key: 'facebook', name: 'Facebook', host: /(?:^|\.)facebook\.com$/, box: /^search\b/, names: ['Search Facebook'], keys: '/' },
  { key: 'pinterest', name: 'Pinterest', host: /(?:^|\.)pinterest\.[a-z.]+$/, box: /^search\b/, names: ['Search'] },
  { key: 'twitch', name: 'Twitch', host: /(?:^|\.)twitch\.tv$/, box: /^search\b/, names: ['Search Input', 'Search'] },
  { key: 'etsy', name: 'Etsy', host: /(?:^|\.)etsy\.com$/, box: /^search\b/, names: ['Search for anything'] },
  { key: 'walmart', name: 'Walmart', host: /(?:^|\.)walmart\.[a-z.]+$/, title: /^walmart\b|walmart(?:\.[a-z.]+)?$/i, box: /^search\b/, names: ['Search'] },
  { key: 'imdb', name: 'IMDb', host: /(?:^|\.)imdb\.com$/, box: /^search\b/, names: ['Search IMDb'] },
  { key: 'stack overflow', name: 'Stack Overflow', host: /(?:^|\.)stackoverflow\.com$/, box: /^search\b/, names: ['Search'] },
  { key: 'files', name: 'this folder', exe: /^explorer$/, box: /^search\b/, names: ['Search'], keys: 'ctrl+f' },
  { key: 'settings', name: 'Settings', title: /^settings$/i, exe: /^(?:systemsettings|applicationframehost)$/, box: /^(?:search|find a setting)/, names: ['Find a setting', 'Search box'], keys: 'ctrl+e' },
  { key: 'store', name: 'the Microsoft Store', title: /^microsoft store$/i, exe: /^(?:winstore\.app|applicationframehost)$/, box: /^search\b/, names: ['Search apps, games, movies, and more', 'Search'], keys: 'ctrl+e' },
  { key: 'teams', name: 'Teams', exe: /^(?:ms-)?teams$/, box: /^search\b|^look for/, names: ['Search'], keys: 'ctrl+e' },
  { key: 'whatsapp', name: 'WhatsApp', exe: /^whatsapp(?:\.root)?$/, title: /^whatsapp$/i, box: /^search\b/, names: ['Search', 'Search or start a new chat'], keys: 'ctrl+f', live: true },
];

const PRIVATE = /\b(?:incognito|inprivate|private brows\w*)\b/i;

/** The site or program with a search box of its own that is in this window, or null. */
function placeIn(w) {
  if (!w || w.minimized || PRIVATE.test(w.title || '')) return null;
  const exe = (w.exe || '').toLowerCase().replace(/\.exe$/, ''), title = w.title || '';
  if (!isBrowser(w)) return PLACES.find((p) => p.exe?.test(exe) && (!/^applicationframehost$/.test(exe) || p.title.test(title)) && !(p.key === 'files' && /^(?:program manager|run|)$/i.test(title))) || null;
  // "YouTube - Google Search" is about YouTube, "Highlights - YouTube" is on it.
  const page = pageTitle(title).replace(/^\(\d+\+?\)\s*/, '').trim();
  const at = PLACES.filter((p) => p.host && (p.title ? p.title.test(page) : ofSite(page, p.name) && !/ [-–—] google search$/i.test(page)));
  return at.find((p) => page.toLowerCase().endsWith(p.key)) || at[0] || null;
}

/** Whether this is the box that a place searches with. */
const isOwn = (place, now) => typed(now) && now.inPage !== false && place.box.test(plain(now.name || ''));
/** The same for a program, which has no page around it. */
const isIts = (place, now, web) => (place.at ? typed(now) && near(place.at, now) : web ? isOwn(place, now) : typed(now) && place.box.test(plain(now.name || '')));
const near = (a, b) => Math.abs(a.x - b.x) <= (a.w + 8) / 2 && Math.abs(a.y - b.y) <= (a.h + 8) / 2;

/** The search boxes that are to be seen in what is in front, from top to bottom, but for those of the browser itself. */
async function boxesIn(bob, signal) {
  const { uia, input } = bob, w = input.listWindows().find((x) => x.front), info = w && isBrowser(w) ? input.windowInfo(w.id) : null;
  const list = await uia.outline?.(input.foreground(), { patience: 900 });
  if (signal?.aborted) throw new Aborted();
  const top = info ? (info.y || 0) + 100 * (info.scale || 1) : -Infinity;
  return (list?.items || []).filter((r) => typed(r) && !r.off && r.y > top && /\b(?:search|find|filter|suche\w*|rechercher|buscar|cerca|zoeken)\b/i.test(r.name || '')).sort((a, b) => a.y - b.y || a.x - b.x);
}

/** Whether the address in the bar is really that of the site which the title speaks of. */
async function reallyThere(bob, place, w) {
  if (!place.host || !isBrowser(w) || !bob.uia.address) return true;
  const said = await Promise.resolve(bob.uia.address(w.id, bob.input.windowInfo(w.id))).catch(() => null);
  if (said?.hidden) return false;
  const host = /^(?:[a-z]+:\/\/)?(?:www\.)?([^/?#:\s]+\.[^/?#:\s]+)/i.exec(said?.address || '')?.[1]?.toLowerCase();
  return !host || place.host.test(host);
}

/**
 * Puts the cursor into the search box of what is in front, and looks whether it is there.
 * @returns what has the keyboard then
 */
async function goInto(bob, place, signal) {
  const { uia, input } = bob, w = input.listWindows().find((x) => x.front), web = !!w && isBrowser(w), home = String(input.foreground?.());
  const look = async () => {
    const now = await uia.focused?.({ value: true, most: 300, where: true });
    if (signal?.aborted) throw new Aborted();
    if (String(input.foreground?.()) !== home) throw missing('another window came to the front, so nothing was typed');
    return now;
  };
  const wait = async (ms) => {
    for (const end = Date.now() + ms; ; await sleep(15)) {
      const now = await look();
      if (isIts(place, now, web)) return now;
      if (Date.now() >= end) return null;
    }
  };
  let now = await look();
  if (isIts(place, now, web)) return now;
  const keys = (!web && place.inApp) || place.keys;
  if (keys && !(keys === '/' && (typed(now) || now?.password || !now))) {
    await input.combo(keys.split('+'), signal);
    if ((now = await wait(350))) return now;
  }
  // By its name, as somebody would who does not know the shortcut. Required here, as aim.js types nothing itself.
  const { hitIt, locate } = require('./aim');
  if (place.at) {
    await hitIt(bob, async () => place.at, 'click', { signal });
    if ((now = await wait(600))) return now;
    throw missing(`${place.name} has not taken the cursor, so nothing was typed`);
  }
  // The browser's own bar has the word search in its name too, and lies above every page.
  const info = web ? input.windowInfo?.(w.id) : null, page = (hit) => {
    if (info && hit.y < (info.y || 0) + 100 * (info.scale || 1)) throw missing('only the bar of the browser is called that');
    return hit;
  };
  const find = (again) => locate(bob, place.names, signal, { types: BOXES, again, patience: 900 }).then(page);
  let hit = null;
  try {
    hit = await hitIt(bob, find, 'click', { signal });
  } catch (e) {
    if (!e.missing) throw e;
    // Some only have a button with a magnifying glass, and the box comes with it.
    hit = await hitIt(bob, (again) => locate(bob, ['Search'], signal, { types: new Set([BUTTON]), exact: true, again, patience: 300 }).then(page), 'click', { signal }).catch((e2) => {
      throw e2.missing ? missing(`I can’t find the search box of ${place.name}, so nothing was typed`) : e2;
    });
  }
  now = await wait(600);
  if (!now) throw missing(`the search box of ${place.name}${hit?.name ? ` (“${short(hit.name, 40)}”)` : ''} has not taken the cursor, so nothing was typed`);
  return now;
}

module.exports = { PLACES, placeIn, isIts, reallyThere, goInto, boxesIn };
