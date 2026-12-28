'use strict';
// Which field a text is meant for, and whether that one has the keyboard. A browser has three places to write that
// look alike: its own address bar, the box of "find on this page" and the search box of the site. A page that is
// still loading takes the cursor away, a shortcut is swallowed, a click goes missing. So before the first letter he
// looks at what has the keyboard. When it is another field than the one that was meant he goes there once more and
// looks again, and when that does not help he types nothing and says so.
const { isBrowser, toUrl } = require('./apps');
const { plain, short } = require('./outline');
const { Aborted, sleep } = require('./input');
const { placeIn, isIts, reallyThere, goInto } = require('./own-search');

const EDIT = 50004, LIST = 50003, DOCUMENT = 50030;
const LONG = 300; // a box with more in it is a document
const WROTE_MS = 5000; // so long after his last letter in a box the next ones belong there as well
const BESIDE_MS = 600; // so long his window may take to get the keyboard once it is in front again
const KEYS_MS = 30e3, CLICK_MS = 5000; // how long a shortcut and a click say where the cursor is meant to be
const ARRIVES_MS = 300, TAB_MS = 1000, AGAIN_MS = 450; // until the cursor is there: after a shortcut, in a new tab, and after going there once more
const BACK_MS = 350, BUSY_MS = 700, BLIND_MS = 1500; // after a click into a box; how much longer a busy program gets; and one that tells nothing at all
const BAR_PX = 130; // above this a browser has its tabs, its address and its bookmarks, and no page

const covers = (box, p) => Math.abs(p.x - box.x) <= (box.w + 8) / 2 && Math.abs(p.y - box.y) <= (box.h + 8) / 2;
const typed = (r) => !!r && (r.type === EDIT || r.type === LIST);

// What browsers call their own bar and their own search, in the languages that Bob is asked in most.
const BAR = /\b(?:address(?: and search)? bar|search or enter (?:web )?address|search with .{1,40} or enter address|location bar)\b|adressleiste|adress- und suchleiste|barre d.adresse|barra de direcciones|barra degli indirizzi|adresbalk|adres- en zoekbalk|barra de endere/i;
const BAR_ID = /^(?:omnibox|urlbar-input|addresseditbox)$/i;
const FINDS = /^(?:find(?: (?:in|on) (?:this )?page)?|search (?:in|on) (?:this )?page|(?:auf|in) (?:der |dieser )?seite suchen|suchen|rechercher(?: dans la page)?|buscar(?: en (?:la |esta )?p[aá]gina)?|trova(?: nella pagina)?|cerca(?: nella pagina)?|zoeken(?: op (?:de )?pagina)?|localizar(?: na p[aá]gina)?)$/i;
const SEARCHES = /\b(?:search|find|look ?up|filter|such\w*|rechercher?|buscar|cerca|trova|zoek\w*|pesquisar)\b/i;

/**
 * Which kind of field has the keyboard: 'address' and 'find' of a browser or a folder, a 'box' in a page or a
 * program, the 'page' itself with no box in it, something else of the browser's own ('bar'), or '' when it does not say.
 */
function zoneOf(now, w) {
  if (!now) return '';
  const name = (now.name || '').trim();
  if (now.inPage === true) return now.type === DOCUMENT ? 'page' : typed(now) || now.password ? 'box' : 'page';
  if (w && isBrowser(w)) {
    if (now.type === DOCUMENT) return 'page';
    if (typed(now) && (BAR.test(name) || BAR_ID.test(now.id || ''))) return 'address';
    if (now.inPage !== false) return ''; // it cannot tell what is the browser's and what is the page's
    if (!typed(now)) return 'bar';
    if (FINDS.test(name)) return 'find';
    // In a language that is not among these the bar is known by what it shows or by being so long, and the other box is a short one.
    return (now.value && ADDRESS(now.value.trim())) || now.w > 13 * now.h ? 'address' : 'find';
  }
  if (w?.exe === 'explorer' && typed(now) && BAR.test(name)) return 'address';
  if (now.type === DOCUMENT) return 'page';
  return typed(now) ? 'box' : '';
}

// Where a shortcut puts the cursor. What means one thing here and another there, as ctrl+k and ctrl+e do on many sites, is left out.
const WEB = { 'ctrl+l': 'address', 'alt+d': 'address', f6: 'address', 'ctrl+t': 'address', 'ctrl+n': 'address', 'ctrl+shift+n': 'address', 'ctrl+f': 'find', f3: 'find', '/': 'search' };
const FOLDER = { 'ctrl+l': 'address', 'alt+d': 'address', f4: 'address', 'ctrl+f': 'search', 'ctrl+e': 'search', f3: 'search' };
const NEW = new Set(['ctrl+t', 'ctrl+n', 'ctrl+shift+n']); // these bring an empty bar with them
const STAYS = /^(?:(?:ctrl|cmd)\+(?:shift\+)?(?:[acvxzy]|home|end|left|right|backspace|delete)|(?:shift\+)?(?:left|right|home|end|backspace|delete|space|insert)|volume\w+|playpause|nexttrack|prevtrack)$/;

const front = (bob) => bob.input.listWindows?.().find((w) => w.front) || null;

/** After a shortcut: what it was meant to put the cursor in. */
function keyed(bob, combo) {
  const keys = combo.join('+').toLowerCase();
  bob.marked = /^(?:ctrl|cmd)\+a$/.test(keys) ? Date.now() : 0; // the next letter takes the place of all that is there
  if (STAYS.test(keys)) return;
  bob.wrote = null;
  const w = front(bob), table = !w ? null : isBrowser(w) ? WEB : w.exe === 'explorer' ? FOLDER : null, place = placeIn(w);
  // A site with a shortcut of its own for it takes the key before the browser does.
  const own = !!place && keys === ((!isBrowser(w) && place.inApp) || place.keys);
  const kind = own ? 'site' : table?.[keys];
  bob.meant = kind ? { kind, keys, at: Date.now(), hwnd: String(bob.input.foreground?.() || ''), fresh: !!table && NEW.has(keys), ...(own && { place }) } : null;
}

/** What else he does with the screen puts the cursor somewhere new, so an earlier shortcut says nothing any longer. */
const moved = (bob) => void (bob.meant = null, bob.marked = 0, bob.wrote = null);

/** After text in a box of a page: what is typed next goes on in there, also when the browser's bar has got the cursor meanwhile. */
function wrote(bob, box) {
  const w = front(bob);
  bob.wrote = box.zone === 'box' && isBrowser(w) ? { kind: 'box', after: true, box, was: [], at: Date.now(), hwnd: String(bob.input.foreground?.() || '') } : null;
}

const ADDRESS = (s) => !/\s/.test(s) && (!!toUrl(s) || /^[a-z][\w+.-]*:(?:\/\/|\w)/i.test(s) || /^(?:%\w+%|[a-z]:)?\\/i.test(s) || /^shell:/i.test(s));
const CUT = /\s*(?:[,;]\s+|\.\s+|\b(?:and then|then|and)\s+)/i;

/**
 * What the wish itself says about where this text goes, or null. Only the part of the sentence that names the text
 * counts: "go to example.com and search for lamps" says one thing of the address and another of the lamps.
 */
function wished(bob, line) {
  const said = String(bob.request || bob.wish || ''), i = line && line.length <= 160 ? said.toLowerCase().lastIndexOf(line.toLowerCase()) : -1;
  if (i < 0) return null;
  const before = `${said.slice(0, i).split(CUT).at(-1)}`.replace(/["“'‘]\s*$/, '').trimEnd(), after = said.slice(i + line.length).replace(/^["”'’]/, '').split(CUT)[0];
  const at = /^\s*(?:in|into|in to|to|on|onto)\s+(?:the |my |its |that |this )?(?:\w+(?:'s)? )?(address|url|search|find)(?: and search)?[- ]?(?:bar|box|field)/i.exec(after)?.[1]?.toLowerCase();
  if (at) return at === 'address' || at === 'url' ? 'address' : at === 'find' ? 'find' : 'site';
  if (ADDRESS(line) && /\b(?:go to|open|visit|navigate to|load|take me to|pull up|bring up)(?: the (?:site|page|website|address))?$/i.test(before)) return 'address';
  if (!/\b(?:search|look|find|hunt)\b[^]*?(?:\bfor)?(?: (?:the|a|an|some)(?: words?| phrase| text)?)?$/i.test(before)) return null;
  if (/\b(?:this|the) page\b/i.test(before) || /^\s*(?:in|on) (?:this|the) page\b/i.test(after)) return 'find';
  // "Google it", "on the web" and a search in a new tab are for the browser's own bar.
  if (/\b(?:google|the web|the internet|online|new tab|address bar)\b/i.test(`${before} ${after}`) || /\b(?:google|the web|the internet|new tab)\b/i.test(said)) return null;
  return 'site';
}

/** The box that was clicked last, or that it was somewhere in the page. */
function clickedOn(bob, w) {
  const { clicked: c, pressed: p, input } = bob;
  if (!c || Date.now() - c.at > CLICK_MS || (input.injectedAt || 0) > c.at + 50) return null;
  const hit = p?.how === 'click' && p.at <= c.at + 5 && c.at - p.at < 3000 ? p.hit : null;
  if (hit?.type === EDIT && !hit.password) return { kind: 'box', box: hit, at: c.at, was: p.was || [] };
  if (!w || !isBrowser(w) || c.y === undefined) return null;
  const info = input.windowInfo?.(w.id);
  return info && c.y > (info.y || 0) + BAR_PX * (info.scale || 1) ? { kind: 'inside', at: c.at } : null;
}

/** Where this text is meant to go, or null when nothing says so and it is for whatever has the cursor. @param plainly by what he did, and not by what the wish says */
function meaning(bob, text, w = front(bob), plainly = false) {
  if (bob.batch?.activeField) return null; // a launcher, which is looked after in active-field.js
  const line = text.replace(/\n$/, '').trim(), hwnd = String(bob.input.foreground?.() || '');
  let m = bob.meant && Date.now() - bob.meant.at < KEYS_MS && (bob.meant.fresh || bob.meant.hwnd === hwnd) && !((bob.input.lastUserAt || 0) > bob.meant.at) ? bob.meant : null;
  const c = clickedOn(bob, w);
  if (c && !(m?.at > c.at)) m = c;
  const last = !m && bob.wrote && Date.now() - bob.wrote.at < WROTE_MS && bob.wrote.hwnd === hwnd && !((bob.input.lastUserAt || 0) > bob.wrote.at) ? bob.wrote : m;
  if (!w || !line || plainly) return last;
  const said = wished(bob, line), web = isBrowser(w), place = said === 'site' ? placeIn(w) : null;
  // "Search for lamps" in a shop is no question to Google, whichever shortcut was taken; an address is.
  if (place && !m?.fresh && (!m || m.kind === 'address') && !ADDRESS(line)) return { kind: 'site', place, by: 'wish' };
  if (web && said === 'find' && (!m || m.kind === 'address')) return { kind: 'find', by: 'wish' };
  if (web && said === 'address' && ADDRESS(line) && m?.kind !== 'address' && !(m?.kind === 'box' && BAR.test(m.box.name || ''))) return { kind: 'address', by: 'wish' };
  return last;
}

/** Whether what has the keyboard is what was meant. */
function fits(m, now, w) {
  if (!now) return false;
  const zone = zoneOf(now, w), web = !!w && isBrowser(w);
  switch (m.kind) {
    case 'address': return !zone ? now.inPage === undefined : zone === 'address' && (!m.fresh || now.value == null ? !now.long : /^(?:$|(?:chrome|edge|about|brave|vivaldi|opera)[:-]|chrome-extension:|moz-extension:)/i.test(now.value.trim()));
    // Some sites answer ctrl+f with a box of their own. One that merely had the cursor before is no box to find something in.
    case 'find': return zone === 'find' || (typed(now) && zone !== 'address' && zone !== 'bar' && !!m.was && !covers(m.was, now)) || (typed(now) && zone !== 'address' && zone !== 'bar' && (FINDS.test((now.name || '').trim()) || SEARCHES.test(now.name || ''))) || (!zone && typed(now));
    case 'search': return typed(now) && zone !== 'address' && zone !== 'find' && zone !== 'bar' && (web || SEARCHES.test(now.name || ''));
    case 'site': return isIts(m.place, now, web);
    case 'inside': return !['address', 'find', 'bar'].includes(zone);
    case 'box': {
      if (m.after) return !['address', 'find', 'bar'].includes(zone); // a page may hand the cursor on by itself
      if (typed(now) && covers(m.box, now)) return true;
      if (now.type === DOCUMENT) return false;
      if (['address', 'find', 'bar'].includes(zone)) return zoneOf({ ...m.box, inPage: undefined }, w) === zone;
      // One that has come up with the click takes over from it. One that was there before has only kept the cursor.
      return !(typed(now) && m.was.some((r) => r.type === EDIT && covers(r, now) && covers(now, r) && !covers(m.box, r)));
    }
    default: return true;
  }
}

const CALLED = { address: 'the address bar', find: 'the box of “find on this page”', search: 'the search box', inside: 'a box in the page' };
const called = (m) => (m.kind === 'site' ? `the search box of ${m.place.name}` : m.kind === 'box' ? `“${short(m.box.name || 'the box', 40)}”` : CALLED[m.kind]);
const HERE = { address: 'the address bar has it', find: 'the box of “find on this page” has it', page: 'the page itself has it', bar: 'something else of the browser has it' };

async function read(bob, signal, options) {
  const { share } = bob.input, beside = !!share?.active && !!share.stay;
  // While the user is at work in a window of their own on another monitor, see desk/share.js, it is their box that has the cursor.
  for (const end = Date.now() + BESIDE_MS; ; await sleep(20)) {
    if (beside) await share.stay(signal);
    const r = await bob.uia.focused?.({ value: true, most: LONG, ...options });
    if (signal?.aborted) throw new Aborted();
    if (!beside || (!share.away() && (!r || share.holds(r) || Date.now() >= end))) return r;
  }
}

/** Whether something else is at its place now. One with suggestions is a drop-down to Windows. */
const gone = async ({ uia }, box) => (await uia.lookAt?.(box.x, box.y, { ...box, ...(box.combo && { type: LIST }), value: undefined }))?.mine === false;

/** Puts the cursor back at the end of the box. @returns what then has it, or null when it does not go there */
async function back(bob, box, signal) {
  const { input, uia } = bob;
  if (await gone(bob, box)) return null;
  await input.click(box.x, box.y, { signal });
  let it = null;
  for (let end = Date.now() + BACK_MS, late = end + BUSY_MS; Date.now() < end; await sleep(15)) {
    it = await read(bob, signal, { patience: BUSY_MS });
    if (it && it.type === EDIT && covers(box, it)) break;
    if (!it && uia.focused) end = Math.min(late, Date.now() + BACK_MS); // too busy to answer, which says nothing yet
    it = null;
  }
  if (!it || it.password) return null;
  await input.combo(['end'], signal);
  return it;
}

/** Goes there once more, another way where there is one. @returns what has the keyboard, or null when there is no other way */
async function reach(bob, m, now, w, signal) {
  const { input } = bob, web = !!w && isBrowser(w), press = (keys) => input.combo(keys.split('+'), signal);
  if (m.kind === 'box') return back(bob, m.box, signal);
  if (m.kind === 'site') return goInto(bob, m.place, signal);
  // A second new tab would be one too many: in the first the bar is only a key away.
  if (m.kind === 'address') await press(web ? (m.keys === 'ctrl+l' ? 'alt+d' : 'ctrl+l') : 'alt+d');
  else if (!m.once && (m.kind === 'find' || (m.kind === 'search' && m.keys !== '/'))) await press(m.keys || 'ctrl+f');
  else return null;
  for (const end = Date.now() + AGAIN_MS; ; await sleep(15)) {
    now = await read(bob, signal, { where: true });
    if (fits(m, now, w) || Date.now() >= end) return now;
  }
}

/**
 * Right before the first letter: the field that this text is for has the keyboard, or nothing is typed.
 * @param opts.notes told to the model  @param opts.expect where it is meant to go, when that is known for certain
 * @returns what has the keyboard, with what is written in it
 */
async function ready(bob, text, { signal, notes = [], expect = null } = {}) {
  let w = front(bob), m = expect || meaning(bob, text, w);
  const where = !!m || (!!w && isBrowser(w)), home = String(bob.input.foreground?.() || '');
  let now = await read(bob, signal, where ? { where } : {});
  // A busy browser does not answer in time. That is no reason to type into it without knowing where.
  for (const end = Date.now() + BLIND_MS; !now && w && isBrowser(w) && bob.uia.focused && Date.now() < end; await sleep(15)) now = await read(bob, signal, { where: true, patience: BUSY_MS });
  // A title can say YouTube on a page that is not, and then the box of the site is no place to look for.
  if (m?.by === 'wish' && m.kind === 'site' && !fits(m, now, w) && !(await reallyThere(bob, m.place, w))) m = meaning(bob, text, w, true);
  // Where Windows tells nothing about any field, there is nothing to go by.
  if (!m || !bob.uia.focused || bob.uia.ready === false) return now;
  // A click has been waited for already, see agent.landed(). A shortcut or a new tab may still be on its way.
  for (const end = Date.now() + (m.kind === 'box' || m.by ? 0 : m.fresh ? TAB_MS : ARRIVES_MS); !fits(m, now, w) && Date.now() < end; ) {
    await sleep(15);
    now = await read(bob, signal, { where });
    if (m.fresh) w = front(bob);
  }
  if (!fits(m, now, w)) {
    const was = zoneOf(now, w), there = m.kind === 'inside' ? null : await reach(bob, m, now, w, signal);
    const same = m.fresh || String(bob.input.foreground?.() || '') === home;
    // After going into a box by hand the place counts, and not what was there before the click.
    if (!same || !there || !(m.kind === 'box' ? typed(there) && covers(m.box, there) : fits(m, there, w))) {
      throw Object.assign(new Error(`${called(m)} has not taken the cursor${HERE[was] && HERE[was] !== `${called(m)} has it` ? ` (${HERE[was]})` : ''}, so nothing was typed; look before going on`), { missing: true, waited: true });
    }
    now = there;
    notes.push(m.by === 'wish' && m.kind === 'site' ? `“Search” means ${called(m)} here, so the text went there and not into the address bar.` : `${called(m).replace(/^./, (c) => c.toUpperCase())} had not taken the cursor, so I went there once more before typing.`);
  }
  if (m === bob.meant) Object.assign(m, { fresh: false, at: Date.now() }); // what is typed next goes on in the same field
  return now;
}

module.exports = { ready, keyed, moved, wrote, meaning, wished, fits, zoneOf, front, read, back, gone, covers, EDIT, LONG, plain };
