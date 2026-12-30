'use strict';
// What Bob knows about the programs people work in. Only what suits the program
// at hand and the request is sent to the model, once, so expertise costs next
// to nothing. The knowledge itself is in ./know: `guide` is what always holds in a
// program, `more` and `jobs` are lines for certain requests: [when, text, where, 'asked'].
// 'asked' keeps a line of `more` for those requests, and for when something went wrong: nobody gets it by a request that is not understood.
const MECHANICS = require('./know/mechanics');
const { BROWSER, inBrowser, onDesktop } = require('./know/where');
const { known: asKnown, ofPC } = require('./know/said');

// These come first and in this order, as two of them may know the same title; every other file in ./know that has `programs` follows by itself.
const FIRST = ['google', 'code', 'web', 'make', 'work', 'office', 'windows'];
const MORE = require('fs').readdirSync(require('path').join(__dirname, 'know')).filter((f) => f.endsWith('.js')).map((f) => f.slice(0, -3)).filter((f) => !FIRST.includes(f)).sort();
const KNOW = [...FIRST, ...MORE].map((f) => require(`./know/${f}`));
// `adds` holds lines for a program whose guide is in another file: { excel: [[when, text, where]] }. They are narrow, so they come first.
const PROGRAMS = KNOW.flatMap((k) => k.programs || []).map((p) => { const adds = KNOW.flatMap((k) => k.adds?.[p.key] || []); return adds.length ? { ...p, jobs: [...adds, ...(p.jobs || [])] } : p; });
const BY_EXE = new Map(PROGRAMS.flatMap((p) => (p.exe || []).map((exe) => [exe, p.key])));
const PAGES = PROGRAMS.filter((p) => p.page).sort((a, b) => !!b.first - !!a.first); // "How to use Google Calendar - YouTube" is a video
const TITLES = PROGRAMS.filter((p) => p.title);
const SAID = PROGRAMS.filter((p) => p.said);
const BY_KEY = new Map(PROGRAMS.map((p) => [p.key, p]));

/** So many characters of a program may go along at once when nobody knows which of its lines are wanted. */
const WHOLE = 899;
/** Those lines from `more` that still fit with the guide, the first ones before the others: a program with many would cost as much as five. */
function within(p, lines, taken = 0) {
  let left = WHOLE - p.guide.length - taken;
  return lines.filter((l) => (left - l.length - 1 >= 0 ? ((left -= l.length + 1), true) : false));
}
/** What there is to say about each when nothing is known of the request. */
const GUIDES = Object.fromEntries(PROGRAMS.map((p) => [p.key, [p.guide, ...within(p, (p.more || []).filter((m) => m[3] !== 'asked').map((m) => m[1]))].join(' ')]));
/** Things worth asking for, shown on the bar while that program is in front. */
const IDEAS = Object.fromEntries(PROGRAMS.filter((p) => p.ideas).map((p) => [p.key, p.ideas]));

const SUFFIX = /\s[-–—]\s(?:Google Chrome(?: for Testing)?|Chromium|Microsoft\W*Edge|Mozilla Firefox|Brave|Opera|Vivaldi|Arc)$/i;
const PROFILE = /\s[-–—]\s[^-–—]{1,40}$/; // Edge and Chrome may add the profile's name

// Pages about something: what they are about is not what they are.
const ABOUT = /(?: [-–|] (?:Google (?:Search|News|Images)|Search|Search Videos|Search Images|Bing|Yahoo Search(?: Results)?|Brave Search|Startpage(?: Search Results)?|Ecosia(?: - Web)?|Perplexity|Wikipedia)| at DuckDuckGo)$/i;

/** The title of the page alone, without the browser's name. */
const pageTitle = (title) => title.trim().replace(SUFFIX, '').replace(/ and \d+ more pages?(?= [-–—] |$)/i, '').trim(); // Edge counts its tabs there

/** Which program a window is, as a key of GUIDES; 'web' for any other page; '' when there is nothing to add. */
function appOf(w) {
  if (!w) return '';
  const exe = (w.exe || '').toLowerCase();
  if (BROWSER.test(exe) || (!exe && SUFFIX.test(w.title))) {
    const title = pageTitle(w.title);
    const both = [title, title.replace(PROFILE, '')];
    if (both.some((t) => ABOUT.test(t))) return 'web';
    for (const t of both) {
      const page = PAGES.find((p) => p.page.test(t));
      if (page) return page.key;
    }
    return 'web';
  }
  if (exe.startsWith('soffice')) return / Calc$/.test(w.title) ? 'localc' : / Writer$/.test(w.title) ? 'lowriter' : ''; // one program for all of LibreOffice
  if (BY_EXE.has(exe)) return BY_EXE.get(exe);
  // Windows shows its own small programs in a frame that belongs to none of them.
  if (!exe || exe === 'applicationframehost') return TITLES.find((p) => p.title.test(w.title))?.key || '';
  return '';
}

/** The programs a request talks about, in the order they are named, at most three. "As an Excel file" names none. */
const KIND_OF_FILE = /\bas (?:an? |the )?(?:google |microsoft |ms )?(?:excel|word|power ?point)(?: (?:file|format|document|version|copy))?\b|\b(?:in|to|into) (?:excel|word|power ?point) format\b/gi;
const mentioned = (said) => mentionedIn(said.replace(KIND_OF_FILE, ' '));
const mentionedIn = (text) => SAID.map((p) => ({ key: p.key, at: text.search(p.said) })).filter((m) => m.at >= 0).sort((a, b) => a.at - b.at).slice(0, 3).map((m) => m.key);

const here = (where, w) => !where || where(w);
/** How to do what is asked in that program: up to `most` short lines, as { key, text }. @param w its window, when it is open */
const recipes = (key, wish, most = 2, w = null) => (BY_KEY.get(key)?.jobs || []).map(([re, text, where], i) => ({ key: `${key} ${i}`, text, fits: re.test(wish) && here(where, w) })).filter((j) => j.fits).slice(0, most);
/** The rest of its guide: what the request needs of it, or all of it when nobody knows what is asked or something went wrong. @param all 'lost', 'trouble' or '' */
function extras(key, wish, w = null, all = '') {
  const p = BY_KEY.get(key), lines = (p?.more || []).map(([re, text, where, only], i) => ({ key: `${key} +${i}`, text, meant: !re || (wish ? re.test(wish) : only !== 'asked'), only, here: here(where, w) })).filter((m) => m.here);
  const meant = lines.filter((m) => m.meant), others = all ? lines.filter((m) => !m.meant && (all === 'trouble' || m.only !== 'asked')) : [];
  const more = new Set(others.length ? within(p, others.map((m) => m.text), meant.reduce((n, m) => n + m.text.length + 1, 0)) : []);
  return lines.filter((m) => m.meant || more.has(m.text)).map((m) => ({ key: m.key, text: m.text, fits: true }));
}

/** How parts such as sliders are worked, for a request that needs one of those on the screen, or after something went wrong. */
function mechanics({ wish, trouble = '', items = [] }) {
  const kinds = new Set(items.map((r) => r.type));
  // Leaves out what is said every time, and the names of what else is there, such as "#2 Cancel".
  trouble = trouble.replace(/(?:If you expected|Two tries in|\d+ tries in) .*?(?= The keys |$)/, '').replace(/#\d+ .*?(?=\. Press |$)/g, '');
  if (trouble) return MECHANICS.filter((m) => m.trouble?.test(trouble)).slice(0, 1);
  return MECHANICS.filter((m) => m.wish?.test(wish) && (!m.kinds || m.kinds.some((k) => kinds.has(k)))).slice(0, 1);
}

const FILES = /\b(?:files?|folders?|desktop|downloads?|pictures?|photos?|images?|documents?|pdfs?|zip|unzip|rename|delete|move|copy|recycle|bin|usb|stick|shortcut)\b/i;
const HERE = /\b(?:this|these|that(?! (?:i|we|you|he|she|it|they|the|my|our|a)\b)|those|it|its|here|them|page|site|article|text|selected|first|link|above|below)\b/i;
/**
 * What to tell the model now.
 * @param front the window in front  @param texts what the user just said  @param wish what this job is about
 * @param trouble the report of what has just failed  @param items what is on the screen  @param has the keys it has been told already
 * @returns [{ key, text }]
 */
function advice({ front, texts = '', wish = texts, trouble = '', items = [], has = new Set() }) {
  // "Find out" is about the web only when nothing else is spoken of.
  const pc = onDesktop(front) || ['windows', 'explorer'].includes(appOf(front)); // then it may be about the computer itself
  const asked = asKnown(wish, pc);
  const named = mentioned(texts).filter((k, _, all) => k !== 'web' || all.length < 2);
  if (pc && wish && !named.includes('windows') && (ofPC(texts) || (!named.length && recipes('windows', asked, 1).length))) named.unshift('windows');
  // The desktop and any page are only what happens to be in front when the request is about something else.
  const idle = !trouble && wish && ((onDesktop(front) && !FILES.test(wish)) || (named.length && !named.includes('web') && !HERE.test(texts) && appOf(front) === 'web'));
  const app = idle ? '' : appOf(front);
  /** Which window a line is about: whether it is Chrome or Firefox matters for the settings as well. */
  const seen = (k) => (k === app || (k === 'browser' && inBrowser(front)) ? front : null);
  const keys = [...new Set([app, ...named])].filter((k) => GUIDES[k]);
  const guides = keys.filter((k) => !has.has(k)).slice(0, 3).map((k) => ({ key: k, text: `[Guide. ${BY_KEY.get(k).guide}]` }));
  const known = keys.filter((k) => has.has(k) || guides.some((g) => g.key === k));
  // When none of its lines fits, the words were not the expected ones: then all of the guide goes along.
  const lost = wish && known.length === 1 && !recipes(app, asked, 1, front).length && !extras(app, asked, front).length;
  const more = known.flatMap((k) => extras(k, asked, seen(k), k !== app ? '' : trouble ? 'trouble' : lost ? 'lost' : ''));
  const how = (named.length ? [...new Set([...named, app])] : [app]).flatMap((k) => recipes(k, asked, 2, seen(k))).slice(0, 3);
  const parts = mechanics({ wish, trouble, items }).map((m) => ({ key: `part ${m.key}`, text: m.text }));
  const lines = [...how, ...more, ...parts].filter((l) => !has.has(l.key));
  return [...guides, ...lines.map(({ key, text }) => ({ key, text: `[How to. ${text}]` }))];
}

// Requests that go better with a moment's thought before the first click.
const HARD = /\b(?:analy[sz]e|compare|research|plan|organi[sz]e|figure out|work out|budget|forecast|formula|pivot|chart|graph|report|presentation|essay|proposal|debug|fix (?:the|this|my)|refactor|error|bug|write (?:a|an|the|some) (?:script|program|function|report|letter|essay|proposal)|calculate|reconcile|categori[sz]e|schedule|itinerary|cheapest|best|step by step|each|every|for all)\b/i;
function demanding(text) {
  const n = text.trim().split(/\s+/).length;
  const joints = (text.match(/\b(?:and|then|after|so that|unless|if|but)\b|[,;]/gi) || []).length;
  return n >= 40 || (n >= 8 && HARD.test(text)) || (n >= 18 && joints >= 3);
}

module.exports = { IDEAS, pageTitle, appOf, mentioned, demanding, GUIDES, recipes, extras, mechanics, advice, PROGRAMS, MECHANICS };
