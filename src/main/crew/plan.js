'use strict';
// Splits a wish with several things in it into jobs that can go on side by side, and says which has to wait for which.
// One short request to the model; when it fails or makes no sense, the wish stays one job.
const { ORDER } = require('../jobs');
const { clauses, unquoted } = require('./clauses');

const KINDS = new Set(['web', 'pc', 'think', 'hands']);
// What can be made inside other programs here, from ../parts/craft: { tools() => [{ key, makes }], wanted(text) => key or '' }
let maker = null;
const makes = (kind) => !!maker?.tools().some((t) => `craft:${t.key}` === kind);
const MOST = 12;
const HERE = /\b(?:files?|folders?|downloads|desktop|documents?|pictures folder|word|excel|power ?point|outlook|spreadsheet|sheet|workbook|slides?|notepad|window|program|app|pdfs?|rename|zip|unzip|inbox|(?:my|the|these|those) (?:photos|screenshots|invoices|receipts))\b/i;
const ONLINE = /\b(?:website|online|price|cheapest|in stock|flights?|hotels?|trains?|restaurants?|shop|buy|book|reviews?|[\w-]+\.(?:com|org|net|io|co|ca|uk|de|fr))\b/i;
const KNOWN = /^(?:write|draft|translate|summari[sz]e|explain|research|come up with|think of|brainstorm|compose|find out|look (?:up|into)|what|who|when|why|how)\b/i;

const BRIEF = `You split a request to Bob, an assistant on the user's PC, into jobs that run side by side while the user keeps working. One line for each job, nothing else:
NUMBER KIND [after NUMBERS] | TITLE | REQUEST [| START]

KIND is one of
web    on websites: search, compare, collect, look at pages, fill in forms
think  written or known without looking at the PC or at certain sites: letters, texts, summaries of what other jobs bring, translations, general research
pc     on this PC: files and folders, documents, Word, Excel, PowerPoint, Outlook, windows and programs
hands  only with the real mouse: drawing, games, dragging, a program that must be in front

- after 1,2: only when it needs what those bring; its request then says what to do with it. Otherwise jobs do not wait.
- Keep together what one can do in one go. Do not add anything that was not asked for. ${MOST} jobs at most.
- TITLE: two to five words. REQUEST: complete by itself, with every detail that belongs to it, as the others do not see it.
- START, for web only: its first step, search WORDS, or go ADDRESS of a site that you know, with the search in the address where you know how.
- When a job writes a file or document, say so in its request, with its name where one was given.

Example: find three hotels in Rome under 150, put them in an excel sheet, and tidy my downloads
1 web | Hotels in Rome | Find three hotels in Rome under 150 a night, with price, rating and link | search hotels in Rome under 150 per night
2 pc after 1 | Hotel sheet | Make a new Excel sheet of the three hotels that were found, with name, price, rating and link
3 pc | Tidy downloads | Tidy the Downloads folder: sort the files into folders by kind`;

function brief() {
  const tools = maker?.tools() || [];
  if (!tools.length) return BRIEF;
  return BRIEF.replace('hands  only', `craft:TOOL  something made in a program, by a specialist, without its window. TOOL is one of ${tools.map((t) => `${t.key} (${t.makes})`).join(', ')}\nhands  only`)
    .replace('\n- Keep together', `\n- What only goes with another thing (a beat for the video, a poster for the talk) does not wait for it. What is made of it or holds it does (slides from the essay, the film with the beat under it).\n- A picture of what a craft job makes goes into a document with one pc job after both. Opening it in a program of the user's, such as FL Studio, is hands, after it.\n- Keep together`);
}

/** A kind as the model writes it, in ours: "write" and "search" say what is meant, and a tool that is not here leaves the words to decide. '' when neither does. */
const ALIKE = { write: 'think', writing: 'think', research: 'think', text: 'think', search: 'web', browser: 'web', internet: 'web', file: 'pc', files: 'pc', office: 'pc', word: 'pc', excel: 'pc', mouse: 'hands', screen: 'hands' };
const kindIn = (said, text) => (KINDS.has(said) || makes(said) ? said : makes(`craft:${said}`) ? `craft:${said}` : ALIKE[said] || kindOf(text));
const titleFrom = (text) => text.split(/\s+/).slice(0, 5).join(' ').slice(0, 60);
const SEEN = new Set(['blender', 'picture', 'photo', 'shape', 'slides', 'document', 'cards', 'circuit'].map((k) => `craft:${k}`)), SUNG = /\b(?:lyrics?|words|sung|sings?|text|poem|read out|as long as|length of)\b/i;
/**
 * A slip in one line is mended or costs that line its order, never the job itself: a part that vanishes from a plan is a part
 * of the wish that nobody does, and nobody would say so.
 * @param begun numbers of those that are under way already  @param same (request) => the number of the one under way that it only repeats, or 0
 * @returns [{ n, kind, title, text, after: [numbers] }], in an order in which every job comes after those that it waits for; [] when the reply is no plan
 */
function parse(reply, begun = [], same = null) {
  const out = [], renamed = new Map();
  for (const line of String(reply).split('\n')) {
    const m = /^\s*(?:[-*]\s*)?(\d{1,2})[.):]?\s+([\w:-]+)(?:\s+after\s+([\d,\s&and]+?))?\s*\|\s*(.+)$/i.exec(line);
    if (!m) continue;
    const cells = m[4].split(/\s*\|\s*/).map((c) => c.trim()).filter(Boolean), start = cells.length > 1 && /^(?:search|go)\s+\S/i.test(cells.at(-1)) && !(cells.length === 2 && /^search\b/i.test(cells[1]) && cells[0].split(' ').length < 4) ? cells.pop() : '';
    const text = (cells.length > 1 ? cells.slice(1).join(' | ') : cells[0] || '').slice(0, 2000), title = (cells.length > 1 ? cells[0] : titleFrom(text)).slice(0, 80), n = Number(m[1]);
    const word = m[2].toLowerCase();
    const again = same?.(`${title} ${text}`) || 0;
    if (again) { renamed.set(n, again); continue; }
    if (text.length < 3 || (begun.includes(n) && !same) || (!KINDS.has(word) && !makes(word) && !ALIKE[word] && !/\S\s+\S/.test(text))) continue;
    const kind = kindIn(word, text), taken = begun.includes(n) || out.some((j) => j.n === n);
    if (taken && begun.includes(n)) renamed.set(n, Math.max(...out.map((j) => j.n), ...begun) + 1);
    out.push({ n: taken ? Math.max(...out.map((j) => j.n), ...begun) + 1 : n, kind, title, text, ...(start && kind === 'web' ? { opening: start.slice(0, 400) } : {}), after: [...new Set((m[3]?.match(/\d+/g) || []).map(Number))] });
  }
  if (renamed.size) {
    const mine = new Set(out.map((j) => j.n));
    for (const j of out) j.after = [...new Set(j.after.map((n) => (mine.has(n) ? n : renamed.get(n) ?? n)))].filter((n) => n !== j.n);
  }
  // "And write me a waltz to go with it": nothing of a picture or a model goes into the sound, so the music begins at once. Words that are sung do.
  for (const j of out) if (j.kind === 'craft:music' && !SUNG.test(j.text)) j.after = j.after.filter((n) => !SEEN.has(out.find((x) => x.n === n)?.kind));
  const known = new Set(begun), sorted = [];
  if (out.length > MOST) return []; // no truncated job or missing prerequisite
  let left = out;
  const all = new Set([...begun, ...left.map((j) => j.n)]);
  for (const j of left) {
    // It waits for something that the plan does not have: then for whatever stands right before it, which is what the words mean most often.
    const gone = j.after.some((n) => !all.has(n) || n === j.n), before = left[left.indexOf(j) - 1]?.n ?? begun.at(-1);
    if (gone && !before) return []; // the first of all cannot wait for what is not there
    j.after = [...new Set([...j.after.filter((n) => all.has(n) && n !== j.n), ...(gone && before ? [before] : [])])];
  }
  while (left.length) {
    const next = left.filter((j) => j.after.every((n) => known.has(n)));
    if (!next.length) return []; // they wait for each other
    for (const j of next) known.add(j.n), sorted.push(j);
    left = left.filter((j) => !known.has(j.n));
  }
  return sorted;
}

const APART = /(\s*[;\n]\s*|\s*,\s*(?:(?:and|also)\s+)*|\s+and (?:also )?)/i;
/** Words that lean on another part of the wish, or that go on with what was begun there. */
const LEANS = /\b(?:it|its|them|they|their|that|those|these|this|ones?|which|both|results?|same|there|then|after\w*|before|too|he|she|him|her|his|whichever|each|above|others?|again|based|accordingly|everything|all)\b/i;
const GOES_ON = /^(?:please )?(?:add|save|put|send|print|close|type|insert|attach|e?mail|share|press|click|fill|upload|copy|paste|format|open|start|make sure|finish|submit|summari[sz]e|compare|tell|show|give|turn)\b|\b(?:summary|report|comparison|overview|list|table)\b/i;
/**
 * A wish whose parts have plainly nothing to do with each other needs no splitting by the model.
 * @returns as parse(), or [] when it takes a closer look
 */
function simple(text) {
  const parts = [];
  const pieces = clauses(String(text).trim().replace(/[.!\s]+$/, ''), APART);
  for (let i = 0; i < pieces.length; i += 2) {
    const p = pieces[i], part = p.replace(/^\s*(?:\d+[.)]|[-*•])\s*/, '').trim();
    if (!part) continue;
    if (ORDER.test(part)) parts.push(part);
    else if (parts.length) parts[parts.length - 1] += pieces[i - 1] + part; // "milk, bread and pears"
    else return [];
  }
  if (parts.length < 2 || parts.length > 4 || /\bthen\b/i.test(text)) return [];
  if (parts.some((p, i) => p.split(/\s+/).length < 3 || !evident(p) || (i && (LEANS.test(p) || GOES_ON.test(p))))) return [];
  const nouns = (p) => p.toLowerCase().match(/[\p{L}]{4,}/gu) || [];
  // "The hotel" in a later part is the one of an earlier part.
  for (const [i, p] of parts.entries()) {
    const known = new Set(parts.slice(0, i).flatMap(nouns).map((n) => n.replace(/s$/, '')));
    for (const [, a, b = ''] of p.toLowerCase().matchAll(/\bthe ([\p{L}]+)(?: ([\p{L}]+))?/gu)) if (known.has(a.replace(/s$/, '')) || known.has(b.replace(/s$/, ''))) return [];
  }
  return parts.map((p, i) => ({ n: i + 1, kind: kindOf(p), title: '', text: p.charAt(0).toUpperCase() + p.slice(1), after: [] }));
}
/** Whether the words really say what it takes; kindOf() has an answer for everything. */
const evident = (p) => !!maker?.wanted(p) || HERE.test(p) || ONLINE.test(p) || KNOWN.test(p);

/**
 * The first step of a job on the web that begins with looking for something: the search itself. Then the first page is there
 * before the model is asked at all, which saves a whole turn.
 */
function openingOf(text) {
  const t = String(text).split('\n')[0].trim().replace(/[.!?\s]+$/, ''), m = /^(?:please )?(?:find(?: out)?|look (?:up|for|into)|search (?:the web |online )?for|compare|check|research|get)(?: me| us)? (.{6,140})$/i.exec(t);
  if (!m || /https?:|\bwww\.|\b[\w-]+\.(?:com|org|net|io|co|ca|uk|de|fr)\b|\b(?:my|our|account|basket|cart|sign|log)\b/i.test(t)) return '';
  const words = m[1].replace(/^(?:the |an? )/i, '').replace(/,? and (?:tell|show|give|compare|write|put|pick|choose|say)\b.*$/i, '').trim();
  return words.split(' ').length > 1 ? `search ${words}` : '';
}

/** What one single wish takes, by its words alone. */
function kindOf(text) {
  text = unquoted(text);
  const tool = maker?.wanted(text);
  if (tool && makes(`craft:${tool}`)) return `craft:${tool}`;
  if (/^(?:write|draft|compose)\b/i.test(text) && !HERE.test(text)) return 'think'; // "a poem about trains" is no trip
  if (/(?:^(?:(?:please|then|also|now) )*|\b(?:to|and|then|you|me) )(?:draw|paint|sketch|drag)\b|\bplay (?:a |the )?(?:game|level)\b/i.test(text)) return 'hands';
  const here = HERE.test(text);
  if (here) return 'pc';
  if (ONLINE.test(text)) return 'web';
  if (KNOWN.test(text)) return 'think';
  return 'pc';
}

module.exports = { BRIEF, brief, set maker(m) { maker = m; }, get maker() { return maker; }, parse, simple, kindOf, openingOf, MOST, HERE, ONLINE, KNOWN };
