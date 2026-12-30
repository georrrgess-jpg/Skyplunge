'use strict';
// Bind one short paragraph to the physical keyboard target. Nothing here
// changes focus, consults the clipboard, or keeps a history of fields.
const { win32 } = require('node:path');
const { BROWSER } = require('../know/where');
const { USUAL, program, placesOf, wanted, writes } = require('./places');
const { isSecret } = require('../memory/secrets');
const { isProtected, version } = require('../private-view');
const { allowed: safeWindow, CREDENTIAL } = require('../translation/target');

const EDIT = 50004, DOCUMENT = 50030, MAX = 2000;
const hidden = (w) => w.private || w.isPrivate || w.hidden || w.incognito || w.protected || w.payment || w.credential || w.blocked;
const LOCKED = /\b(?:protected view|read[ -]?only|view only|private|confidential|incognito|inprivate|guest (?:mode|window|profile)|sign[ -]?in|log[ -]?in|authenticate|account settings|purchase|pay now|wallet)\b/i;
const SECRET = /\b(?:pass ?(?:words?|codes?|phrases?|keys?)|passwd|pwd|pin|otp|mfa|2fa|two factor|one time (?:code|password)|(?:security|verification|recovery|login|access|backup) code|captcha|credentials?|secret|(?:api|private|recovery) key|(?:access|auth|session|refresh) token|bearer|seed phrase)\b/i;
const PAYMENT = /\b(?:billing|payments?|check ?out|bank(?:ing)?|(?:credit|debit|payment) card|card (?:number|no|details|holder|expiry|security)|cardholder|cc (?:num(?:ber)?|exp|csc|name)|cv[cv]2?|expiry|expiration date|(?:account|routing) number|iban|ssn|social security)\b/i;
const JOINED = /(?:password|passcode|passphrase|onetimecode|verificationcode|cardnumber|creditcard|debitcard|cardnum|cv[cv]\d?|apikey|accesstoken|privatekey|routingnumber|accountnumber)/i;
const words = (s) => s.normalize('NFKC').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_\W]+/g, ' ');
function sensitive(s) {
  const label = words(s);
  return isSecret(s) || CREDENTIAL.test(s) || SECRET.test(label) || PAYMENT.test(label) ||
    JOINED.test(label.replaceAll(' ', '')) || /\d(?:[ -]?\d){11}|[•●*]{3}/.test(s);
}
/**
 * Whether a box is for something secret by what it is called, where Windows does not say so. Milder than `sensitive`: a channel
 * called "Billing" and a document about a bank are written in like any other. @param type a document has the name of what is in it
 */
function secretBox({ name = '', type } = {}) {
  const label = words(String(name));
  if (type === DOCUMENT || !label.trim() || /^\s*(?:message|reply|comment)\b/i.test(label)) return false;
  return CREDENTIAL.test(name) || SECRET.test(label) || JOINED.test(label.replaceAll(' ', '')) || /\b(?:card (?:number|no|details|security)|cv[cv]2?|iban|ssn|social security|(?:account|routing) number)\b/i.test(label);
}
// For what never leaves the PC: "the payment is due on Friday" is a sentence like any other, a key or a card number is not.
const secretive = (s) => isSecret(s) || /\d(?:[ -]?\d){11}|[•●]{3}/.test(s);
function unsafe(label) {
  return typeof label !== 'string' || label.length > 2000 || /[\p{Cc}\p{Cf}\p{Cs}]/u.test(label) ||
    LOCKED.test(words(label)) || sensitive(label);
}

// UIA providers count characters differently. Bound the returned UTF-16
// suffix too, without leaving the second half of a surrogate pair at its start.
function paragraph(text, letters = MAX) {
  const last = text.split(/[\r\n\v\f\x85\u2028\u2029\ufffc]/).at(-1);
  return letters ? last.slice(-Math.min(letters, MAX)).replace(/^[\uDC00-\uDFFF]/, '') : '';
}

const SEARCH = /\b(?:search|find|query|omnibox|address (?:and search )?bar|location bar)\b/i;
const MAIL = /^(?:outlook|olk|thunderbird|hxoutlook|emclient|mail|gmail)$/;
const CHAT = /^(?:slack|discord(?:ptb|canary)?|teams|ms-?teams|signal|telegram|whatsapp|skype|messenger|chatgpt|zoom)$/;
const CODE = /^(?:code(?: - insiders)?|cursor|devenv|sublime_text|notepad\+\+|idea64|webstorm64|pycharm64|zed|eclipse)$/;
function fieldOf(app, r) {
  const label = words(r.name + ' ' + (r.automationId || ''));
  if (SEARCH.test(label)) return 'search';
  if (/\b(?:comment|remark)\b/i.test(label) || CODE.test(app)) return 'comment';
  if (MAIL.test(app) || /\b(?:subject|e ?mail|mail body|message body)\b/i.test(label)) return 'mail';
  if (CHAT.test(app) || /\b(?:message|chat|conversation)\b/i.test(label)) return 'chat';
  if (r.type === DOCUMENT || /^(?:word|notepad|wordpad|onenote|soffice)$/.test(app) || /\b(?:document|text editor)\b/i.test(label)) return 'document';
  return 'plain';
}

// Only a real mail editor in the verified document qualifies. In particular,
// a browser search bar, a recipient, and an embedded page are not editors.
function accepts(exe, r, suggest) {
  if (![EDIT, DOCUMENT].includes(r.type) || unsafe(r.name) || unsafe(r.window) || !r.window.trim() ||
      unsafe(r.automationId || '') || hidden(r)) return false;
  if (BROWSER.test(exe) && (r.hidden !== false || (suggest && !r.place))) return false;
  if (!suggest) return true;
  const app = placeIn(exe, r), name = r.name.trim();
  if (app === 'gmail') return r.type === EDIT && /^(?:(?:message|e-?mail) body|body|compose(?: message)?|reply(?: to all)?|subject)$/i.test(name);
  if (app === 'word' || app === 'notepad') {
    if (fieldOf(app, r) !== 'document' || /\b(?:replace|file name|go to|font|zoom|save as|rename)\b/i.test(name)) return false;
    return r.type === DOCUMENT || (app === 'notepad' && /^(?:text(?: editor| area)?|editor|edit|document)?$/i.test(name));
  }
  // Outlook writes in Word's own editor, a document, or in a box on a page. Both say that they hold a message.
  if (app === 'outlook') return (r.type === DOCUMENT && !BROWSER.test(exe) && fieldOf(app, r) !== 'search') || writes(name);
  return !!app && fieldOf(exe, r) !== 'search' && ((r.type === DOCUMENT && !BROWSER.test(exe)) || writes(name));
}
/** Which place a box is in. In a browser its page has said so, everywhere else the program is enough. */
const placeIn = (exe, r) => BROWSER.test(exe) ? r.place || '' : placesOf(exe)[0] || '';

function verified(exe, r, suggest) {
  return !!r && !r.error && r.password === false && r.readonly === false && !r.selected && !r.selection &&
    !r.off && !r.away && r.focused !== false && r.known !== false && typeof r.id === 'string' && !!r.id.trim() &&
    typeof r.text === 'string' && accepts(exe, r, suggest);
}

function front(ctx, { suggest, allowed, blocked }) {
  // Shared jobs can give input.foreground() a virtual window. Fail closed
  // when the real foreground or its owner cannot be established.
  const { input, eyes } = ctx, raw = input.raw;
  if (!ctx.isWin || eyes?.locked || eyes?.asleep || input.share?.work?.()) return null;
  const w = raw.frontWindow();
  if (!w?.id || !w.exe || !w.title?.trim() || String(raw.foreground()) !== String(w.id)) return null;
  const exe = program(w.exe), where = suggest ? wanted(exe, allowed, blocked) : [];
  if (suggest && !where.length) return null;
  if (!exe || hidden(w) || unsafe(w.title) || !safeWindow({ ...w, exe }) ||
      raw.ownWindow?.(w.id) || raw.outOfReach?.(w.id) || input.blocked?.(w.id) || raw.popupsOver(w.id).length ||
      ctx.parts?.sidekick?.isGame?.(w) || input.protectedGame?.(w.id)) return null;
  const pid = raw.pidOf(w.id);
  if (!Number.isSafeInteger(pid) || pid <= 0) return null;
  if (raw.programOf) {
    const current = raw.programOf(w.id);
    if (current.pid !== pid || win32.basename(current.path).toLowerCase() !== exe + '.exe') return null;
  }
  return { hwnd: w.id, pid, exe, title: w.title, where };
}

async function context(ctx, { suggest = false, position = false, whole = false, letters = MAX, allowed = USUAL, blocked = [] } = {}) {
  try {
    if (!Number.isSafeInteger(letters) || letters < 0) return null;
    const since = version(), options = { suggest, allowed, blocked }, target = front(ctx, options);
    if (!target) return null;
    const { hwnd, pid, exe } = target;
    const r = await ctx.uia.writing(hwnd, { letters: Math.min(letters, MAX), suggest,
      ...(position && suggest ? { position: true } : {}), ...(whole ? { whole: true } : {}), ...(suggest && BROWSER.test(exe) ? { where: target.where } : {}) });
    if (!verified(exe, r, suggest) || isProtected(hwnd, since) || since !== version()) return null;
    const now = front(ctx, options);
    if (!now || String(now.hwnd) !== String(hwnd) || now.pid !== pid || now.exe !== exe || now.title !== target.title) return null;
    const place = placeIn(exe, r);
    if (suggest && !target.where.includes(place)) return null;
    const app = ['word', 'gmail', 'outlook'].includes(place) ? place : exe;
    const text = paragraph(r.text, letters), { caret, name, type, id, window } = r;
    const no = whole ? secretive : sensitive;
    if (suggest && (!caret || no(text))) return null;
    if (caret && (![caret.x, caret.y, caret.w, caret.h].every(Number.isFinite) || caret.h <= 0 || caret.w < 0)) return null;
    // Only a local equality test needs the short suffix. Never include it in
    // a prompt, a learned phrase, an overlay message or a saved record.
    const at = {};
    if (suggest && position) {
      if (typeof r.after !== 'string' || r.after.length > (whole ? MAX : 32) || no(text + r.after)) return null;
      at.after = r.after;
      at.line = Number.isSafeInteger(r.line) && r.line >= 0 ? r.line : null;
      at.title = target.title;
      if (whole) {
        // Offsets count in this text as it came; a line break is one letter more or less in it.
        if (typeof r.around !== 'string' || no(r.around)) return null;
        Object.assign(at, { box: r.box, where: target.where, around: r.around, place });
      }
    }
    return { hwnd, pid, exe, app, field: fieldOf(app, r), id, text, caret: caret || null, name, type, window, readonly: false, password: false, ...at };
  } catch {
    return null;
  }
}

module.exports = { context, accepts, verified, unsafe, paragraph, sensitive, secretive, secretBox, MAX };
