'use strict';
// Instant commands. Things with exactly one meaning run on this machine with
// no model call, so they take milliseconds and cost nothing.

const FILLER = /^(?:(?:hey|hi|ok|okay|yo|um|uh|so|alright|please|bob|can you|could you|would you|will you|just|now|go ahead and|i want you to|i need you to)[,.!]?\s+)+/i;

function clean(text) {
  let t = text.trim().replace(/[‘’]/g, "'").replace(/^(?:hey |hi |ok |okay )?bob[,.!]*\s*/i, '');
  t = t.replace(FILLER, '').replace(/[\s,]*(?:please|for me|thanks|thank you|bob)?[.!?\s]*$/i, '');
  return t.trim();
}

const STOP = /^(stop|cancel|abort|halt|freeze|quit it|never ?mind|stop it|stop that|stop now|that's enough|hold on|wait stop)$/i;

const KEYS = [
  [/^(?:go )?back$/i, 'alt+left', 'Went back'],
  [/^(?:go )?forward$/i, 'alt+right', 'Went forward'],
  [/^(?:refresh|reload)(?: (?:the |this )?page)?$/i, 'f5', 'Refreshed'],
  [/^(?:open (?:a )?)?new tab$/i, 'ctrl+t', 'New tab'],
  [/^close (?:the |this |that )?tab$/i, 'ctrl+w', 'Closed the tab'],
  [/^(?:reopen|restore) (?:the |that |last |closed )*tab$/i, 'ctrl+shift+t', 'Reopened the tab'],
  [/^next tab$/i, 'ctrl+tab', 'Next tab'],
  [/^(?:previous|last) tab$/i, 'ctrl+shift+tab', 'Previous tab'],
  [/^(?:close (?:the |this |that )?window)$/i, 'alt+f4', 'Closed the window'],
  [/^(?:minimi[sz]e)(?: (?:the |this |that )?window| this| it)?$/i, 'window:minimize', 'Minimized'],
  [/^(?:maximi[sz]e)(?: (?:the |this |that )?window| this| it)?$/i, 'window:maximize', 'Maximized'],
  [/^(?:show|go to) (?:me )?(?:the |my )?desktop$/i, 'win+d', 'Showing the desktop'],
  [/^(?:undo)(?: that| it)?$/i, 'ctrl+z', 'Undone'],
  [/^(?:redo)(?: that| it)?$/i, 'ctrl+y', 'Redone'],
  [/^select (?:all|everything)$/i, 'ctrl+a', 'Selected all'],
  [/^copy(?: that| this| it)?$/i, 'ctrl+c', 'Copied'],
  [/^paste(?: that| this| it)?$/i, 'ctrl+v', 'Pasted'],
  [/^(?:play|pause|resume|play pause)(?: (?:the |this )?(?:music|song|video|media))?$/i, 'playpause', 'Play / pause'],
  [/^(?:next|skip)(?: (?:the |this )?(?:song|track))$/i, 'nexttrack', 'Next track'],
  [/^(?:previous|last) (?:song|track)$/i, 'prevtrack', 'Previous track'],
  [/^(?:mute|unmute)(?: (?:the |my )?(?:sound|volume|computer|audio))?$/i, 'volumemute', 'Toggled mute'],
];

const SITES = {
  youtube: 'https://www.youtube.com', gmail: 'https://mail.google.com', google: 'https://www.google.com',
  'google docs': 'https://docs.google.com', 'google drive': 'https://drive.google.com', 'google maps': 'https://maps.google.com',
  'google calendar': 'https://calendar.google.com', netflix: 'https://www.netflix.com', reddit: 'https://www.reddit.com',
  twitter: 'https://x.com', facebook: 'https://www.facebook.com', instagram: 'https://www.instagram.com',
  amazon: 'https://www.amazon.com', github: 'https://github.com', chatgpt: 'https://chatgpt.com', wikipedia: 'https://www.wikipedia.org',
  tiktok: 'https://www.tiktok.com', linkedin: 'https://www.linkedin.com', twitch: 'https://www.twitch.tv', ebay: 'https://www.ebay.com',
};

function siteFor(name) {
  const key = name.toLowerCase().replace(/\.com$/, '').replace(/^(the |my )/, '').trim();
  return Object.hasOwn(SITES, key) ? SITES[key] : null;
}

/**
 * @param findApp (name) => app | null, strong matches only
 * @returns null | { kind, note, ... }
 */
function matchLocal(text, findApp) {
  const t = clean(text);
  if (!t) return null;
  if (STOP.test(t)) return { kind: 'stop' };

  for (const [re, combo, note] of KEYS) {
    if (re.test(t)) return combo.startsWith('window:') ? { kind: 'window', how: combo.slice(7), note } : { kind: 'key', combo, note };
  }

  let m = /^scroll (up|down)(?: (a (?:little|bit|tad)|a lot|more|to the (?:top|bottom)|all the way))?(?: (?:the )?page)?$/i.exec(t);
  if (m) {
    const how = (m[2] || '').toLowerCase();
    if (/top|bottom|all the way/.test(how)) return { kind: 'key', combo: m[1].toLowerCase() === 'up' ? 'ctrl+home' : 'ctrl+end', note: `Scrolled ${m[1]}` };
    const size = /little|bit|tad/.test(how) ? 3 : /lot/.test(how) ? 20 : 8;
    return { kind: 'scroll', amount: m[1].toLowerCase() === 'up' ? -size : size, note: `Scrolled ${m[1].toLowerCase()}` };
  }

  m = /^(?:turn )?(?:the )?volume (up|down)(?: a (?:bit|little|lot))?$/i.exec(t) || /^turn (up|down) the volume$/i.exec(t);
  if (m) return { kind: 'key', combo: m[1].toLowerCase() === 'up' ? 'volumeup' : 'volumedown', repeat: 5, note: `Volume ${m[1].toLowerCase()}` };

  if (/^(?:take|grab|capture) (?:a )?screen ?shot(?: of (?:this|my screen|the screen))?$/i.test(t)) return { kind: 'screenshot', note: 'Took a screenshot' };
  if (/^(?:clear|remove|hide) (?:the |all |your |those |these )*(?:drawings?|annotations?|circles?|arrows?|notes?|screen)$/i.test(t)) return { kind: 'clear', note: 'Cleared' };

  m = /^(?:google|search (?:google|the web|online) for|look up) (.{2,120})$/i.exec(t);
  if (m && !/\b(and|then)\b/i.test(m[1])) {
    return { kind: 'open', target: `https://www.google.com/search?q=${encodeURIComponent(m[1])}`, note: `Searched for “${m[1]}”` };
  }

  m = /^(?:open|launch|start|open up|pull up)(?: up)? (.{2,40})$/i.exec(t);
  if (m && !/\b(and|then|in|on|with|to|new|file|folder)\b/i.test(m[1])) {
    const name = m[1].replace(/^(the|my) /i, '');
    const app = findApp(name);
    if (app) return { kind: 'open', target: name, app, note: `Opened ${app.name}` };
    const url = siteFor(name);
    if (url) return { kind: 'open', target: url, note: `Opened ${name}` };
  }
  return null;
}

/**
 * Act while listening: given a partial transcript, find an app the user has
 * clearly finished naming ("open Chrome and ...").
 */
function matchEarlyOpen(partial, findApp) {
  const t = partial.trim().replace(/^(?:hey |hi |ok |okay )?bob[,.!]*\s*/i, '').replace(FILLER, '');
  const m = /^(?:open|launch|start)(?: up)? (.{2,30}?)(?:,|\s+and\b|\s+then\b)/i.exec(t);
  if (!m) return null;
  const app = findApp(m[1].replace(/^(the|my) /i, ''));
  return app ? { app, name: m[1] } : null;
}

const isStop = (text) => STOP.test(clean(text));

module.exports = { matchLocal, matchEarlyOpen, isStop, siteFor, clean };
