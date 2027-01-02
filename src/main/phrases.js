'use strict';
// What people say, and the steps it stands for. Each phrase has one meaning;
// anything that takes eyes or judgement is left out and goes to the model.
//
// Steps: { kind, ... } as session.perform runs them. Options they may carry:
// dismiss closes what lies on top, or else the window itself (own).
// solo: only certain once the whole sentence is known. late: never mid-sentence. closes: something goes away.
// tab: goes to a browser (files: File Explorer and Notepad have such tabs too).
// page: means something else entirely in Word or Excel, so only where there is a page.
// words: formats text. field / unfield: only with, or without, the cursor in a text box.
const os = require('os');
const { toUrl, shortNames, isBrowser } = require('./apps');
const { keyFor } = require('./browsers');
const { appOf, pageTitle } = require('./guides');
const { norm, closest, spelled } = require('./names');
const { Phrases, GAPS, number, count, level, ORDINALS } = require('./language');

// --- places ---------------------------------------------------------------------
const SITES = {
  youtube: 'https://www.youtube.com', gmail: 'https://mail.google.com', google: 'https://www.google.com',
  'google docs': 'https://docs.google.com', 'google drive': 'https://drive.google.com', 'google maps': 'https://maps.google.com',
  'google calendar': 'https://calendar.google.com', 'google sheets': 'https://sheets.google.com', 'google slides': 'https://slides.google.com',
  netflix: 'https://www.netflix.com', reddit: 'https://www.reddit.com', twitter: 'https://x.com', facebook: 'https://www.facebook.com',
  instagram: 'https://www.instagram.com', amazon: 'https://www.amazon.com', github: 'https://github.com', chatgpt: 'https://chatgpt.com',
  wikipedia: 'https://www.wikipedia.org', tiktok: 'https://www.tiktok.com', linkedin: 'https://www.linkedin.com', twitch: 'https://www.twitch.tv',
  ebay: 'https://www.ebay.com', whatsapp: 'https://web.whatsapp.com', pinterest: 'https://www.pinterest.com', canva: 'https://www.canva.com',
  'google forms': 'https://forms.google.com', 'google meet': 'https://meet.google.com', 'google keep': 'https://keep.google.com', 'google translate': 'https://translate.google.com',
  'google photos': 'https://photos.google.com', 'google news': 'https://news.google.com', 'google scholar': 'https://scholar.google.com', gemini: 'https://gemini.google.com',
  'stack overflow': 'https://stackoverflow.com', stackoverflow: 'https://stackoverflow.com', 'hacker news': 'https://news.ycombinator.com', npm: 'https://www.npmjs.com', gitlab: 'https://gitlab.com',
  notion: 'https://www.notion.so', trello: 'https://trello.com', figma: 'https://www.figma.com', slack: 'https://app.slack.com', dropbox: 'https://www.dropbox.com', asana: 'https://app.asana.com',
  outlook: 'https://outlook.live.com/mail/', onedrive: 'https://onedrive.live.com', 'microsoft teams': 'https://teams.microsoft.com', perplexity: 'https://www.perplexity.ai', spotify: 'https://open.spotify.com',
  'disney plus': 'https://www.disneyplus.com', hulu: 'https://www.hulu.com', 'prime video': 'https://www.primevideo.com', soundcloud: 'https://soundcloud.com', imdb: 'https://www.imdb.com', etsy: 'https://www.etsy.com',
  quora: 'https://www.quora.com', tripadvisor: 'https://www.tripadvisor.com', airbnb: 'https://www.airbnb.com', skyscanner: 'https://www.skyscanner.net', duolingo: 'https://www.duolingo.com', bluesky: 'https://bsky.app',
  'bbc news': 'https://www.bbc.com/news', bbc: 'https://www.bbc.com', cnn: 'https://www.cnn.com', espn: 'https://www.espn.com', bing: 'https://www.bing.com', duckduckgo: 'https://duckduckgo.com', craigslist: 'https://www.craigslist.org',
};
const SITE_LIST = Object.keys(SITES).map((name) => ({ name, site: SITES[name] }));
// A fresh file, straight away.
const FRESH = { doc: ['docs', 'Google Doc'], document: ['docs', 'Google Doc'], docs: ['docs', 'Google Doc'], sheet: ['sheets', 'Google Sheet'], sheets: ['sheets', 'Google Sheet'], spreadsheet: ['sheets', 'Google Sheet'], slide: ['slides', 'Google Slides deck'], slides: ['slides', 'Google Slides deck'], presentation: ['slides', 'Google Slides deck'], form: ['forms', 'Google Form'] };
const SEARCHES = {
  youtube: 'https://www.youtube.com/results?search_query=', google: 'https://www.google.com/search?q=', amazon: 'https://www.amazon.com/s?k=',
  reddit: 'https://www.reddit.com/search/?q=', wikipedia: 'https://en.wikipedia.org/w/index.php?search=', 'google maps': 'https://www.google.com/maps/search/', maps: 'https://www.google.com/maps/search/',
  github: 'https://github.com/search?type=repositories&q=', 'stack overflow': 'https://stackoverflow.com/search?q=', npm: 'https://www.npmjs.com/search?q=', 'google scholar': 'https://scholar.google.com/scholar?q=',
  'google images': 'https://www.google.com/search?udm=2&q=', 'google news': 'https://news.google.com/search?q=', gmail: 'https://mail.google.com/mail/u/0/#search/', 'google drive': 'https://drive.google.com/drive/search?q=', mdn: 'https://developer.mozilla.org/en-US/search?q=',
  ebay: 'https://www.ebay.com/sch/i.html?_nkw=', etsy: 'https://www.etsy.com/search?q=', spotify: 'https://open.spotify.com/search/', imdb: 'https://www.imdb.com/find/?q=', bing: 'https://www.bing.com/search?q=', duckduckgo: 'https://duckduckgo.com/?q=', pinterest: 'https://www.pinterest.com/search/pins/?q=',
};

// Pages of the Windows settings: [page, title, what it is called, who else has such a page].
// 'apps': many programs have one too ("audio settings" in Teams). 'all': so do websites and the browser itself.
// Without it there is only one, whatever is in front.
const SETTINGS = [
  ['bluetooth', 'Bluetooth', 'bluetooth|bluetooth devices|bluetooth and devices'], ['network-wifi', 'Wi-Fi', 'wifi|wireless|wireless network'], ['network', 'Network', 'network and internet|ethernet'], ['network', 'Network', 'network|internet', 'apps'],
  ['network-vpn', 'VPN', 'vpn', 'apps'], ['network-airplanemode', 'Airplane mode', 'airplane mode|aeroplane mode|flight mode'], ['network-mobilehotspot', 'Mobile hotspot', 'mobile hotspot|hotspot'],
  ['nightlight', 'Night light', 'night light|nightlight|blue light|blue light filter'], ['display', 'Display', 'display|screen|monitor|resolution|screen resolution|display resolution|scaling|display scaling', 'apps'], ['sound', 'Sound', 'sound|audio|speaker|speakers|sound output|audio output', 'apps'],
  ['powersleep', 'Power', 'battery|power and battery|power and sleep'], ['powersleep', 'Power', 'power|sleep|energy', 'apps'], ['storagesense', 'Storage', 'disk space'], ['storagesense', 'Storage', 'storage', 'all'], ['printers', 'Printer', 'printers and scanners'], ['printers', 'Printer', 'printer|printers|scanner', 'apps'],
  ['mousetouchpad', 'Mouse', 'mouse|cursor speed|mouse speed', 'apps'], ['devices-touchpad', 'Touchpad', 'touchpad|trackpad'], ['typing', 'Typing', 'keyboard|typing', 'apps'], ['taskbar', 'Taskbar', 'taskbar|task bar'],
  ['multitasking', 'Multitasking', 'multitasking|window snapping'], ['multitasking', 'Multitasking', 'snap', 'apps'], ['defaultapps', 'Default apps', 'default app|default apps|default browser|default programs'], ['appsfeatures', 'Installed apps', 'installed apps|apps and features'], ['appsfeatures', 'Installed apps', 'apps', 'apps'],
  ['startupapps', 'Startup apps', 'startup apps|start up apps|startup programs'], ['startupapps', 'Startup apps', 'startup', 'all'], ['dateandtime', 'Date and time', 'date and time|time and date|clock|time zone|timezone', 'all'], ['regionlanguage', 'Language', 'windows language'], ['regionlanguage', 'Language', 'region|language|language and region|time and language', 'all'],
  ['windowsupdate', 'Windows Update', 'windows update|windows updates'], ['windowsupdate', 'Windows Update', 'update|updates', 'all'], ['about', 'About this PC', 'about this pc|about my pc'], ['about', 'About this PC', 'about|system information', 'all'], ['lockscreen', 'Lock screen', 'lock screen|lockscreen'],
  ['personalization-background', 'Background', 'desktop background|desktop wallpaper'], ['personalization-background', 'Background', 'background|wallpaper', 'all'], ['quiethours', 'Focus', 'focus assist'], ['quiethours', 'Focus', 'do not disturb|focus', 'apps'], ['remotedesktop', 'Remote desktop', 'remote desktop'],
  ['clipboard', 'Clipboard', 'clipboard', 'apps'], ['apps-volume', 'Volume mixer', 'volume mixer|app volume'], ['easeofaccess-display', 'Text size', 'ease of access'], ['easeofaccess-display', 'Text size', 'text size|accessibility', 'all'], ['fonts', 'Fonts', 'font|fonts', 'all'], ['themes', 'Themes', 'windows theme'], ['themes', 'Themes', 'theme|themes', 'all'],
  ['notifications', 'Notifications', 'notification|notifications', 'all'], ['privacy', 'Privacy', 'privacy', 'all'], ['privacy-webcam', 'Camera', 'camera|webcam', 'all'], ['privacy-microphone', 'Microphone', 'microphone|mic', 'all'], ['privacy-location', 'Location', 'location', 'all'], ['yourinfo', 'Account', 'account|accounts', 'all'], ['personalization', 'Personalisation', 'personalisation|personalization', 'apps'],
].flatMap(([page, title, names, shared = '']) => names.split('|').map((name) => ({ name, page, title, shared })));
const PAGES = new Map(SETTINGS.map((s) => [s.name, s]));
const SWITCHES = /^(?:bluetooth|wifi|night light|nightlight|blue light filter|airplane mode|aeroplane mode|flight mode|mobile hotspot|hotspot|do not disturb|focus assist)$/;

// "Go to videos" may be about the page, so it takes "my" or "folder".
const FOLDER = '(downloads|documents|pictures|videos|music)';
const PROGRAMS = 'app|application|program|programme|website|web site|site|folder|window|web page|homepage|home page';
const bare = (name) => name.toLowerCase().replace(/^(?:(?:the|my|a|an|up|that|this) )+/, '').replace(new RegExp(` (?:${PROGRAMS})$`), '').trim();

function siteFor(name) {
  const key = bare(name).replace(/\.com$/, '');
  return Object.hasOwn(SITES, key) ? SITES[key] : null;
}

// --- the program in front ---------------------------------------------------------
// The same wish takes other keys in other programs, and in most it has none.
const lineOf = ['home', 'shift+end'], wordOf = ['ctrl+right', 'ctrl+left', 'ctrl+shift+right'];
const HANDS = {
  word: { bullets: 'ctrl+shift+l', heading: 3, centre: 'ctrl+e', left: 'ctrl+l', right: 'ctrl+r', justify: 'ctrl+j', word: wordOf, line: lineOf, paragraph: ['ctrl+down', 'ctrl+up', 'ctrl+shift+down'], dropline: [...lineOf, 'delete'], dropword: 'ctrl+backspace', newline: 'enter', replace: 'ctrl+h', fresh: 'ctrl+n' },
  gdocs: { bullets: 'ctrl+shift+8', numbers: 'ctrl+shift+7', heading: 6, centre: 'ctrl+shift+e', left: 'ctrl+shift+l', right: 'ctrl+shift+r', justify: 'ctrl+shift+j', word: wordOf, line: lineOf, dropline: [...lineOf, 'delete'], dropword: 'ctrl+backspace', newline: 'enter', replace: 'ctrl+h' },
  gmail: { bullets: 'ctrl+shift+8', numbers: 'ctrl+shift+7' },
  notepad: { word: wordOf, line: lineOf, dropline: [...lineOf, 'delete'], dropword: 'ctrl+backspace', newline: 'enter', replace: 'ctrl+h', fresh: 'ctrl+n' },
  vscode: { word: 'ctrl+d', line: 'ctrl+l', dropline: 'ctrl+shift+k', dropword: 'ctrl+backspace', newline: 'enter', replace: 'ctrl+h', comment: 'ctrl+/' },
  excel: { replace: 'ctrl+h', fresh: 'ctrl+n' },
};
const front = (c) => c.front?.() || null;
// The programs whose own shortcuts are told apart below.
const KEYS_KNOWN = /^(?:gdocs|gsheets|gslides|gmail|gcalendar|gdrive|excel|excelweb|word|powerpoint|outlook|outlookweb|teams|slack|vscode|visualstudio|jetbrains|terminal|github|notion|explorer|pdf)$/;
/** 'word', 'gdocs', 'web' and so on; '' for a program Bob knows nothing about; undefined when he can't see. */
function program(c) {
  if (!c.front) return undefined;
  const w = front(c);
  if (w?.exe === 'notepad') return 'notepad';
  const key = appOf(w);
  // A shop or a video site is a page like any other here.
  return KEYS_KNOWN.test(key) ? key : isBrowser(w || {}) ? 'web' : '';
}
const playing = (c) => /(?:^|[-–] )YouTube$/.test(pageTitle(front(c)?.title || ''));
const inCall = (c) => /^(?:ms-teams|teams|zoom|webex)$/.test(front(c)?.exe || '') || /^Meet [-–]/.test(front(c)?.title || '');
const NO_FORMATS = /^(?:web|vscode|visualstudio|jetbrains|terminal|explorer|github|gcalendar|gdrive|pdf)$/;

const key = (combo, note, about) => ({ kind: 'key', combo, note, ...about });
const keys = (combos, note, about) => (Array.isArray(combos) ? { kind: 'keys', combos, note, ...about } : key(combos, note, about));
/** The keys for this in the program in front, or null when it is not one that Bob knows. */
const by = (c, what, note, about) => {
  const combo = HANDS[program(c)]?.[what];
  return combo ? keys(combo, note, { field: true, ...about }) : null;
};

// --- names ----------------------------------------------------------------------
const quote = (s) => (s.length > 44 ? `${s.slice(0, 43).trimEnd()}…` : s);
const SPELLED = { youtube: 'YouTube', github: 'GitHub', chatgpt: 'ChatGPT', tiktok: 'TikTok', linkedin: 'LinkedIn', ebay: 'eBay', whatsapp: 'WhatsApp', bbc: 'BBC', cnn: 'CNN', espn: 'ESPN', imdb: 'IMDb', npm: 'npm', 'bbc news': 'BBC News' };
const titled = (name) => SPELLED[name] || (/\./.test(name) ? name : name.replace(/(^| )\w/g, (c) => c.toUpperCase()));
const openStep = (name, extra) => ({ kind: 'open', doing: `Opening ${name}`, note: `Opened ${name}`, ...extra });
const searchStep = (q, where = 'google', about = {}) => ({ kind: 'open', target: SEARCHES[where] + encodeURIComponent(q), solo: true, query: q, where, doing: `Searching ${where === 'google' ? '' : `${where} `}for ${quote(q)}`, note: `Searched ${where === 'google' ? '' : `${where} `}for “${quote(q)}”`, ...about });

// "Switch to dark mode" is about the app itself. If the explicit tab
// rules decline e.g. "the ninth tab", don't guess a title from it later.
const INSIDE = /\b(?:mode|theme|view|language|account|profile|layer|sheet|page|tabs?|slide|landscape|portrait|one|settings|home|messages|search|files|photos|calendar|mail|english|french|spanish|german)\b/i;
const NOT_A_NAME = /\b(and|then|in|on|with|to|new|file|link|first|second|next|this|that|it|when|if|after|at|until|about|for|of|from)\b/i;
const GENERIC = /^(?:link|file|files|task|tasks|phone|media|player|video|image|picture|photo|document|email|mail|message|page|folder|game|app|web|control|center|panel|tool|tools|editor|viewer|recorder|voice|sound|remote|connection|desktop|quick|support|help|home|search|security|update|user|cloud|one|project|report|list|item|result|article|post|chat|call|meeting|invite|attachment|download|menu|start|sheet|slide|presentation|notes?|new|first|last|next|signals|cursors|times?|words|cells?|team|box|door|window|budget|invoice|letter|drawer|bank|bottle|book|story|store ?front|disk|system|information|event|map|character|keyboard|intel|graphics)$/i;
const BROWSER = '(?:the |my )?(?:google |microsoft |mozilla )?(?:chrome|edge|brave|vivaldi|firefox)(?: browser)?';

/** The app of that name. "Google" is a site, even though Google Chrome is installed. */
function installed(name, c) {
  const app = c.findApp(name);
  return app && !(siteFor(name) && !shortNames(app.name).includes(norm(name)) && norm(app.name) !== norm(name)) ? app : null;
}

/** The installed app, the site or the address that goes by this name; fuzzy only when one of them clearly stands out. */
function openable(raw, c) {
  const name = bare(raw);
  if (name.length < 2) return null;
  // A browser is there even while the app list is still loading.
  const app = installed(name, c) || (!siteFor(name) && (c.findApp(spelled(name)) || c.findApp(norm(raw)) || (c.hasBrowser?.(keyFor(name)) ? { name: titled(name) } : null)));
  // "The link" is not Phone Link.
  if (app && GENERIC.test(name) && app.name.toLowerCase() !== name) return null;
  if (app) return { app, name };
  const site = siteFor(name) || toUrl(name.replace(/ dot /g, '.').replace(/ (?=(?:com|org|net|co\.uk)$)/, '.'));
  if (site) return { site, name: name.replace(/ dot /g, '.') };
  if (!c.apps || GENERIC.test(name) || NOT_A_NAME.test(name.replace(/ (?:it|in|if i|if|that|one|to)$/, '')) || name.length > 24) return null;
  const strict = /^(?:the|a|an|this|that) /i.test(raw);
  const found = closest(spelled(name), known(c.apps()), { strict, nameOf: (x) => x.names });
  if (!found) return null;
  if (found.rival && norm(found.rival.name) !== norm(found.item.name)) return void c.hints?.push(`“${name}” may be ${found.item.title || found.item.name} or ${found.rival.title || found.rival.name}`);
  return { ...(found.item.app ? { app: found.item.app } : { site: found.item.site }), name: found.item.name, guess: true };
}

const lists = new WeakMap();
/** Apps and sites under every name they go by, made once for each list of apps. */
function known(apps) {
  let list = lists.get(apps);
  if (!list) {
    list = [...apps.map((app) => ({ app, name: app.name, title: app.name, names: shortNames(app.name).filter((n) => !GENERIC.test(n)) })), ...SITE_LIST.map((s) => ({ ...s, title: titled(s.name), names: [s.name] }))];
    // Spotify is both; the app comes first.
    const seen = new Set();
    list = list.filter((x) => !seen.has(norm(x.name).replace(/^(?:google|microsoft) /, '')) && seen.add(norm(x.name).replace(/^(?:google|microsoft) /, '')));
    lists.set(apps, list);
  }
  return list;
}

function opener(raw, c) {
  if (raw.length > 60) return null;
  // "YouTube in Chrome" goes straight to the page, in that browser.
  const inside = new RegExp(`^(.+?) (?:in|on|with|using|inside) (${BROWSER})(?: browser)?$`, 'i').exec(raw);
  if (inside) {
    const browser = keyFor(inside[2]);
    const what = openable(inside[1], { ...c, findApp: () => null, hasBrowser: null, apps: c.apps, hints: c.hints });
    const url = what?.site || (what?.app && siteFor(what.name));
    if (!url || !(c.hasBrowser?.(browser) || c.findApp(browser))) return null;
    return openStep(titled(what.name), { target: url, browser });
  }
  if (raw.length > 40) return null;
  const what = openable(raw, c);
  if (!what) return null;
  if (what.app) return openStep(what.app.name.replace(/^(?:Google|Microsoft|Mozilla) (?=\w)/, ''), { target: what.guess ? what.app.name : what.name, app: what.app });
  return openStep(titled(what.name), { target: what.site });
}

/** "Word, Excel and Outlook": every one of them, or nothing. */
function openAll(raw, c) {
  const single = opener(raw, c);
  if (single) return [single];
  const names = raw.split(/\s*,\s*(?:and\s+)?|\s+and\s+/i).map((n) => n.replace(/^(?:open|launch|start) /i, '')).filter(Boolean);
  if (names.length < 2 || names.length > 6) return null;
  const all = names.map((n) => opener(n, c));
  return all.every(Boolean) ? all : null;
}

const labelOf = (w) => w.title.split(/\s[-–—|]\s/).at(-1).trim();
/** The open window of that program (`exact`), or else one that has the words in its title. */
function windowOf(raw, c, exact = true) {
  const name = bare(raw);
  if (!name || GENERIC.test(name)) return null;
  if (name === 'google') return null; // the page, not the browser
  const usual = /^(?:web )?browser$/.test(name) && c.windows?.().find(isBrowser);
  if (usual) return { w: usual, name };
  const w = c.findWindow(name, true) || c.findWindow(spelled(name), true);
  if (w) return { w, name };
  if (c.windows && name.length < 24 && !NOT_A_NAME.test(name)) {
    const app = c.apps && c.findApp(name), called = app && c.findWindow(app.name.replace(/^(?:Google|Microsoft|Adobe) /, ''), true);
    if (called) return { w: called, name };
    const found = closest(spelled(name), c.windows().map((x) => ({ w: x, name: labelOf(x).replace(/^(?:Google|Microsoft\W*|Mozilla) /i, '') })), { strict: /^(?:the|a|this|that) /i.test(raw) });
    if (found && (!found.rival || found.rival.name === found.item.name)) return { w: found.item.w, name: found.item.name };
  }
  const near = !exact && !NOT_A_NAME.test(name) && c.findWindow(name);
  return near ? { w: near, name } : null;
}

/** A tab by a name that is not quite right: "the recipies tab". */
function tabNamed(name, c) {
  const names = c.tabs?.() || [];
  if (!names.length) return name;
  const wanted = name.toLowerCase().split(/\s+/).filter(Boolean);
  const has = (title) => wanted.every((w) => title.toLowerCase().includes(w));
  if (names.some(has)) return name;
  const parts = names.flatMap((title) => title.split(/\s[-–—|·:]\s|[\s,/&]+/).filter((w) => w.length > 3).map((w) => ({ title, name: w })).concat(title.split(/\s[-–—|·]\s/).map((w) => ({ title, name: w }))));
  const found = closest(name, parts);
  if (!found || (found.rival && found.rival.title !== found.item.title)) return name;
  const again = parts.filter((p) => norm(p.name) === norm(found.item.name)).map((p) => p.title);
  return new Set(again).size === 1 ? found.item.name : name;
}

// --- the phrases -------------------------------------------------------------------
const P = new Phrases({
  open: '((open|launch|start|get) me|open [up]|launch|start [up]|fire up|boot up|load up|load|pull up|bring up|pop open|pop up|crack open|give me)',
  close: '(close [(down|out|off|up)]|shut [down]|quit [out of]|exit [out of]|kill [off]|get rid of|end|get out of)',
  goto: '((go|switch|swap|change|jump|flip|hop|move|skip|get|head|come|take me|bring me|get me|return|cut|nip) [back] [over] to|get me (into|onto)|back to|focus [on]|navigate to|visit|go on|go into)',
  show: '(show [me]|let me see|open [up]|pull up|bring up|display|view|see|get|take me to|go to|have a look at|get me)',
  the: '[(the|this|that|my|a|an|our)]',
  win: '[(the|this|that|my)] [(current|active|whole|open)] (window|app|program|programme|application)',
  it: '(this|that|it)',
  put: '(snap|dock|put|move|push|shove|throw|stick|send|place|slide|drag|shift|pop|chuck|stuff|bring|get|have)',
  side: '[(over|back)] [(to|on|onto|at|against|in|into)] [the] {side} [(half|side|hand side|edge)] [of [(the|my)] (screen|display|monitor)]',
  screen: '[(over|across)] (to|on|onto|over to) [(the|my)] (other|second|next|external|2nd) (screen|monitor|display)',
  vol: '[(the|my)] [(system|computer|laptop|speaker|pc|sound|music)] (volume|sound|audio|sound level|volume level)',
  webpage: '(the|this) (page|website|site|web page|webpage)',
  bright: '[(the|my)] [(screen|display|monitor)] brightness',
  text: '(this|that|it|the text|the selection|the selected text|this text|that text|the highlighted text|selected text|these|the title i selected)',
  browser: '(browser|chrome|google chrome|edge|microsoft edge|firefox|brave|opera|vivaldi)',
  doc: '(page|web page|webpage|site|website|document|doc|pdf|sheet|spreadsheet|file|article|email|text)',
  picture: '(pictures|images|photos|pics)',
  address: "[(the|my)] [(browser|browser's)] (address|url|search and address) bar",
  lineEnd: 'to [the] (start|beginning|end) of [(the|this|my)] [current] line',
});

Object.assign(GAPS, {
  small: "(?:(?:just )?an? (?:(?:little|tiny|wee|small|slight|teeny) )?(?:bit|little|tad|touch|smidge|notch|hair|fraction)(?: (?:more|further|lower|higher))?|slightly|ever so slightly|(?:quite )?a (?:whole |good )?(?:lot|bunch|good bit)(?: more)?|loads|way|much|lots|more|further|some more|some|a good bit)",
  browser: '(?:browser|google chrome|chrome|microsoft edge|edge|firefox|brave|opera|vivaldi)',
  place: `(?:${Object.keys(SEARCHES).sort((a, b) => b.length - a.length).join('|').replace(/ /g, ' ?')})`,
  folder: FOLDER.replace('(', '(?:'),
  // Navigation takes a small whole number. A level such as "4 percent" is
  // valid for the volume, but must never become a tab number or a key count.
  hops: '(?:[1-9]|one|two|three|four|five|six|seven|eight|nine)',
  tabOrder: `(?:${ORDINALS.slice(0, 8).join('|')}|1st|2nd|3rd|[4-8]th)`,
  page: `(?:${[...PAGES.keys()].sort((a, b) => b.length - a.length).join('|')})`,
});
const size = (s = '') => (/little|bit|tad|touch|smidge|notch|hair|slight|fraction/i.test(s) && !/good bit/i.test(s) ? 'small' : /lot|loads|way|much|bunch|good bit/i.test(s) ? 'large' : 'normal');
const place = (s) => Object.keys(SEARCHES).find((k) => k.replace(/ /g, '') === s.toLowerCase().replace(/ /g, ''));

// Tabs. For relative positions the window matters. A tab in an editor,
// for example, is not a reason to bring a background browser to the front.
const onWeb = (c) => !c.front || isBrowser(front(c) || {});
const newTab = ({ browser } = {}) => key('ctrl+t', 'New tab', { tab: true, solo: true, files: true, ...(browser && { browser: browser.toLowerCase() }) });
P.add(['[(make|open|give|get|create|start|add|have|i need|i want|pop)] [up] [me] [(a|another|one|one more)] (new|fresh|blank|empty|another|extra) [{browser}] tab [in [(the|my)] {browser}]', '(open|make|give|get|create|add) [up] [me] (a|another|one more) tab', 'another tab'], newTab);
P.add('<close> [(the|this|that|my|a)] [(current|open|active)] [{browser}] tab [(in|on|from) [(the|my)] {browser}] [[that] (i am|i\'m|we are|we\'re) (on|in|at)]', ({ browser = '' }) => key('ctrl+w', 'Closed the tab', { tab: true, files: true, closes: true, browser: browser.toLowerCase() }));
P.add([
  '(reopen|restore|recover|bring back|get back|open|undo closing|open again) [(the|that|my)] [(last|previous|most recent)] [(closed|last closed|recently closed|just closed|previous|last)] tab [(that|which)] [i [just] closed] [by (accident|mistake)] [again]',
  '(bring|get|open) (the|that|my) [last] [closed] tab (back|again) [up]', 'undo (close|closing) [(the|that|this)] tab', 'i [(just|accidentally|didn\'t mean to)] (closed|close) (that|the|a|this|my) [wrong] tab [by (accident|mistake)] [and] [please] [can you] (bring|get|open|reopen|restore|undo) (it|that) [(back|again)]',
], (_, c, t) => (/^open (?:the |that |my )?(?:last |previous )?tab$/i.test(t) ? null : key('ctrl+shift+t', 'Reopened the tab', { tab: true })));
P.add([
  '(reopen|restore|recover|bring back|get back|open) (the|that|my) [last] [browser] tab [(that|which)] i [just] [accidentally] closed [by (accident|mistake)]',
  '(bring|get) (the|that|my) [browser] tab [that] i [just] [accidentally] closed back [up]',
  '(reopen|restore|recover|bring back|undo closing) [(the|that|my)] [(last|most recent|previous)] [(closed|recently closed)] browser tab',
], (_, c) => onWeb(c) ? key('ctrl+shift+t', 'Reopened the tab', { tab: true, solo: true }) : null);
P.add(['[<goto>] [the] next tab [over]', '[(go|move|jump|switch|skip)] [(one|a|1)] tab [over] [to the] right', '[(go|switch|jump) to] the tab (on|to) (the|my) right'], () => key('ctrl+tab', 'Next tab', { tab: true, files: true }));
P.add(['[<goto>] [the] (previous|last|prior) tab', '[(go|move|jump|switch|skip)] [(one|a|1)] tab [over] [to the] left', '[(go|move|jump)] back (one|a) tab', '[(go|switch|jump) to] the tab (on|to) (the|my) left'], () => key('ctrl+shift+tab', 'Previous tab', { tab: true, files: true }));
P.add([
  '[<goto>] [the] (next|previous|prior) browser tab',
  '(go|jump|switch|take me) (forward|forwards|back|backwards) (one|a|1) [browser] tab',
  '(<goto>|show me) the [browser] tab [(just|immediately|directly)] (to|on) (the|my) {side}',
  '(go|jump|switch|skip|take me) {n:hops} [browser] tabs [over] [to (the|my)] {side}',
], ({ n }, c, t) => {
  if (!onWeb(c)) return null;
  const left = /\b(?:previous|prior|backwards|left)\b|back (?:one|a|1) /i.test(t), repeat = n ? number(n) : 1;
  const note = repeat > 1 ? `Went ${repeat} tabs to the ${left ? 'left' : 'right'}` : left ? 'Previous tab' : 'Next tab';
  return key(left ? 'ctrl+shift+tab' : 'ctrl+tab', note, { tab: true, solo: true, ...(repeat > 1 && { repeat }) });
});
// Ctrl+9 means the far end of the strip regardless of its length. The
// unqualified "last tab" above still means the previous one.
P.add([
  '[(<goto>|show me)] [the] (leftmost|rightmost|left-most|right-most|far left|far right) [browser] tab',
  '[(<goto>|show me)] [the] [browser] tab ((on|at|to) (the|my) far|all the way (on|to) the) {side}',
], (_, c, t) => {
  if (!onWeb(c)) return null;
  const left = /left/i.test(t);
  return key(left ? 'ctrl+1' : 'ctrl+9', left ? 'Went to the leftmost tab' : 'Went to the rightmost tab', { tab: true, solo: true });
});
P.add(['<goto> [(the|my)] {ord:tabOrder} [browser] tab [from the left]', '(show me|open|bring up) the {ord:tabOrder} [browser] tab', '[(<goto>|show me|bring up)] [browser] tab [number] {n:hops}', '{ord:tabOrder} tab'], ({ ord, n }) => {
  const at = ord ? ORDINALS.indexOf(ord.toLowerCase()) + 1 || parseInt(ord, 10) : number(n);
  return at >= 1 && at <= 8 ? key(`ctrl+${at}`, `Went to tab ${at}`, { tab: true, solo: true }) : null;
});
P.add(['(duplicate|clone) [(this|the|that)] [current] tab', '(make|open|create) a (copy|duplicate) of (this|the|that) tab', 'open this (page|tab|site) [again] in (another|a new|a second) tab'], () => keys(['alt+d', 'alt+enter'], 'Duplicated the tab', { tab: true }));
P.add('(move|shift|push) [(this|the)] tab [one] [(over|along)] [to the] {side}', ({ side }) => key(/left/i.test(side) ? 'ctrl+shift+pageup' : 'ctrl+shift+pagedown', `Moved the tab ${side.toLowerCase()}`, { tab: true }));
// "close all tabs" or "the extra tab" need eyes, so the model takes those.
const VAGUE_TAB = /\b(?:all|others?|every|both|these|those|extra|duplicate|current|tabs?|new|old|wrong|only|but|except|unsaved|(?:un)?pinned|(?:un)?muted|(?:in)?active|closed|blank|empty|if|when|unless|before|after|and|then|or|not|don't)\b|,|^(?:the|a|this|that|my)$/i;
const TAB_POSITION = /\b(?:(?:right|left)(?:-?most)?|next|previous|prior|first|last|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|\w+teenth|\w+tieth|\d+(?:st|nd|rd|th))\b/i;
P.add(['(close|shut) [(the|my|that)] {name} tab', '(<goto>|open|show me|find|bring up|pull up) [(the|my|that)] {name} tab'], ({ name }, c, t) => {
  if (name.length > 40 || VAGUE_TAB.test(name) || TAB_POSITION.test(name) || number(name.replace(/ browser$/i, '')) !== null) return null;
  const close = /^(?:close|shut)/i.test(t), called = tabNamed(name.toLowerCase(), c);
  return { kind: 'tab', act: close ? 'close' : 'switch', name: called, late: close, closes: close, doing: `${close ? 'Closing' : 'Going to'} the ${name} tab`, note: `${close ? 'Closed' : 'Went to'} the ${name} tab` };
});

// The browser and its pages.
P.add('[(open|go|start|launch|give me|get me|make|create|use|i want|i need|have)] [up] [(a|an|another|the)] [new] (incognito|private|inprivate|in private) [(window|tab|mode|browsing|browser|session)] [(window|mode|tab)] [in {browser}]', ({ browser }, c, t) => (/^(?:in )?private$/i.test(t) ? null : key('ctrl+shift+n', 'Private window', { tab: true, solo: true, ...(browser && { browser: browser.toLowerCase() }) })));
P.add(['[(open|make|give me|get me|create|start|launch|pop)] [up] [(a|another)] new window', '(open|make|give me|create) another window'], () => key('ctrl+n', 'New window', { solo: true }));
P.add('[(open|make|give me|get me|create|start|launch)] [up] [(a|another)] new {browser} window', ({ browser }) => key('ctrl+n', 'New window', { solo: true, tab: true, browser: browser.toLowerCase() }));
P.add(['(bookmark|favourite|favorite) [(this|the|that)] [(page|site|website|web page|webpage|tab)]', 'bookmark it', '(add|save|put) (this|the|that) [(page|site|website|web page|tab)] (to|in|into) [(my|the)] (bookmarks|favourites|favorites)', '(add|make) [(this|a)] bookmark [(for|of) this [page]]'], () => key('ctrl+d', 'Bookmarked it', { tab: true }));
P.add('<show> [(my|the)] (bookmarks|favourites|favorites) [(page|list|manager)]', () => key('ctrl+shift+o', 'Opened your bookmarks', { tab: true }));
P.add('<show> [(my|the)] [(browser|browsing|web|chrome|edge|firefox|internet|search)] history', () => key('ctrl+h', 'Opened your history', { tab: true }));
P.add(['<show> [(my|the)] (browser|chrome|edge|firefox) downloads', '<show> [(my|the)] downloads (page|list)'], () => key('ctrl+j', 'Opened the downloads page', { tab: true }));
P.add(['(do|give it|give me|try) a (hard|full|force|forced) (refresh|reload)', '(hard|force) (refresh|reload) [(this|the)] [page]'], () => key('ctrl+shift+r', 'Reloaded it fresh', { page: true }));
P.add(['(refresh|reload) [(the|this|that|my)] [(page|tab|site|website|web page|webpage|browser|screen)]', '(refresh|reload) (this|it|that)'], () => key('f5', 'Refreshed', { page: true }));
P.add([
  "(refresh|reload) [(the|my|this)] (current|active) [browser] (page|webpage|web page|tab|site|website)",
  "(refresh|reload) the (page|tab|site|website) [that] (i'm|i am|we're|we are) [currently] on",
  '(refresh|reload) [(this|the)] [current] (page|tab|website|site) (without [using]|ignoring|bypassing) [the] cache',
], (_, c, t) => {
  if (!onWeb(c)) return null;
  return /cache$/i.test(t) ? key('ctrl+shift+r', 'Reloaded it fresh', { page: true, solo: true }) : key('f5', 'Refreshed', { page: true, solo: true });
});
const BACK = { page: true, solo: true };
const steps = (n = '1', times) => count(times || n);
P.add(['[(go|take me|head|navigate|jump)] back [(a|one)] [(page|step)]', '[(go|take me|head)] [back] to the (previous|last) page', 'previous page', '[go] back [(on|in|to)] [the] browser'], () => key('alt+left', 'Went back', BACK));
P.add(['[go] back {times}', '[go] back {n:hops} (pages|steps|times)'], ({ times, n }) => {
  const k = steps(n, times);
  return k && k < 10 ? key('alt+left', `Went back ${k} pages`, { ...BACK, repeat: k }) : null;
});
P.add('[(go|take me|head|navigate|jump)] forward [(a|one)] [(page|step)]', () => key('alt+right', 'Went forward', BACK));
P.add([
  '(go|navigate|jump|head|take me) (back|forward|forwards) {times}',
  '(go|navigate|jump|head|take me) (back|forward|forwards) {n:hops} pages',
  '(go|take me|bring me) back to the (page|site|website) [that] (i was|we were) just on',
], ({ n, times }, c, t) => {
  const k = steps(n, times), back = /\bback\b/i.test(t);
  if (!onWeb(c) || !k || k > 9) return null;
  return key(back ? 'alt+left' : 'alt+right', `Went ${back ? 'back' : 'forward'}${k > 1 ? ` ${k} pages` : ''}`, { ...BACK, ...(k > 1 && { repeat: k }) });
});
P.add(['zoom in [on <webpage>] [{small}]', 'zoom in {small} on <webpage>', 'zoom <webpage> in [{small}]', 'make (this|the|everything on this|everything on the) (page|website|site|web page) [{small}] (bigger|larger)'], ({ small }) => key('ctrl+=', 'Zoomed in', { page: true, solo: true, ...(size(small) === 'large' && { repeat: 3 }) }));
P.add(['zoom out [on <webpage>] [{small}]', 'zoom out {small} on <webpage>', 'zoom <webpage> out [{small}]', 'make (this|the|everything on this|everything on the) (page|website|site|web page) [{small}] smaller'], ({ small }) => key('ctrl+-', 'Zoomed out', { page: true, solo: true, ...(size(small) === 'large' && { repeat: 3 }) }));
P.add(['zoom in {times}', 'zoom out {times}'], ({ times }, c, t) => (count(times) ? key(/^zoom in/i.test(t) ? 'ctrl+=' : 'ctrl+-', /^zoom in/i.test(t) ? 'Zoomed in' : 'Zoomed out', { page: true, repeat: count(times) }) : null));
P.add(['zoom [(it|the page|this page)] [(in|out)] to {n}', '(set|change|put|make) [the] [(page|browser)] zoom [level] [(to|at)] {n}', 'zoom [(level|at)] {n}'], ({ n }, c) => {
  const to = number(n);
  return to >= 25 && to <= 500 && (!c.front || /^(?:web|g\w+|excelweb|outlookweb|notion)$/.test(program(c))) ? { kind: 'zoom', level: to, page: true, note: `Zoomed to ${to}%` } : null;
});
P.add(['(reset|undo) the zoom', 'reset zoom', 'reset [the] (page|browser) zoom [level]', 'zoom [back] to (normal|default|actual size)', '(normal|default) zoom', '(set|put) the zoom [back] to (normal|default)'], () => key('ctrl+0', 'Back to the normal size', { page: true }));
P.add(['find (on|in) [(this|the)] page', '(open|show|bring up) [the] find (box|bar)', 'search (on|in) (this|the) page'], () => key('ctrl+f', 'Opened the search box'));
P.add(['(open|show) [me] [the] (developer|dev) (tools|console)', '(developer|dev) tools'], () => key('f12', 'Opened the developer tools', { tab: true }));
P.add('(go to|click [(on|in)]|focus [on]|select|jump to) the (address|url|search and address) bar', () => key('ctrl+l', 'Went to the address bar', { tab: true, solo: true }));
P.add([
  '(<goto>|select|highlight) <address>',
  '(put|place|move) [(the|my)] cursor (in|into|to) <address>',
  '(select|highlight) [the] (url|web address|address|text) in <address>',
], (_, c) => onWeb(c) ? key('ctrl+l', 'Went to the address bar', { tab: true, solo: true }) : null);
P.add(['[(go|enter|exit|leave|toggle)] full screen [mode]', 'make (it|this|this window|the window) [go] full screen', '(go|switch) [to] full screen'], (_, c, t) => key('f11', /exit|leave/i.test(t) ? 'Left full screen' : /^make/i.test(t) ? 'Made it full screen' : 'Switched full screen'));

// Moving about.
const AMOUNT = { small: 3, normal: 8, large: 20 };
const scroll = (up, how) => ({ kind: 'scroll', amount: (up ? -1 : 1) * AMOUNT[size(how)], note: `Scrolled ${up ? 'up' : 'down'}` });
const top = () => key('ctrl+home', 'Went to the top'), bottom = () => key('ctrl+end', 'Went to the bottom');
// A page at a time is a keyboard action. In a text box Page Down would
// move the caret instead, so let the normal focused-control check run.
const PAGE_SCROLL = { page: true, unfield: true, solo: true };
P.add([
  'scroll (up|down) [by] (a|one|1) page', 'scroll (a|one|1) page (up|down)',
  'scroll (up|down) [by] {n:hops} pages', 'scroll {n:hops} pages (up|down)',
], ({ n }, c, t) => {
  if (!onWeb(c)) return null;
  const dir = /\bup\b/i.test(t) ? 'up' : 'down', repeat = steps(n);
  return key(`page${dir}`, `Scrolled ${dir} ${repeat} ${repeat === 1 ? 'page' : 'pages'}`, { ...PAGE_SCROLL, ...(repeat > 1 && { repeat }) });
});
P.add('(scroll|go|jump|skip|back) [back] to (top|bottom) [of [(this|the)] (page|webpage|web page|site)]', (_, c, t) => onWeb(c) ? { ...(/top/i.test(t) ? top() : bottom()), ...PAGE_SCROLL } : null);
P.add('[keep] (scroll|scrolling) [back] (up|down) all the way', (_, c, t) => (/\bup\b/i.test(t) ? top() : bottom()));
P.add('(scroll|go) all the way [back] (up|down)', (_, c, t) => (/\bup\b/i.test(t) ? top() : bottom()));
P.add(['[keep] (scroll|scrolling|scroll further|scroll back) (up|down) [{small}] [(the|this|on this|on the)] [page]', 'go (up|down) {small}', '(go|move) (up|down) (the|this) page', 'scroll {small} (up|down)', 'scroll [(the|this) page] (up|down) [{small}]'], ({ small }, c, t) => scroll(/\bup\b/i.test(t) && !/\bdown\b/i.test(t), small));
P.add('scroll (up|down) {times}', ({ times }, c, t) => (count(times) ? { ...scroll(/\bup\b/i.test(t)), amount: (/\bup\b/i.test(t) ? -8 : 8) * Math.min(6, count(times)) } : null));
P.add('(scroll|go|jump|take me|get me|move|head|skip|back) [(back|right|straight|all the way)] [(up|down|back)] [to] the [very] (top|start|beginning) [of [(the|this|my)] [(whole|entire)] <doc>]', (_, c, t) => (/ to /i.test(` ${t}`) ? top() : null));
P.add('(scroll|go|jump|take me|get me|move|head|skip) [(back|right|straight|all the way)] [(up|down|back)] [to] the [very] (bottom|end) [of [(the|this|my)] [(whole|entire)] <doc>]', (_, c, t) => (/ to /i.test(` ${t}`) ? bottom() : null));

// Editing.
const many = (combo, note, about) => ({ times, n }) => {
  const k = steps(n, times);
  return k ? key(combo, k > 1 ? `${note} ${k} times` : note, { ...about, ...(k > 1 && { repeat: k }) }) : null;
};
const LAST = '[(that|it|this)] [(the|that|my)] [last] [(thing|change|edit|step|action|one|bit)]';
P.add([`undo ${LAST}`, '(revert|reverse) that', 'undo that last (thing|change|edit|step|one)'], () => key('ctrl+z', 'Undone'));
P.add(['undo [(that|it|this)] [again] {times}', 'undo [(the|my)] last {n} [(things|changes|edits|steps|actions)]', 'undo {n} (things|changes|edits|steps)'], many('ctrl+z', 'Undone'));
P.add(`redo ${LAST}`, () => key('ctrl+y', 'Redone'));
P.add(['redo [(that|it|this)] {times}', 'redo [the] last {n} [(things|changes|edits|steps)]'], many('ctrl+y', 'Redone'));
P.add(['select (all|everything|the lot|it all) [(here|on this page|in here|in this document)]', '(highlight|select) (all [of] (this|it|the text)|everything|the whole (document|page|thing|text)|all the text)'], () => key('ctrl+a', 'Selected all'));
P.add(['copy (everything|all of (it|this|that)|it all|the whole (thing|page|text|document)|all the text)'], () => [key('ctrl+a', 'Selected all'), key('ctrl+c', 'Copied')]);
P.add('copy [(<it>|the selection|the selected text|what i selected|what\'s selected|the highlighted text|what i highlighted|this text|that text)]', () => key('ctrl+c', 'Copied'));
P.add([
  "copy (what i [just] (selected|highlighted)|what i've [just] (selected|highlighted)|what's [currently] (selected|highlighted)|what is [currently] (selected|highlighted)) [to [(the|my)] clipboard]",
  'copy [the] (selection|selected text|highlighted text) to [(the|my)] clipboard',
], (_, c) => onWeb(c) || HANDS[program(c)]?.line ? key('ctrl+c', 'Copied', { solo: true }) : null);
// "Here" must already be an edit in a known document. In a terminal,
// pasting several lines could run them. Never infer a destination.
P.add([
  "paste (what's|what is) (on|in) (my|the) clipboard [right] here",
  'paste (my|the) clipboard contents [right] here',
  'paste the contents of (my|the) clipboard [right] here',
], (_, c) => {
  const w = front(c);
  if (!w?.id || !w.title || !w.exe || !/^(?:notepad|word|gdocs)$/.test(program(c))) return null;
  return { kind: 'paste', note: 'Pasted it', doing: 'Pasting it', needsField: true, solo: true,
    editorId: w.id, editorTitle: w.title, editorExe: w.exe };
});
P.add('cut [(<it>|the selection|the selected text|this text|that text)]', () => key('ctrl+x', 'Cut'));
P.add('(save|hit save on) [(<it>|my work|my changes|the changes|the lot|[(the|this|my)] (document|doc|file|spreadsheet|sheet|workbook|presentation))]', () => key('ctrl+s', 'Saved'));
P.add(['paste [(this|that|it)] [in] [here] (without [the] (formatting|format|styles)|as plain text|as text only|unformatted)', 'paste plain text'], () => key('ctrl+shift+v', 'Pasted as plain text', { late: true }));
const FORMATS = { bold: ['ctrl+b', 'Made it bold'], italic: ['ctrl+i', 'Made it italic'], underline: ['ctrl+u', 'Underlined it'] };
const format = (c, ...which) => (c.inked?.() || NO_FORMATS.test(program(c) || '') ? null : which.map((w) => key(...FORMATS[w], { late: true, words: true })));
P.add(['bold [<it>]', '(bold|embolden) <text>', 'make <text> [(selected|selection)] [text] bold', 'make the (selected|selection) text bold', 'put <text> in bold', 'bold text'], (_, c) => format(c, 'bold'));
P.add(['(italicise|italicize) [<text>]', '(italic|italics) [<it>]', 'make <text> (italic|italics)', 'put <text> in (italic|italics)'], (_, c) => format(c, 'italic'));
P.add(['underline <text>', 'make <text> underlined'], (_, c) => format(c, 'underline'));
P.add('make <text> bold and (italic|italics)', (_, c) => format(c, 'bold', 'italic'));
P.add('make <text> bold and underlined', (_, c) => format(c, 'bold', 'underline'));
P.add('print [(<it>|[(the|this|my)] (page|document|doc|sheet|spreadsheet|email|file))] [out]', () => key('ctrl+p', 'Opened the print window', { late: true }));
P.add(['(select|highlight) (this|that|the) [(whole|entire|current)] word'], (_, c) => by(c, 'word', 'Selected the word'));
P.add(['(select|highlight) (this|that|the) [(whole|entire|current)] line'], (_, c) => by(c, 'line', 'Selected the line'));
P.add(['(select|highlight) (this|that|the) [(whole|entire|current)] paragraph'], (_, c) => by(c, 'paragraph', 'Selected the paragraph'));
P.add(['(delete|remove|erase|get rid of|scrap) (this|that|the) [(whole|entire|current)] line'], (_, c) => by(c, 'dropline', 'Deleted the line', { late: true }));
P.add(['(delete|remove|erase|get rid of) (the|that) last word'], (_, c) => by(c, 'dropword', 'Deleted the word', { late: true }));
P.add(['[(add|start|insert|give me|begin)] [(a|another)] (new line|line break|newline)', '(start|begin|add) [a] new paragraph', 'new paragraph'], (_, c) => by(c, 'newline', 'Started a new line', { late: true, solo: true }));
P.add(['[(add|insert|start|make|create|give me|begin|use)] [(a|some)] (bullet|bulleted|bullet point) list', '[(add|use|insert|give me)] [some] bullet points', '(make|turn|change|put|convert) <text> [(into|to|in)] [(a|some)] ((bullet|bulleted|bullet point) list|bullets|bullet points)', '(add|use) bullets'], (_, c) => by(c, 'bullets', 'Made it a bulleted list', { late: true }));
P.add(['[(add|insert|start|make|create|give me|begin)] [a] numbered list', '(make|turn|change|convert) <text> [(into|to)] a numbered list'], (_, c) => by(c, 'numbers', 'Made it a numbered list', { late: true }));
P.add(['(make|turn|change|format) (<text>|this line|that line|the line) [(into|to|as)] [a] [(level|size)] (heading|header) [(level|number)] [{n}]', 'heading [(level|number)] {n}'], ({ n = '1' }, c) => {
  const k = number(n), most = HANDS[program(c)]?.heading;
  return k >= 1 && k <= most ? key(`ctrl+alt+${k}`, `Made it a heading ${k}`, { field: true, late: true }) : null;
});
P.add(['(centre|center) (<text>|the line|this line)', '(align|justify|move) <text> [(to|in)] [the] (centre|center|middle)'], (_, c) => (c.inked?.() ? null : by(c, 'centre', 'Centered it', { late: true })));
P.add('align <text> [to] [the] {side}', ({ side }, c) => by(c, side.toLowerCase(), `Aligned it to the ${side.toLowerCase()}`, { late: true }));
P.add('justify <text>', (_, c) => by(c, 'justify', 'Justified it', { late: true }));
P.add(['comment out (this|that|the) [(line|lines|code|block)]', 'comment (this|that|the) [(line|lines|code)] out', '(comment|uncomment) (this|that|the) (line|lines|code)'], (_, c) => by(c, 'comment', 'Commented it out', { late: true }));
P.add(['[(open|show|do a|bring up)] find and replace'], (_, c) => by(c, 'replace', 'Opened find and replace', { field: undefined }));
P.add('[(open|make|create|start|give me)] [(a|another)] (new|blank) [(word|excel)] (document|doc|workbook|spreadsheet|note|file)', (_, c, t) => (/document|doc$/i.test(t) === (program(c) === 'word') || program(c) === 'notepad' || (/workbook|spreadsheet/i.test(t) && program(c) === 'excel') ? by(c, 'fresh', 'Started a new one', { field: undefined, solo: true }) : null));
P.add([
  '(go|jump|move) <lineEnd>', '(move|put|place) [(the|my)] cursor <lineEnd>',
  '(select|highlight) [from here] <lineEnd>',
], (_, c, t) => {
  if (!HANDS[program(c)]?.line) return null;
  const select = /^(?:select|highlight)/i.test(t), end = /\bend of\b/i.test(t);
  return key(`${select ? 'shift+' : ''}${end ? 'end' : 'home'}`, `${select ? 'Selected' : 'Went'} to the ${end ? 'end' : 'start'} of the line`, { field: true, solo: true });
});
P.add([
  '(select|highlight) the (previous|next) word',
  '(move|jump) [(the|my)] cursor (one|a|1) word [to the] {side}',
  '(move|jump) [(the|my)] cursor (back|forward) (one|a|1) word',
], (_, c, t) => {
  if (!HANDS[program(c)]?.word) return null;
  const select = /^(?:select|highlight)/i.test(t), left = /\b(previous|back|left)\b/i.test(t);
  return key(`ctrl+${select ? 'shift+' : ''}${left ? 'left' : 'right'}`, `${select ? 'Selected' : 'Moved to'} the ${left ? 'previous' : 'next'} word`, { field: true, solo: true });
});

// Only the local clock. A named place, day or appointment belongs to facts
// or the user's calendar.
P.add(["(what's|what is|tell me|give me|show me) [the] (current|local) time", 'do you know what time it is', 'what time is it (currently|at the moment)'], () => ({ kind: 'time', solo: true }));
P.add(['(what|which) date is it [today]', 'do you know (the date|what day it is|what date it is)', "(what's|what is|tell me) the current date"], () => ({ kind: 'date', solo: true }));

// Keys by name.
const SPOKEN_KEYS = {
  enter: 'enter', return: 'enter', escape: 'esc', esc: 'esc', tab: 'tab', space: 'space', 'space bar': 'space', spacebar: 'space', backspace: 'backspace', delete: 'delete',
  up: 'up', down: 'down', left: 'left', right: 'right', 'up arrow': 'up', 'down arrow': 'down', 'left arrow': 'left', 'right arrow': 'right', 'arrow up': 'up', 'arrow down': 'down', 'arrow left': 'left', 'arrow right': 'right',
  home: 'home', end: 'end', 'page up': 'pageup', 'page down': 'pagedown',
};
const SPOKEN_MODS = { control: 'ctrl', ctrl: 'ctrl', shift: 'shift', alt: 'alt', windows: 'win', win: 'win', command: 'ctrl' };
function spokenCombo(text) {
  const words = text.toLowerCase().replace(/\bplus\b|\band\b|[+,-]/g, ' ').trim().split(/\s+/);
  const mods = [];
  while (words.length > 1 && Object.hasOwn(SPOKEN_MODS, words[0])) mods.push(SPOKEN_MODS[words.shift()]);
  const last = words.join(' ');
  const main = Object.hasOwn(SPOKEN_KEYS, last) ? SPOKEN_KEYS[last] : /^f([1-9]|1[0-2])$/.test(last) || (mods.length && /^[a-z0-9]$/.test(last)) ? last : null;
  return main && [...mods, main].join('+');
}
/** "ctrl+z" is Ctrl+Z on a keyboard, and "pagedown" is Page Down. */
const KEY_NAMES = { pageup: 'Page Up', pagedown: 'Page Down', esc: 'Escape', win: 'Windows' };
const keyNames = (combo) => combo.split('+').map((k) => KEY_NAMES[k] || (/^(?:up|down|left|right)$/.test(k) ? `the ${k} arrow` : k.charAt(0).toUpperCase() + k.slice(1))).join('+');
P.add('(press|hit|tap|push) (play|pause|play pause)', () => key('playpause', 'Play / pause'));
P.add(['(press|hit|tap|push) [the] {name} [(key|button)] {times}', '(press|hit|tap|push) [the] {name} [(key|button)]', '(control|ctrl|alt|shift|windows) {name}', 'page (up|down)'], ({ name, times }, c, t) => {
  const combo = spokenCombo(/^(?:press|hit|tap|push)/i.test(t) ? name : t), k = times ? count(times) : 1;
  return combo && combo.length < 24 && k && !/^(ctrl\+alt\+delete|win\+l)$/.test(combo) ? key(combo, `Pressed ${keyNames(combo)}`, { late: true, ...(k > 1 && { repeat: k }) }) : null;
});

// Windows.
const SNAP = { left: ['win+left', 'Moved it to the left'], right: ['win+right', 'Moved it to the right'] };
const snap = (side, about) => key(...SNAP[side.toLowerCase()], { solo: true, ...about });
const focusOn = ({ w, name }) => ({ kind: 'focus', window: w.id, name, doing: `Switching to ${name}`, note: `Switched to ${name}` });
P.add(['(snap|dock) [<it>] <side>', '<put> <win> <side>', '<put> <it> [over] (to|on) the {side} [(half|side|hand side)] of (the|my) screen'], ({ side }) => snap(side));
P.add('<put> <win> <screen>', () => key('win+shift+right', 'Moved it to the other screen', { solo: true }));
P.add('<put> <it> <screen>', () => key('win+shift+right', 'Moved it to the other screen', { solo: true }));
P.add('[<put>] {a} [over] (to|on|onto) the {side} [(half|side|hand side)] [of (the|my) screen] [and] {b} [over] (to|on|onto) the {other:side} [(half|side|hand side)] [of (the|my) screen]', ({ a, side, b, other }, c) => {
  const x = windowOf(a, c), y = windowOf(b.replace(/^(?:put|move|snap) /i, ''), c);
  return x && y && x.w.id !== y.w.id && side.toLowerCase() !== other.toLowerCase() ? [focusOn(x), snap(side), focusOn(y), snap(other)] : null;
});
P.add(['split [(the|my)] screen (between|with) {a} and {b}', '(put|show [me]|get|arrange|open|have|place|line up|view) {a} and {b} (side by side|next to each other|beside each other)'], ({ a, b }, c) => {
  const x = windowOf(a, c), y = windowOf(b, c);
  return x && y && x.w.id !== y.w.id ? [focusOn(x), snap('left'), focusOn(y), snap('right')] : null;
});
P.add('(snap|dock|put|move|push|stick|place|send|shove|throw) {name} [(over|back)] (to|on|onto) the {side} [(half|side|hand side)] [of (the|my) screen]', ({ name, side }, c) => {
  const x = !NOT_A_NAME.test(name) && windowOf(name, c);
  return x ? [focusOn(x), snap(side)] : null;
});
P.add('(put|move|push|stick|place|send|shove|throw|drag) {name} <screen>', ({ name }, c) => {
  const x = !NOT_A_NAME.test(name) && windowOf(name, c);
  return x ? [focusOn(x), key('win+shift+right', 'Moved it to the other screen', { solo: true })] : null;
});
P.add(['(minimise|minimize|hide|put away) (everything|all|all [of] [(my|the|these|of the)] [open] windows|every window|every open window|the lot|all of them|all of it)', '[(get|put|clear)] everything out of the way'], () => key('win+m', 'Minimized everything'));
P.add(['(minimise|minimize|hide|put away) (everything|all|all [of] [(my|the)] windows|every window|everything else|all windows) (else|except|but|apart from|other than) [(for|this|that|it)] [(this|that|it)] [(one|window)]', '(minimise|minimize|hide) [(all|everything)] [of] [(the|my)] other windows', '(minimise|minimize|hide) everything else'], () => key('win+home', 'Minimized the other windows'));
P.add(['(bring|get|put) (everything|all [of] [(my|the)] windows|my windows|the windows|them all) back [up]', '(restore|unhide|unminimise|unminimize|bring back|get back) (everything|all [of] [(my|the)] [open] windows|my windows|the windows|all)'], () => key('win+shift+m', 'Brought the windows back'));
P.add(['(show|go to|see|view|back to) [me] [(the|my)] desktop'], () => key('win+d', 'Showing the desktop'));
P.add(['(minimise|minimize) [(<win>|<it>|this one)]', '(hide|put away|tuck away) <win>', '(put|tuck|send|move) <win> (away|[down] to [the] taskbar|out of [my] way)'], () => ({ kind: 'window', how: 'minimize', note: 'Minimized' }));
P.add(['(maximise|maximize) [(<win>|<it>|this one)]', 'make (<win>|<it>) [(as big as (possible|it goes|you can)|full size|full sized|fill the [whole] screen|maximum size|maximised|maximized)]'], (_, c, t) => (/^make/i.test(t) && !/big|full|fill|maxim/i.test(t) ? null : { kind: 'window', how: 'maximize', note: 'Maximized' }));
P.add(['(minimise|minimize|hide) {name}', '(maximise|maximize) {name}'], ({ name }, c, t) => {
  const x = !NOT_A_NAME.test(name) && windowOf(name, c), hide = !/^max/i.test(t);
  return x ? { kind: 'window', how: hide ? 'minimize' : 'maximize', window: x.w.id, name: x.name, note: hide ? 'Minimized' : 'Maximized' } : null;
});
P.add('(close|quit|exit|shut) [(down|out of|off)] (the|this|that|my|the current|this current|the whole) (app|program|programme|application) [(down|now|for me)]', () => key('alt+f4', 'Closed it', { late: true, closes: true }));
// "Press close": whatever is on top that has such a button, or else the window. Which one that is, is seen to when it is done; see closing.js.
const ON_IT = '[(on|in|at|off|of) [(my|the|this|that)] [(top|upper)] [(right|left)] [hand] [(corner|screen|window|page|popup|pop up|dialog|dialogue|dialog box|box|message|notification|banner|app|application|program)]] [(please|now|for me)]';
const out = (own, note = 'Closed it') => ({ kind: 'dismiss', own, late: true, closes: true, doing: 'Closing it', note });
P.add([`(press|click|hit|tap|push|select|choose) [on] [the] close [(button|icon|x|sign)] ${ON_IT}`, `(press|click|hit|tap|push) [on] the (x|cross|ex) [(button|icon|sign)] ${ON_IT}`, `(press|click|hit|tap|push) [on] (x|cross) (button|icon) ${ON_IT}`, `click [on] x ${ON_IT}`], (_, c, t) => out(!/\b(?:page|pop ?up|dialog\w*|box|message|notification|banner)\b/i.test(t)));
P.add('(close|dismiss|get rid of|clear) (the|this|that) [(little|small|annoying|stupid|open)] (popup|pop up|pop-up|dialog|dialogue|dialog box|dialogue box|message box|message|notification|banner|alert|prompt|warning|error|error message|ad|overlay) [(box|window|message)] [(please|now|for me)]', () => out(false));
P.add('(close|shut|close out of|x out of|exit out of) [(the|this|that|my)] [(current|active|whole)] [(app|program|application)] window [[that] (i am|i\'m|we\'re) (in|on|using)]', () => key('alt+f4', 'Closed the window', { late: true, closes: true }));
P.add(['(switch|swap|change|flip|toggle) windows', '(<goto>|previous|last|show me) [the] (last|previous|other) (window|app|program|programme)', '(previous|last|other) window', 'switch window'], () => key('alt+tab', 'Switched windows'));
P.add(['<show> all [of] [(my|the)] [open] windows', '[(open|show)] [me] [the] task view', '<show> everything [(that\'s|that is)] open'], () => key('win+tab', 'Showing your windows'));
P.add('[(make|create|add|open)] [(a|another)] new [virtual] desktop', () => key('win+ctrl+d', 'Made a new desktop'));
P.add(['[<goto>] [the] next desktop', '[<goto>] [the] (previous|last) desktop'], (_, c, t) => (/next/i.test(t) ? key('win+ctrl+right', 'Next desktop') : key('win+ctrl+left', 'Previous desktop')));
P.add(['<close> (all|every|every single|both) [(my|the|of my|of the)] {name} [(windows|window)]'], ({ name }, c) => {
  const x = !/\b(?:tabs?|windows?|apps?|programs?|else|other|others|but|except)\b/i.test(name) && c.windows && windowOf(name, c);
  if (!x) return null;
  const ids = c.windows().filter((w) => w.exe === x.w.exe).map((w) => w.id);
  return { kind: 'close', window: x.w.id, windows: ids, name: x.name, late: true, closes: true, doing: `Closing ${x.name}`, note: ids.length > 1 ? `Closed ${ids.length} ${x.name} windows` : `Closed ${x.name}` };
});

// Sound and screen.
const turn = (up, how) => key(up ? 'volumeup' : 'volumedown', `Volume ${up ? 'up' : 'down'}`, { repeat: { small: 3, normal: 5, large: 10 }[size(how)] });
const sound = (n, c, t) => ({ kind: 'volume', level: n, doing: '', note: `Volume at ${n}%`, ...(/%|per ?cent/i.test(t || '') ? {} : /\bup\b|\braise|\bincrease|\bcrank/i.test(t || '') ? { way: 'up' } : /\bdown\b|\blower|\breduce|\bdrop/i.test(t || '') ? { way: 'down' } : {}) });
const glow = (n) => ({ kind: 'brightness', level: n, note: `Brightness at ${n}%` });
const shine = (up, how) => ({ kind: 'brightness', by: (up ? 1 : -1) * { small: 10, normal: 20, large: 40 }[size(how)], note: up ? 'Made the screen brighter' : 'Made the screen dimmer' });
const SET = '(set|turn|put|change|make|bring|crank|drop|lower|raise|take|get|have|pop|knock|reduce|increase|i want|whack|keep)';
const at = (fn) => ({ level: said }, c, t) => {
  const n = level(said);
  // "Volume two" could be a book.
  return n === null || (n <= 10 && !/\bto\b|\bat\b|%|per ?cent/i.test(t)) ? null : fn(n, c, t);
};
P.add([`${SET} <vol> [(up|down|back|back up|back down)] [(to|at|on)] {level}`, '<vol> [(up|down)] [(to|at|on)] {level}', `${SET} (it|that|the music) (up|down) to {level}`, 'make it {level} volume', '{level} volume', `${SET} [(up|down)] <vol> to {level}`, '(can|could|may) i (have|get) <vol> [(up|down)] (to|at) {level}'], at(sound));
P.add([`${SET} <bright> [(up|down|back)] [(to|at|on)] {level}`, '<bright> [(up|down)] [(to|at)] {level}', '{level} brightness', `${SET} (up|down) <bright> to {level}`], at(glow));
P.add(['(turn|put|crank|bring) (<vol>|the music|the speakers|it|that) (up|down) [{small}]', '(turn|crank|bring) (up|down) (<vol>|the music|the speakers) [{small}]', '<vol> (up|down) [{small}]', '(turn|crank) (up|down) the (volume|sound|music) {small}'], ({ small }, c, t) => turn(/\bup\b/i.test(t), small));
P.add(['(raise|increase|boost|up) <vol> [{small}]', '[make (it|<vol>)] [{small}] louder [{small}]', "(it's|its|it is|that's) (too|so|very) (quiet|low)"], ({ small }) => turn(true, small));
P.add(['(lower|reduce|decrease) <vol> [{small}]', '[make (it|<vol>)] [{small}] (quieter|softer) [{small}]', "[(it's|its|it is|that's)] (too|so|way too) loud"], ({ small }) => turn(false, small));
P.add(['mute [(everything|<vol>|[(the|my|this)] (computer|pc|laptop|speakers|system|music))]', 'turn [(the|my)] (sound|volume|audio) off', 'turn off [(the|my)] (sound|volume|audio)', '(have|get) the (sound|audio) off', '(can|could) (i|we) (have|get) the (sound|audio) off', '(sound|audio) off', 'silence [(the|my|this)] (computer|pc|laptop)'], (_, c) => (inCall(c) ? null : key('volumemute', 'Muted', { mute: true })));
P.add(['unmute [(<it>|everything|<vol>|[(the|my|this)] (computer|pc|laptop|speakers|system|music))]', 'turn [(the|my)] (sound|volume|audio) back on', 'turn [(the|my)] (sound|audio) on', 'turn [back] on [(the|my)] (sound|audio)', '(sound|audio) [back] on'], (_, c) => (inCall(c) ? null : key('volumemute', 'Turned the sound back on', { mute: false })));
P.add(['turn <bright> (up|down) [{small}]', 'turn (up|down) <bright> [{small}]', '<bright> (up|down) [{small}]'], ({ small }, c, t) => shine(/\bup\b/i.test(t), small));
P.add(['(raise|increase|boost) <bright> [{small}]', 'make (the|my) (screen|display|monitor) [{small}] brighter [{small}]', 'brighten (the|my) (screen|display|monitor) [{small}]', '(the|my) screen is too (dark|dim)'], ({ small }) => shine(true, small));
P.add(['(lower|reduce|decrease) <bright> [{small}]', 'make (the|my) (screen|display|monitor) [{small}] (dimmer|darker) [{small}]', '(dim|darken) (the|my) (screen|display|monitor) [{small}]', '(the|my) screen is too bright'], ({ small }) => shine(false, small));

// The two things of the PC itself that people ask for by voice and that need no look at the screen.
P.add(['lock [(up|down)] (the|my|this) (computer|pc|laptop|screen|machine|workstation|desktop)', 'lock (computer|pc|windows|screen)'], () => ({ kind: 'lock', solo: true, late: true, note: 'Locked' }));
P.add(["(what's|what is|check|how's|how is|show me|tell me) (my|the) battery [(at|on|like|doing|level|percentage|life|status|left|looking)] [(now|right now|at)]", 'how much (battery|charge|battery life|power) [(have i got|do i have|is there|is|has my laptop got)] [(left|remaining)] [(on this|on my) (laptop|pc|computer)]', '[(the|my)] battery (level|percentage|status)', 'is my (laptop|battery|pc|computer) charging'], () => ({ kind: 'battery', solo: true, note: 'The battery' }));

// Windows settings.
/** Whether the program in front may have settings of that name itself. */
const itsOwn = (s, w) => {
  if (!s.shared || !w || appOf(w) === 'explorer') return false;
  // A page has no keyboard or power settings, unless it is a call or a program in a tab.
  return s.shared === 'all' || !isBrowser(w) || /^Meet [-–]|\b(?:Teams|Zoom|Webex|Slack|Discord|WhatsApp|Messenger|Spotify)$/.test(pageTitle(w.title));
};
const settingsPage = (said, c, t, about) => {
  const s = PAGES.get(said.toLowerCase());
  if (!s) return null;
  const w = front(c);
  if (itsOwn(s, w) && !/\b(?:windows|computer|pc|laptop|system)\b/i.test(t)) return void c.hints?.push(`these may be settings of ${w.exe || 'the program in front'} itself, or else ms-settings:${s.page} of Windows (win+r)`);
  const name = /^(?:Windows Update|About|Installed|Startup|Default|Volume|Text)/.test(s.title) ? s.title : `${s.title} settings`;
  return openStep(name, { target: name, app: { name, cmd: ['explorer.exe', `ms-settings:${s.page}`] }, ...about });
};
P.add(['[(<show>|open the|find|where are|where is|where\'s|get to|change|adjust)] [(the|my)] [(windows|computer|pc|laptop|system)] {page} (settings|setting|options|preferences) [(page|menu|screen)] [(in|on|for) [(my|the|this)] (windows|pc|computer|laptop)]', '<show> [(the|my)] settings for [(the|my)] {page}', 'open (windows update|the volume mixer|volume mixer)'], ({ page = '' }, c, t) => settingsPage(page || t.replace(/^open (?:the )?/i, ''), c, t));
P.add(['(turn|switch) (on|off) [(the|my)] {page}', '(turn|switch) [(the|my)] {page} (on|off)', '(enable|disable) [(the|my)] {page}'], ({ page }, c, t) => (SWITCHES.test(page.toLowerCase()) ? settingsPage(page, c, t, { more: true }) : null));
P.add('(check|look) for [(windows|system)] updates', (_, c, t) => (/windows|system/i.test(t) ? settingsPage('windows update', c, t, { more: true }) : null));
// Windows 11 keeps these behind a key of their own.
const ELEVEN = !/^10\.0\.1/.test(os.release());
P.add('<show> [(my|the)] notifications', () => key(ELEVEN ? 'win+n' : 'win+a', 'Opened your notifications'));
P.add(['<show> [(my|the)] clipboard [history]'], () => key('win+v', 'Opened the clipboard history'));
P.add('<show> [(the|an)] emoji (picker|panel|keyboard|menu)', () => key('win+.', 'Opened the emoji panel', { solo: true }));
P.add('(open|show|bring up) [me] [the] start menu', () => key('win', 'Opened the Start menu', { solo: true }));
// Only open the launcher. Session checks whether its field already has focus.
P.add(['(open|bring up) [windows] run', '(open|show|bring up) [me] [the] [windows] run (dialog|dialog box|menu|box|window)'],
  () => key('win+r', 'Opened Run', { launcher: 'run', solo: true }));
P.add(['(open|show|bring up) [me] [the] windows search [(box|bar|window)]', 'search windows'],
  () => key('win+s', 'Opened Windows Search', { launcher: 'search', solo: true }));
P.add('(open|show|bring up) [me] [the] (quick settings|action center|action centre)', () => key('win+a', 'Opened quick settings', { solo: true }));
P.add(['(take|grab|do) [me] a (partial|cropped) screenshot', '(screenshot|snip|capture) (part|a part|a bit|an area|a section) of (the|my) screen'], () => key('win+shift+s', 'Drag over the part you want', { late: true }));
const fold = (name) => ({ kind: 'folder', name, doing: `Opening your ${name}`, note: `Opened your ${name}` });
P.add(['<show> my {folder} [folder]', '<show> [the] {folder} folder', '<goto> (my {folder}|the {folder} folder|my {folder} folder)', '(open|launch) [up] (file explorer|explorer|the file explorer) (at|in|to|on|with) [(my|the)] {folder} [folder]', 'open [up] downloads'], ({ folder }) => fold((folder || 'downloads').toLowerCase()));
P.add('(open|show me) [(my|the)] desktop folder', () => fold('desktop'));

// Sound and video.
require('./music/phrases').add(P, { number, front });
P.add('play pause [(the|this|my|that)] [(music|song|video|media|track|tune|playback)]', () => key('playpause', 'Play / pause'));
P.add(['(next|skip) [(the|this|that|to the next|to next)] (song|track|tune)', '(play|go to|skip to) [the] next (song|track|tune) [on]', 'skip (this|that) [one] (song|track|tune)', '(next|skip) [the] [(this|that)] (song|track|tune)'], () => key('nexttrack', 'Next track', { media: 'next' }));
// While a slide show runs, its own keys do it at once; with the slides only open, "next slide" may mean the one to work on.
const showing = (c) => /^(?:screenClass|SlideShowClass)$/i.test(front(c)?.className || '') || /^PowerPoint Slide Show\b/i.test(front(c)?.title || '');
P.add(['[(go|move|on)] [(on|to|to the)] [the] next slide', '[the] next slide', 'advance [the] (slide|slides)', 'slide forward'], (_, c) => (showing(c) ? key('pagedown', 'Next slide') : null));
P.add(['[(go|move)] [back] [(to|to the)] [the] previous slide', '(go|move) back (a|one) slide', '(back|one|a) slide back', 'back (a|one) slide'], (_, c) => (showing(c) ? key('pageup', 'Previous slide') : null));
P.add('skip (this|that|it|this one|that one)', (_, c) => (front(c)?.exe === 'spotify' ? key('nexttrack', 'Next track', { media: 'next' }) : null));
P.add(['(previous|last) (song|track|tune)', '(play|go to|go back to|back to) [the] (previous|last) (song|track|tune) [again]', '[go] back (a|one) (song|track|tune)'], () => key('prevtrack', 'Previous track', { media: 'previous' }));
const VIDEO = { unfield: true, late: true };
const seek = (back) => ({ n }, c, t) => {
  if (!playing(c)) return null;
  const s = number(n) * (/minute|min\b/i.test(t) ? 60 : 1);
  return s > 0 && s <= 300 && s % 10 === 0 ? key(back ? 'j' : 'l', `Skipped ${back ? 'back' : 'ahead'} ${s} seconds`, { ...VIDEO, ...(s > 10 && { repeat: s / 10 }) }) : null;
};
P.add('(skip|jump|go|fast forward|move) [the video] [(ahead|forward|forwards|on)] [by] {n} (seconds|second|secs|sec|minutes|minute)', seek(false));
P.add('(rewind|(skip|jump|go|move) (back|backwards|backward)) [the video] [by] {n} (seconds|second|secs|sec|minutes|minute)', seek(true));
P.add(['(turn|switch) [the] (captions|subtitles) (on|off)', '(turn|switch) (on|off) [the] (captions|subtitles)'], (_, c) => (playing(c) ? key('c', 'Switched the captions', VIDEO) : null));
P.add('(make|put) (the|this) video [in] full screen', (_, c) => (playing(c) ? key('f', 'Full screen', VIDEO) : null));
P.add('(play|put on|listen to|put) [some] {q} (on|in|from) (youtube|you tube|spotify)', ({ q }, c, t) => {
  if (/^(?:the|my|this|that|it|a|his|her|our|music|something|anything)\b/i.test(q)) return null;
  return searchStep(q, /spotify$/i.test(t) ? 'spotify' : 'youtube', { more: true });
});

// Searching.
const NOT_WORTH = /^(?:it|this|that|these|those|them|him|her|me|us|you|something|anything|stuff|everything|one|up|out)$/i;
const OWN = /^(?:my|our|his|her|their|this|that|these|those|the (?:last|latest|next|first|one|file|order|invoice|email|message)|where|when|if|whether|out)\b/i;
/** "Google. It's down again.": what follows is a sentence of its own, not something to look for. */
const ANOTHER = /^(?![\p{L}\p{N}"'“#@$£€+(]|[.-]\w)|[!?…] |\.\.|(?<!\b(?:dr|mr|mrs|ms|st|vs|no|jr|sr|mt|ft|prof|inc|ltd|co|etc|\p{L}))\. /iu;
const lookFor = (q, where, about) => (!q || NOT_WORTH.test(q) || ANOTHER.test(q) ? null : searchStep(q, where, about));
P.add('(find|show me|get me|search for|look up|google|search google for|look for|bring up|pull up|find me) [(some|a few)] <picture> of {q}', ({ q }) => (OWN.test(q) || /^(?:me|us|you|him|her)\b/i.test(q) ? null : lookFor(q, 'google images')));
P.add(['(search|look on|look up on|try) [my] {place} for {q}', '(search|look) [for] [up] {q} (on|in|with|using) [my] {place}', 'search [up] on [my] {place} for {q}', 'look on [my] {place} for {q}', '(go on|go to|open) {place} and (search|look) for {q}'], ({ place: where, q }, c, t) => (/^try\b/i.test(t) && OWN.test(q) ? null : lookFor(q, place(where))));
P.add('(youtube|google|amazon|ebay|reddit|wikipedia) search [for] {q}', ({ q }, c, t) => lookFor(q, /^\w+/.exec(t)[0].toLowerCase()));
P.add('(find [me]|get me|show me) {q} on {place}', ({ q, place: where }) => (OWN.test(q) || /^(?:gmail|google drive)$/i.test(where) ? null : lookFor(q, place(where))));
P.add('((get|give|show) me directions|directions|find [me] directions|how do i drive) to {q}', ({ q }) => (/^(?:the|my|his|her|their|do|use|this|that|it|home|work|there)\b/i.test(q) ? null : { ...openStep(`directions to ${/^(?:nearest |closest )/i.test(q) || /^(?:airport|beach|hospital|supermarket|pharmacy|chemist|post office|bank|cinema|(?:train|bus|railway|petrol|gas|police)? ?station|(?:city|town) cent(?:er|re))\b/i.test(q) ? 'the ' : ''}${quote(q)}`, { target: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}`, solo: true }) }));
P.add('[(get|give|show) me] directions from {q} to {p}', ({ q, p }) => ([q, p].some((x) => /^(?:the|my|his|her|their|this|that|it|here|there)\b/i.test(x)) ? null : { ...openStep(`directions from ${quote(q)} to ${quote(p)}`, { target: `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(q)}&destination=${encodeURIComponent(p)}`, solo: true }) }));
/** "...in my contacts", "...in Slack": to be looked for in there, not on the web. */
const somewhere = (q, c) => {
  const at = /\b(?:in|on|from|inside) (?!.*\b(?:in|on|from|inside) )(.{2,30})$/i.exec(q);
  return !!at && (/^(?:this|that|my|our|the|here)\b/i.test(at[1]) || !!siteFor(at[1]) || !!keyFor(at[1]) || !!c.findApp(bare(at[1])) || !!c.findWindow(bare(at[1])));
};
// "Look up the total in this spreadsheet" is about what is on screen, "Google is down" about Google.
const lookUp = ({ q }, c, t) => {
  if (/^(?:google|look up|search)[\s]*[,.!?…-]/i.test(t)) return null; // "Google, really?"
  if (/^the (?:sub)?(?:total|sum|amount|balance|figures?)\b/i.test(q)) return null; // of something at hand
  if (/^google\b/i.test(t) && /^(?:is|was|isn't|has|had|says?|said|will|won't|can|can't|does|doesn't|just|keeps|and|or|docs?|sheets?|slides?|drive|calendar|maps|meet|chrome|home|pay|keep|photos|forms?|earth|'s)\b/i.test(q)) return null;
  if (/^look up\b/i.test(t) && /^(?:from|at|to|in|here|there|and|for (?:a|one) (?:second|moment|minute)|when|now)\b/i.test(q)) return null;
  if (/^look up\b/i.test(t) && somewhere(q, c)) return null;
  if (OWN.test(q) && !/^(?:where|when|if)\b/i.test(q)) return null;
  // A quick "look up…" or "search up…" can still belong to the page just
  // opened. An explicitly named site or web search has already had its turn.
  if (/^(?:look|search) up /i.test(t) && !/ (?:online|on the (?:internet|web))$/i.test(t)) {
    const at = c.at?.();
    if (at && !at.old && !somewhere(q, c)) return lookFor(q, at.where, at.about);
  }
  return lookFor(q);
};
P.add(['google [for] {q}', '(search|look on|check) (google|the web|online|the internet|the net) for {q}', 'look up {q} (online|on the internet|on the web)', 'look up {q}', '(do|run) (a|another) (google|web|internet) search (for|on) {q}', 'search up {q}', 'search [for] {q} (online|on the internet|on the web)'], lookUp);

// Words on the page: the program's own search box. "Find typos" is a job for the model.
const JOB = /^(?:the|a|an|my|all|any|every|where|out|it|this|that|me|how|what|who|and|typos?|errors?|mistakes?|duplicates?|problems?|issues?|bugs?|spelling|grammar|inconsistenc\w+|anything|something|everything|missing|broken|gaps?|blanks?|empty)\b/i;
const seekWord = (q) => (!q || JOB.test(q) || q.length > 60 ? null : { kind: 'find', text: q.replace(/^["']|["']$/g, ''), solo: true, doing: `Looking for ${quote(q)}`, note: `Searched here for “${quote(q)}”` });
P.add(['find the (word|phrase) {q}', 'find {q} on (this|the) page'], ({ q }) => (q.split(' ').length > 3 ? null : seekWord(q)));
P.add(['(find|search for|look for) the (word|words|phrase|text) {q} (on|in) (this|the) <doc>', 'search (this|the) <doc> for the (word|words|phrase) {q}', 'search (this|the) <doc> for {q}', '(search|look) for {q} (on|in) (this|the) <doc>', 'find "{q}" (on|in) (this|the) <doc>'], ({ q }, c, t) => (/ and /i.test(q) && !/the (?:words|phrase)/i.test(t) ? null : seekWord(q)));

module.exports = { P, SITES, SEARCHES, FRESH, HANDS, SETTINGS, PAGES, bare, siteFor, titled, quote, openStep, searchStep, installed, openable, opener, openAll, windowOf, focusOn, labelOf, front, program, key, keys, snap, turn, sound, shine, scroll, size, NOT_A_NAME, INSIDE, GENERIC, BROWSER, OWN, place, lookFor, somewhere, tabNamed };
