'use strict';
// What Bob knows about the programs people work in. Only what suits the program
// at hand and the request is sent to the model, once, so expertise costs next
// to nothing. The knowledge itself is in ./know.
const MECHANICS = require('./know/mechanics');

const PROGRAMS = ['google', 'code', 'web', 'make', 'work', 'office', 'windows'].flatMap((f) => require(`./know/${f}`).programs);
const BY_EXE = new Map(PROGRAMS.flatMap((p) => (p.exe || []).map((exe) => [exe, p.key])));
const PAGES = PROGRAMS.filter((p) => p.page);
const TITLES = PROGRAMS.filter((p) => p.title);
const SAID = PROGRAMS.filter((p) => p.said);
const BY_KEY = new Map(PROGRAMS.map((p) => [p.key, p]));

const GUIDES = Object.fromEntries(PROGRAMS.map((p) => [p.key, p.guide]));
/** Things worth asking for, shown on the bar while that program is in front. */
const IDEAS = Object.fromEntries(PROGRAMS.filter((p) => p.ideas).map((p) => [p.key, p.ideas]));

const BROWSER = /^(?:chrome|msedge|firefox|brave|opera|vivaldi|arc)$/;
const SUFFIX = /\s[-–—]\s(?:Google Chrome(?: for Testing)?|Chromium|Microsoft\W*Edge|Mozilla Firefox|Brave|Opera|Vivaldi|Arc)$/i;
const PROFILE = /\s[-–—]\s[^-–—]{1,40}$/; // Edge and Chrome may add the profile's name

/** The title of the page alone, without the browser's name. */
const pageTitle = (title) => title.trim().replace(SUFFIX, '').replace(/ and \d+ more pages?(?= [-–—] |$)/i, '').trim(); // Edge counts its tabs there

/** Which program a window is, as a key of GUIDES; 'web' for any other page; '' when there is nothing to add. */
function appOf(w) {
  if (!w) return '';
  const exe = (w.exe || '').toLowerCase();
  if (BROWSER.test(exe) || (!exe && SUFFIX.test(w.title))) {
    const title = pageTitle(w.title);
    for (const t of [title, title.replace(PROFILE, '')]) {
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

/** The programs a request talks about, in the order they are named, at most three. */
const mentioned = (text) => SAID.map((p) => ({ key: p.key, at: text.search(p.said) })).filter((m) => m.at >= 0).sort((a, b) => a.at - b.at).slice(0, 3).map((m) => m.key);

/** How to do what is asked in that program: up to `most` short lines, as { key, text }. */
const recipes = (key, wish, most = 2) => (BY_KEY.get(key)?.jobs || []).map(([re, text], i) => ({ key: `${key} ${i}`, text, fits: re.test(wish) })).filter((j) => j.fits).slice(0, most);

/** How parts such as sliders are worked, for a request that needs one of those on the screen, or after something went wrong. */
function mechanics({ wish, trouble = '', items = [] }) {
  const kinds = new Set(items.map((r) => r.type));
  // Leaves out what is said every time, and the names of what else is there, such as "#2 Cancel".
  trouble = trouble.replace(/(?:If you expected|Two tries in|\d+ tries in) .*?(?= The keys |$)/, '').replace(/#\d+ .*?(?=\. Press |$)/g, '');
  if (trouble) return MECHANICS.filter((m) => m.trouble?.test(trouble)).slice(0, 1);
  return MECHANICS.filter((m) => m.wish?.test(wish) && (!m.kinds || m.kinds.some((k) => kinds.has(k)))).slice(0, 1);
}

/**
 * What to tell the model now.
 * @param front the window in front  @param texts what the user just said  @param wish what this job is about
 * @param trouble the report of what has just failed  @param items what is on the screen  @param has the keys it has been told already
 * @returns [{ key, text }]
 */
function advice({ front, texts = '', wish = texts, trouble = '', items = [], has = new Set() }) {
  const here = appOf(front);
  const named = mentioned(texts);
  const keys = [...new Set([here, ...named])].filter((k) => GUIDES[k]);
  const guides = keys.filter((k) => !has.has(k)).slice(0, 3).map((k) => ({ key: k, text: `[Guide. ${GUIDES[k]}]` }));
  const how = (named.length ? [...new Set([...named, here])] : [here]).flatMap((k) => recipes(k, wish)).slice(0, 3);
  const parts = mechanics({ wish, trouble, items }).map((m) => ({ key: `part ${m.key}`, text: m.text }));
  const lines = [...how, ...parts].filter((l) => !has.has(l.key));
  return [...guides, ...lines.map(({ key, text }) => ({ key, text: `[How to. ${text}]` }))];
}

// Requests that go better with a moment's thought before the first click.
const HARD = /\b(?:analy[sz]e|compare|research|plan|organi[sz]e|figure out|work out|budget|forecast|formula|pivot|chart|graph|report|presentation|essay|proposal|debug|fix (?:the|this|my)|refactor|error|bug|write (?:a|an|the|some) (?:script|program|function|report|letter|essay|proposal)|calculate|reconcile|categori[sz]e|schedule|itinerary|cheapest|best|step by step|each|every|for all)\b/i;
function demanding(text) {
  const n = text.trim().split(/\s+/).length;
  const joints = (text.match(/\b(?:and|then|after|so that|unless|if|but)\b|[,;]/gi) || []).length;
  return n >= 40 || (n >= 8 && HARD.test(text)) || (n >= 18 && joints >= 3);
}

module.exports = { IDEAS, pageTitle, appOf, mentioned, demanding, GUIDES, recipes, mechanics, advice, PROGRAMS, MECHANICS };
