'use strict';
// Where words may be suggested. Each place has a switch of its own; "other" stands for every program and page
// that has none. What a place is called never says that a box in it may be read: context.js decides that.
const { win32 } = require('node:path');
const { BROWSER } = require('../know/where');

const PROGRAMS = ['word', 'outlook', 'gmail', 'notepad', 'other'];
// What is on when the switch is turned on for the first time. Everywhere else is theirs to add.
const USUAL = ['word', 'outlook', 'gmail', 'notepad'];
const EXE = { winword: 'word', notepad: 'notepad', outlook: 'outlook', olk: 'outlook', hxoutlook: 'outlook' };
const ONLINE = /^outlook\.(?:live|office|office365|cloud\.microsoft)(?:\.com)?$|^outlook\.cloud\.microsoft$/;
// Tab and Escape have work of their own there, or nobody writes sentences in them.
const TOOLS = /^(?:code(?: - insiders)?|cursor|devenv|sublime_text|notepad\+\+|idea64|webstorm64|pycharm64|zed|eclipse|excel|windowsterminal|wt|cmd|conhost|powershell|pwsh|mintty|putty|kitty|mstsc|vmconnect|regedit|explorer)$/;

const program = (name) => win32.basename(name).trim().toLowerCase().replace(/\.exe$/, '');
/** The places that a program can be. A browser is several: which of them, its page says. */
function placesOf(exe) {
  if (BROWSER.test(exe)) return ['gmail', 'outlook', 'other'];
  return EXE[exe] ? [EXE[exe]] : !exe || TOOLS.test(exe) ? [] : ['other'];
}
/** Which of the allowed ones a window can be, after what they never want. */
function wanted(exe, allowed, blocked) {
  if (!Array.isArray(allowed) || !Array.isArray(blocked)) return [];
  const no = new Set(blocked.map((s) => program(String(s))));
  return no.has(exe) ? [] : placesOf(exe).filter((p) => allowed.includes(p) && !no.has(p));
}
/** @param site and path of a page whose address has been checked, see website() in paperwork/web-checks.js */
function placeOf(site, path) {
  if (site === 'mail.google.com') return /^\/mail(?:\/|$)/.test(path) ? 'gmail' : '';
  if (ONLINE.test(site)) return /^\/(?:mail|owa)(?:\/|$)/.test(path) ? 'outlook' : '';
  // There the words are painted, and the box with the cursor is empty. Nothing could be suggested that fits.
  return site === 'docs.google.com' ? '' : 'other';
}

// What a box is for has to be known. One without a name, or for a name, a number or an address, is left alone.
const WRITES = /\b(?:message|mail|e-?mail|body|comments?|reply|replies|post|notes?|text(?: ?box| ?area| editor)?|editor|edit|description|document|chat|write|compose|answer|review|caption|subject|thoughts|mind|page|content|story|summary|about)\b/i;
const FORM = /^(?:to|cc|bcc|from)\b|\b(?:recipients?|address|phone|mobile|name|date|time|number|amount|price|total|quantity|url|link|website|search|find|query|replace|file name|go to|font|zoom|save as|rename|user|company|city|street|zip|postal|postcode|country|coupon|code|filter|sort|birth|age|gender|salary|tax)\b/i;
const writes = (name) => name.length <= 120 && WRITES.test(name) && !FORM.test(name);

module.exports = { PROGRAMS, USUAL, program, placesOf, wanted, placeOf, writes };
