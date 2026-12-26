'use strict';
// What to call a button that shows only a picture and has no name: by its help text, by the words that lie in it, or by
// what its author called it, "btnSaveAll" or "settings-button". Without one Bob could not see that it is there at all.
const short = (s) => (s.length > 60 ? `${s.slice(0, 59).trimEnd()}…` : s);
const SAYS_NOTHING = new Set('button btn cmd command icon image img control ctrl item id view root main template content part element container wrapper toolbar tool bar app ui the my new1 toggle split menu item1 xaml win host pane panel grid text label default primary secondary left right top bottom'.split(' '));

const BEFORE = new Set('button btn cmd command icon image img ctrl control item id xaml ui app'.split(' ')); // in front of the word that counts

/** "btnSaveAll" => "Save all", "PART_CloseButton" => "Close", "x17a" and "button1" => "" */
function byAuthor(id) {
  if (!id || id.length > 48 || /[^\p{L}\p{N}_.:-]/u.test(id) || /^\d/.test(id)) return '';
  const words = id.replace(/^PART_/, '').replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').replace(/(\p{Lu}+)(\p{Lu}\p{Ll})/gu, '$1 $2').split(/[\s_.:-]+/).filter(Boolean).map((w) => (/^\p{Lu}+$/u.test(w) && w.length < 4 ? w : w.toLowerCase()));
  while (words.length > 1 && SAYS_NOTHING.has(words.at(-1).toLowerCase())) words.pop();
  while (words.length > 1 && BEFORE.has(words[0].toLowerCase())) words.shift();
  if (words.length > 4 || words.some((w) => /\d/.test(w) || w.length < 2 || !/^\p{Lu}+$|[aeiouyàâäéèêëïîöôùüæœø]/u.test(w)) || (words.length === 1 && SAYS_NOTHING.has(words[0].toLowerCase()))) return '';
  const said = words.join(' ');
  return said.length > 2 ? said[0].toUpperCase() + said.slice(1) : '';
}

const holds = (a, b) => Math.abs(a.x - b.x) <= (a.w - b.w) / 2 + 3 && Math.abs(a.y - b.y) <= (a.h - b.h) / 2 + 3;

/**
 * @param r the thing without a name, with its `help` and `own` id, see signs() in uia-worker.js
 * @param words the pieces of text in the window
 */
function nameOf(r, words = []) {
  const help = (r.help || '').split(/\r?\n/)[0].replace(/\s*\((?:(?:ctrl|alt|shift|win)\s?\+[^)]*|f\d+)\)\s*$/i, '').trim();
  if (help && /\p{L}/u.test(help)) return short(help);
  const inside = r.w * r.h < 60000 ? words.filter((w) => w.name && holds(r, w)) : [];
  if (inside.length && inside.length < 4) return short(inside.map((w) => w.name).join(' '));
  return byAuthor(r.own);
}

module.exports = { nameOf, byAuthor };
