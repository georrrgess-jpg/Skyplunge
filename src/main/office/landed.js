'use strict';
// Sure writing: a text that Bob puts into a document or a mail in the window lands in the one that was meant, in its
// body, and is there whole afterwards. Pasting tells nobody whether it worked: another tab may have come forward in
// the same window, the cursor may be in the box for a comment, a busy page takes half of it or takes it twice.
//   before  the document (by its address, as two new ones have the same title), the box with the cursor, what is
//           selected, and whether it may be written in at all
//   after   what stands before the cursor is read back and compared. In Google Docs, which draws its text, only that is
//           selected and copied, and the cursor goes back to where it was; elsewhere Windows tells it
// What is missing is added at its place, what came twice is taken back. All of it is done here: nothing of it reaches the
// model as long as it is well, and one line when it is not.
const { appOf, pageTitle } = require('../guides');
const { isBrowser } = require('../apps');
const { Aborted, sleep } = require('../input');
const { toRich } = require('../markup');
const { toEditor } = require('./editor');
const { MARKS } = require('../clip');
const essay = require('./essay');

const GOOGLE = new Set(['gdocs', 'gsheets', 'gslides']);
const CELLS = new Set(['gsheets', 'excelweb']); // desktop Excel forgets the clipboard with the esc that ends a copy
const MAIL = new Set(['gmail', 'outlook', 'outlookweb']);
const SHEETED = new Set(['gdocs', 'word', 'lowriter']); // where ctrl+enter is a new page
const PAPERS = new Set(['gdocs', 'word', 'lowriter', ...CELLS, ...MAIL]);
const EDIT = 50004, DOCUMENT = 50030;
const FEW = 8, SEVERAL = 40; // paragraphs that are selected one by one; letters below which "twice" may well be meant
const BUSY_MS = 4000; // so long a page may work on what was pasted before it hears the next key
const LATE_MS = 450, READY_MS = 2500, FRESH_MS = 15e3, READ_MS = 1500;

const books = new WeakMap(); // Bob -> what is known of the document he writes in
function bookOf(bob) {
  if (!books.has(bob)) books.set(bob, { place: null, open: true, told: false, tail: null, last: '', doubt: null, opened: 0 });
  return books.get(bob);
}
const short = (s, n = 50) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const minds = (bob) => PAPERS.has(appOf(bob.front()));

// --- which document --------------------------------------------------------------------------------

/** What an address says about which document it is: { id, tab }, or null. A tab of its own in a document is a place of its own. */
function docOf(address) {
  const s = String(address || '');
  const mail = /mail\.google\.com\/mail\/u\/(\d+)/.exec(s);
  if (mail) return { id: `mail ${mail[1]}`, tab: '' };
  const m = /docs\.google\.com\/(?:a\/[^/]+\/)?(document|spreadsheets|presentation)\/(?:u\/\d+\/)?d\/([\w-]+)/.exec(s);
  if (!m) return null;
  return { id: m[2], tab: m[1] === 'document' ? /[?&]tab=(t\.[\w-]+)/.exec(s)?.[1] || 't.0' : /[#?&]gid=(\d+)/.exec(s)?.[1] || '' };
}

const UNTITLED = /^untitled (?:document|spreadsheet|presentation)\b|^document\d*\b|^docs\.google\.com/i;
const titleOf = (w) => (isBrowser(w) ? pageTitle(w.title || '') : w.title || '');

async function placeNow(bob) {
  const w = bob.front();
  if (!w) return null;
  const app = appOf(w), web = isBrowser(w) && (GOOGLE.has(app) || app === 'gmail');
  // A private window or a bar that is being written in says nothing, and then the title has to do.
  const said = web ? await Promise.resolve(bob.uia.address?.(w.id, bob.input.windowInfo?.(w.id))).catch(() => null) : null;
  return { hwnd: String(w.id), app, title: titleOf(w), doc: docOf(said?.address) };
}

/** What is another document in `now`, in words, or ''. */
function other(place, now) {
  if (!now) return 'nothing';
  const name = `“${short(now.title || 'another window')}”`;
  if (now.hwnd !== place.hwnd || now.app !== place.app) return name;
  if (place.doc && now.doc) {
    if (place.doc.id !== now.doc.id) return place.title === now.title ? `another document that is also called ${name}` : name;
    return place.doc.tab && now.doc.tab && place.doc.tab !== now.doc.tab ? `another tab of ${name}` : ''; // renamed, it is still the same
  }
  return GOOGLE.has(now.app) && place.title !== now.title && !UNTITLED.test(place.title) ? name : '';
}

/** A turn of the model begins: what is in front now is what it decides by, unless it still means the one from before. */
function looked(bob) {
  const b = bookOf(bob);
  // What only could not be read he sees now, and has been told to look at.
  if (b.doubt && ['unread', 'blank'].includes(b.doubt.how)) b.doubt = null;
  if (!b.open && b.place) return;
  b.place = null;
  if (!minds(bob)) return;
  const w = bob.front(), quick = { hwnd: String(w.id), app: appOf(w), title: titleOf(w), doc: null };
  Object.assign(b, { place: quick, open: false, told: false });
  // Nobody waits for the address here. The title tells most of it already.
  b.asking = placeNow(bob).then((now) => { if (b.place === quick && now && now.title === quick.title && now.hwnd === quick.hwnd) quick.doc = now.doc; }, () => {});
}

const WRITING = new Set(['write', 'citelist', 'paste', 'fill', 'type', 'live', 'cell', 'read', 'scroll', 'move', 'wait', 'say', 'note']);
const STAY_KEY = /^(?:(?:ctrl\+)?(?:shift\+)?(?:left|right|up|down|home|end)|enter|return|backspace|delete|space|esc|pageup|pagedown|ctrl\+(?:shift\+)?(?:[abcefhiksuvxyz0-9\\]|enter|backspace|delete)|ctrl\+alt\+(?:shift\+)?[a-z0-9])$/;

/** Before a command that he runs himself: after most of them another document in front is what he wanted. */
async function moving(bob, cmd, signal) {
  const b = bookOf(bob), enter = cmd.op === 'key' && cmd.combos.every((c) => /^(?:ctrl\+)?(?:enter|return)$/.test(c.join('+').toLowerCase()));
  if (enter && minds(bob) && b.trail === bob.trail && touched(bob, b)) await backTo(bob, b, signal); // a new page belongs after his text too
  went(bob, cmd);
}
function went(bob, cmd) {
  const b = bookOf(bob), keys = cmd.op === 'key' ? cmd.combos.map((c) => c.join('+').toLowerCase()) : [];
  if (['write', 'citelist', 'paste', 'fill'].includes(cmd.op) && !/!/.test(cmd.at || '')) return;
  b.tail = null; // the cursor is no longer where his last text ended
  if (WRITING.has(cmd.op) && !/!/.test(cmd.range || cmd.at || '')) return;
  b.last = [keys.join(' '), cmd.label, cmd.name, ...(cmd.names || []), cmd.op === 'double' || cmd.op === 'drag' ? 'selects' : ''].filter(Boolean).join(' ');
  if (cmd.op === 'key' && keys.every((k) => STAY_KEY.test(k))) return;
  const w = bob.front();
  // Something had come to the front before he clicked. A click says nothing about that one, unless he has been told.
  if (['click', 'double', 'right', 'key', 'press', 'drag'].includes(cmd.op) && !b.open && b.place && !b.told && w && (String(w.id) !== b.place.hwnd || (GOOGLE.has(b.place.app) && titleOf(w) !== b.place.title && !UNTITLED.test(b.place.title)))) return;
  b.open = true;
  b.opened = Date.now();
}

/** The user has said something new, so that the document in front may well be another one on purpose. */
const anew = (bob) => void Object.assign(bookOf(bob), { open: true, tail: null });

// --- the box with the cursor ------------------------------------------------------------------------

// What these boxes are called, and by what he shows that he means to write in there.
const BOXES = [
  { what: 'the box for the title', box: /^(?:rename|document title|title|spreadsheet title)$/i, asked: /\brename\b|\btitle\b|\bname\b/i },
  { what: 'the box of the search', box: /^(?:find(?: (?:in|and|what|next).*)?|search(?: .*)?|replace(?: with)?|tell me.*|microsoft search.*|tool finder.*|menus?\b.*|navigation.*)$/i, asked: /ctrl\+(?:f|h)\b|\bfind\b|\breplace\b|\bsearch\b|\balt\+\//i },
  { what: 'a comment', box: /^(?:(?:new |add a |draft )?comment\b.*|reply\b.*|add a reply.*|start a conversation.*|@mention or comment.*)$/i, asked: /ctrl\+alt\+m\b|\bcomments?\b|\breply\b/i },
  { what: 'the sharing dialog', box: /^(?:add people.*|message|share\b.*|enter a name or email.*)$/i, asked: /\bshare\b|\binvite\b|\bmessage\b/i },
  { what: 'the header or footer', box: /^(?:(?:first|even|odd|primary)[ -]page )?(?:header|footer)\b/i, asked: /\bheaders?\b|\bfooters?\b|\bpage numbers?\b|ctrl\+alt\+[hf]\b|\brunning head\b/i },
];
const LINES = [
  { what: 'the subject', next: true, box: /^(?:add a )?subject\b/i, asked: /\bsubject\b/i },
  { what: 'the box of the recipients', box: /^(?:to|cc|bcc)\b/i, asked: /\b(?:to|cc|bcc|recipients?)\b/i },
];
function besideIn(now, app) {
  const name = String(now?.name || '').trim();
  if (!name || name.length > 80 || /^document content\b/i.test(name)) return null;
  // Word says of its page that it is a document. That one is the body, whatever its name; its header says that it is one.
  const boxes = MAIL.has(app) ? [...LINES, BOXES[1]] : now.type === EDIT || app === 'word' ? BOXES : [];
  return (MAIL.has(app) && now.type !== EDIT ? [] : boxes).find((x) => x.box.test(name)) || null;
}

/** Whether what has the keyboard is the body. From the subject of a mail it is one key to it; anything else is for the model to leave. */
async function inBody(bob, b, app, long, signal) {
  const at = () => Promise.resolve(bob.uia.focused?.()).catch(() => null);
  let now = await at();
  // A document that was only just opened has its title long before anybody can write in it.
  if (app === 'gdocs' && Date.now() - b.opened < FRESH_MS) for (const end = Date.now() + READY_MS; now?.type === DOCUMENT && Date.now() < end; now = await at()) await quiet(80, signal);
  let box = besideIn(now, app);
  const meant = () => box.asked.test(b.last) || (!long && box.asked.test(wishOf(bob)));
  if (!box || meant()) return;
  if (box.next) {
    await bob.input.combo(['tab'], signal);
    await quiet(120, signal);
    box = besideIn(await at(), app);
    if (!box) return;
  }
  throw Object.assign(new Error(`the cursor is in ${box.what} and not in the text, so nothing was put in; press esc or click where it belongs first`), { missing: true, waited: true });
}

const wishOf = (bob) => `${bob.request || ''} ${bob.wish || ''}`;
async function quiet(ms, signal) {
  await sleep(ms);
  if (signal?.aborted) throw new Aborted();
}

// --- his place in the text ---------------------------------------------------------------------------

/** Whether the user had the mouse or the keys in here since he last wrote, so that the cursor may be anywhere now. */
const touched = (bob, b) => !!b.written?.length && !!b.wroteAt && Date.now() - bob.input.userIdleFor() > b.wroteAt;

/**
 * They have clicked somewhere in his document between two parts of a text. The next one belongs after the last one and not to
 * where they have looked something up, so the cursor goes back there, or nothing is written.
 */
async function backTo(bob, b, signal) {
  const place = await placeNow(bob), lasts = b.written.slice(-2).map((t) => pieces(t).at(-1)).filter(Boolean);
  if (!lasts.length || !place || CELLS.has(place.app) || (b.place && other(b.place, place))) return;
  const after = async () => {
    const r = await readBack(bob, place, { text: lasts.at(-1).raw }, {}, signal);
    if (r?.whole) return true; // all of the page and not only what stands before the cursor, which says nothing
    return r?.text ? lasts.some((l) => key(r.text).endsWith(l.key)) : r?.away ? true : null;
  };
  let since = Date.now();
  if ((await after()) === false) {
    await bob.input.combo(['ctrl', 'end'], signal);
    await quiet(120, signal);
    since = Date.now();
    if ((await after()) === false) {
      b.wroteAt = 0; // told once: where he puts the cursor now is where it is meant to be
      throw Object.assign(new Error(`the user has clicked somewhere else in “${short(place.title)}”, so the cursor is no longer after your last words there, and nothing was put in. Click at the end of “${short(lasts.at(-1).raw.trim().slice(-60), 60)}” and write again`), { missing: true, waited: true });
    }
  }
  b.wroteAt = since;
}

// --- before ----------------------------------------------------------------------------------------

const MODES = ['Request edit access', 'View only', 'Viewing mode', 'Comment only', 'Suggesting mode', 'Different first page'];
const REPLACES = /ctrl\+(?:shift\+)?(?:a|end|home|left|right|up|down)\b|shift\+|\bselects\b|\breplace\b|\bfind\b/i;
const CHANGES = /\b(?:replace|rewrite|reword|rephrase|change|translate|shorten|improve|fix|correct|instead of|turn (?:it|this) into|select(?:ed|ion)?|highlighted|this (?:text|paragraph|sentence|part))\b/i;
const EMPTY_MS = 260; // so long he waits for a copy that most likely does not come, as nothing is selected

/** What is selected, or '' when nothing is or nobody says. */
async function chosen(bob, app, steady, signal) {
  if (app !== 'gdocs') return bob.uia.selection ? String((await Promise.resolve(bob.uia.selection(bob.input.foreground())).catch(() => null))?.text || '') : '';
  if (!(await writable(bob))) return '';
  return bob.clip.take(async () => { steady(); await bob.input.combo(['ctrl', 'c'], signal); }, { patience: EMPTY_MS, signal });
}

/** Throws where the text would go wrong. @returns the place that it goes to */
async function before(bob, data, signal) {
  const b = bookOf(bob), app = appOf(bob.front()), hwnd = bob.input.foreground();
  const came = await toEditor(bob, signal); // out of another box, so nothing is selected
  await b.asking;
  const [now, mode] = await Promise.all([placeNow(bob), app === 'gdocs' ? Promise.resolve(bob.uia.find?.(hwnd, MODES, { exact: true })).catch(() => null) : null]);
  if (signal?.aborted) throw new Aborted();
  // Another tab comes to the front by somebody's hand. Where nobody has touched anything since he wrote, the page has only changed its title.
  const renamed = b.place && now && !b.place.doc && !now.doc && b.place.hwnd === now.hwnd && b.place.app === now.app && !!b.wroteAt && Date.now() - bob.input.userIdleFor() < b.wroteAt;
  const wrong = !b.open && b.place && !renamed && other(b.place, now);
  if (wrong) {
    b.told = true;
    throw Object.assign(new Error(`${wrong} is in front now and not “${short(b.place.title)}”, which this was for, so nothing was written. Bring that back first; if it is meant for this one after all, click into it and write`), { missing: true, waited: true });
  }
  if (!b.place || b.open) b.tail = null;
  Object.assign(b, { place: now, open: false, told: false });
  const says = mode?.wanted || '', long = data.text.includes('\n') || data.text.length > 160;
  if (/access|view|comment/i.test(says)) throw Object.assign(new Error(`this document can only be ${/comment/i.test(says) ? 'commented on' : 'read'} (“${says}”), so nothing was written; tell the user, or offer to write in a copy`), { missing: true, waited: true });
  if (/^different/i.test(says) && !BOXES.at(-1).asked.test(`${b.last} ${wishOf(bob)}`)) throw Object.assign(new Error('the cursor is in the header or footer and not in the text, so nothing was put in; press esc or click into the page first'), { missing: true, waited: true });
  if (/^suggesting/i.test(says) && b.suggests !== now?.doc?.id) {
    b.suggests = now?.doc?.id;
    bob.batch?.notes.push('This document is in suggesting mode, so the text stands there as a suggestion to accept. Tell them.');
  }
  if (CELLS.has(app)) return now;
  await inBody(bob, b, app, long, signal);
  if (!came && !b.tail && !REPLACES.test(b.last) && !CHANGES.test(wishOf(bob))) {
    const words = await chosen(bob, app, bob.steady(signal), signal);
    if (words.trim() && b.selected !== words) {
      b.selected = words; // a second time he means it
      throw Object.assign(new Error(`“${short(words.replace(/\s+/g, ' ').trim(), 40)}” is selected and would be replaced, so nothing was written; press right or key ctrl+end first, or repeat the write to replace it`), { missing: true, waited: true });
    }
  }
  return now;
}

/** Free of what a model leaves in by mistake: headings without a space, three stars, fences, a pair of stars without its other half. */
function tidy(source) {
  return source.replace(/\r/g, '').split('\n').filter((l) => !/^\s*```\w*\s*$/.test(l)).map((l) => {
    if (l.includes('`')) return l;
    let s = l.replace(/^(#{2,6})(?=[^\s#])/, '$1 ').replace(/\*{3}(?=\S)([^*]+?)\*{3}/g, '**$1**').replace(/(^|[\s(])__(?=\S)([^_]+?)__(?=$|[\s).,;:!?])/g, '$1**$2**').replace(/\\([*_#])/g, '$1');
    if ((s.match(/\*\*/g) || []).length % 2) s = s.replace(/^(\s*)\*\*(?=\s*[\p{Lu}])|\*\*(\s*)$/u, '$1$2');
    return s;
  }).join('\n');
}

// --- after -----------------------------------------------------------------------------------------

const MARK = /^\s*(?:[-*•●○■▪◦·–]|\d{1,3}[.)]|[a-z][.)])\s+/;
// Only letters and numbers count: a program makes quotes curly, puts its own signs before a list and tabs between cells.
const key = (s) => s.normalize('NFKC').replace(MARK, '').replace(/[^\p{L}\p{N}]+/gu, '');
const pieces = (text) => text.replace(/\r\n?/g, '\n').split('\n').map((raw, at) => ({ raw, at, key: key(raw) })).filter((p) => p.key);

/** How many letters of the beginning of `want` stand at the end of `got`. */
function begun(want, got) {
  const s = `${want}\u0000${got.slice(-want.length)}`, fits = new Int32Array(s.length);
  for (let i = 1, k = 0; i < s.length; i++) {
    while (k && s[i] !== s[k]) k = fits[k - 1];
    if (s[i] === s[k]) k++;
    fits[i] = k;
  }
  return fits[s.length - 1];
}

/**
 * Holds what stands before the cursor against what was put in.
 * @param block it begins a paragraph of its own, so it may not hang on to the one before
 * @returns { how: 'whole' | 'twice' | 'part' | 'none' | 'gaps', letters: what is there of it, joined, flat, missing: [lines] }
 */
function compare(text, got, { block = false } = {}) {
  const want = pieces(text), have = pieces(got), all = want.map((p) => p.key).join(''), there = have.map((p) => p.key).join('');
  if (!all) return { how: 'whole' };
  const at = there.lastIndexOf(all);
  if (at >= 0) {
    if (all.length >= SEVERAL && there.endsWith(all + all)) return { how: 'twice' };
    const first = [...have].reverse().find((p) => p.key.includes(want[0].key.slice(0, 60)));
    return { how: 'whole', again: there.slice(0, at).endsWith(want.at(-1).key), joined: block && !!first && !first.key.startsWith(want[0].key.slice(0, 60)), flat: want.length > 2 && have.length < want.length / 2 };
  }
  const letters = begun(all, there);
  if (letters >= Math.min(12, want[0].key.length)) return { how: 'part', letters };
  const end = there.slice(-all.length * 2), missing = want.filter((p) => !end.includes(p.key));
  return missing.length === want.length ? { how: 'none', letters: 0 } : { how: 'gaps', missing: missing.map((p) => p.raw.trim()) };
}

/** What of the source is still to come after so many letters of it: { source, inside } where it broke off within a line. */
function restOf(source, letters) {
  const lines = source.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const { text } = toRich(lines[i]), n = key(text).length;
    if (letters >= n) {
      letters -= n;
      if (!letters && lines.slice(i + 1).some((l) => key(toRich(l).text))) return { source: lines.slice(i + 1).join('\n').replace(/^\n+/, ''), inside: false };
      continue;
    }
    if (!letters) return { source: lines.slice(i).join('\n'), inside: false };
    const mark = MARK.exec(text)?.[0].length || 0;
    let at = mark;
    for (let left = letters; left && at < text.length; at++) if (key(text[at])) left--;
    return { source: [text.slice(at), ...lines.slice(i + 1)].join('\n'), inside: true };
  }
  return { source: '', inside: false };
}

const bare = (html) => key(html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&(?:amp|lt|gt|quot|#39);/g, ' '));
/** Which looks did not come along, going by the formatted copy of what is there. */
function looksLost(wanted, copied) {
  if (!wanted || !copied) return [];
  const heads = (h) => [...h.matchAll(/<h([1-6])\b[^>]*>([^]*?)<\/h\1>/gi)].map((m) => bare(m[2])).filter(Boolean);
  const have = new Set(heads(copied)), lost = [];
  if (heads(wanted).some((h) => !have.has(h))) lost.push('headings');
  if (/<li\b/i.test(wanted) && !/<li\b/i.test(copied)) lost.push('lists');
  if (/<table\b/i.test(wanted) && !/<table\b/i.test(copied)) lost.push('tables');
  return lost;
}

const SIGNS = /^#{1,6}\s?\p{L}|\*\*\S|^\|.*\|\s*$|^\s*\|?\s*:?-{3,}:?\s*\|/mu;

/** Still the same document. No key is pressed in another one. */
function stands(bob, place) {
  const w = bob.front();
  return !!w && String(w.id) === place.hwnd && (!GOOGLE.has(place.app) || titleOf(w) === place.title);
}

/** Whether something to write in has the keyboard. Where it is anything else, keys that select and copy might do anything. */
const writable = async (bob) => [EDIT, DOCUMENT].includes((await Promise.resolve(bob.uia.focused?.()).catch(() => null))?.type);

/** What stands before the cursor. In Google Docs it is selected, copied, and let go of again: { text, html }, or null when nothing can be read. */
async function readBack(bob, place, data, { all = false } = {}, signal) {
  const { input, uia, clip } = bob, n = pieces(data.text).length;
  if (place.app !== 'gdocs' && place.app !== 'lowriter') {
    const want = data.text.length + n * 8 + 200;
    const r = uia.behind ? await Promise.resolve(uia.behind(want)).catch(() => null) : null;
    if (r?.text) return { text: r.text };
    const text = await Promise.resolve(uia.text?.(input.foreground(), { page: isBrowser(bob.front() || {}) })).catch(() => '');
    return text?.trim() ? { text, whole: true } : null;
  }
  if (!stands(bob, place)) return { away: true };
  if (!(await writable(bob))) return null;
  const few = !all && n <= FEW && !/<table/i.test(data.html || ''), steady = bob.steady(signal);
  let marked = false;
  try {
    const text = await clip.take(async () => {
      steady();
      if (!stands(bob, place)) return;
      marked = true;
      // One paragraph more than he wrote: whether it hangs on to the one before shows there.
      if (few) for (let i = 0; i <= n; i++) await input.combo(['ctrl', 'shift', 'up'], signal);
      else await input.combo(['ctrl', 'shift', 'home'], signal);
      steady();
      if (stands(bob, place)) await input.combo(['ctrl', 'c'], signal);
    }, { signal, patience: bookOf(bob).mute === place.title ? 450 : BUSY_MS }); // there is something before the cursor, so silence means that the page is not done yet
    if (!text) return stands(bob, place) ? null : { away: true };
    const [item] = await clip.clipboard.read().catch(() => []), blob = item?.types?.includes('text/html') ? await item.getType('text/html').catch(() => '') : '';
    return { text, html: typeof blob === 'string' ? blob : await blob.text(), few };
  } finally {
    // To the right, a selection is let go of at its end, which is where the cursor was. Also when he was interrupted.
    if (marked && stands(bob, place)) await input.combo(['right']);
  }
}

/** Reads and compares, a second time after a moment when something seems to be missing, as a busy page is not done yet. */
async function judge(bob, place, data, how, signal) {
  let v = null, r = null;
  const drawn = place.app === 'gdocs' || place.app === 'lowriter';
  for (const end = Date.now() + READ_MS; ; ) {
    r = await readBack(bob, place, data, how, signal);
    if (signal?.aborted) throw new Aborted();
    if (r?.away) return { how: 'away' };
    v = r && compare(data.text, r.text, how);
    if (v?.how === 'whole' && !v.joined && !v.flat && !(r.few && v.again)) break;
    // Nothing at all before the cursor, not even a line: there is no more to be seen by selecting more.
    if (drawn && !r) break;
    if (drawn && !how.all) { // a doubt is settled by all that stands before the cursor
      how = { ...how, all: true };
      continue;
    }
    if (Date.now() >= end || ['whole', 'twice'].includes(v?.how)) break;
    await quiet(drawn ? LATE_MS : 120, signal);
  }
  // An empty page cannot be copied, so in Google Docs this may as well mean that nothing has arrived.
  if (!v) return { how: drawn ? 'blank' : 'unread' };
  if (v.how === 'none' && MARKS.test(r.text.slice(-200))) v = { ...v, how: 'mark' };
  const ends = /\n[ \t]*$/.test(r.text), part = r.text.slice(-Math.round(data.text.length * 1.3));
  return { ...v, ends, lost: v.how === 'whole' ? looksLost(data.html, r.html) : [], signs: v.how === 'whole' && !SIGNS.test(data.text) && SIGNS.test(part) };
}

/** Of what is in the cells: those that stayed empty, and those with an error in them. */
function cellsWrong(want, got) {
  const rows = (s) => s.replace(/\r/g, '').replace(/\n$/, '').split('\n').map((r) => r.split('\t'));
  const have = rows(got), wrong = [];
  rows(want).forEach((r, i) => r.forEach((c, k) => {
    const now = (have[i]?.[k] ?? '').trim();
    if (c.trim() && !now && !c.startsWith('=')) wrong.push(`${short(c, 24)} is missing`);
    else if (/^#(?:REF!|NAME\?|VALUE!|N\/A|DIV\/0!|ERROR!|NUM!)$/.test(now)) wrong.push(`${short(c, 24)} gives ${now}`);
  }));
  return wrong;
}

async function fillSure(bob, data, place, paste, signal) {
  const steady = bob.steady(signal), here = () => stands(bob, place);
  bookOf(bob).wroteAt = Date.now();
  await paste(data, here);
  // What was pasted is selected, so that one copy tells what has arrived.
  const got = here() ? await bob.clip.take(async () => { steady(); await bob.input.combo(['ctrl', 'c'], signal); }, { patience: 1200, signal }) : '';
  if (got && here()) await bob.input.combo(['esc'], signal); // the dashed frame would paste it once more with an enter
  if (!got.trim()) return;
  const wrong = cellsWrong(data.text, got);
  if (wrong.length) bob.batch?.notes.push(`In the cells just filled: ${wrong.slice(0, 4).join('; ')}${wrong.length > 4 ? ` and ${wrong.length - 4} more` : ''}. Put that right.`);
}

const BLOCK = /^<(?:h[1-6]|[uo]l|table|blockquote|hr)\b/;
const NAMES = { headings: 'the headings', lists: 'the lists', tables: 'the tables' };

/**
 * Puts a text into the document that it is for and sees to it that it is there.
 * @param data { text, html, source: what the model wrote }  @param paste (data, sure) => puts it in with one paste; `sure` has the last word before
 */
async function land(bob, data, signal, paste) {
  const b = bookOf(bob), app = appOf(bob.front()), { notes } = bob.batch || { notes: [] };
  if (data.source !== undefined) {
    const source = tidy(data.source);
    data = { ...data, ...toRich(source), source };
    data.html = essay.hang(data.html);
  }
  if (b.doubt && read(bob, b.doubt.text)) b.doubt = null;
  let place = await before(bob, data, signal);
  if (CELLS.has(app)) return fillSure(bob, data, place, paste, signal);
  if (/ctrl\+a\b/.test(b.last)) b.written = []; // all of it is being replaced
  if (b.trail !== bob.trail) Object.assign(b, { trail: bob.trail, written: [] });
  if (touched(bob, b)) await backTo(bob, b, signal);
  b.written.push(data.text);
  const press = async (...keys) => { if (stands(bob, place)) for (const k of keys) await bob.input.combo(k, signal); };
  const block = BLOCK.test(data.html || '') || /^\s*\n/.test(data.source || '') || (data.html !== undefined && (pieces(data.text).length > 1 || data.text.length > 200));
  const own = b.tail;
  // Google Docs leaves the cursor at the end of what was pasted. The next heading would go on in that line.
  // A list of sources begins a page. The cursor is known to be in the text here: in a comment these keys would send it.
  if (data.page && SHEETED.has(app) && b.written.length > 1) await press(['ctrl', 'enter']);
  else if (block && own && !own.ends) await press(['enter']);
  const sure = () => stands(bob, place) || (bob.uia.address && other(b.place, { ...place, title: titleOf(bob.front() || {}) }) === '');
  // Whatever they click from here on, also while he still looks, has moved the cursor away from his text.
  const put = (d) => paste(d, sure).then(() => void (b.wroteAt = Date.now()));
  await put(data);
  // Its first words may give a new document its name.
  if (!stands(bob, place)) {
    const now = await placeNow(bob);
    if (!other(place, now) && now.doc && now.doc.id === place.doc?.id) b.place = place = now;
  }
  const look = (d = data) => judge(bob, place, d, { block }, signal);
  let v = await look(), again = false;
  if (v.how === 'twice' && own?.key === key(data.text)) v = { ...v, how: 'whole' };
  for (let tries = 0; tries < 2 && (v.joined || ['none', 'mark', 'blank', 'part', 'twice'].includes(v.how)); tries++) {
    if (v.how === 'mark') { // the page has come to the paste only when the clipboard was empty for the look after it
      await press(['ctrl', 'z']);
      await quiet(120, signal);
      v = { ...v, how: 'none' };
    }
    if (v.how === 'none' || v.how === 'blank') {
      const blind = v.how === 'blank';
      const now = await bob.uia.focused?.(), box = besideIn(now, app);
      if (box || (blind && (tries || ![EDIT, DOCUMENT].includes(now?.type)))) break; // it has gone into that one, or nothing can be copied here at all
      await put(data);
      again = true;
      v = await look();
      if (!blind || v.how !== 'blank') continue;
      // Perhaps it was there all the time and only cannot be read. Better once than twice.
      await press(['ctrl', 'z']);
      break;
    } else if (v.how === 'part') {
      const rest = restOf(data.source ?? data.text, v.letters);
      if (!key(rest.source)) break;
      if (!rest.inside && !v.ends) await press(['enter']);
      await put(data.source !== undefined ? toRich(rest.source) : { text: rest.source });
    } else {
      await press(['ctrl', 'z']);
      await quiet(120, signal);
      const back = await look();
      if (v.joined ? !['none', 'blank'].includes(back.how) : !['none', 'blank', 'whole'].includes(back.how)) { v = back; break; }
      if (['none', 'blank'].includes(back.how)) {
        if (v.joined) await press(['enter']);
        await put(data);
      } else {
        v = back;
        continue;
      }
    }
    v = await look();
  }
  // The first one may only have been on its way for long, and come in behind the second.
  if (again && v.how === 'whole') {
    await quiet(2 * LATE_MS, signal);
    v = await look();
    if (v.how === 'twice') {
      await press(['ctrl', 'z']);
      await quiet(120, signal);
      v = await look();
    }
  }
  b.tail = { key: key(data.text), ends: !!v.ends };
  b.mute = v.how === 'blank' ? place.title : ''; // nothing can be copied in there, so he does not wait for it a second time
  const name = `“${short(place.title)}”`;
  const wrong = {
    away: `Something else came to the front right after the text went into ${name}, so it is not checked. Bring it back and \`read\` it.`,
    unread: 'What was written could not be read back here, so it is not proven. Look at it before you say that it is done.',
    none: 'The text did not arrive, also the second time. Look where the cursor is.',
    part: `Only the first part of the text has arrived in ${name}. \`read\` it and add the rest.`,
    twice: `The text stands in ${name} twice. Take one away.`,
    gaps: v.missing && `Of the text ${v.missing.slice(0, 3).map((m) => `“${short(m, 40)}”`).join(', ')}${v.missing.length > 3 ? ` and ${v.missing.length - 3} more` : ''} is missing in ${name}. Add it at its place.`,
    whole: v.joined ? 'The text is there, but its first line hangs on to the paragraph before. Put an enter between them.' : v.flat ? 'The text is there, but its paragraphs run together in one line.' : v.lost?.length ? `The text is there, but ${v.lost.map((l) => NAMES[l]).join(' and ')} came as plain text. Give them their style.` : v.signs ? 'The text is there, but with signs such as # or ** in it. Take them out.' : '',
  }[{ blank: 'unread', mark: 'none' }[v.how] || v.how];
  const proven = v.how === 'whole' && !v.joined && !v.flat;
  b.doubt = proven ? b.doubt : { text: data.text, how: v.how, title: place.title };
  if (wrong) notes.push(wrong);
}

/** Whether he has read since what could not be proven, and it was there. */
const read = (bob, text) => !!bob.lastRead?.text && key(bob.lastRead.text).includes(pieces(text).map((p) => p.key).join('').slice(0, 4000));

const OWNS_UP = /\b(?:not|\w+n['’]t|missing|only|check|part|problem|except|fail\w*)\b/i;
/** The last words of a job, with an honest one about a text that could not be proven. */
function honest(bob, words) {
  const b = bookOf(bob), { doubt } = b;
  b.doubt = null;
  if (!doubt || !words || OWNS_UP.test(words) || read(bob, doubt.text)) return words;
  return `${words.trimEnd()} I couldn’t check that all of the text is there, so please have a look.`;
}

/** The document as it is now, for free: { text, html }. Only the one that he has written in, and nothing is left selected. */
async function whole(bob, signal) {
  const { place } = bookOf(bob);
  if (!place || !stands(bob, place)) return null;
  if (place.app === 'gdocs' || place.app === 'lowriter') {
    const text = await bob.copyAll(place.app, false, signal), [item] = await bob.clip.clipboard.read().catch(() => []);
    const blob = item?.types?.includes('text/html') ? await item.getType('text/html').catch(() => '') : '';
    return { text, html: typeof blob === 'string' ? blob : await blob.text() };
  }
  return MAIL.has(place.app) ? null : { text: await bob.uia.text(bob.input.foreground(), { page: isBrowser(bob.front() || {}) }) };
}

/** An essay or a paper is looked over once by code before it is called done, see essay.js. */
async function paper(bob, signal) {
  const b = bookOf(bob);
  if (b.trail !== bob.trail || !b.written?.length) return;
  await essay.beforeDone(bob, { written: b.written.join('\n'), whole: () => whole(bob, signal).catch((e) => { if (e instanceof Aborted) throw e; return null; }) });
  if (signal?.aborted) throw new Aborted();
}

module.exports = { land, paper, minds, looked, moving, anew, honest, compare, restOf, tidy, docOf, other, looksLost, cellsWrong, besideIn, key };
