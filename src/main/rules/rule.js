'use strict';
// One "when this, do that": how the model writes it down, how it is kept, and how it is said to the user.
//
//   { id, name, on, first, trigger, steps, made }     `first`: nothing fitted at the test run, so the first real one is shown before it is done
//   trigger  { type: 'file', dir, kind, named, about } | { type: 'app', app, what: 'opens' | 'closes' } | { type: 'mail', from, about }
//   steps    { act: 'rename', to } { act: 'move' | 'copy', to } { act: 'row', file, cells: [{ head, value }] }
//            { act: 'open', what } { act: 'tell', text } { act: 'do', text }
const path = require('path');
const { KNOWN, fieldsIn } = require('./fields');

const KINDS = {
  pdf: ['PDF', /\.pdf$/i], picture: ['picture', /\.(?:png|jpe?g|gif|webp|heic|bmp|tiff?)$/i], document: ['document', /\.(?:pdf|docx?|odt|rtf|txt|md)$/i],
  sheet: ['spreadsheet', /\.(?:xlsx?|xlsm|csv|tsv|ods)$/i], slides: ['presentation', /\.(?:pptx?|odp)$/i], video: ['video', /\.(?:mp4|mov|mkv|avi|webm)$/i],
  sound: ['sound file', /\.(?:mp3|wav|m4a|flac|ogg)$/i], zip: ['zip file', /\.(?:zip|rar|7z)$/i], any: ['file', /./],
};
const OTHER = { image: 'picture', photo: 'picture', screenshot: 'picture', doc: 'document', word: 'document', paper: 'document', spreadsheet: 'sheet', excel: 'sheet', csv: 'sheet', presentation: 'slides', music: 'sound', audio: 'sound', archive: 'zip', file: 'any' };
const NAME = 60, LINE = 300, MOST_STEPS = 8, MOST_CELLS = 12;
const HOW = 'rule NAME ; when file in FOLDER kind KIND named WORDS about WORDS ; rename {date} {vendor} ; move FOLDER ; row SHEET: Date={date} | Vendor={vendor}';

const line = (s, most = LINE) => String(s ?? '').replace(/[\u0000-\u001f\s]+/g, ' ').trim().slice(0, most);
const bare = (s) => line(s).replace(/^["'“]|["'”]$/g, '').trim();
const wrong = (what) => new Error(`${what}. A rule is one line: ${HOW}`);

function triggerOf(text) {
  const said = line(text).replace(/^when\s+/i, '');
  const app = /^(?:app|program)\s+(opens|closes)\s+(.+)$/i.exec(said);
  if (app) return { type: 'app', what: app[1].toLowerCase(), app: bare(app[2]) };
  const [, first = '', more = ''] = /^(file|mail)\b\s*(.*)$/i.exec(said) || [];
  if (!first) throw wrong(`"${said.slice(0, 40)}" is no beginning: it is when file in …, when app opens …, when app closes … or when mail …`);
  const parts = {};
  for (const m of more.matchAll(/(?:^|\s)(in|kind|named|about|from)\s+(.+?)(?=\s+(?:kind|named|about|from)\s|$)/gi)) parts[m[1].toLowerCase()] ??= bare(m[2]);
  if (/mail/i.test(first)) return { type: 'mail', from: parts.from || '', about: parts.about || '' };
  if (!parts.in) throw wrong('it needs the folder that the file lands in');
  const kind = (parts.kind || 'any').toLowerCase().replace(/s$/, '').replace(/^slide$/, 'slides');
  const known = OTHER[kind] || kind;
  if (!Object.hasOwn(KINDS, known)) throw wrong(`the kinds are ${Object.keys(KINDS).join(', ')}, not "${kind}"`);
  return { type: 'file', dir: parts.in, kind: known, named: parts.named || '', about: parts.about || '' };
}

function stepOf(text) {
  const [, act = '', more = ''] = /^\s*(\S+)\s*([^]*)$/.exec(text) || [], what = bare(more);
  switch (act.toLowerCase()) {
    case 'rename':
      if (!what) break;
      if (/[\\/]/.test(what)) throw wrong('rename takes a name without a folder; use move for that');
      return { act: 'rename', to: what };
    case 'move':
    case 'copy':
      if (!what) break;
      return { act: act.toLowerCase(), to: what };
    case 'row': {
      const m = /^((?:[a-z]:)?[^:\n]+?\.(?:xlsx|xlsm|csv)):\s*(.+)$/i.exec(line(more, 900));
      if (!m) throw wrong('row needs an .xlsx or .csv file, a colon, and what goes in, such as Documents\\Invoices.xlsx: Date={date} | Amount={amount}');
      const cells = m[2].split('|').map((c) => {
        const [, head, value] = /^\s*([^={}]{1,40}?)\s*=\s*(.*)$/.exec(c) || [];
        const only = /^\s*\{([^{}]+)\}\s*$/.exec(c)?.[1];
        return { head: line(head ?? only ?? '', 40).replace(/^\p{Ll}/u, (x) => x.toUpperCase()), value: line(value ?? c, 200) };
      }).filter((c) => c.value).slice(0, MOST_CELLS);
      if (!cells.length) break;
      return { act: 'row', file: bare(m[1]), cells };
    }
    case 'open': return { act: 'open', what };
    case 'tell': return { act: 'tell', text: what || 'It is done.' };
    case 'do':
      if (what.length < 4) break;
      return { act: 'do', text: what };
    default: throw wrong(`a rule can rename, move, copy, row, open, tell and do, not "${act}"`);
  }
  throw wrong(`${act} needs to say what`);
}

/** Throws in words when the parts do not go together. */
function sound({ name, trigger, steps }) {
  if (!name) throw wrong('it needs a short name');
  if (!steps.length) throw wrong('it needs something to do');
  if (steps.length > MOST_STEPS) throw wrong(`${MOST_STEPS} steps are the most`);
  const files = steps.filter((s) => ['rename', 'move', 'copy'].includes(s.act));
  if (trigger.type !== 'file' && files.length) throw wrong('rename, move and copy are for rules that begin with a file');
  if (trigger.type === 'app' && !trigger.app) throw wrong('it needs the name of the program');
  if (trigger.type === 'mail' && !trigger.from && !trigger.about) throw wrong('it needs to say from whom or about what the mail is');
  for (const act of ['rename', 'move']) if (steps.filter((s) => s.act === act).length > 1) throw wrong(`${act} can only stand there once`);
  if (trigger.type !== 'file' && steps.some((s) => s.act === 'open' && !s.what)) throw wrong('open needs to say what');
  if (trigger.type === 'app') {
    const asked = steps.flatMap((s) => templates(s).flatMap(fieldsIn)).find((f) => !['today', 'year', 'month', 'day', 'name'].includes(f));
    if (asked) throw wrong(`{${asked}} is not known when a program opens or closes`);
  }
  return { name, trigger, steps };
}

/** What stands in a step that has fields in it. */
const templates = (s) => (s.act === 'row' ? s.cells.map((c) => c.value) : [s.to ?? s.text ?? '']);
/** All fields that a rule needs. */
const needs = (rule) => [...new Set(rule.steps.flatMap((s) => templates(s).flatMap(fieldsIn)))];

function parse(rest) {
  const [name, when, ...steps] = String(rest).split(/\s*;\s*/).filter((s) => s.trim());
  if (!when) throw wrong('it needs a name, when it begins, and what to do');
  return sound({ name: bare(name).slice(0, NAME).replace(/\s+rule$/i, ''), trigger: triggerOf(when), steps: steps.map(stepOf) });
}

// --- in plain words ------------------------------------------------------------------------
const a = (word) => `${/^[aeiou]/i.test(word) ? 'an' : 'a'} ${word}`;
const lower = (s) => s.replace(/^\p{Lu}(?=\p{Ll})/u, (x) => x.toLowerCase());
const said = (template) => template.replace(/\{([^{}]+)\}/g, (_, f) => f.trim());
const place = (p) => p.replace(/[\\/]+$/, '').split(/[\\/]+/).map(said).join(' › ');

function whenText(t) {
  if (t.type === 'app') return `${t.app} ${t.what}`;
  if (t.type === 'mail') return `a mail${t.from ? ` from ${t.from}` : ''}${t.about ? ` about ${t.about}` : ''} comes in`;
  const about = t.about && /^[\p{L}-]+$/u.test(t.about) ? lower(t.about) : '';
  const what = about ? (t.kind === 'any' || t.kind === 'document' ? a(about) : a(`${about} (${KINDS[t.kind][0]})`)) : `${a(KINDS[t.kind][0])}${t.about ? ` about ${t.about}` : ''}`;
  return `${what}${t.named ? ` with “${t.named}” in its name` : ''} lands in ${place(t.dir)}`;
}
function stepText(s) {
  switch (s.act) {
    case 'rename': return `rename it to “${said(s.to)}”`;
    case 'move': return `move it to ${place(s.to)}`;
    case 'copy': return `put a copy in ${place(s.to)}`;
    case 'row': return `add a row to ${path.basename(s.file.replace(/\\/g, '/'))}`;
    case 'open': return s.what ? `open ${s.what}` : 'open it';
    case 'tell': return 'tell you';
    default: return `do this: ${s.text}`;
  }
}
const and = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0] || '');
const sentence = (rule) => `When ${whenText(rule.trigger)}, ${and(rule.steps.map(stepText))}.`;

module.exports = { parse, triggerOf, stepOf, sound, sentence, whenText, stepText, needs, templates, KINDS, OTHER, KNOWN, HOW, line, and };
