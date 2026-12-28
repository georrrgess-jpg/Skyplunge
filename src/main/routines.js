'use strict';
// What Bob remembers of how a job was done. The Trail notes the commands that
// worked while a job runs. When it ended well, Routines keeps the short form:
// names and keys, never positions. Every word of it was either said by the user
// in the request or is on one of the fixed lists below. Anything else that was on
// the screen may be private, so a route that cannot do without it is not kept.
// Next time the model gets the route in a line, and what has gone the same way
// twice, and shows by itself whether it worked, runs without the model.
const fs = require('fs');
const path = require('path');
const { clean } = require('./local');
const { pageTitle, appOf } = require('./guides');
const { read, write } = require('./safe-file');
const { vary } = require('./routes/vary');
const { mild, usual } = require('./routes/mild');
const { isPlace } = require('./places');

const MOST = 120;
const LONGEST = 14; // lines
const OLD_MS = 90 * 24 * 3600e3;
const PROOFS = 2; // the same route has to have worked this often before it runs by itself; once is enough for a harmless one, see routes/mild.js
const ARRIVES_MS = 1500;
const OBJECT_MS = 120e3; // "no, the other one" is about what he did just before
const OBJECTS = /^(?:no|nope|nah|wrong|not (?:that|this|the)|(?:that|this|it)(?:['’]s| is| was) (?:not|wrong|the wrong)|that isn['’]t|i (?:meant|said|wanted)|undo|go back|the other)\b/i;

const SILENT = new Set(['say', 'note', 'plan', 'step', 'look', 'style', 'clear', 'confirm', 'done', 'ask', 'ignore', 'wait', 'later', 'aside']);
// Commands that mean the same tomorrow, wherever things are on the screen then.
const LASTING = new Set(['open', 'tab', 'focus', 'key', 'press', 'menu', 'type', 'expect', 'until', 'if', 'unless', 'each', 'repeat', 'end', 'file', 'cell']);
const CHECKS = new Set(['expect', 'until', 'if', 'unless', 'end']);
const CHECK = /^(?:expect|until|if|unless)\b/;
const GOES = /^(?:open|file|focus)\s/; // begins by going somewhere, so it does not matter where one is
const AIMED = new Set(['click', 'double', 'right', 'middle', 'move', 'drag', 'scroll', 'stroke']);

/** What was done in this job, in order. */
class Trail {
  constructor() {
    this.entries = [];
    this.from = this.before = 0;
    this.mixed = false; // the request changed on the way
    this.asked = false; // the user was asked for permission
  }

  add(cmd, raw) {
    if (SILENT.has(cmd.op) || cmd.op === 'end') return; // an "end" that closes nothing says nothing
    const line = raw.trim().slice(0, 4000);
    // A click on something with a name can be found again by that name.
    if (cmd.op === 'click' && cmd.name && !cmd.mods?.length) return void this.entries.push({ op: 'press', line: `press ${cmd.name}`, sure: !cmd.name.includes('|') });
    if (AIMED.has(cmd.op)) return void this.entries.push({ op: cmd.op, line: `${cmd.op} ${cmd.label || ''}`.trim(), sure: false });
    this.entries.push({ op: cmd.op, line, sure: LASTING.has(cmd.op) && !(cmd.then && !LASTING.has(cmd.then.op)) });
  }

  /**
   * A repetition is complete, whether or not its "end" was written.
   * @param forked true when its rounds may have gone different ways, so that there is not one route to learn
   */
  close({ forked = false } = {}) {
    this.entries.push({ op: 'end', line: 'end', sure: !forked });
  }

  /** A new turn begins. */
  turn() {
    this.before = this.from;
    this.from = this.entries.length;
  }

  /** The last turn led nowhere. */
  takeBack() {
    this.entries.splice(this.before, this.from - this.before);
    this.from = this.entries.length;
  }

  get acts() {
    return this.entries.filter((e) => !CHECKS.has(e.op)).length;
  }

  text() {
    return this.entries.map((e) => e.line).join('\n');
  }

  /** For the model: what the job came down to. */
  short(max = 500) {
    const s = this.entries.map((e) => (e.line.length > 70 ? `${e.line.slice(0, 69)}…` : e.line)).join(' → ');
    return s.length > max ? `${s.slice(0, max - 1)}…` : s;
  }
}

const SECRET = /\b(?:pass ?(?:word|code|key|phrase)s?|pin|cvv|cvc|security code|secret|api key|token|ssn|social security|iban|routing number|account number|(?:card|credit|debit) (?:card|number)|log ?in details)\b|\d(?:[ -]?\d){7,}/i;
// Whoever types on the way into something types what nobody else may know, whatever they call it.
const WAY_IN = /\b(?:log|sign)(?:ging|ing)? ?(?:in|into|on)\b|\blogin\b|\bverif(?:y|ication)\b|\bunlock\b|\b(?:connect|join)\b.*\bwi-?fi\b|\bwi-?fi\b.*\b(?:connect|join)\b|\bone[- ]time\b|\b(?:2fa|otp|authenticat\w+)\b/i;
/** Whether a number that was typed may be a code: a long one, or a short one all by itself that is no year. */
const isCode = (line, asked = '') => /(?:\d[ -]?){6,}/.test(line) || /^\S+\s+(?!(?:19|20)\d\d\b)\d{4,5}(?:\\n)?$/.test(line.trim()) || (!LOOKS.test(asked) && /^\S+\s+(?=\S*\d)(?=\S*[a-z])[^\s.\\]{6,}(?:\\n)?$/i.test(line.trim()));
/** Letters and digits in one word may be a password, unless it is something to look for: "search for rtx4090". */
const LOOKS = /\b(?:search|look(?:ing)? (?:up|for)|find|google)\b/i;
const TYPING = new Set(['type', 'fill', 'set', 'write', 'live', 'paste']);
const TOKEN = /(?=[\w-]*\d)(?=[\w-]*[a-z])[\w-]{20,}/i;
// What these point at is something else next time.
const CHANGING = /\b(?:latest|newest|last|first|next|previous|recent|unread|new|today|tonight|tomorrow|yesterday|now|current|this|that|these|those|it|them|here|there|same|again|another|random|different|selected|other|rest|all|any|some|every)\b|\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b/i;
// "Open the budget and print it" says itself what "it" is; "add a row to it" does not.
const OWN_IT = /(?<=\w \w.*(?: and| then|,) .*)\b(?:it|them)\b/gi;
// "And the one from Mark", "march invoice" and "Mark Jones" leave out what to do, and that was said before. So a
// request only runs by itself when it says what to do: a plain order, or a word that is also a name or a thing
// ("mark", "print", "list") with something after it that shows it is meant as one.
const ALSO = /^(?:(?:and|or|plus|also|but|so|then|now|please|just)[, ]+)+/i;
const ORDER = /^(?:open|close|launch|quit|exit|start|stop|show|hide|go|turn|switch|enable|disable|set|add|create|make|insert|remove|delete|erase|clear|empty|move|rename|save|download|upload|send|reply|sort|freeze|unfreeze|merge|unmerge|wrap|unhide|align|convert|change|increase|decrease|raise|lower|mute|unmute|pause|resume|play|skip|archive|unarchive|attach|refresh|reload|restart|install|uninstall|minimi[sz]e|maximi[sz]e|find|search|look|type|write|paste|cut|select|bold|underline|zoom|connect|disconnect|join|leave|accept|decline|sign (?:in|out)|log (?:in|out)|take|bring|get|put|give|use|apply|format)\b(?= \S)/i;
const MAYBE_ORDER = /^(?:mark|print|list|order|record|draft|update|file|text|star|pin|run|test|build|group|filter|email|mail|message|call|copy|export|import|share|post|book|check|clean|tidy|fill|crop|rotate|resize|split|combine|undo|redo|flag|scan|back|lock|shut|schedule|duplicate|total|sum) (?:(?:the|an?|my|our|your|his|her|their|all|every|each|both|as|to|on|off|up|out|down|in|into)\b)/i;
// "One more time", "keep going" and the like are about the job before, whatever that was, so there is no route for them.
const N_MORE = '(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|fifty|a hundred|a dozen|a few|a bit|a little|a couple(?: of)?|some|several|many)(?: \\w+)? more';
const BACK = new RegExp(
  `^(?:(?:and|so|but|now|then|please|only|just)[, ]+)*(?:keep(?: on)? \\w+ing|keep (?:at|on|it)|carry(?:ing)? on|go(?:ing)? on(?= (?:with|from|until|till|then|doing)\\b|[,.]|$)|continue|proceed|resume|repeat|redo|another|(?:do|run|try|make) (?:exactly )?(?:that|it|this|these|those|them|another|one)|${N_MORE}|yes|yeah|yep|yup|sure|no|nope|not|i (?:meant?|said))\\b` +
    `|\\b(?:again|once more|same|likewise|the rest|(?:one|another|a|the) (?:more|second|third|last) time|(?:as|like|way|than) (?:you did )?(?:before|earlier|last time|yesterday|usual)|where you (?:left off|were|stopped)|pick (?:it |that |this )?up)\\b` +
    `|\\b(?:${N_MORE}(?: times?)?|more times?|too|as well|instead|this time)$`,
  'i',
);
// Words that name nothing. "The other one too", "yes, go ahead" and "do the next two" are made of these alone.
const POINTING = new Set(
  `a about additional after again ahead all alright also an and another any are as at back be before begin both but can continue correct could couple did do does doing done each earlier every everything exactly extra few fine finish first
  fifth five for four fourth from go going good great had has have here how i if in instead is it it's job just keep last left let's like lot make many maybe me more my need next no nine nope not now of off ok okay on once one ones or other others over
  part perfect please previous proceed redo remaining repeat rest resume right round rounds run same second seven several six so some start step still sure ten than that that's the them then there these they thing things third this those three time times to
  too try twice two undo until up usual want was way we well were what when where which will with would yeah yep yes yet you your yup eight`.split(/\s+/),
);
// "Start a new sheet" makes one each time, and "Mark all as read" is what the button is called.
const MAKES = /(?<=\b(?:start|open|create|make|begin|add|insert|write)(?: (?:up|me))? an? )(?:blank |empty )?new\b/gi;
const lasting = (text, lines) => {
  const s = clean(text).replace(OWN_IT, '').replace(MAKES, '');
  return lines.some((l) => /^(?:press|menu)\b.*\ball\b/i.test(l)) ? s.replace(/\ball\b/gi, '') : s;
};
const QUESTION = /\?\s*$|^(?:who|what|when|where|why|how|which|is|are|was|does|do|did|can i|should|has|have|summari[sz]e|read|tell me|check|compare|explain|find out|write|draft|translate)\b/i;
// "Write to Dana that ...": what comes after is the message itself, and that is nobody's business later on.
const MESSAGE = /\s*(?:[:“"]|\b(?:saying|telling (?:him|her|them|\w+)|that (?:i|i'm|i'll|i've|my|we|we're|we'll|our|he|she|they|the|it|it's|there)\b|about (?:my|our|his|her|how)\b)).*$/is;
const withoutMessage = (text) => text.replace(/[‘’]/g, "'").replace(MESSAGE, '');
const FILLER = new Set('a an the my please to in on of for with and then i you me at up is'.split(' '));
const SMALL = new Set('a an the my me our us please just and then'.split(' ')); // make no difference to what is asked
// What may be kept although the user did not say it: names that are the same on every PC, and only as a whole.
// Loose words would not do, since "Support" and "group" are on buttons too, but "Support group" is somebody's evening.
const names = (s) => new Set(s.trim().split(/\s*\|\s*/));
const COMMANDS = names(`accept|accept all|accept all cookies|accept cookies|add|add to bag|add to basket|add to cart|advanced|agree|align center|align left|align right|all apps|allow|allow all|apply|archive|attach|attach file|attach files|autosum|back|bcc|blank document|blank presentation|blank workbook|bold|borders|browse|bullets
  |cancel|cc|center|change|check for updates|checkout|clear|clear all|clear filter|close|close all|close tab|compose|conditional formatting|continue|copy|copy link|create|create copy|crop|customize|cut|dark mode|data|decline|decline all|decrease indent|delete|delete forever|design|details|directions|discard|dismiss|display|don't allow|don't save|done|download|download pdf|draw|draft|drafts|duplicate
  |edit|enable|enable editing|exit|expand|export|export as pdf|favorites|favourites|file|filter|filters|find|find and replace|finish|fit to width|font|font size|format|format cells|format painter|formulas|forward|freeze first column|freeze panes|freeze top row|from beginning|full screen|general|get started|go|go to|got it|help|highlight|history|home
  |i agree|import|inbox|increase indent|info|insert|insert chart|italic|join|join now|labels|layout|library|like|line spacing|link|log in|log out|mark all as read|mark as read|mark as unread|maximize|menu|merge|merge and center|merge cells|minimize|more|more actions|more options|move|move to|move to trash|mute
  |new|new chat|new document|new email|new event|new file|new folder|new mail|new meeting|new message|new note|new page|new presentation|new sheet|new slide|new spreadsheet|new tab|new window|next|next page|no|no thanks|not now|notifications|numbering|ok|okay|open|open file|options|page layout|paste|paste special|pause|pin|pivottable|play|playlists|preferences|preview|previous|previous page|print|privacy|profile|properties|protect sheet|publish
  |recent|redo|refresh|reject|reject all|reload|remind me later|remove|remove duplicates|rename|replace|replace all|reply|reply all|reply to all|report|reset|restart|restore|results|resume|review|run|save|save all|save and close|save as|save as pdf|save changes|schedule|schedule send|search|see all|select|select all|send|send now|send to|sent|sent items|settings|share|show all|show details|show more|shuffle|sign in|sign out|skip|skip ad|skip ads|slide show|slideshow
  |snooze|sort|sort and filter|sort a to z|sort ascending|sort descending|sort z to a|spam|split screen|star|starred|start|stop|submit|subscribe|subscriptions|subtotal|sum|switch|table|text|themes|today|tools|transitions|translate|trash|turn off|turn on|underline|undo|unmute|unsubscribe|update|upload|upload file|upload files|view|view all|watch later|wrap text|yes|zoom|zoom in|zoom out`);
const PROGRAMS = names(`acrobat|adobe acrobat|adobe reader|amazon|android studio|arc|asana|audacity|bbc|bing|blender|bluetooth|brave|calculator|calendar|camera|canva|chatgpt|chrome|claude|clock|command prompt|copilot|cursor|davinci resolve|discord|dropbox|ebay|edge|epic games|epic games launcher|excel|facebook|figma|file explorer|firefox|gemini|gimp|github|github desktop|gitlab|gmail|google|google calendar|google chrome|google docs|google drive|google forms|google keep|google maps|google meet|google news|google photos|google search|google sheets|google slides|google translate
  |illustrator|inkscape|instagram|itunes|linkedin|mail|maps|messenger|microsoft edge|microsoft excel|microsoft onenote|microsoft outlook|microsoft powerpoint|microsoft store|microsoft teams|microsoft to do|microsoft word|mozilla firefox|netflix|notepad|notepad++|notes|notion|obs|obs studio|obsidian|onedrive|onenote|opera|outlook|paint|paint 3d|pdf|perplexity|phone link|photos|photoshop|pinterest|powerpoint|powershell|premiere pro|reddit|settings|signal|skype|slack|snipping tool|spotify|stack overflow|steam|sticky notes|task manager|teams|telegram|terminal|thunderbird|tiktok|to do|trello|twitch|twitter
  |visual studio|visual studio code|vivaldi|vlc|vlc media player|vs code|weather|whatsapp|wikipedia|windows media player|windows terminal|word|wordpad|youtube|youtube music|zoom`);
const HOSTS = new Set(
  `google.com mail.google.com docs.google.com drive.google.com sheets.google.com slides.google.com forms.google.com calendar.google.com maps.google.com meet.google.com keep.google.com translate.google.com photos.google.com news.google.com scholar.google.com gemini.google.com contacts.google.com chat.google.com classroom.google.com play.google.com docs.new sheets.new slides.new forms.new
  youtube.com music.youtube.com studio.youtube.com netflix.com primevideo.com disneyplus.com reddit.com x.com twitter.com facebook.com messenger.com instagram.com threads.net tiktok.com linkedin.com pinterest.com twitch.tv discord.com slack.com app.slack.com web.whatsapp.com whatsapp.com web.telegram.org github.com gitlab.com stackoverflow.com news.ycombinator.com npmjs.com pypi.org developer.mozilla.org
  chatgpt.com claude.ai perplexity.ai wikipedia.org notion.so trello.com figma.com canva.com dropbox.com asana.com app.asana.com zoom.us outlook.com outlook.live.com outlook.office.com outlook.office365.com office.com onedrive.live.com teams.microsoft.com microsoft.com apple.com icloud.com spotify.com open.spotify.com soundcloud.com
  amazon.com amazon.co.uk amazon.ca amazon.de amazon.fr amazon.com.au ebay.com ebay.co.uk ebay.ca ebay.de etsy.com walmart.com target.com bestbuy.com ikea.com aliexpress.com bbc.com bbc.co.uk cnn.com nytimes.com theguardian.com espn.com weather.com accuweather.com imdb.com booking.com airbnb.com expedia.com tripadvisor.com uber.com bing.com duckduckgo.com yahoo.com mail.yahoo.com store.steampowered.com roblox.com medium.com quora.com deepl.com duolingo.com khanacademy.org archive.org`.split(/\s+/),
);
const PATHS = names(`actions|calendar|code|create|day|dir|direct|directions|document|drafts|drive|en|en us|explore|feed|forms|home|inbox|index php|issues|library|mail|maps|messages|month|my drive|new|notifications|orders|playlists|presentation|pulls|query|releases|results|search|search query|sent|settings|spreadsheets|starred|subscriptions|today|trending|type|udm|week|wiki`);

const wordsOf = (s) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, ' ').split(/\s+/).filter(Boolean);
// Other ways to say "open".
const OPENS = /^(?:launch|open up|pull up|bring up|go (?:on |over )?to|navigate to|take me to|get me to)(?= \S)/i;
const plainly = (text) => clean(text).replace(OPENS, 'open');
/** What makes two requests the same one, however politely they are put. */
const keyOf = (text) => wordsOf(plainly(text)).filter((w) => !SMALL.has(w)).join(' ');
const gist = (key) => new Set(key.split(' ').filter((w) => !FILLER.has(w)));

/** Whether a request is about the job before it, so that by itself it says nothing: "one more time", "keep going", "the next one too". */
function pointsBack(text) {
  const t = clean(text);
  // `clean` takes a "yes," away, which is just what tells that something was said before.
  return BACK.test(t) || BACK.test(text.trim()) || wordsOf(t).every((w) => POINTING.has(w) || /^\d+$/.test(w));
}

/** Whether a request says by itself what to do. */
function saysWhat(text) {
  const t = plainly(clean(text).replace(ALSO, ''));
  return ORDER.test(t) || MAYBE_ORDER.test(t);
}

/** How alike two requests are, from 0 to 1. */
function likeness(a, b) {
  const x = gist(a), y = gist(b);
  if (!x.size || !y.size) return 0;
  return (2 * [...x].filter((w) => y.has(w)).length) / (x.size + y.size);
}

/** The words of the request, and neighbours in one, as "best buy" is bestbuy.com. */
function saidIn(text) {
  const all = wordsOf(text);
  // "The March statement" is under "Statements".
  return new Set(all.flatMap((w, i) => [w, ...(w.length > 3 && /\p{L}$/u.test(w) ? [w.endsWith('s') ? w.slice(0, -1) : `${w}s`] : []), all.slice(i, i + 2).join(''), all.slice(i, i + 3).join('')]));
}

const LITTLE = new Set([...FILLER, 'your', 'our']);

/** Whether names off the screen may be kept: the user said them, or they are on a list. */
function harmless(text, said, lists = [COMMANDS, PROGRAMS]) {
  return text.length <= 80 && !/@/.test(text) && !SECRET.test(text) && text.split(/\||\s[-–—·]\s/).every((name) => {
    const all = wordsOf(name);
    return all.length > 0 && (all.every((w) => said.has(w) || LITTLE.has(w)) || lists.some((l) => l.has(all.join(' '))) || (lists.includes(COMMANDS) && usual(name)));
  });
}

/** Whether an address may be kept: a public site or one that the user named, and nothing in the rest of it that he did not say. */
function harmlessAddress(address, said) {
  const m = /^(?:https?:\/\/)?(?:(?:www|m)\.)?([^/?#]+)(.*)$/i.exec(address);
  if (!m || /@/.test(address)) return false;
  const host = m[1].toLowerCase().replace(/^[a-z]{2}\.(?=wikipedia\.org$)/, '');
  const [, site, end] = /^(.+?)\.((?:com?\.)?[a-z]{2}|com|org|net|gov|edu|info|app|dev|new)$/.exec(host) || [];
  if (!HOSTS.has(host) && !(site && end && site.split('.').every((w) => said.has(w)))) return false;
  try {
    // Letters and digits by themselves, as in "?q=" and "/u/0/", say nothing.
    return !SECRET.test(m[2]) && m[2].split(/[/?#&=]+/).every((p) => !p || /^\w$/.test(p) || harmless(decodeURIComponent(p.replace(/\+/g, ' ')), said, [PATHS]));
  } catch {
    return false;
  }
}

/** The part of a title that proves the way was gone: it was not there at the start, and it may be kept. No counts, no browser name. */
function endWords(title, { from = '', said = new Set() } = {}) {
  return pageTitle(title || '')
    .replace(/^[*●•]\s*/, '')
    .split(/\s*\|\s*|\s*\(\d+\)\s*|\s[-–—·]\s/)
    .map((s) => s.replace(/^\s*[-–—]\s*|\s*[-–—]\s*$/g, '').trim())
    .filter((s) => s.length > 2 && !from.toLowerCase().includes(s.toLowerCase()) && harmless(s, said))
    .reduce((a, b) => (b.length > a.length ? b : a), '');
}

/** Which program this is, for a route that starts right where one is; '' when that cannot be told, as on a page nobody knows. */
const placeOf = (w) => {
  const app = appOf(w);
  return app === 'web' ? '' : app || (w?.exe || '').toLowerCase();
};

// Letters and digits one by one spell something.
const SPELLED = /(?:^|\s)(?:shift\+)?\w(?:\s+(?:shift\+)?\w){2,}(?=\s|$)/i;

/**
 * One line as it may be kept (see `harmless`). What Bob types is something else
 * next time, so "type …" stands for it. A check can be left out. But where the
 * way itself leads past a name or address that may not be kept, it is lost.
 * @returns { line, sure }, with an empty line for a check to leave out, or null when the route is not to be kept
 */
function keepable({ op, line, sure }, said, asked) {
  const rest = line.slice(op.length).trim();
  const own = (s) => s.replace(/\\[nt]/g, ' ').replace(/\{(?:item|\d|n(?:\*\d+)?(?:[+-]\d+)?)\}/g, ' ').trim(); // {item} stands for something that was looked at already
  const known = (s) => !own(s) || (/[\p{L}\p{N}]/u.test(own(s)) && wordsOf(own(s)).every((w) => said.has(w)));
  const fine = (s, lists) => !own(s) || harmless(own(s), said, lists);
  const as = (ok) => (ok ? { line, sure } : null);
  const without = { line: rest ? `${op} …` : op, sure: false }, nothing = { line: '', sure: false };
  switch (op) {
    case 'type':
      return !asked && rest.length <= 80 && known(rest) ? { line, sure } : without;
    case 'key':
      return SPELLED.test(rest) ? without : { line, sure };
    case 'press':
      return as(fine(rest));
    case 'menu':
      return as(rest.replace(/^on\s+/i, '').replace(/\s*[=:]\s*(?:on|off)$/i, '').split(/\s*>\s*/).every((n) => fine(n)));
    case 'tab':
    case 'focus':
      return as(fine(rest.replace(/^close\s+/i, ''), [PROGRAMS]));
    case 'file':
      return as(fine(rest, []));
    case 'open': {
      if (isPlace(rest)) return as(!/\d/.test(rest)); // a page of the settings
      const [, address, browser] = /^["']?(\S+?)["']?(?: (?:in|with|using) (.+))?$/i.exec(rest) || [];
      if (address && /[./]/.test(address)) return harmlessAddress(address, said) && fine(browser || '', [PROGRAMS]) ? { line, sure: sure && line.length < 260 } : null;
      return as(fine(rest, [PROGRAMS]));
    }
    case 'cell': {
      const [, sheet = '', range] = /^(?:(.+)!)?(.+)$/.exec(rest) || [];
      return !/^sheet ?\d*$/i.test(sheet) && !fine(sheet, []) ? null : /^\$?[a-z]{0,3}\$?\d*(?::\$?[a-z]{0,3}\$?\d*)?$/i.test(range) ? { line, sure: sure && known(rest) } : null;
    }
    case 'each': {
      const [, items, then, more] = /^(.+?):\s+([a-z]+)\b(.*)$/s.exec(rest) || [null, rest];
      if (!known(items)) return null;
      if (!then) return { line, sure };
      const k = keepable({ op: then, line: then + more, sure }, said, asked);
      return k && { line: k.line && `each ${items}: ${k.line}`, sure: k.sure };
    }
    case 'repeat':
      return as(fine(rest.replace(/^\D*\d+(?: times?)?(?: (?:until|while))?/i, '')));
    case 'expect':
    case 'until':
      return as(fine(rest)) || nothing;
    case 'if':
    case 'unless': {
      const m = /^(.+?):\s+(\w+)(.*)$/s.exec(rest);
      const then = m && keepable({ op: m[2], line: m[2] + m[3], sure }, said, asked);
      return then?.sure && fine(m[1]) ? { line, sure } : nothing;
    }
    case 'end':
      return { line, sure };
    default:
      // What was only aimed at goes by what Bob called it. Of anything else no more than the command is kept.
      return AIMED.has(op) ? as(fine(rest)) : without;
  }
}

/** What is spelled over several lines, "key d", "key a", "key n", counts as spelled on one. */
function unspell(entries) {
  return entries.map((e, i) => {
    if (e.op !== 'key') return e;
    let from = i, to = i;
    while (entries[from - 1]?.op === 'key') from--;
    while (entries[to + 1]?.op === 'key') to++;
    return SPELLED.test(entries.slice(from, to + 1).map((x) => x.line.replace(/^\S+\s*/, '')).join(' ')) ? { op: 'type', line: 'type …', sure: false } : e;
  });
}

/** The lines for what was opened at once, or null when something else was done too. */
const openings = (steps) => (steps.length && steps.every((s) => s.kind === 'open' && !s.leftOpen && (/^https?:/.test(s.target || '') || s.app?.name)) ? steps.map((s) => `open ${/^https?:/.test(s.target || '') ? s.target.replace(/^https?:\/\/(?:www\.)?|\/+$/g, '') : s.app.name}`) : null);

class Routines {
  constructor(file = null) {
    this.list = [];
    if (file) this.load(file);
  }

  load(file) {
    this.file = file;
    try {
      const saved = read(file) || {};
      this.list = (saved.version === 1 && Array.isArray(saved.list) ? saved.list : []).filter((r) => r && typeof r.key === 'string' && Array.isArray(r.lines) && r.lines.every((l) => typeof l === 'string') && Date.now() - r.at < OLD_MS).slice(-MOST);
      for (const r of this.list) r.key = r.key.replace(OPENS, 'open'); // kept by an earlier version
    } catch {}
  }

  save() {
    if (!this.file) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      write(this.file, JSON.stringify({ version: 1, list: this.list }))
        .catch((e) => console.error('Could not save what was learned:', e.message));
    }, 300);
    this.timer.unref?.();
  }

  /**
   * Keeps the route of a job that ended well.
   * @param job { text: the request, trail, title: of the window in front at the end, from: the title at the start, place: see placeOf,
   *              later(): the title a little later, or '' when somebody else has touched something since }
   */
  learn(job) {
    // What he opened by himself before the model was asked is the first part of the way.
    if (job.begun?.length) job = { ...job, trail: Object.assign(new Trail(), job.trail, { entries: [...job.begun.map((line) => ({ op: 'open', line, sure: true })), ...job.trail.entries] }) };
    const before = this.list, it = this.note(job), { heard } = this, title = job.title || '';
    clearTimeout(this.arriving);
    // "Done" is said at once, but a page takes a moment to come up, and only its title proves the way.
    if (job.later && !it?.end) {
      this.arriving = setTimeout(() => {
        const now = heard === this.heard ? job.later() : '';
        if (!now || now === title) return;
        this.list = before;
        this.note({ ...job, title: now });
      }, ARRIVES_MS);
      this.arriving.unref?.();
    }
    return it;
  }

  note({ text: whole, trail, title = '', from = '', place = '' }) {
    const text = withoutMessage(whole);
    const key = keyOf(text);
    const said = saidIn(text);
    const deedsDone = trail.entries.filter((e) => !CHECKS.has(e.op));
    const going = mild(deedsDone, text);
    if (trail.mixed || trail.acts < (going ? 1 : 2) || trail.entries.length > LONGEST || text.length > 240) return null;
    if (gist(key).size < 2 || SECRET.test(whole) || TOKEN.test(whole) || pointsBack(text)) return null;
    // The way into something is never kept: the request itself may hold the password, however it was typed.
    if (WAY_IN.test(whole) || trail.entries.some((e) => ['press', 'menu'].includes(e.op) && WAY_IN.test(e.line))) return null;
    if (trail.entries.some((e) => TYPING.has(e.op) && isCode(e.line, whole))) return null;
    const kept = unspell(trail.entries).map((e) => keepable(e, said, trail.asked));
    if (kept.includes(null)) return null;
    const lines = kept.map((k) => k.line).filter(Boolean);
    if (lines.filter((l) => !/…$/.test(l)).length < (going ? 1 : 2)) return null; // nothing left that would help
    // It has to show whether it worked: by a title that comes up, or by ending on a button that had to be there.
    const end = endWords(title, { from, said });
    const shows = !!end || ['press', 'menu'].includes(deedsDone.at(-1).op);
    // Where nothing of the request comes up on the way, it may have been about something said before, in whatever language.
    const met = wordsOf([...lines.map((l) => l.replace(/^\S+/, '')), end, place].join(' '));
    const itself = saysWhat(text) && [...gist(key)].some((w) => !POINTING.has(w) && met.includes(w));
    const sure = text.length === whole.length && kept.every((k) => k.sure) && !trail.asked && shows && itself && !CHANGING.test(lasting(text, lines)) && !QUESTION.test(clean(text));
    if (lines.length < 2 && !sure) return null; // one line that he can't go by is no help to the model either
    const old = this.list.find((r) => r.key === key);
    // One more look on the way does not make it another route, and is worth keeping.
    const deeds = (a) => a.filter((l) => !CHECK.test(l)).join('\n');
    const same = old && old.sure && sure && old.end === end && old.place === place && deeds(old.lines) === deeds(lines);
    // Where the way was another the last time, it has to prove itself like any other.
    const routine = { key, ask: text.trim().slice(0, 160), lines: same && old.lines.length > lines.length ? old.lines : lines, end: sure ? end : '', place, sure, wins: same ? old.wins + 1 : 1, ...(going && sure && (end || going === 'sets') && (!old || same) ? { going: true } : {}), at: Date.now() };
    this.list = [...this.list.filter((r) => r !== old), routine].slice(-MOST);
    this.recent = { key, at: Date.now() };
    this.save();
    return routine;
  }

  /**
   * A route that can be gone without the model: the same request, proven, with nothing risky in it.
   * @param place where one is now, see placeOf  @param title of the window in front  @param last the request before this one, if it went well
   * @param begun what he has opened for this request already, so that only the rest of the way is left
   */
  ready(text, { place = '', title = '', last = '', begun = [] } = {}) {
    if (begun.length) {
      const it = this.ready(text, { title }), bare = (l) => l.toLowerCase().replace(/^open (?:https?:\/\/)?(?:www\.)?|\/+$/g, '');
      return it && begun.every((l, i) => bare(l) === bare(it.lines[i] || '')) && it.lines.length > begun.length ? { ...it, lines: it.lines.slice(begun.length) } : null;
    }
    const r = this.list.find((x) => x.key === keyOf(text));
    if (!r) return this.other(text, { place, title, last });
    if (!r?.sure || r.wins < (r.going ? 1 : PROOFS) || pointsBack(text) || !saysWhat(text)) return null; // two requests can share a key and still not say the same
    if (!GOES.test(r.lines[0]) && (!r.place || r.place !== place)) return null; // it began somewhere else, or nobody knows where
    if (r.end && title.toLowerCase().includes(r.end.toLowerCase())) return null; // it looks done already, so its end would prove nothing
    r.at = Date.now(); // used, so it stays among those kept
    this.recent = { key: r.key, at: r.at };
    return { text, lines: [...r.lines, ...(r.end ? [`expect ${r.end}`] : [])], done: 'All done, same as last time.', how: 'the way that worked before', failed: () => this.doubt(r.key), worked: () => this.save() };
  }

  /** A proven route for something else of the same kind: another month, name or file. See routes/vary.js. */
  other(text, { place, title, last }) {
    const v = vary(this.list, text, last), r = v?.route;
    if (!v || v.proofs < PROOFS || pointsBack(v.text) || !saysWhat(v.text) || SECRET.test(v.text) || CHANGING.test(lasting(v.text, v.lines)) || QUESTION.test(clean(v.text))) return null;
    if (!GOES.test(v.lines[0]) && (!r.place || r.place !== place)) return null;
    if (v.end && title.toLowerCase().includes(v.end.toLowerCase())) return null;
    r.at = Date.now();
    this.recent = { key: r.key, at: r.at };
    // It worked for the others, so only this is taken back: going it for something else without the model.
    return { text, whole: v.text, lines: [...v.lines, ...(v.end ? [`expect ${v.end}`] : [])], done: 'Done, the same way as last time.', how: `the way that worked for “${r.ask}”`, failed: () => ((r.alone = true), this.save()), worked: () => this.save() };
  }

  /** It did not work this time, so it has to prove itself again. */
  doubt(key) {
    const r = this.list.find((x) => x.key === key);
    if (!r) return;
    r.wins = 0;
    this.save();
  }

  /** The next thing they say. "No, the other one" means that what he did just before was not it. */
  hear(text) {
    this.heard = (this.heard || 0) + 1;
    const { recent } = this;
    this.recent = null;
    if (!recent || Date.now() - recent.at > OBJECT_MS || !OBJECTS.test(text.trim())) return;
    this.list = this.list.filter((r) => r.key !== recent.key);
    this.save();
  }

  /** The nearest known route, as a line for the model, or ''. */
  hint(text, last = '') {
    const v = !this.list.some((r) => r.key === keyOf(withoutMessage(text))) && vary(this.list, text, last);
    if (v) return `This route worked before for “${v.route.ask}”. ${v.text === text ? 'For this it is' : `They mean “${v.text}” now, for which it is`}: ${v.lines.join(' → ')}. If it fits, write it in one call with expect where the screen changes`;
    const key = keyOf(withoutMessage(text));
    let best = null, score = 0.6;
    for (const r of this.list) {
      const s = r.key === key ? 2 : likeness(r.key, key);
      if (s >= score) [best, score] = [r, s];
    }
    if (!best) return '';
    return `This route worked before for “${best.ask}”: ${best.lines.join(' → ')}. If it fits, write it in one call, adapted, with expect where the screen changes`;
  }

  forget() {
    const n = this.list.length;
    this.list = [];
    clearTimeout(this.timer);
    if (this.file) fs.rmSync(this.file, { force: true });
    return n;
  }
}

// A demonstrated transformation stays in memory, separate from saved voice
// routines. Each successful step hands back its inverse. A failed inverse
// stays on the stack, so Undo can be retried without replaying any step.
async function runPattern(steps, apply, check = () => {}) {
  const back = [], odd = steps.filter((x) => !x.after).map((x) => x.i);
  let stopped, reason;
  for (const step of steps) {
    if (!step.after) { stopped = step.i; reason = 'No matching result'; break; }
    try {
      check();
      back.push(await apply(step));
    } catch (e) {
      stopped = step.i;
      reason = e.code === 'EEXIST' ? 'That name is already taken' : 'The row, folder or file changed or is unavailable';
      if (!odd.includes(step.i)) odd.unshift(step.i);
      break;
    }
  }
  return {
    get count() { return back.length; }, stopped, odd, reason,
    async undo() {
      while (back.length) {
        await back.at(-1)();
        back.pop();
      }
    },
  };
}
module.exports = { Trail, Routines, openings, keepable, saidIn, keyOf, likeness, endWords, placeOf, pointsBack, saysWhat, harmless, SPELLED, CHECKS, runPattern };
