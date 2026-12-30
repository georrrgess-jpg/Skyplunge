'use strict';
// The names worth listening for. The transcriber takes 80 at most, so the
// likeliest come first: what was used just now, what is open, what is
// installed. They help it to write "Figma" where it would hear "sigma".
const { shortNames } = require('./apps');
const { norm } = require('./names');
const { ownMark } = require('./private-window');

const MOST = 80;
// Written right without help, so they only take up room.
const PLAIN = new Set('about access all and app apps budget calculator calendar camera chat clock command console control center copy daily default desktop disk dashboard document documents download downloads draft edit editor email explore explorer feed file files folder for friends general group help home homepage image images inbox index info library link links list login mail main manager maps media meeting menu message messages music new news note notes notepad office online open page paint panel phone photo photos picture pictures plan plans player profile project recent report results schedule search security settings setup sheet shop sign start store system tab task tasks team the this tips to tool tools total update video videos view watch weather week weekly welcome window windows word work world write you your'.split(' '));
const plain = (name) => norm(name).split(' ').every((w) => PLAIN.has(w) || w.length < 2 || /^\d+$/.test(w));
const PRIVATE = /\S+@\S+|https?:\S+|\b\d[\d\s.,:/-]{3,}\b/g; // addresses and long numbers help nobody
const clean = (s) => s.replace(PRIVATE, ' ').replace(/\.(?:docx?|xlsx?|pptx?|pdf|txt|png|jpe?g|csv)\b/gi, '').replace(/[<>\r\n\t"“”|()[\]{}]+/g, ' ').replace(/^\W*\d*\W+(?=\p{L})/u, '').replace(/\s+/g, ' ').trim();
// Pages that are to leave no trace. Chrome gives its incognito windows an ordinary title, except for a new tab.
const isPrivate = (title = '') => /\binprivate\b|\bincognito\b|\bprivate (?:browsing|window|tab)\b|\(private\)/i.test(title) || ownMark(title);
const JUNK = /\b(uninstall\w*|readme|documentation|release notes|license|help|driver|redistributable|sdk|debug\w*|sample|website|manual|faq)\b/i;
// Installed on many PCs and asked for by name, but not a word that people know how to spell.
const KNOWN = /^(?:chrome|edge|firefox|brave|slack|discord|spotify|zoom|teams|excel|powerpoint|outlook|onenote|onedrive|figma|notion|obs|obs studio|vlc|steam|photoshop|illustrator|premiere pro|lightroom|after effects|acrobat|audacity|gimp|blender|visual studio code|visual studio|github|postman|docker|whatsapp|telegram|signal|dropbox|evernote|canva|chatgpt|grammarly|trello|asana|unity|unity hub|davinci resolve|capcut|clipchamp|copilot|roblox|minecraft|epic games|notepad\+\+|cursor|pycharm|xbox)$/;

/** "main.js", "Q3 planning" and "Skyscanner" from "Q3 planning - Google Docs". */
function namesIn(title) {
  const parts = title.split(/\s[-–—|·:]\s/).map(clean).filter(Boolean);
  return parts.flatMap((part) => {
    if (part.length <= 28 && part.split(' ').length <= 4) return plain(part) ? [] : [part];
    // A long headline: only the names in it.
    return (part.match(/\p{Lu}[\p{L}\p{N}'’&+-]{3,}(?: \p{Lu}[\p{L}\p{N}'’&+-]+)?/gu) || []).slice(part === title ? 0 : 1).filter((w) => !plain(w)).slice(0, 2);
  });
}

/**
 * @param near names in what he has just asked them  @param theirs names of people and places in their life, see parts/names.js  @param windows, tabs titles, front to back  @param recent names used in this session, newest first
 * @returns at most 80 names, likeliest first
 */
function vocabulary({ near = [], theirs = [], apps = [], windows = [], tabs = [], recent = [], terms = [], trade = [] } = {}) {
  const out = new Map();
  const add = (names, most = MOST) => {
    let n = 0;
    for (const name of names) {
      const c = clean(name || ''), id = norm(c);
      if (c.length < 2 || c.length > 32 || !id || out.has(id) || out.size >= MOST) continue;
      out.set(id, c);
      if (++n >= most) return;
    }
  };
  const said = apps.filter((a) => !JUNK.test(a.name)).map((a) => {
    const short = shortNames(a.name).at(-1); // "Photoshop", not "Adobe Photoshop 2026"
    const at = a.name.toLowerCase().indexOf(short);
    return at < 0 ? a.name : a.name.slice(at, at + short.length);
  });
  windows = windows.filter((w) => !isPrivate(w));
  add(['Bob']);
  add(near, 8);
  add(terms, 12); // words that they have taught him, see parts/terms.js
  add(recent, 10);
  add(theirs, 24);
  add(windows.map((w) => w.split(/\s[-–—|]\s/).at(-1)).filter((n) => !plain(n)), 12);
  add(windows.flatMap((w) => namesIn(w.replace(/\s[-–—|]\s[^-–—|]*$/, ''))), 12);
  add(trade, 12); // what is talked about in the program in front, see dialect/trades.js
  add(tabs.flatMap(namesIn), 20);
  add(said.filter((n) => KNOWN.test(n.toLowerCase())));
  add(said.filter((n) => !plain(n)));
  add(said);
  return [...out.values()];
}

module.exports = { vocabulary, namesIn, isPrivate, MOST };
