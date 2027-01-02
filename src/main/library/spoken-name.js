'use strict';
// A name for a file as somebody says or writes it: "Invoice March slash April, colon, paid, question mark". The words for signs
// become signs, and those that Windows allows in no name become the nearest that reads the same. Nothing else is changed.

const OFF = [[/\s*[\\/|]\s*/g, '-', '/'], [/\s*:\s*/g, ' - ', ':'], [/\s*\?/g, '', '?'], [/\s*\*/g, '', '*'], [/"/g, '\'', '"'], [/\s*[<>]\s*/g, ' ', '<>']];
// Each word of these is a sign in a name; the others are everyday words as well, and count only when they stand apart.
const ALWAYS = [['(?:forward )?slash', '/'], ['back ?slash', '\\'], ['question mark', '?'], ['exclamation (?:mark|point)', '!'], ['underscore', '_'], ['hyphen', '-'], ['ampersand', '&'], ['open (?:bracket|parenthesis)', '('], ['clos(?:e|ing) (?:bracket|parenthesis)', ')']];
const APART = [['colon', ':'], ['dash', ' - '], ['comma', ','], ['quote', '"'], ['unquote', '"']];

/** @returns { name, off: signs that could not stay, [] when all could } */
function spokenName(said) {
  let s = ` ${String(said).replace(/[“”]/g, '"').trim()} `;
  for (const [word, sign] of ALWAYS) s = s.replace(new RegExp(`\\s*,?\\s+${word}\\b\\s*[,.]?\\s*`, 'gi'), /[?!)]/.test(sign) ? `${sign} ` : sign === '&' ? ' & ' : sign === '(' ? ' (' : sign);
  for (const [word, sign] of APART) s = s.replace(new RegExp(`\\s*,\\s*${word}\\s*(?:,|$)\\s*`, 'gi'), sign.trim() === ',' ? ', ' : `${sign} `);
  s = s.replace(/(?<=\S) colon (?=\S)(?!(?:cancer|polyps?|screening|exam|surgery)\b)/gi, ': ');
  s = s.trim().replace(/^"([^"]*)"$/, '$1');
  const off = [];
  for (const [re, to, sign] of OFF) s = s.replace(re, () => (off.includes(sign) || off.push(sign), to));
  return { name: s.replace(/\s{2,}/g, ' ').replace(/(?: -)+$/g, '').replace(/[\s.]+$/, '').trim(), off };
}

const list = (all) => (all.length > 1 ? `${all.slice(0, -1).join(' ')} and ${all.at(-1)}` : all[0]);
/** One sentence on what was left out, or ''. */
const offSaid = (off) => (off?.length ? ` Windows allows no ${list(off.flatMap((x) => [...x]))} in names.` : '');

module.exports = { spokenName, offSaid };
