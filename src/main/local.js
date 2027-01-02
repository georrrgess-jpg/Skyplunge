'use strict';
// Instant commands. Things with exactly one meaning run on this machine with
// no model call, so they take milliseconds and cost nothing. Several can be
// chained: "take a screenshot and paste it into the chat".
// language.js takes a sentence apart, phrases.js knows what each phrase does,
// and this file puts the two together.
const { remembered } = require('./later');
const { restAfter, SURE_MS } = require('./breath');
const { keyFor } = require('./browsers');
const { spokenStyle } = require('./ink');
const { straight, tidy, loose, repaired, takenBack, secondThought, amended, count, Phrases } = require('./language');
const {
  P, SEARCHES, FRESH, bare, siteFor, titled, openStep, searchStep, installed, openable, opener, openAll, windowOf, focusOn, front, program, key, snap, turn, shine, scroll, size, NOT_A_NAME, INSIDE, GENERIC, OWN, place, lookFor, somewhere,
} = require('./phrases');
const { fits, isBrowser } = require('./apps');
const { siteName, siteOf, onSite, stillThere } = require('./talk/search');

/** What is left when nobody is being polite; '' when nothing was asked at all ("um, Bob?"). */
const clean = (text) => tidy(text) || straight(text).replace(/\b(?:um+|uh+|erm?|hmm+|hey|hi|hello|bob|please)\b|[^\p{L}\p{N}' ]/giu, ' ').trim();

// However it is said: nothing may go on for another two seconds while the model works out what "can you stop" means.
const STOP_WORDS = "(?:stop|cancel|abort|halt|freeze|quit it|never ?mind|forget it|be quiet|quiet|shut up|hush|shush|sh+|zip it|that's enough|enough|hold on|(?:stop|cancel) (?:it|that|this|now|right now|talking|working|everything(?: (?:that )?you(?:'re| are) (?:doing|working on|busy with))?|all of (?:it|that|them)|please|(?:doing|with) (?:that|this|it)|immediately|at once|already|right there|what you(?:'re| are) doing|clicking|(?:the )?typing|writing|moving (?:the|my) mouse)|(?:don't|do not) (?:type|write) any ?more|knock it off|pack it in)";
const STOP = new RegExp(`^(?:(?:no|wait|whoa|hey|okay|ok|please|just|bob|oh|ah|ugh|oh (?:my )?(?:god|gosh)|for (?:god|goodness|heaven)'?s? sake|i (?:just )?(?:said|told you to)|(?:can|could|will|would) you|you (?:can|should|need to))[\\s,.!]+)*${STOP_WORDS}(?:[\\s,.!]+(?:no|wait|please|now|right now|immediately|at once|bob|${STOP_WORDS}))*$`, 'i');


// --- the last of the phrases: whatever goes by a name ---------------------------------
/** A new Google Doc and the like. */
P.add('[(open|make|create|start|give me)] [me] [up] [(a|an)] (new|blank|empty|fresh) google (doc|docs|document|sheet|sheets|spreadsheet|slide|slides|presentation|form)', (_, c, t) => {
  if (/^(?:open|start) google/i.test(t)) return null;
  const [page, title] = FRESH[/\w+$/.exec(t)[0].toLowerCase()];
  return { kind: 'open', target: `https://${page}.new`, solo: true, doing: `Starting a new ${title}`, note: `Started a new ${title}` };
});
P.add('(make|create) [me] [(a|an)] google (doc|document|sheet|spreadsheet|presentation|form)', (_, c, t) => {
  const [page, title] = FRESH[/\w+$/.exec(t)[0].toLowerCase()];
  return { kind: 'open', target: `https://${page}.new`, solo: true, doing: `Starting a new ${title}`, note: `Started a new ${title}` };
});
P.add(["what's the time", '(what|which) time is it', 'what is the time', '(tell|give|show) me the time', 'tell me what (time it is|the time is)', '(have|do) you (got|have|know) the time', 'time please', 'what time do you have'], () => ({ kind: 'time' }));
P.add(["(what's|what is|tell me|give me) (the date|today's date|the date today|today's day)", "what's today", 'what is today', 'what day is it [today]', 'what day (of the week is it|is today|of the week is today) [today]', "what's the day today", 'tell me what (day|date) it is', 'which day is it [today]'], () => ({ kind: 'date' }));

// A tab of its own is what a page gets anyway.
P.add(['<open> {name} in (a|another) [new] tab', '[<open>] [(a|another)] [new] tab (with|for|at|to) {name}', '[<open>] [(a|another)] new {name} tab'], ({ name }, c) => {
  const found = !NOT_A_NAME.test(name) && opener(name, c), site = found && (found.target?.startsWith('http') ? found.target : siteFor(name));
  return site ? openStep(titled(bare(name)), { target: site }) : null;
});
// The browser they use: its window when there is one, else a new one with a page to begin at.
P.add('(<open>|<goto>|<show>) [(the|my|a|an)] [(web|internet|default|usual|normal|own)] (browser|internet|web|world wide web)', (_, c) => {
  const w = c.windows?.().find(isBrowser);
  return w ? { ...focusOn({ w, name: 'your browser' }), starts: true } : openStep('your browser', { target: 'https://www.google.com', starts: true });
});
P.add('(<open>|<goto>) [(the|my)] maps', (_, c) => {
  const app = c.findApp('maps');
  return openStep(app ? 'Maps' : 'Google Maps', app ? { target: 'maps', app } : { target: siteFor('google maps') });
});
P.add(['<open> {name}', '(start|fire|boot|open|load) {name} up', "(get|have|need|want|i need|i want|i'd like|let's have) {name} (open|opened|open up|up and running|running)"], ({ name }, c, t) => {
  if ((/^(?:get|have|need|want|i |let)/i.test(t) && NOT_A_NAME.test(name)) || /^give me (?:the|my|some|an?|your) /i.test(t)) return null; // "give me the news" is not for the News app
  // Most programs have settings of their own.
  if (/^(?:the|its|these) settings$/i.test(name) && front(c) && front(c).exe !== 'explorer') return void c.hints?.push('“the settings” are those of the program in front, or else of Windows (win+i)');
  return openAll(name.replace(/^up /i, ''), c);
});
P.add(['use {name}', 'run {name}'], ({ name }, c) => {
  const app = c.findApp(bare(name));
  return app && !GENERIC.test(bare(name)) && !NOT_A_NAME.test(name) ? opener(name, c) : null;
});
P.add(['(get|bring|put|show me|show) [the] {name} (window|(up|back) in front|in front|to the front|up front|[in] to the foreground)', 'bring back {name}', 'bring {name} back [up]', '(get|bring) {name} up', 'see {name}', '(unminimise|unminimize|restore) {name}', '(show me|let me see) {name}', '(go|switch) [back] to the {name} window'], ({ name }, c) => {
  const x = !NOT_A_NAME.test(name) && windowOf(name, c);
  return x ? focusOn(x) : null;
});
P.add('<goto> {name}', ({ name: raw }, c, t) => {
  const name = bare(raw);
  const exact = !NOT_A_NAME.test(name) && windowOf(raw, c);
  if (exact) return focusOn(exact);
  // "Settings" or "home" may well mean something inside the current app.
  const inside = /^(settings|home|messages|profile|search|files|photos|calendar|mail|news|weather|maps|store|documents|downloads|pictures|videos|music)$/.test(name);
  const app = !inside && installed(name, c), site = !app && siteFor(raw);
  // An open tab beats a second copy of the same site.
  if (site && name !== 'google' && c.browsing?.()) return { kind: 'tab', act: 'switch', name: name.replace(/\.com$/, ''), orOpen: site, title: titled(name), doing: `Going to ${titled(name)}`, note: `Went to ${titled(name)}` };
  if (site || app) return opener(raw, c);
  if (!inside) {
    const near = !/^(?:visit|navigate|head)/i.test(t) && !NOT_A_NAME.test(name) && c.findWindow(name);
    if (near) return focusOn({ w: near, name });
    if (/^(?:switch|jump|flip)/i.test(t) && c.browsing?.() && !NOT_A_NAME.test(name) && !INSIDE.test(name) && !/^(?:here|there|all|out|over|are|can|now|off|up|down|back)$|\b(?:speakers?|headphones?|headset|ear ?(?:phones|buds)|airpods|microphone|mic|camera|screen|monitor|account|language|keyboard)$/.test(name) && tabCould(name, c)) return { kind: 'tab', act: 'switch', name, guess: true, doing: `Looking for ${name}`, note: `Went to the ${name} tab` };
    if (INSIDE.test(name)) return null;
    const found = opener(raw, c);
    return found?.target?.startsWith('http') && c.browsing?.() && siteName(found.target) && !found.browser ? { kind: 'tab', act: 'switch', name: siteName(found.target), orOpen: found.target, title: titled(siteName(found.target)), doing: found.doing, note: found.note } : found;
  }
  return null;
});
/** Whether a tab could be meant, as far as Bob knows which ones are open. */
const tabCould = (name, c) => {
  const names = c.tabs?.() || [];
  return !names.length || (c.windows?.() || []).filter(isBrowser).length > 1 || names.some((n) => fits(n, name, true)); // only the tabs of the browser in front are known
};

P.add(['<close> {name}', 'close (out of|down) {name}', '(shut|close) {name} (down|off)', "(i'm|i am) (done|finished) with {name} (close it|you can close it)"], ({ name: raw }, c, t) => {
  if (NOT_A_NAME.test(raw.replace(/^of /i, ''))) return null;
  const x = windowOf(raw, c);
  if (!x || !(c.findApp(x.name) || c.findApp(bare(raw)))) return null;
  // Quitting is for all of its windows, closing for the one at hand.
  const all = /^(?:quit|exit|kill|get rid|shut \S+ down|shut down)/i.test(t) && c.windows ? c.windows().filter((w) => w.exe === x.w.exe).map((w) => w.id) : [x.w.id];
  return { kind: 'close', window: x.w.id, ...(all.length > 1 && { windows: all }), name: x.name, late: true, closes: true, doing: `Closing ${x.name}`, note: `Closed ${x.name}` };
});

// "Open YouTube and search for lofi beats", or right after it opened: there.
P.add(['(search|look) (there|on there|in there|on it|in it) for {q}', '(search|look) [up] [for] {q} [(there|on there|in there|on it|in it)]'], ({ q }, c, t) => {
  const at = c.at?.();
  // "Look for a parking spot" is said to people as well, and "look up" has had its turn: "look up, he's here".
  if (!at || /^look up\b/i.test(t) || (at.old && /^look/i.test(t)) || OWN.test(q) || NOT_A_NAME.test(q.split(' ')[0]) || /\b(?:and|then)\b/i.test(q) || somewhere(q, c)) return null;
  // "Search NFL highlights" also works right away. "Search Chrome for …" or
  // "search my files for …" names somewhere else, even when we can't do it.
  if (!/^(?:search|look)(?: up| (?:in |on )?(?:there|it))? for /i.test(t) &&
      (at.old || !/^search /i.test(t) || /\b(?:for|emails?|messages?|documents?|files?|contacts?|folder|computer|pc)\b/i.test(q))) return null;
  return lookFor(q, at.where, at.about);
});


/** What the phrases can't put into words: pasting, drawing, telling Bob about yourself. */
function special(t, env) {
  const { findWindow, inked } = env;
  let m;
  const shot = SHOT;
  m = /^(paste|put|drop|stick|attach|add)(?: (this|that|it|the screen ?shot|my screen ?shot|a screen ?shot|the image|the picture))?(?: (here|(?:in|into|in to|to|on|onto) (.{2,40})))?$/i.exec(t);
  if (m && (/^paste$/i.test(m[1]) || (m[2] && m[3]))) {
    const where = (m[4] || '').toLowerCase().replace(/^(?:(?:the|this|my|that) )+/, '');
    const paste = { kind: 'paste', note: 'Pasted it', doing: 'Pasting it' };
    const field = /^(?:chat|here|message|message box|chat box|text box|conversation|box|reply|email|document|doc|page)$/.test(where);
    if (where && !field) {
      const w = findWindow(bare(where));
      if (!w) return null;
      Object.assign(paste, { into: w.id, needsField: true, doing: `Pasting it into ${m[4].replace(/^(?:the|my) /i, '')}` });
    } else if (where) paste.needsField = true;
    if (/^a screen/i.test(m[2] || '')) return [shot, paste];
    // "Put this in the chat" may mean what is on screen, not what was copied last week.
    if (!/^paste$/i.test(m[1])) paste.needsCopy = true;
    return [paste];
  }

  if (/^(?:clear|remove|hide|erase|wipe|get rid of) (?:the |all |of |your |those |these |that |my )*(?:drawings?|annotations?|circles?|arrows?|notes?|bubbles?|writing|doodles?|screen)(?: (?:off|from) (?:the |my )?screen)?$/i.test(t)) return [{ kind: 'clear', note: 'Cleared' }];
  // Bob's own writing on the screen: "make it bigger", "change the colour to blue".
  m = /^make (your|bob's|that|the|those|these|it|them|this)? ?(text|bubbles?|writing|words?|letters|font|drawings?|notes?|lines?|circles?|arrows?)? ?(?:to be |be )?(.{3,40})$/i.exec(t) || /^change (your|bob's|that|the|its|their|those|these|this)? ?(text|bubbles?|writing|drawings?|notes?|lines?|circles?|arrows?)?(?:'s)? ?(?:colou?r|size|text size|font size)? ?to (.{3,40})$/i.exec(t);
  if (m && (m[1] || m[2])) {
    const lasting = /\b(?:from now on|always|by default|every time)\b/i;
    const style = spokenStyle(m[3].replace(lasting, ''));
    const yours = /^(your|bob's)$/i.test(m[1] || '');
    const there = inked?.();
    if (style && (there || (yours && m[2]))) return [{ kind: 'style', style, which: /^(?:text|bubbles?|writing|words?|letters|font|notes?)$/i.test(m[2] || '') || (yours && !m[2]) ? 'words' : /s$/i.test(m[2] || '') || /^(?:those|these|them)$/i.test(m[1] || '') ? 'all' : 'last', keep: yours || lasting.test(m[3]), note: there ? 'Changed it' : 'I’ll write like that from now on' }];
  }
  m = /^(write|display) (.{1,80}?)(?: in (.{3,30}?))? (?:on|across) (?:my |the )?screen(?: in (.{3,30}))?$/i.exec(t);
  if (m && !/^(?:an?|the|my|some|this|that|these|something|your|his|her|what|down|it|me|in|about|out) /i.test(`${m[2]} `)) {
    const said = m[3] || m[4];
    const style = said ? spokenStyle(said) : {};
    // "Display battery percentage on my screen" is a setting, not something to write.
    if (style && (m[1].toLowerCase() === 'write' || said || /^["“]/.test(m[2]))) return [{ kind: 'ink', label: m[2].replace(/^["“]|["”]$/g, '').replace(/^\p{Ll}/u, (c) => c.toUpperCase()), style, note: 'There you go' }];
  }
  m = /^(?:my (?:town|city|home ?town) is|i live in|set my (?:town|city|location) to) ([\p{L}][\p{L} .,'-]{1,40})$/iu.exec(t);
  if (m) return [{ kind: 'town', name: m[1].replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase()) }];
  return null;
}
const SHOT = { kind: 'screenshot', doing: 'Taking a screenshot', note: 'Took a screenshot' };
P.add(['(take|grab|capture|get|do|make) [me] [(a|another|one)] [(quick|new)] (screenshot|screen shot|screen grab|screengrab|screen capture) [[of] (this|that|it|my screen|the screen|my whole screen|the whole screen|(the|this) (page|window)|everything)]', '(screenshot|screen shot) [(this|that|it|my screen|the screen|(the|this) page)]', '(capture|snap) (my|the) screen'], () => SHOT);

/** One reading of a sentence that has been tidied up. */
function read(t, c) {
  return P.match(t, c)?.steps || special(t, c) || c.desk?.(t) || null; // the last one: windows and monitors, see parts/desk.js
}

/** One clause to steps, or null when it needs the model. */
function matchClause(text, c) {
  const t = tidy(text);
  if (!t || t.length > 160) return null;
  const known = c.memo?.get(t);
  if (known !== undefined) return known;
  let found = read(t, c);
  const l = found ? t : loose(t);
  if (l && l !== t) found = read(l, c);
  // Only what makes no sense as it stands may have been misheard.
  const r = !found && repaired(t);
  if (r) found = read(r, c) || (loose(r) !== r && read(loose(r), c)) || null;
  c.memo?.set(t, found);
  return found;
}

/** @param env { findApp(name) strong matches only, findWindow(name, exact), and what else Bob can see: windows(), front(), tabs(), apps(), last() } */
function context(env, before = []) {
  const c = Object.assign(Object.create(env), { hints: [], memo: new Map() });
  // The site a bare "search for shoes" is about: the one just named, or the one just opened if it is still in front.
  c.at = () => {
    const s = c.before?.at(-1);
    if (s?.kind === 'open' && s.app && keyFor(s.app.name)) return { where: 'google', about: { browser: keyFor(s.app.name) } };
    if (s?.starts) return { where: 'google', about: {} };
    const last = !s && env.last?.(), here = s || last?.steps.at(-1), where = siteOf(here);
    if (!where || (!s && !(last.page ? stillThere(last, front(env)) : onSite(front(env), where)))) return null;
    const browser = here.browser || last?.page?.browser;
    return { where, old: !s && !recent(c), about: { ...(browser && { browser }), ...(!s && { followSearch: true }) } };
  };
  c.before = before;
  return c;
}

// --- "again", "it", "the same in Edge" ------------------------------------------------
// Only right after something Bob did by himself, and only when it is plain what was meant.
const R = new Phrases({
  ...P.groups,
  again: "(again|once more|one more time|one more|another|another one|do (it|that) [once] (again|once more)|do the same [thing] again|same again|repeat [(that|it)]|encore)",
  more: '(more|[and] [just] (bit|little|little bit|tad|touch) more|[and] [just] a (tad|touch) more|[still] not (quiet|loud|low|high|bright|dark) enough|further|higher|a bit higher|keep going|carry on|go on|continue|some more|a bit more|a little more|a bit further|a little further|even more|go further|keep scrolling|a little bit more|not enough)',
  less: "([a bit] less|a little less|(a bit|a little) (lower|quieter|softer)|not (that|so) much|[that's] too much|[a bit] too much|[(go)] back a bit|back a little|the other way|[go] the other way)",
  same: '((do|try) (the same [thing]|that|it)|the same [thing]|same [thing]|open (it|that)|now|try|search [for] (it|that)|show (it|that)|(it|that))',
});
const VOLUME = /^volume(?:up|down)$/, ZOOM = /^ctrl\+[=-]$/;
const NO_REPEAT = /^(?:alt\+f4|playpause|volumemute|f11|ctrl\+[caxd0f]|win.*)$/;
/** The other way round, for "too much" and "back a bit". */
const opposite = (s, how) => (s.kind === 'volume' ? turn(false, how) : s.kind === 'brightness' && !s.by ? shine(false, how) : s.kind === 'scroll' ? { ...scroll(s.amount > 0, how) } : s.kind === 'brightness' && s.by ? shine(s.by < 0, how) : VOLUME.test(s.combo) ? turn(s.combo === 'volumedown', how) : ZOOM.test(s.combo) ? key(s.combo === 'ctrl+=' ? 'ctrl+-' : 'ctrl+=', s.combo === 'ctrl+=' ? 'Zoomed out' : 'Zoomed in', { page: true }) : null);
// "More", "on Amazon" and "bring it back" are said to other people as well, so they count
// only right after Bob did something, unless they come with his name.
const SOON = 30000, CLOSE_SOON = 10000;
const age = (c) => Date.now() - c.last().at;
const recent = (c) => c.forBob || age(c) < SOON;
const soon = (act) => (gaps, c, t) => (c.forBob || (recent(c) && !c.wondering) ? act(gaps, c, t) : null);
const set = (s) => (s.kind === 'volume' && s.level !== undefined) || (s.kind === 'brightness' && !s.by); // to a figure: "a bit more" is up from there
const levelled = (s) => set(s) || s.kind === 'scroll' || (s.kind === 'brightness' && s.by) || VOLUME.test(s.combo) || ZOOM.test(s.combo);

const again = (n, c) => {
  const { steps } = c.last();
  const safe = steps.every((s) => ['scroll', 'keys'].includes(s.kind) || (s.kind === 'brightness' && s.by) || (s.kind === 'key' && !NO_REPEAT.test(s.combo)));
  return safe && n && n <= 12 ? Array.from({ length: n }, () => steps.map(({ id, done, ...s }) => s)).flat() : null;
};
R.add('[and] <again>', soon((_, c) => again(1, c)));
R.add(['[and] do (it|that) again {times}', '[and] again {times}', '[and] [do (it|that)] {n} more times', '[and] [do (it|that)] twice more'], soon(({ times, n }, c) => again(count(times || n || 'twice'), c)));
R.add('[and] <more>', soon((_, c, t) => {
  const s = c.last().steps.at(-1);
  if (!levelled(s) && !/^ctrl\+[zy]$/.test(s.combo)) return null;
  const small = /\bbit\b|little/i.test(t);
  if (set(s)) return (s.kind === 'volume' ? turn : shine)(true, small ? 'a bit' : '');
  return small && s.kind === 'scroll' ? scroll(s.amount < 0, 'a bit') : small && VOLUME.test(s.combo) ? turn(s.combo === 'volumeup', 'a bit') : (({ id, done, ...rest }) => rest)(s);
}));
R.add('<less>', soon((_, c, t) => /\b(?:quieter|softer|lower)\b/i.test(t) && (VOLUME.test(c.last().steps.at(-1).combo) || c.last().steps.at(-1).kind === 'volume') ? turn(false, 'a bit') // "a bit quieter" after "quieter" is no "a bit less"
  : opposite(c.last().steps.at(-1), /too much|other way/i.test(t) && !/bit|little/i.test(t) ? '' : c.last().steps.at(-1).kind === 'scroll' ? 'a bit' : /^less$/i.test(t) ? '' : 'a bit')));
R.add('[(back|go|go back)] (up|down) [{small}] [(again|then)]', soon(({ small }, c, t) => {
  const s = c.last().steps.at(-1), up = /\bup\b/i.test(t);
  return s.kind === 'scroll' ? scroll(up, small) : VOLUME.test(s.combo) || s.kind === 'volume' ? turn(up, small) : s.kind === 'brightness' ? shine(up, small) : null;
}));
R.add(['[(even|a bit|a little|make it)] (bigger|larger)', '[(even|a bit|a little|make it)] smaller'], soon((_, c, t) => (ZOOM.test(c.last().steps.at(-1).combo) ? key(/smaller/i.test(t) ? 'ctrl+-' : 'ctrl+=', /smaller/i.test(t) ? 'Zoomed out' : 'Zoomed in', { page: true }) : null)));
R.add('[a bit] (brighter|dimmer|darker)', soon((_, c, t) => (c.last().steps.at(-1).kind === 'brightness' ? shine(/brighter/i.test(t), /bit/i.test(t) ? 'a bit' : '') : null)));

R.add('[<same>] (in|with|using) [{which}] [instead]', soon(({ which = '' }, c) => {
  const s = c.last().steps.at(-1), browser = keyFor(which), target = s.orOpen || (s.kind === 'open' && s.target);
  if (!browser || !/^https?:/.test(target || '') || !(c.hasBrowser?.(browser) || c.findApp(browser))) return null;
  const { id, done, orOpen, act, opened, ...rest } = s;
  return { ...rest, kind: 'open', target, browser, doing: `Opening it in ${titled(browser)}`, note: `Opened it in ${titled(browser)}` };
}));
const there = ({ place: where }, c) => {
  const s = c.last().steps.at(-1);
  return s.query && recent(c) ? searchStep(s.query, place(where)) : null;
};
R.add('[<same>] on {place} [instead]', soon(there));
R.add('(now|what about|how about) {place}', there); // a question by nature

/** The program or page Bob opened, went to or changed last: { w, name } or { page: true }. */
function lastThing(c) {
  const s = c.last().steps.findLast((x) => ['open', 'focus', 'window', 'tab'].includes(x.kind));
  if (!s) return null;
  if (s.kind === 'open' && s.app && !/^ms-settings:/.test(s.app.cmd?.[1] || '')) {
    const w = c.findWindow(bare(s.app.name), true) || c.findWindow(s.app.name.replace(/^(?:Google|Microsoft|Adobe) /, ''), true) || windowOf(s.app.name, c)?.w;
    return w ? { w, name: s.app.name } : null;
  }
  if (s.window) {
    const w = c.windows?.().find((x) => x.id === s.window);
    return w ? { w, name: s.name || w.title } : null;
  }
  const site = s.orOpen ? s.name : s.kind === 'open' && /^https?:/.test(s.target) && (s.where || siteName(s.target));
  return site && onSite(front(c), site) ? { page: true, w: front(c), name: site } : null;
}
R.add(['(close|shut|quit|kill) (it|that|this) [(down|again|now)]'], (_, c) => {
  const x = lastThing(c);
  // A while later "it" may be anything, such as the door.
  if (!x || (age(c) > CLOSE_SOON && !(c.forBob && x.w.id === front(c)?.id))) return null;
  if (x.page) return key('ctrl+w', 'Closed the tab', { tab: true, files: true, closes: true, browser: '' });
  return { kind: 'close', window: x.w.id, name: x.name, late: true, closes: true, doing: `Closing ${x.name}`, note: `Closed ${x.name}` };
});
R.add(['(minimise|minimize|hide|put away) (it|that)', '(maximise|maximize) (it|that)', 'make (it|that) full size'], soon((_, c, t) => {
  const x = lastThing(c), how = /^(?:max|make)/i.test(t) ? 'maximize' : 'minimize';
  return x && { kind: 'window', how, window: x.w.id, name: x.name, note: how === 'minimize' ? 'Minimized' : 'Maximized' };
}));
R.add(['<put> (it|that) [over] (to|on|onto) the {side} [(half|side|hand side)] [of (the|my) screen]', '(snap|dock) (it|that) [(to|on)] [the] {side}'], soon(({ side }, c) => {
  const x = lastThing(c);
  return x && (x.w.id === front(c)?.id ? snap(side) : [focusOn(x), snap(side)]);
}));
// The picture he has just taken. It is on the clipboard as well.
const shot = (act) => soon((_, c) => {
  const { file } = c.last().steps.at(-1);
  return file ? act(file) : null;
});
R.add(['(open|show [me]|see) (it|that|the (screenshot|picture))', 'let me see [(it|that|the (screenshot|picture))]'], shot((file) => ({ kind: 'file', file, doing: 'Opening the screenshot', note: 'Opened the screenshot' })));
R.add(['where (is|are) (it|that|the (screenshot|picture))', "where's (it|that|the (screenshot|picture))", 'where did (it|that|the (screenshot|picture)) go', 'where did you (save|put) (it|that)'], shot((file) => ({ kind: 'say', file, note: 'It’s in your Pictures, in the folder “Bob”, and it is copied, so you can paste it as well', answer: 'It’s in your Pictures, in the folder “Bob”, and it is copied, so you can paste it as well.' })));
// Gone by mistake.
/** What brings back what this step has put away, or null. Also asked by parts/last.js, for "undo that". */
function returning(s) {
  if (s.combo === 'ctrl+w' || (s.kind === 'tab' && s.act === 'close')) return key('ctrl+shift+t', 'Reopened the tab', { tab: true, ...(s.repeat > 1 && { repeat: s.repeat }) });
  if (s.combo === 'win+m' || s.combo === 'win+home') return key(s.combo === 'win+m' ? 'win+shift+m' : 'win+home', 'Brought the windows back');
  if (s.combo === 'win+d') return key('win+d', 'Brought the windows back');
  if (s.kind === 'window' && s.how === 'minimize' && s.window) return focusOn({ w: { id: s.window }, name: s.name || 'it' });
  return null;
}
const back = (_, c) => returning(c.last().steps.at(-1));
R.add(['(bring|get|put) (it|that|them|everything) back', '(reopen|restore) (it|that|them)', 'open (it|that) again', 'bring back that'], soon(back));
R.add('undo (it|that)', back); // nobody says that about the milk
R.add(['[(go|switch|jump)] [back] to the other one', 'the other one', '(not that one|no) the other one', '<goto> the other {name}'], soon((_, c) => {
  const s = c.last().steps.at(-1);
  if (s.kind !== 'focus' || !c.windows) return null;
  const all = c.windows(), was = all.find((w) => w.id === s.window), twins = all.filter((w) => was && w.exe === was.exe && w.id !== was.id);
  return twins.length === 1 ? focusOn({ w: twins[0], name: s.name }) : null;
}));
R.add(['(switch|flip|jump|swap) back [again]', 'back again', 'go back to where i was'], soon((_, c) => (['focus', 'open'].includes(c.last().steps.at(-1).kind) || c.last().steps.at(-1).combo === 'alt+tab' ? key('alt+tab', 'Switched back') : null)));

/** "Excel too", "and Excel", "now YouTube": the same again with another name. */
function too(text, c) {
  const m = /^(?:(?:and|also|now|then|plus|oh and|and also|and now)[ ,]+)(.{2,30}?)(?:,? (?:too|as well|also|please|then|now))*[.!?]*$/i.exec(text) || /^(.{2,30}?),? (?:too|as well|also)(?: please)?[.!?]*$/i.exec(text);
  const s = m && recent(c) && c.last().steps.at(-1);
  if (!s || NOT_A_NAME.test(m[1]) || read(tidy(m[1]), c)) return null;
  if (s.kind === 'open' && !s.query) {
    const found = openable(m[1], c);
    return found && !found.guess ? opener(m[1], c) : null;
  }
  if (!['close', 'window', 'focus'].includes(s.kind) || !s.window) return null;
  const x = windowOf(m[1], c);
  if (!x || x.w.id === s.window) return null;
  if (s.kind === 'focus') return focusOn(x);
  const { id, done, windows, ...rest } = s;
  return { ...rest, window: x.w.id, name: x.name, ...(s.doing && { doing: `Closing ${x.name}` }), note: s.kind === 'close' ? `Closed ${x.name}` : s.note };
}

/** What a sentence means that leans on the one before, or null. */
function follow(text, c) {
  const last = c.last?.();
  if (!last?.steps?.length) return null;
  c.forBob = /\bbob\b/i.test(text);
  c.wondering = /\?\s*$/.test(text) && !/\b(?:can|could|would|will|please|mind)\b/i.test(text); // "Again?" is surprise
  const t = tidy(text), bareT = t.replace(/^(?:and|now|then|also) /i, '');
  const found = R.match(t, c)?.steps || (loose(t) !== t && loose(t) && R.match(loose(t), c)?.steps) || (bareT !== t && R.match(bareT, c)?.steps) || too(straight(text), c);
  return found ? [].concat(found) : null;
}

// --- sentences ------------------------------------------------------------------------
// A new clause starts where a joining word is followed by something to do.
const VERB =
  'open|launch|start|close|quit|take|grab|capture|copy|paste|cut|select|scroll|go|switch|show|search|google|look|type|write|send|click|press|hit|play|pause|mute|unmute|skip|minimi[sz]e|maximi[sz]e|snap|dock|hide|lower|raise|dim|louder|quieter|bookmark|rewind|swap|bring|stop|unmute|volume|next tab|refresh|reload|undo|redo|save|find|tell|put|drop|attach|add|make|create|draw|sketch|reply|read|turn|zoom|ask|email|message|text|post|share|drag|move|delete|bring|pull|give|summari[sz]e|screenshot|pick|choose|check|draft|book|buy|set|rename|download|upload|watch|help|get|let|call|print|forward|fix|change|remove|check|compare|use|try|log|sign|join|fill|enter|highlight|translate|read|schedule|remind|order|pay|submit|accept|decline|answer|see|tap|insert|edit|update|move|sort|wait';
const SPLIT = new RegExp(`(?:\\s*[,;.!?]+\\s*(?:and then |and |then |after that,? |also )?|\\s+(?:and then|and also|and|then|after that,?)\\s+)(?=(?:(?:please|also|just|then|now) )*(?:${VERB})\\b)`, 'gi');


const idOf = (s) => [s.kind, s.combo || s.combos?.join(' ') || s.target || s.window || s.name || s.act || s.level || s.by || '', s.into || ''].join('|');
const tag = (steps) => steps.map((s) => ({ ...s, id: idOf(s) }));

// A condition belongs to everything before it as well: "mute this and open Word when she calls".
const CONDITION = /\s(?:when(?:ever)?|once|as soon as|until|till|unless|if|every (?:time|day|morning|evening|night|week|hour)|in (?:a|an|\S+) (?:minutes?|hours?|seconds?)|at (?:\d|noon|midnight|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)|after (?:the|that|this|i|we|you|he|she|my)|before (?:the|that|i|we|you|he|she|my)|tomorrow|tonight|later)\b/i;

const PLACES = /^(?:open|folder|tab|focus)$/;
const sameKind = (a, b) => a.kind === b.kind || (PLACES.test(a.kind) && PLACES.test(b.kind));

const IT = /\b(?:it|that|this|that one|this one)\b/i;
/** "Open Word, no, Excel": what is left of a sentence once its last change of mind counts. */
function settled(t, c) {
  const change = secondThought(t);
  if (!change) return null;
  const parts = change.before.split(SPLIT).filter((p) => tidy(p));
  const last = parts.pop() || '', first = last && matchClause(last, c), kept = parts.join(', ');
  const joined = (s) => (kept ? `${kept}, ${s}` : s);
  // "Close Spotify, no wait, minimise it": that is Spotify, not whatever happens to be in front.
  const thing = first?.at(-1), [head] = change.after.split(SPLIT);
  if ((thing?.name || thing?.app || thing?.orOpen) && IT.test(head)) {
    const named = change.after.replace(IT, thing.name);
    return thing.window && matchClause(named.split(SPLIT)[0], c)?.at(-1).window === thing.window ? joined(named) : '';
  }
  if (matchClause(head, c)) return first || /^\w+$/.test(last) ? joined(change.after) : null;
  if (!first && !/^(?:open|close|go|switch|turn|set|search|google)\b/i.test(tidy(last))) return null;
  for (const s of amended(tidy(last), change.after)) {
    const found = matchClause(s, c);
    if (found && (!first || sameKind(found[0], first[0])) && !(found[0].kind === 'open' && found[0].query && change.after.length > found[0].query.length)) return joined(s);
  }
  return first ? '' : null; // they changed their mind, but about what?
}

/**
 * What of this request can run right here.
 * @returns { steps, complete, hint } where `complete` means the model isn't needed,
 *   and `hint` is a likely reading that it should know about
 */
function plan(text, env) {
  const t = straight(text), c = context(env);
  const found = understand(t, c);
  const hint = found.complete ? '' : hintFor(t, c, found.steps);
  return { steps: tag(found.steps), complete: found.complete, ...(hint && { hint }) };
}

const LEAVE = { kind: 'nothing', note: 'Left it alone', answer: 'Okay, I’ll leave it.' };

const HANGS_ON_IT = /(?:,|;|\band|\bthen) (?:(?:and|then|but) )?(?:if (?:so|not|it|that|this|they|there|any|none)\b.* \w+ \w+|otherwise \w+ \w+)/i;
function understand(t, c, depth = 0) {
  if (t.length > 400) return { steps: [], complete: false };
  const told = c.last && !depth && follow(t, c);
  if (told) return { steps: told, complete: true };
  const short = tidy(t);
  if (takenBack(short)) {
    const before = short.replace(/[\s,.;!?-]+(?:(?:no|oh|wait|sorry|actually|or)[\s,.]+)*(?:never|forget|actually|don'?t|no|cancel|scratch|leave|skip)\b.*$/i, '')
      .replace(/[\s,]+(?:and|but|or|so|then)(?:[\s,]+(?:then|oh|no|actually))*$/i, ''); // "open Chrome and never mind"
    if (before.split(SPLIT).every((p) => matchClause(p, c))) return { steps: [LEAVE], complete: true };
  }
  const fixed = depth < 3 ? settled(short, c) : null;
  if (fixed !== null) return fixed ? understand(fixed, c, depth + 1) : { steps: [], complete: false };
  // "Open Word, not Excel"
  const rather = /^(.{4,60}?),? not (?:the |in )?[\w ]{2,20}$/i.exec(short);
  const only = rather && matchClause(rather[1], c);
  if (only && !only.some((s) => s.closes || s.query)) return { steps: only, complete: true };

  const whole = matchClause(t, c);
  const parts = t.split(SPLIT).filter((p) => tidy(p));
  // "Look up how long salmon keeps, and if it is more than two days remind me to eat it": what hangs on the answer is not searched for.
  if (whole?.[0].query && HANGS_ON_IT.test(t)) return { steps: [], complete: false };
  // "Google the news and open the first result" is two jobs; "look up how to open and close a jar" is one.
  if (whole && !whole.some((s) => s.needsCopy) && (parts.length === 1 || !whole[0].solo || /\bhow (?:to|do|can)\b/i.test(parts[0]) || (whole.length > 1 && !whole[0].query))) return { steps: merged(whole), complete: !whole.at(-1).more };

  const steps = [];
  let i = 0;
  for (; i < parts.length; i++) {
    c.before = steps;
    c.memo.clear();
    const found = (i && chained(parts[i], steps, c)) || matchClause(parts[i], c);
    // "Open Paint and doodle a cat": the first half is plain even if the second is not.
    const start = !found && /^(.{6,40}?),? (?:and|then)\b/i.exec(parts[i]);
    const begun = start && /^(?:open|launch|start) /i.test(tidy(start[1])) && !CONDITION.test(parts[i]) && matchClause(start[1], c);
    if (begun && begun[0].app && !begun[0].solo) steps.push(...begun);
    if (!found) break;
    // A launcher can still hold a previous command, and a change of focus
    // changes where "paste here" would go. Keep the whole request together.
    if (parts.length > 1 && found.some((s) => s.launcher || s.editorId)) return { steps: [], complete: false };
    const copied = [...steps, ...found].some((s) => s.kind === 'screenshot' || /^ctrl\+[cx]$/.test(s.combo));
    if (found.some((s) => s.needsCopy) && !copied) break;
    steps.push(...found);
    if (found.at(-1).more) {
      i++;
      return { steps: merged(steps), complete: false };
    }
  }
  const rest = parts[i], when = rest && CONDITION.exec(rest);
  if (when && steps.length && matchClause(rest.slice(0, when.index), c)) return { steps: [], complete: false };
  // Closing and saving in one breath can lose work if a dialog appears in between.
  const closing = steps.findIndex((s) => s.closes) + 1 ? steps.findIndex((s) => s.closes) : rest && /^(?:close|quit|exit|shut|kill)\b/i.test(tidy(rest)) ? steps.length : -1;
  if (closing >= 0 && /\b(?:sav(?:e|ed|ing)|unsaved|unless|only if|before|first|not|don't|wait)\b/i.test(t)) {
    const save = steps.findIndex((s) => s.combo === 'ctrl+s');
    return { steps: steps.slice(0, save < 0 ? closing : Math.min(save, closing)).filter((s) => !s.solo), complete: false };
  }
  if (i === parts.length && steps.length) return { steps: merged(steps), complete: true };
  const cut = steps.findIndex((s) => s.solo); // these only make sense together with what follows
  return { steps: cut < 0 ? steps : steps.slice(0, cut), complete: false };
}

/** "...then put it on the left", "...and minimise it": about the window that the clause before it opened, which may take a while to come. */
function chained(text, steps, c) {
  const s = steps.at(-1), t = loose(tidy(text)) || tidy(text);
  const of = s?.kind === 'open' && s.app ? { of: s.app.name } : null;
  if (!of && s?.kind !== 'focus') return null;
  const m = /^(?:put|move|snap|dock|stick) (?:it|that) (?:over )?(?:(?:to|on) )?(?:the )?(left|right)(?: (?:half|side))?(?: of (?:the|my) screen)?$/i.exec(t);
  if (m) return [snap(m[1], of)];
  const found = of && IT.test(t) && matchClause(t, c);
  return found?.length === 1 && ((found[0].kind === 'window' && !found[0].window) || found[0].combo === 'win+shift+right') ? [{ ...found[0], ...of }] : null;
}

/** "New tab and go to YouTube", "open Chrome and YouTube": the page brings its own tab, and its own browser. */
function merged(steps) {
  const site = (s) => (s?.kind === 'open' && s.target?.startsWith('http')) || !!s?.orOpen;
  const browser = (s) => (s.app && keyFor(s.app.name)) || null;
  const out = steps.map((s, k) => {
    const before = steps[k - 1];
    if (!site(s) || !before) return s;
    if (s.query && !s.browser && siteOf(before) === s.where) {
      const key = before.browser || (steps[k - 2] && browser(steps[k - 2]));
      if (key) return { ...s, browser: key };
    }
    // Its own page, not a tab that may be open in another browser.
    if (browser(before)) return { ...(s.orOpen ? openStep(s.title, { target: s.orOpen }) : s), browser: s.browser || browser(before) };
    return s.orOpen && before.combo === 'ctrl+t' ? openStep(s.title, { target: s.orOpen }) : s;
  });
  return out.filter((s, k) => {
    const next = out[k + 1];
    if (!site(next)) return true;
    if (s.starts) return false; // “open the browser and go to YouTube”: the page brings it
    if (next.query && site(s) && !s.query && [next.where, 'google'].includes(siteName(s.orOpen || s.target)) && (next.where === siteName(s.orOpen || s.target))) return false; // the search page is that site
    return !(s.combo === 'ctrl+t' || (browser(s) && browser(s) === next.browser));
  });
}

/** A likely reading that is not certain enough to act on, in a few words for the model. */
function hintFor(t, c, steps) {
  const hints = [...new Set(c.hints)];
  const name = !steps.length && t.replace(/[.!?]+$/, '');
  if (name && name.length < 30 && !NOT_A_NAME.test(name)) {
    const found = openable(tidy(name), c);
    if (found && (!found.guess || found.app)) hints.push(`“${name}” is probably ${found.app ? `the program ${found.app.name}, which they want ${c.findWindow(bare(found.app.name), true) ? 'in front' : 'opened'}` : `the site ${found.site}`}, or the end of an earlier sentence`);
  }
  return hints.slice(0, 2).join('. ');
}

/**
 * Act while listening: the steps of an unfinished sentence that are already
 * certain, because the user has moved on to the next one.
 */
function planEarly(partial, env) {
  if (!/[,;.!?]|\b(?:and|then|after that)\b/i.test(partial)) return [];
  const t = straight(partial), c = context(env);
  const parts = t.split(SPLIT).filter((p) => tidy(p));
  const steps = [];
  const over = parts.slice(0, -1);
  // "open Chrome and ..." is settled a word sooner, whatever follows. After a
  // comma it takes one more word, as that may be "no" or "sorry".
  const end = parts.at(-1) || '';
  const joined = /^(.*?)(?:,|\s+(?:and|then))\s+(?:and|then)\s*$/i.exec(end) || /^(.*?),?\s+(?:and|then)\s*$/i.exec(end) || /^(.*?),?\s+(?:and|then)\b(?!\s+(?:no|not|sorry|wait)\b)/i.exec(end) || /^(.*?),\s+(?!(?:no|nope|not|sorry|wait|i|actually|scratch|or|hang|hold|make|oh|never|forget|uh|um|oops|rather|cancel|strike|in|on|at|when|if|please)\b)[\w']+[\s,.]/i.exec(end);
  let after = end;
  if (joined && /^(?:open|launch|start)\b/i.test(tidy(joined[1]))) {
    over.push(joined[1]);
    after = end.slice(joined[0].length);
  }
  for (const [i, part] of over.entries()) {
    const next = tidy(over[i + 1] ?? after);
    if (/^(?:wait|make(?: (?:that|it|this))?)$|^(?:wait|make (?:that|it))\b/i.test(next)) break; // they are about to change their mind
    const found = matchClause(part, c);
    if (!found || found.some((s) => s.late || s.solo || s.closes || s.needsCopy || s.more || s.kind === 'nothing')) break;
    // "Open YouTube and search for...": that has a page of its own.
    const site = siteName(found.at(-1).orOpen || found.at(-1).target);
    if (site && SEARCHES[site] && (!next || /^(?:search|look|find|play|type|google|watch|listen)\b/i.test(next))) break;
    steps.push(...found);
  }
  return tag(steps);
}

// The first sentences take a hundred times as long as those that follow, because every phrase has
// to be made ready once. Bob does that as he wakes up, a few at a time so that nothing on screen stutters.
const FIRST = ['Open Chrome', 'Switch to Slack', 'Turn it up', 'Close the active tab', 'Look up train times', 'Search YouTube for highlights'];
const REHEARSAL = ['Um', 'Open Word, no, Excel and go back', 'Put Word on the left, please', 'What is it about', 'Set the volume to forty', 'What is a hundred and twenty divided by four', 'What time is it in Tokyo', 'How many ounces in a pound'];
// What goes to the parts of Bob: to draw, to show, to remind, to look something up. Only asked who takes it.
const WISHES = ['Draw a cat', 'Make a flowchart of making tea', 'Make a bar chart: rent 900, food 400', 'Show me a hologram of the heart', 'Explain how a heat pump works', 'Set a timer for five minutes', 'Remind me to call Sam at 3 tomorrow', 'Make this friendlier', 'What is on my calendar on Friday', 'Do my homework'];
let rehearsed = false;
/** @param others functions of a text that will be asked as well  @param takers those of the parts */
function rehearse(env, others = [], takers = []) {
  if (rehearsed) return;
  rehearsed = true;
  // Prime the common paths end to end before the hundreds of less frequent
  // patterns. Keep the work sliced even when system timers are running late.
  const jobs = [], queued = new Set();
  const practice = (say, fns) => jobs.push(...fns.map((fn) => () => fn(say, env)));
  for (const say of FIRST) {
    jobs.push(...P.warmUp(['*', say.split(' ')[0].toLowerCase()], queued));
    practice(say, [planEarly, plan]);
  }
  jobs.push(...P.warmUp(undefined, queued), ...R.warmUp());
  for (const say of FIRST) practice(say, others);
  for (const say of REHEARSAL) practice(say, [planEarly, plan, ...others]);
  jobs.push(...[...WISHES, ...FIRST.slice(0, 3)].flatMap((say) => takers.map((fn) => () => fn(say))));
  let index = 0;
  const next = () => {
    for (const end = performance.now() + 4; index < jobs.length && performance.now() < end; ) {
      try {
        jobs[index++]();
      } catch {} // it was only practice
    }
    if (index < jobs.length) setTimeout(next, 8).unref?.();
  };
  setTimeout(next, 8).unref?.();
}

const isStop = remembered((text) => STOP.test(text.trim().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '')));

// "Open the..." followed by a breath: more is coming. What makes one is in ./breath.
/** @returns how long to wait for the rest, in milliseconds, 0 when nothing is missing */
const waitsFor = (text) => {
  const t = text.trim().replace(/^(?:hey |hi |ok |okay )?bob\b[,.!]*\s*/i, ''), ms = restAfter(t);
  return ms && (ms >= SURE_MS || !matchClause(t, context({ findApp: () => null, findWindow: () => null }))) ? ms : 0;
};
const isUnfinished = (text) => waitsFor(text) > 0;

/**
 * How sure a finished-sounding command must be before Bob acts on it.
 * 'now' can be undone easily, 'soon' costs a little, 'certain' may not come back.
 */
function careFor({ steps }) {
  const oneWay = (s) => s.kind === 'close' || (s.kind === 'key' && ((s.late && !s.words && !s.field && !s.unfield) || s.combo === 'ctrl+s'));
  if (steps.some(oneWay)) return 'certain';
  return steps.some((s) => s.closes || s.late || s.kind === 'paste') ? 'soon' : 'now';
}

const words = (text) => text.toLowerCase().replace(/[‘’]/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, ' ').split(/\s+/).filter(Boolean);
const sameWords = (a, b) => words(a).join(' ') === words(b).join(' ');

module.exports = { plan, planEarly, returning, rehearse, careFor, isStop, isUnfinished, waitsFor, siteFor, clean, words, sameWords };
