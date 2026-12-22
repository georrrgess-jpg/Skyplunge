'use strict';
// Instant commands. Things with exactly one meaning run on this machine with
// no model call, so they take milliseconds and cost nothing. Several can be
// chained: "take a screenshot and paste it into the chat".
const { toUrl } = require('./apps');
const { keyFor } = require('./browsers');
const { spokenStyle } = require('./ink');

const FILLER = /^(?:(?:hey|hi|ok|okay|yo|um|uh|so|alright|please|bob|can you|could you|would you|will you|just|now|also|then|quickly|go ahead and|i want you to|i need you to|i'd like you to|let's)[,.!]?\s+)+/i;

function clean(text) {
  let t = text.trim().replace(/[‘’]/g, "'").replace(/^(?:hey |hi |ok |okay )?bob\b[,.!]*\s*/i, '');
  t = t.replace(FILLER, '').replace(/(?:[\s,]+(?:please|for me|thanks|thank you|bob|real quick|quickly))*[.!?\s]*$/i, '');
  return t.trim();
}

const STOP_WORDS = "(?:stop|cancel|abort|halt|freeze|quit it|never ?mind|be quiet|quiet|shush|that's enough|hold on|(?:stop|cancel) (?:it|that|this|now|right now|talking|working|everything|please|(?:doing|with) (?:that|this|it)))";
const STOP = new RegExp(`^(?:(?:no|wait|whoa|hey|okay|ok|please|just|bob)[\\s,.!]+)*${STOP_WORDS}(?:[\\s,.!]+(?:no|wait|please|now|bob|${STOP_WORDS}))*$`, 'i');

// [pattern, keys, what happened, options]
// solo: only certain once the whole sentence is known. late: never mid-sentence.
// tab: goes to a browser (files: File Explorer and Notepad have such tabs too).
// page: means something else entirely in Word or Excel, so only where there is a page.
const KEYS = [
  [/^(?:go )?back(?: a page)?$/i, 'alt+left', 'Went back', { page: true, solo: true }],
  [/^(?:go )?forward(?: a page)?$/i, 'alt+right', 'Went forward', { page: true, solo: true }],
  [/^(?:refresh|reload)(?: (?:the |this )?(?:page|tab))?$/i, 'f5', 'Refreshed', { page: true }],
  [/^(?:make |open )?(?:a |another )?new tab$/i, 'ctrl+t', 'New tab', { tab: true, solo: true, files: true }],
  [/^(?:reopen|restore|bring back) (?:the |that |my |last |closed )*tab$/i, 'ctrl+shift+t', 'Reopened the tab', { tab: true }],
  [/^(?:go to (?:the )?|switch to (?:the )?)?next tab$/i, 'ctrl+tab', 'Next tab', { tab: true, files: true }],
  [/^(?:go to (?:the )?|switch to (?:the )?)?(?:previous|last) tab$/i, 'ctrl+shift+tab', 'Previous tab', { tab: true, files: true }],
  [/^(?:open )?(?:a |another )?new window$/i, 'ctrl+n', 'New window', { solo: true }],
  [/^(?:open )?(?:a |an |another )?(?:new )?(?:incognito|private)(?: (?:window|tab))?$/i, 'ctrl+shift+n', 'Private window', { tab: true, solo: true }],
  [/^(?:close (?:the |this |that )?window)$/i, 'alt+f4', 'Closed the window', { late: true, closes: true }],
  [/^(?:show|go to) (?:me )?(?:the |my )?desktop$/i, 'win+d', 'Showing the desktop'],
  [/^(?:undo)(?: that| it)?$/i, 'ctrl+z', 'Undone'],
  [/^(?:redo)(?: that| it)?$/i, 'ctrl+y', 'Redone'],
  [/^select (?:all|everything)$/i, 'ctrl+a', 'Selected all'],
  [/^copy(?: that| this| it)?$/i, 'ctrl+c', 'Copied'],
  [/^cut(?: that| this| it)?$/i, 'ctrl+x', 'Cut'],
  [/^save(?: that| this| it)?$/i, 'ctrl+s', 'Saved'],
  [/^(?:bold|make (?:the |that |this )(?:selected |selection )?(?:text )?bold)(?: that| this| it)?$/i, 'ctrl+b', 'Made it bold', { late: true, words: true }],
  [/^(?:italici[sz]e|make (?:that|this) italic)(?: that| this| it)?$/i, 'ctrl+i', 'Made it italic', { late: true, words: true }],
  [/^(?:underline|make (?:that|this) underlined)(?: that| this| it)$/i, 'ctrl+u', 'Underlined it', { late: true, words: true }],
  [/^print(?: (?:this|it|that|(?:the |this )(?:page|document|sheet|email)))?$/i, 'ctrl+p', 'Opened the print window', { late: true }],
  [/^(?:snap|put|move|push) (?:(?:the |this |that |my )?(?:window|app) (?:(?:over )?(?:to|on) the )?left(?: (?:half|side))?(?: of (?:the|my) screen)?|(?:this|that|it) (?:to|on) the left(?: (?:half|side))? of (?:the|my) screen)$/i, 'win+left', 'Moved it to the left', { solo: true }],
  [/^(?:snap|put|move|push) (?:(?:the |this |that |my )?(?:window|app) (?:(?:over )?(?:to|on) the )?right(?: (?:half|side))?(?: of (?:the|my) screen)?|(?:this|that|it) (?:to|on) the right(?: (?:half|side))? of (?:the|my) screen)$/i, 'win+right', 'Moved it to the right', { solo: true }],
  [/^(?:switch windows?|(?:go|switch) (?:back )?to the (?:last|previous|other) (?:window|app))$/i, 'alt+tab', 'Switched windows'],
  [/^(?:show|open)(?: me)? (?:my |the )?clipboard(?: history)?$/i, 'win+v', 'Opened the clipboard history'],
  [/^(?:scroll|go) (?:back )?(?:up )?to the top(?: of (?:the|this) page)?$/i, 'ctrl+home', 'Went to the top'],
  [/^(?:scroll|go) (?:down )?to the (?:bottom|end)(?: of (?:the|this) page)?$/i, 'ctrl+end', 'Went to the bottom'],
  [/^zoom in(?: a (?:bit|little))?$/i, 'ctrl+=', 'Zoomed in', { page: true }],
  [/^zoom out(?: a (?:bit|little))?$/i, 'ctrl+-', 'Zoomed out', { page: true }],
  [/^(?:go |make (?:it|this) |exit |leave )?full ?screen$/i, 'f11', 'Toggled full screen'],
  [/^(?:play|pause|resume|play pause)(?: (?:the |this |my )?(?:music|song|video|media))?$/i, 'playpause', 'Play / pause'],
  [/^(?:next|skip)(?: (?:the |this )?(?:song|track))$/i, 'nexttrack', 'Next track'],
  [/^(?:previous|last) (?:song|track)$/i, 'prevtrack', 'Previous track'],
  [/^(?:mute|unmute)(?: (?:the |my )?(?:sound|volume|computer|audio))?$/i, 'volumemute', 'Toggled mute'],
];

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
};
// A fresh file, straight away.
const FRESH = { doc: ['docs', 'Google Doc'], document: ['docs', 'Google Doc'], docs: ['docs', 'Google Doc'], sheet: ['sheets', 'Google Sheet'], sheets: ['sheets', 'Google Sheet'], spreadsheet: ['sheets', 'Google Sheet'], slide: ['slides', 'Google Slides deck'], slides: ['slides', 'Google Slides deck'], presentation: ['slides', 'Google Slides deck'], form: ['forms', 'Google Form'] };
// "Go to videos" may be about the page, so it takes "my" or "folder".
const FOLDERS = /^(?:my (downloads|documents|pictures|videos|music)(?: folder)?|(?:the )?(downloads|documents|pictures|videos|music) folder)$/i;
const SEARCHES = {
  youtube: 'https://www.youtube.com/results?search_query=', google: 'https://www.google.com/search?q=', amazon: 'https://www.amazon.com/s?k=',
  reddit: 'https://www.reddit.com/search/?q=', wikipedia: 'https://en.wikipedia.org/w/index.php?search=', 'google maps': 'https://www.google.com/maps/search/', maps: 'https://www.google.com/maps/search/',
  github: 'https://github.com/search?type=repositories&q=', 'stack overflow': 'https://stackoverflow.com/search?q=', npm: 'https://www.npmjs.com/search?q=', 'google scholar': 'https://scholar.google.com/scholar?q=',
  'google images': 'https://www.google.com/search?udm=2&q=', 'google news': 'https://news.google.com/search?q=', gmail: 'https://mail.google.com/mail/u/0/#search/', 'google drive': 'https://drive.google.com/drive/search?q=', mdn: 'https://developer.mozilla.org/en-US/search?q=',
};
const PLACES = Object.keys(SEARCHES).sort((a, b) => b.length - a.length).join('|');

const bare = (name) => name.toLowerCase().replace(/^(?:(?:the|my|a|up) )+/, '').replace(/ (?:app|application|program|website|site|folder|window)$/, '').trim();

function siteFor(name) {
  const key = bare(name).replace(/\.com$/, '');
  return Object.hasOwn(SITES, key) ? SITES[key] : null;
}

const BROWSER = '(chrome|google chrome|edge|microsoft edge|firefox|brave|opera|vivaldi|browser)';
const CLOSE_TAB = new RegExp(`^(?:close|shut|kill|get rid of) (?:(?:the|this|that|my|a|current) )*(?:${BROWSER} )?tab(?: (?:in|on|from) (?:the |my )?${BROWSER})?$`, 'i');
const ORDINALS = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, last: 9 };
// "close all tabs" or "the tab on the left" need eyes, so the model takes those.
const VAGUE_TAB = /\b(all|other|others|every|both|these|those|right|left|extra|duplicate|next|previous|current|tabs|new|old)\b/i;

const SPOKEN_KEYS = {
  enter: 'enter', return: 'enter', escape: 'esc', esc: 'esc', tab: 'tab', space: 'space', 'space bar': 'space', spacebar: 'space', backspace: 'backspace', delete: 'delete',
  up: 'up', down: 'down', left: 'left', right: 'right', 'up arrow': 'up', 'down arrow': 'down', 'left arrow': 'left', 'right arrow': 'right',
  home: 'home', end: 'end', 'page up': 'pageup', 'page down': 'pagedown',
};
const SPOKEN_MODS = { control: 'ctrl', ctrl: 'ctrl', shift: 'shift', alt: 'alt', windows: 'win', win: 'win' };

function spokenCombo(text) {
  const words = text.toLowerCase().replace(/\bplus\b|[+-]/g, ' ').trim().split(/\s+/);
  const mods = [];
  while (words.length > 1 && Object.hasOwn(SPOKEN_MODS, words[0])) mods.push(SPOKEN_MODS[words.shift()]);
  const last = words.join(' ');
  const key = Object.hasOwn(SPOKEN_KEYS, last) ? SPOKEN_KEYS[last] : /^f([1-9]|1[0-2])$/.test(last) || (mods.length && /^[a-z0-9]$/.test(last)) ? last : null;
  return key && [...mods, key].join('+');
}

const quote = (s) => (s.length > 44 ? `${s.slice(0, 43).trimEnd()}…` : s);
const SPELLED = { youtube: 'YouTube', github: 'GitHub', chatgpt: 'ChatGPT', tiktok: 'TikTok', linkedin: 'LinkedIn', ebay: 'eBay', whatsapp: 'WhatsApp' };
const titled = (name) => SPELLED[name] || (/\./.test(name) ? name : name.replace(/(^| )\w/g, (c) => c.toUpperCase()));
const openStep = (name, extra) => ({ kind: 'open', doing: `Opening ${name}`, note: `Opened ${name}`, ...extra });
const searchStep = (q, url, where = '') => ({ kind: 'open', target: url + encodeURIComponent(q), solo: true, doing: `Searching ${where ? `${where} ` : ''}for ${quote(q)}`, note: `Searched ${where ? `${where} ` : ''}for “${quote(q)}”` });

// "Switch to dark mode" is about the app itself.
const INSIDE = /\b(?:mode|theme|view|language|account|profile|layer|sheet|page|slide|landscape|portrait|one|settings|home|messages|search|files|photos|calendar|mail|english|french|spanish|german)\b/i;
const NOT_A_NAME = /\b(and|then|in|on|with|to|new|file|link|first|second|next|this|that|it)\b/i;

const GENERIC = /^(?:link|file|files|task|tasks|phone|media|player|video|image|picture|photo|document|email|mail|message|page|folder|game|app|web|control|center|panel|tool|tools|editor|viewer|recorder|voice|sound|remote|connection|desktop|quick|support|help|home|search|security|update|user|cloud|one|project|report|list|item|result|article|post|chat|call|meeting|invite|attachment|download|menu|start|sheet|slide|presentation|notes?|new|first|last|next)$/i;

function opener(raw, { findApp, hasBrowser = () => false }) {
  if (raw.length > 60) return null;
  // "YouTube in Chrome" goes straight to the page, in that browser.
  const inside = /^(.+?) (?:in|on|with|using|inside) ((?:the |my )?(?:google |microsoft |mozilla )?(?:chrome|edge|brave|vivaldi|firefox)(?: browser)?)$/i.exec(raw);
  if (inside) {
    const site = siteFor(inside[1]) || toUrl(bare(inside[1]).replace(/ dot /g, '.'));
    const browser = keyFor(inside[2]);
    if (!site || !(hasBrowser(browser) || findApp(browser))) return null;
    return openStep(titled(bare(inside[1])), { target: site, browser });
  }
  if (raw.length > 40) return null;
  const name = bare(raw);
  if (name.length < 2) return null;
  const app = findApp(name) || (hasBrowser(keyFor(name)) ? { name: titled(name) } : null); // the app list takes a moment to load
  // "The link" is not Phone Link.
  if (app && GENERIC.test(name) && app.name.toLowerCase() !== name) return null;
  if (app) return openStep(app.name.replace(/^(?:Google|Microsoft|Mozilla) (?=\w)/, ''), { target: name, app });
  const url = siteFor(name) || toUrl(name.replace(/ dot /g, '.'));
  return url ? openStep(titled(name), { target: url }) : null;
}

/** One clause to steps, or null when it needs the model. */
function matchClause(text, env) {
  const t = clean(text);
  if (!t || t.length > 160) return null;
  const { findApp, findWindow, inked, browsing } = env;

  for (const [re, combo, note, options] of KEYS) if (re.test(t) && !(options?.words && inked?.())) return [{ kind: 'key', combo, note, ...options }];

  let m = CLOSE_TAB.exec(t);
  if (m) return [{ kind: 'key', combo: 'ctrl+w', note: 'Closed the tab', tab: true, files: true, closes: true, browser: (m[1] || m[2] || '').toLowerCase() }];

  m = /^(close|shut|go to|switch to|open|show me) (?:the |my |that )?(.{1,40}?) tab$/i.exec(t);
  if (m) {
    const name = m[2].toLowerCase();
    const close = /close|shut/i.test(m[1]);
    const n = ORDINALS[name] || (/^[1-8]$/.test(name) ? Number(name) : 0);
    if (n && !close) return [{ kind: 'key', combo: `ctrl+${n}`, note: `Went to the ${name} tab`, tab: true }];
    if (n || VAGUE_TAB.test(name)) return null;
    return [{ kind: 'tab', act: close ? 'close' : 'switch', name, late: close, closes: close, doing: `${close ? 'Closing' : 'Going to'} the ${name} tab`, note: `${close ? 'Closed' : 'Went to'} the ${name} tab` }];
  }
  m = /^(?:go to|switch to) tab (?:number )?([1-8])$/i.exec(t);
  if (m) return [{ kind: 'key', combo: `ctrl+${m[1]}`, note: `Went to tab ${m[1]}`, tab: true }];

  m = /^(minimi[sz]e|maximi[sz]e)(?: (?:(?:the |this |that )?window|this|it|(?:the |my )?(.{2,30})))?$/i.exec(t);
  if (m) {
    const how = /^min/i.test(m[1]) ? 'minimize' : 'maximize';
    const w = m[2] && findWindow(bare(m[2]), true);
    if (m[2] && !w) return null;
    return [{ kind: 'window', how, window: w?.id, note: how === 'minimize' ? 'Minimized' : 'Maximized' }];
  }

  m = /^scroll all the way (up|down)$/i.exec(t);
  if (m) return [{ kind: 'key', combo: /up/i.test(m[1]) ? 'ctrl+home' : 'ctrl+end', note: `Scrolled ${m[1].toLowerCase()}` }];
  m = /^scroll (up|down)(?: (a (?:little|bit|tad)|a lot|more|all the way))?(?: (?:the |this )?page)?$/i.exec(t);
  if (m) {
    const up = m[1].toLowerCase() === 'up', how = (m[2] || '').toLowerCase();
    if (/all the way/.test(how)) return [{ kind: 'key', combo: up ? 'ctrl+home' : 'ctrl+end', note: `Scrolled ${m[1].toLowerCase()}` }];
    const size = /little|bit|tad/.test(how) ? 3 : /lot/.test(how) ? 20 : 8;
    return [{ kind: 'scroll', amount: up ? -size : size, note: `Scrolled ${m[1].toLowerCase()}` }];
  }

  m = /^(?:turn )?(?:the )?volume (up|down)(?: a (?:bit|little|lot))?$/i.exec(t) || /^turn (up|down) the (?:volume|sound|music)$/i.exec(t) || /^turn (?:it|the (?:volume|sound|music)) (up|down)(?: a (?:bit|little|lot))?$/i.exec(t);
  if (m) return [{ kind: 'key', combo: m[1].toLowerCase() === 'up' ? 'volumeup' : 'volumedown', repeat: 5, note: `Volume ${m[1].toLowerCase()}` }];

  const shot = { kind: 'screenshot', doing: 'Taking a screenshot', note: 'Took a screenshot' };
  if (/^(?:(?:take|grab|capture|get)(?: me)? (?:a |another )?screen ?(?:shot|grab)|screen ?shot)(?: (?:of )?(?:this|that|it|my screen|the screen|(?:the|this) page))?$/i.test(t)) return [shot];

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
  if (/^(?:what time is it|what's the time|what is the time|tell me the time)(?: (?:right )?now)?$/i.test(t)) return [{ kind: 'time' }];
  if (/^(?:what's|what is) (?:the date|today's date|the date today)$/i.test(t) || /^what day is it(?: today)?$/i.test(t)) return [{ kind: 'date' }];

  m = /^(?:press|hit|tap|push) (?:the )?(.{1,24}?)(?: key| button)?$/i.exec(t);
  if (m) {
    const combo = spokenCombo(m[1]);
    return combo && !/^(ctrl\+alt\+delete|win\+l)$/.test(combo) ? [{ kind: 'key', combo, note: `Pressed ${combo.replace(/\+/g, ' + ')}`, late: true }] : null;
  }

  m = new RegExp(`^(?:search|look on|look up on) (?:my )?(${PLACES}) for (.{2,120})$`, 'i').exec(t) || new RegExp(`^(?:search|look) (?:for |up )(.{2,120}?) (?:on|in) (?:my )?(${PLACES})$`, 'i').exec(t);
  if (m) {
    const [where, q] = Object.hasOwn(SEARCHES, m[1].toLowerCase()) ? [m[1], m[2]] : [m[2], m[1]];
    return [searchStep(q, SEARCHES[where.toLowerCase()], where)];
  }
  // "Look up the total in this spreadsheet" is about what is on screen.
  const inside = /^look up .*\b(?:in|on|from|inside) (.{2,30})$/i.exec(t);
  if (inside && (/^(?:this|that|my|our|the|here)\b/i.test(inside[1]) || findApp(bare(inside[1])) || findWindow(bare(inside[1])))) return null;
  m = /^(?:google|search (?:google|the web|online|the internet) for|look up) (.{2,120})$/i.exec(t);
  if (m) return [searchStep(m[1], SEARCHES.google)];

  // "Find the word revenue in this document" is the program's own search box. "Find typos" is a job for the model.
  m = /^(?:find|search for|look for) (?:the (?:words?|phrase) ["“]?(.{2,60}?)["”]?|["“](.{2,60}?)["”]) (?:on|in) (?:this|the) (?:page|document|doc|pdf|sheet|spreadsheet|file)$/i.exec(t) || /^search (?:this|the) (?:page|document|doc|pdf|sheet|spreadsheet|file) for (?:the (?:words?|phrase) )?["“]?(.{2,60}?)["”]?$/i.exec(t);
  const sought = m && (m[1] || m[2]);
  if (sought && !/^(?:the|a|an|my|all|any|every|where|out|it|this|that|typos|errors|mistakes|duplicates)\b/i.test(sought)) return [{ kind: 'find', text: sought, solo: true, doing: `Looking for ${quote(sought)}`, note: `Searched here for “${quote(sought)}”` }];

  m = /^(?:open|make|create|start|give me|new)(?: me)?(?: up)? ?(?:an? )?(?:new |blank |empty )*google (docs?|document|sheets?|spreadsheet|slides?|presentation|form)$/i.exec(t);
  if (m && /\b(?:new|blank|empty|make|create|start)\b/i.test(t) && !/^(?:open|start) google/i.test(t)) {
    const [page, title] = FRESH[m[1].toLowerCase()];
    return [{ kind: 'open', target: `https://${page}.new`, solo: true, doing: `Starting a new ${title}`, note: `Started a new ${title}` }];
  }
  m = /^(?:open|show|go to|pull up|bring up)(?: me)? (.{4,24})$/i.exec(t);
  const at = m && FOLDERS.exec(m[1]);
  const folder = at ? (at[1] || at[2]).toLowerCase() : /^open(?: up)? downloads$/i.test(t) ? 'downloads' : '';
  if (folder) return [{ kind: 'folder', name: folder, doing: `Opening your ${folder}`, note: `Opened ${folder}` }];

  m = /^(?:open|launch|start|open up|pull up|bring up|fire up)(?: up)? (.{2,60})$/i.exec(t) || /^(?:go to|head to|take me to|get me to|bring me to|navigate to|visit) (.{2,40} (?:in|on|with|using) (?:google |microsoft |mozilla )?(?:chrome|edge|brave|vivaldi|firefox))$/i.exec(t) || /^(?:head to|take me to|get me to|bring me to|navigate to|visit) (.{2,40})$/i.exec(t);
  if (m) {
    const single = opener(m[1], env);
    if (single) return [single];
    const both = /^(.+?),? and (.+)$/i.exec(m[1]);
    const steps = both && [opener(both[1], env), opener(both[2].replace(/^open /i, ''), env)];
    return steps && steps.every(Boolean) ? steps : null;
  }

  m = /^(?:switch|change|jump|flip|go)(?: back| over)? to (.{2,40})$/i.exec(t) || /^focus(?: on)? (.{2,40})$/i.exec(t);
  if (m) {
    const name = bare(m[1]);
    const w = !NOT_A_NAME.test(name) && findWindow(name);
    if (w) return [{ kind: 'focus', window: w.id, name, doing: `Switching to ${name}`, note: `Switched to ${name}` }];
    const site = siteFor(m[1]);
    // An open tab beats a second copy of the same site.
    if (site && !findApp(name) && name !== 'google' && browsing?.()) return [{ kind: 'tab', act: 'switch', name, orOpen: site, title: titled(name), doing: `Going to ${titled(name)}`, note: `Went to ${titled(name)}` }];
    if (!site && !findApp(name) && browsing?.() && /^(?:switch|jump|flip)/i.test(t) && !NOT_A_NAME.test(name) && !INSIDE.test(name)) return [{ kind: 'tab', act: 'switch', name, guess: true, doing: `Looking for ${name}`, note: `Went to the ${name} tab` }];
    // "Settings" or "home" may well mean something inside the current app.
    return /^(settings|home|messages|profile|search|files|photos|calendar|mail)$/.test(name) ? null : opener(m[1], env) && [opener(m[1], env)];
  }

  m = /^(?:close|quit|exit) (.{2,30})$/i.exec(t);
  if (m && !NOT_A_NAME.test(m[1])) {
    const name = bare(m[1]);
    const w = findApp(name) && findWindow(name, true);
    if (w) return [{ kind: 'close', window: w.id, name, late: true, closes: true, doing: `Closing ${name}`, note: `Closed ${name}` }];
  }
  return null;
}

// A new clause starts where a joining word is followed by something to do.
const VERB =
  'open|launch|start|close|quit|take|grab|capture|copy|paste|cut|select|scroll|go|switch|show|search|google|look|type|write|send|click|press|hit|play|pause|mute|unmute|skip|minimi[sz]e|maximi[sz]e|refresh|reload|undo|redo|save|find|tell|put|drop|attach|add|make|create|reply|read|turn|zoom|ask|email|message|text|post|share|drag|move|delete|bring|pull|give|summari[sz]e|screenshot|pick|choose|check|draft|book|buy|set|rename|download|upload|watch|help|get|let|call|print|forward|fix|change|remove|check|compare|use|try|log|sign|join|fill|enter|highlight|translate|read|schedule|remind|order|pay|submit|accept|decline|answer|see|tap|insert|edit|update|move|sort|wait';
const SPLIT = new RegExp(`(?:\\s*[,;.!?]+\\s*(?:and then |and |then |after that,? |also )?|\\s+(?:and then|and also|and|then|after that,?)\\s+)(?=(?:(?:please|also|just|then|now) )*(?:${VERB})\\b)`, 'gi');

const idOf = (s) => [s.kind, s.combo || s.target || s.window || s.name || s.act || '', s.into || ''].join('|');

/**
 * What of this request can run right here.
 * @param env { findApp(name) strong matches only, findWindow(name, exact) }
 * @returns { steps, complete } where `complete` means the model isn't needed
 */
function plan(text, env) {
  const tag = (steps) => steps.map((s) => ({ ...s, id: idOf(s) }));
  const t = text.trim().replace(/[‘’]/g, "'");
  const whole = matchClause(t, env);
  const parts = t.split(SPLIT).filter((p) => clean(p));
  // "Google the news and open the first result" is two jobs; "look up how to open and close a jar" is one.
  if (whole && !whole.some((s) => s.needsCopy) && (parts.length === 1 || !whole[0].solo || /\bhow (?:to|do|can)\b/i.test(parts[0]))) return { steps: tag(merged(whole)), complete: true };

  const steps = [];
  let i = 0;
  for (; i < parts.length; i++) {
    const found = matchClause(parts[i], env);
    if (!found) break;
    const copied = [...steps, ...found].some((s) => s.kind === 'screenshot' || /^ctrl\+[cx]$/.test(s.combo));
    if (found.some((s) => s.needsCopy) && !copied) break;
    steps.push(...found);
  }
  // Closing and saving in one breath can lose work if a dialog appears in between.
  const closing = steps.findIndex((s) => s.closes);
  if (closing >= 0 && /\b(?:sav(?:e|ed|ing)|unsaved|unless|only if|before|first|not|don't|wait)\b/i.test(t)) {
    const save = steps.findIndex((s) => s.combo === 'ctrl+s');
    return { steps: tag(steps.slice(0, save < 0 ? closing : Math.min(save, closing)).filter((s) => !s.solo)), complete: false };
  }
  if (i === parts.length && steps.length) {
    return { steps: tag(merged(steps)), complete: true };
  }
  const cut = steps.findIndex((s) => s.solo); // these only make sense together with what follows
  return { steps: tag(cut < 0 ? steps : steps.slice(0, cut)), complete: false };
}

/** "New tab and go to YouTube", "open Chrome and YouTube": the page brings its own tab, and its own browser. */
function merged(steps) {
  const site = (s) => s?.kind === 'open' && s.target?.startsWith('http');
  const browser = (s) => (s.app && keyFor(s.app.name)) || null;
  for (const [k, s] of steps.entries()) if (browser(s) && site(steps[k + 1])) steps[k + 1].browser ||= browser(s);
  return steps.filter((s, k) => !(site(steps[k + 1]) && (s.combo === 'ctrl+t' || (browser(s) && browser(s) === steps[k + 1].browser))));
}

/**
 * Act while listening: the steps of an unfinished sentence that are already
 * certain, because the user has moved on to the next one.
 */
function planEarly(partial, env) {
  const t = partial.trim().replace(/[‘’]/g, "'");
  const parts = t.split(SPLIT).filter((p) => clean(p));
  const steps = [];
  const settled = parts.slice(0, -1);
  // "open Chrome and ..." is settled a word sooner, whatever follows.
  const joined = /^(.*?)(?:,|\s+(?:and|then))\s*(?:and|then)?\s*$/i.exec(parts.at(-1) || '') || /^(.*?)(?:,|\s+(?:and|then)\b)/i.exec(parts.at(-1) || '');
  if (joined && /^(?:open|launch|start)\b/i.test(clean(joined[1]))) settled.push(joined[1]);
  for (const part of settled) {
    const found = matchClause(part, env);
    if (!found || found.some((s) => s.late || s.solo || s.closes || s.needsCopy)) break;
    steps.push(...found);
  }
  return steps.map((s) => ({ ...s, id: idOf(s) }));
}

const isStop = (text) => STOP.test(text.trim().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, ''));

// "Open the..." followed by a breath: more is coming. After a full stop only
// words that cannot end a sentence count ("Summarize this." is finished).
const NEVER_LAST = 'the|a|an|my|your|to|and|or|then|with|into|for|of|from|about|called|named|um|uh|can you|could you';
const DANGLING = new RegExp(`(?:\\b(?:${NEVER_LAST})|^(?:open|close|search|google|type|write|go|switch|take|tell|send|like|so))[\\s,.…]*$`, 'i');
const DANGLING_OPEN = new RegExp(`\\b(?:${NEVER_LAST}|this|in|on|at|by|open|close|search|google|type|write|go|switch|take|tell|send|like|so)[\\s,…]*$`, 'i');
const isUnfinished = (text) => {
  const t = text.trim().replace(/^(?:hey |hi |ok |okay )?bob\b[,.!]*\s*/i, '');
  return !/[?!]\s*$/.test(t) && (DANGLING.test(t) || DANGLING_OPEN.test(t)) && !matchClause(t, { findApp: () => null, findWindow: () => null });
};

/**
 * How sure a finished-sounding command must be before Bob acts on it.
 * 'now' can be undone easily, 'soon' costs a little, 'certain' may not come back.
 */
function careFor({ steps }) {
  if (steps.some((s) => s.kind === 'close' || (s.kind === 'key' && (s.late || s.combo === 'ctrl+s')))) return 'certain';
  return steps.some((s) => s.closes || s.kind === 'paste') ? 'soon' : 'now';
}

const words = (text) => text.toLowerCase().replace(/[‘’]/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, ' ').split(/\s+/).filter(Boolean);
const sameWords = (a, b) => words(a).join(' ') === words(b).join(' ');

module.exports = { plan, planEarly, careFor, isStop, isUnfinished, siteFor, clean, words, sameWords };
