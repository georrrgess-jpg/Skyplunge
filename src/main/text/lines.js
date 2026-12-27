'use strict';
// Literal operations on a selected list. The command names the source, never a file,
// an app or a column. Clipboard access is a separate, explicit choice.
const SOURCE = / ((?:(?:the|my) )?selection|(?:the |my |this |these )?(?:selected|highlighted) (?:list|lines|text|items|entries)|this (?:list|text)|these lines|the (?:lines|list|text) i (?:selected|highlighted)|(?:the |my |this )?(?:copied|pasted) list|(?:the list|what) i (?:just )?copied|(?:the (?:list|lines|text|items|entries) (?:on|from|in) )?(?:the|my) clipboard)$/;
const DIRECTION = / (?:in |from )?(a ?(?:to|-) ?z|z ?(?:to|-) ?a|(?:ascending|descending)(?: order)?|(?:reverse )?alphabetical(?:ly| order)?)$/;
const REMOVE = /^(?:(?:remove|delete|drop|strip|take out|get rid of) (?:all )?(?:the )?(?:duplicate|repeated) (?:lines|entries|items)|(?:remove|delete|drop) (?:all )?duplicates|de-?dupe|de-?duplicate)$/;
const TRAILING = /^(?:trim|remove|strip|delete) (?:the )?trailing (?:spaces?|white ?space)(?: (?:from|on|in) (?:each|every) line)?$/;
const TRIM = /^(?:trim (?:each|every) line|(?:trim|remove|strip) (?:leading and trailing )?white ?space from (?:each|every) line|(?:trim|remove|strip) leading and trailing (?:spaces?|white ?space))$/;
const CASE = /^(?:make|put|change|convert|turn|set) (.+?) (?:to |into |in )?(upper ?case|lower ?case|title case|all caps)$/;

function request(text) {
  const found = SOURCE.exec(text);
  if (!found) return null;
  const source = found[1], clipboard = /\b(?:copied|clipboard)\b/.test(source), list = /\b(?:list|items|entries)\b/.test(source);
  const verb = text.slice(0, found.index).replace(/ (?:from|in|of|on|out of|are (?:there )?(?:in|on))$/, '');
  return { source, clipboard, list, verb };
}

// Ordinary word counts already have a local route. These are the extra selection,
// clipboard and whitespace questions where the distinction matters.
function measurement(text) {
  const spaces = /,? (without|excluding|including|not counting) (?:spaces|white ?space)\b/.exec(text);
  const t = spaces ? text.replace(spaces[0], '') : text;
  const selected = /^how many (words|lines|characters) (?:are (?:selected|highlighted)|did i (?:select|highlight))$/.exec(t) ||
    /^count (?:the )?(words|lines|characters) i (?:selected|highlighted)$/.exec(t);
  const target = !selected && request(t);
  const named = target && /^(?:count (?:the )?|how many )(words|lines|characters)$/.exec(target.verb);
  const unit = selected?.[1] || named?.[1];
  if (!unit || (spaces && unit !== 'characters') || (!selected && !spaces && !target.clipboard && !target.list)) return null;
  return { do: 'lines', local: 'measure', unit, omit: !!spaces && spaces[1] !== 'including', clipboard: !!target?.clipboard };
}

/** Already stripped of "please" and its like by language.tidy. */
function lineWish(text) {
  if (!/^(?:remove|delete|drop|strip|take|get|de-?dup\w*|count|how|alphabeti[sz]e|sort|put|clean|tidy|trim|capitali[sz]e|make|change|convert|turn|set|upper ?case|lower ?case|title)\b/i.test(text)) return null;
  const t = text.toLowerCase().replace(CASE, '$2 $1');
  if (/^make this title case$/i.test(text)) return { do: 'lines', local: 'title' };
  if (/^(?:how many|count) (?:the )?(?:word|line|character)s\b/.test(t)) return measurement(t);
  if (TRAILING.test(t)) return { do: 'lines', local: 'trimEnd' };
  if (TRIM.test(t)) return { do: 'lines', local: 'trimLines' };
  if (REMOVE.test(t) && t.endsWith(' lines')) return { do: 'lines', local: 'unique' };
  if (/^how many (?:duplicate|repeated) lines are (?:selected|highlighted)$/.test(t)) return { do: 'lines', local: 'duplicates' };
  if (/^capitali[sz]e (?:the )?first letter of (?:each|every) (?:(?:selected|highlighted) )?line$/.test(t)) return { do: 'lines', local: 'initial' };
  const direction = DIRECTION.exec(t), second = / and (sort|de-?dupe|de-?duplicate|remove duplicates)(?: it| them)?$/.exec(t);
  const start = t.slice(0, direction?.index ?? second?.index ?? t.length);
  const found = request(start);
  if (!found) return null;
  const { source, clipboard, list, verb } = found;
  let local;
  if (second) {
    if (second[1] === 'sort' ? !REMOVE.test(verb) : verb !== 'sort') return null;
    local = 'uniqueSorted';
  } else if (/^(?:sort|alphabeti[sz]e|put)$/.test(verb)) {
    if (verb === 'put' && !direction) return null;
    const reverse = /^(?:z|reverse|descending)/.test(direction?.[1] || '');
    // The regular text skill already handles "sort these lines alphabetically".
    if (!reverse && !list && !clipboard && !/^(?:ascending|a ?-)/.test(direction?.[1] || '') && !(verb === 'sort' && !direction && /\blines\b/.test(source))) return null;
    local = reverse ? 'descending' : 'ascending';
  } else if (direction) return null;
  else if ((list || clipboard) && /^(?:upper ?case|lower ?case|title case)$/.test(verb)) local = verb.replace(/ ?case$/, '');
  else if ((list || clipboard) && verb === 'all caps') local = 'upper';
  else if ((list || clipboard) && /^(?:delete|remove|strip) (?:all )?(?:empty|blank) lines$/.test(verb)) local = 'blank';
  else if (REMOVE.test(verb)) local = 'unique';
  else if (/^(?:sort and (?:de-?dupe|de-?duplicate|remove duplicates)|(?:de-?dupe|de-?duplicate|remove duplicates) and sort)$/.test(verb)) local = 'uniqueSorted';
  else if (/^(?:count|how many) (?:the )?(?:duplicate|repeated) (?:lines|entries|items)$/.test(verb) || (list && /^(?:how many|count) duplicates$/.test(verb))) local = 'duplicates';
  else if (TRAILING.test(verb)) local = 'trimEnd';
  else if (TRIM.test(verb)) local = 'trimLines';
  else if (/^capitali[sz]e (?:the )?first letter of (?:each|every) line$/.test(verb)) local = 'initial';
  else if (list && /^(?:clean|tidy)(?: up)?$/.test(verb)) local = 'clean';
  return local ? { do: 'lines', local, clipboard, list } : null;
}

const numberOf = (n, noun) => n + ' ' + noun + (n === 1 ? '' : 's');
const trimEnd = (line) => line.replace(/(?<![ \t\u00a0])[ \t\u00a0]+$/, '');
const trim = (line) => trimEnd(line.replace(/^[ \t\u00a0]+/, ''));
const PREFIX = /^([ \t]*(\d{1,6})([.)])[ \t]+)(\S.*)$/;

function measure(text, { unit, omit }) {
  if (unit === 'words') return numberOf(require('./demands').countOf(text, 'word'), 'word') + '.';
  if (unit === 'lines') return numberOf(text.split(/\r\n?|\n/).filter((s) => s.trim()).length, 'nonblank line') + '.';
  // A combining mark or family emoji belongs to its character. Iterate without
  // keeping a segment object for every character in a long selection.
  let n = 0;
  for (const { segment } of new Intl.Segmenter().segment(text)) if (!omit || segment.trim()) n++;
  return numberOf(n, 'character') + (omit ? ' excluding whitespace.' : ' including whitespace.');
}

/** Keep each line ending in its original slot, including a missing final newline. */
function transform(text, options) {
  const { local, list } = options;
  if (local === 'measure') return { answer: measure(text, options) };
  const parts = text.split(/(\r\n?|\n)/), rows = [];
  for (let i = 0; i < parts.length - 1 || parts[i]; i += 2) rows.push({ word: parts[i], end: parts[i + 1] || '' });
  const last = rows.at(-1)?.end || '', full = rows.filter((r) => r.word.trim());
  if (!full.length) return { answer: 'Select a few lines of text first.' };
  const sorting = ['ascending', 'descending', 'uniqueSorted'].includes(local);
  const dedupe = ['unique', 'uniqueSorted', 'duplicates'].includes(local);
  if (local !== 'duplicates' && rows.length > 1600) return { answer: 'Select up to 1,600 lines for one preview.' };
  if ((sorting || local === 'clean') && full.some((r) => r.word.trim().includes('\t'))) return { answer: 'That looks like a table. Select one column of plain text.' };
  if (list && (sorting || dedupe || local === 'clean') && full.some((r) => /^\s*(?:[-*•▪◦]|\d+[.)])\s/.test(r.word)) &&
      new Set(full.map((r) => r.word.length - r.word.trimStart().length)).size > 1) {
    return { answer: 'That list has more than one level. Select one group of lines at a time.' };
  }
  const numbered = list && (sorting || dedupe) && full.map((r) => PREFIX.exec(r.word));
  const sequential = numbered && numbered.every((m, i) => m && m[3] === numbered[0][3] && Number(m[2]) === Number(numbered[0][2]) + i);
  if (sequential) full.forEach((r, i) => { r.word = numbered[i][4]; });
  let out = rows, title, summary;
  if (dedupe) {
    const seen = new Set();
    out = rows.filter((r) => {
      if (!r.word.trim()) return true;
      if (seen.has(r.word)) return false;
      seen.add(r.word);
      return true;
    });
    const removed = rows.length - out.length;
    if (local === 'duplicates') return { answer: numberOf(removed, 'duplicate line') + ' in ' + numberOf(full.length, 'nonblank line') + '.' };
    title = 'Duplicates removed';
    summary = removed ? 'Kept the first copy of each line and removed ' + numberOf(removed, 'duplicate') + '.' : 'No exact duplicates found.';
  }
  if (sorting) {
    const order = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }), reverse = local === 'descending';
    const slots = out.filter((r) => r.word.trim()), keys = slots.map(({ word }) => ({ word, key: word.trim() }));
    keys.sort((a, b) => (reverse ? -1 : 1) * order.compare(a.key, b.key));
    slots.forEach((r, i) => { r.word = keys[i].word; });
    title = reverse ? 'Sorted Z to A' : 'Sorted A to Z';
    summary = [summary, title + '.'].filter(Boolean).join(' ');
  }
  if (sequential) {
    let i = 0;
    for (const r of out) if (r.word.trim()) r.word = numbered[i++][1] + r.word;
  }
  if (local === 'blank') {
    out = full;
    title = 'Blank lines removed';
    summary = 'Removed ' + numberOf(rows.length - full.length, 'blank line') + '.';
  } else if (local === 'clean' || local === 'trimLines') {
    if (local === 'clean') out = full;
    for (const r of out) r.word = trim(r.word);
    title = local === 'clean' ? 'Clean list' : 'Trimmed lines';
    summary = local === 'clean' ? 'Removed blank lines and trimmed the edges. Order and repeats are unchanged.' : 'Trimmed both ends of each line.';
  } else if (local === 'trimEnd') {
    for (const r of out) r.word = trimEnd(r.word);
    title = 'Trailing spaces removed';
    summary = 'Removed spaces and tabs at line ends.';
  } else if (local === 'initial') {
    for (const r of out) r.word = r.word.replace(/\p{L}/u, (c) => c.toLocaleUpperCase());
    title = 'Capitalized lines';
    summary = 'Capitalized the first letter on each line.';
  } else if (['upper', 'lower', 'title'].includes(local)) {
    const { letters } = require('./fit');
    for (const r of out) r.word = letters(r.word, local);
    title = { upper: 'Uppercase', lower: 'Lowercase', title: 'Title case' }[local];
    summary = 'Changed each line to ' + title.toLowerCase() + '.';
  }
  out.at(-1).end = last;
  const result = out.map((r) => r.word + r.end).join('');
  if (result === text) return { answer: local === 'unique' ? 'No exact duplicates found.' : 'The text already looks that way.' };
  return { title, summary, text: result, lines: out.length };
}

module.exports = { lineWish, transform };
