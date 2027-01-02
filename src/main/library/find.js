'use strict';
// "Open that contract from last week", "which file mentions the boiler", "what did I work
// on yesterday": the document itself is wanted, found by what is in it and by when it was.
const { hasNewerFile } = require('../downloads');
const path = require('path');
const { blot } = require('../memory/secrets');
const { split, stem } = require('../memory/words');
const { clues, family, KINDS, THINGS, PAPERS } = require('./clues');

const SURE = 0.75; // of what they said a document must have before it is opened without a word
const NOUN = new RegExp(`\\b${THINGS}\\b`, 'iu');
// What is before their eyes, in a mail, on the web or an app is for others.
const NOT = /\b(?:this(?! (?:week|month|year|morning|afternoon|evening)\b)|these|here|on (?:the |my )?screen|on (?:the )?(?:page|web|internet)|online|website|google|gmail|e-?mails?|mails?|inbox|attachments?|youtube|tabs?|windows?|settings?|options?|folders?|downloads folder|start menu|calendar|reminders?|to-?do|tasks?|widgets?|sticky|board|app|application|program|new|blank|empty|another|template)\b/i;
const MORE = /\b(?:and|then|so that|to (?:page|the (?:end|last|first|next)|slide|sheet)|at page|in (?:word|excel|chrome|edge|notepad|powerpoint|preview)|with (?:word|excel|chrome|edge|notepad|adobe)\b)/i;
const THERE = / (?:in|from|on) (?:my |the )?(?:outlook|gmail|teams|slack|discord|whats ?app|messenger|one ?note|notion|sharepoint|drop ?box|google (?:drive|docs|sheets))(?: app)?$|^(?:find|get|show|look for)(?: me)? (?:an?|some|the best) (?:[\p{L}-]+ ){0,2}?(?:recipes?|hotels?|flights?|restaurants?|videos?)\b/iu; // it is in a program or on a page, not among the files

const OPEN = /^(?:open|show(?: me)?|pull up|bring up|bring me|get me|give me|let me see|let's see|i (?:need|want)(?: to see)?|can i see|can i have)(?: up)? ((?:the|that|my|our|those|a|an)\b .+|\S+ .+)$/i;
const FIND = /^(?:find(?: me)?|locate|look for|search for|dig up|hunt down|where(?:'s| is| are)|where did (?:i|we) (?:save|put|leave|store|keep)) ((?:the|that|my|our|a|an)\b .+|\S+ .+)$/i;
const HOLDS = new RegExp(`^(?:in )?(?:which|what) (?:one )?(?:of (?:my|our|the) )?(?:${THINGS})s? (?:is |are |was |were )?(?:it )?(?:that )?(?:mentions?|says?|talks? about|contains?|has|have|about|with|on|speaks? of|covers?|shows?|deals? with) (.+)$`, 'iu');
const HAVE = new RegExp(`^(?:do (?:i|we) have|have (?:i|we) got|is there|are there) (?:an?|any|some) ((?:[\\p{L}-]+ ){0,2}?${THINGS}\\b.*)$`, 'iu');
const DONE = '(?:work(?:ed|ing)? on|change[d]?|edit(?:ed)?|sa(?:ve|ved)|writ(?:e|ten)|wrote|ma(?:ke|de)|create[d]?|update[d]?|download(?:ed)?|scan(?:ned)?)';
const LATELY = new RegExp(`^(?:what|which) ((?:files? |documents? |docs? |papers? |pdfs? |spreadsheets? |presentations? |sheets? )?)(?:did|have|had|was|were) (?:i|we) (?:been )?(${DONE})\\b(.*)$|^(?:show(?: me)?|list|what are|what were|open)? ?(?:my|the) (?:most )?(?:recent|latest|last|newest) (?:few |two |three |five |\\d )?(?:files|documents|docs|pdfs|spreadsheets|presentations|downloads)$`, 'iu');
// "Open the last thing I worked on", "the file I was just working on"
const LAST_ONE = new RegExp(`^(open|show(?: me)?|pull up|bring up|find(?: me)?|what(?:'s| is| was)) the (?:(last|latest|most recent) )?(thing|one|${THINGS}) (?:that )?i (?:was |had |have been |'ve been )?(?:just |last )*(?:work(?:ed|ing) on|open|saved|edit(?:ed|ing)|wr(?:ote|iting)|changed)(?: last| just now| before)?$`, 'iu');
// "Which contract ends in May" names the paper and what is in it.
const THAT_DOES = new RegExp(`^which (?:of my |of the )?((?:${PAPERS}) (?:ends?|expires?|starts?|begins?|runs? (?:out|until)|is due|is (?:from|for|with)|was signed|costs?|names?|needs?) .+)$`, 'iu');
const ALL = new RegExp(`^(?:list|show(?: me)?|find|what are|open a list of)(?: (?:all|every one))?(?: of)? (?:my|the|our) (${PAPERS})$|^how many (${PAPERS}) (?:do (?:i|we) have|have (?:i|we) got|are there)$`, 'iu');
const SAYS = /\b(?:that|which) (?:(?:talks?|speaks?|mentions?|says?|said|contains?|covers?|deals?|has|had|is|was)(?: (?:something )?(?:about|with|on|of))?)(?= )/i;
const WHICH = /^(?:open |show (?:me )?|take |i (?:mean|want) |yes,? )?(?:the |number |no\.? )?(first|second|third|fourth|last|new(?:er|est)|old(?:er|est)|latest|one|two|three|1|2|3|4)(?: one| file| document)?$/i;
const OTHER = /^(?:(?:no|and|now|okay|ok)[\s,.]+)*(?:open |show (?:me )?|take |i (?:mean|want) )?the other(?: one| file| document)?(?: then| too| as well)?$/i;
const TWO = /^(.{2,60}?)[\s,.;:]+(?:no,? |i mean )?(?:the )?(new(?:er|est)|latest|old(?:er|est))(?: (?:one|file))?(?:[\s,]+(?:i mean|i meant|please|of (?:them|the two|those)))?$/i;
const PLACE = { first: 0, one: 0, 1: 0, second: 1, two: 1, 2: 1, third: 2, three: 2, 3: 2, fourth: 3, 4: 3 };

/** @returns { act: 'open' | 'find' | 'holds' | 'list', what } or null */
function wanted(said) {
  const t = said.replace(/\b(?:that|the) thing (?=i (?:wrote|saved|made|typed)\b)/i, 'the document ').replace(/^did i (?:save|keep|download) (?=(?:the|my|an?|our)\b)/i, 'where is ');
  if (t.length > 140 || NOT.test(t) || THERE.test(t)) return null;
  let m = ALL.exec(t);
  if (m && /s$/i.test(m[1] || m[2]) && !/^(?:notes|slides|plans)$/i.test(m[1] || m[2])) return { act: 'all', what: (m[1] || m[2]).toLowerCase() };
  m = LAST_ONE.exec(t);
  if (m && (m[2] || !/^(?:thing|one)$/i.test(m[3]))) return { act: /^(?:find|what)/i.test(m[1]) ? 'find' : 'open', what: `the latest ${/^(?:thing|one)$/i.test(m[3]) ? 'file' : m[3]}`, own: true };
  if ((m = THAT_DOES.exec(t))) return { act: 'holds', what: m[1] };
  m = LATELY.exec(t);
  // "What did I write down about the boiler?" asks for what is in them, and not for the newest of them.
  const on = m?.[2] && /^(?: down| up)? (?:about|on the subject of|regarding) (.+)$/i.exec(m[3]);
  if (on) return { act: 'holds', what: on[1] };
  if (m) return { act: 'list', what: m[2] ? `${m[1] || 'files '}i ${/^download/i.test(m[2]) ? 'downloaded' : 'changed'} ${m[3]}` : t };
  if ((m = HOLDS.exec(t))) return { act: 'holds', what: m[1] };
  if ((m = HAVE.exec(t))) return clues(m[1]).text.replace(NOUN, '').trim() || clues(m[1]).when ? { act: 'holds', what: m[1] } : null;
  if ((m = OPEN.exec(t)) && NOUN.test(m[1]) && !MORE.test(m[1])) return { act: 'open', what: m[1].replace(SAYS, 'about') };
  if ((m = FIND.exec(t)) && NOUN.test(m[1]) && !MORE.test(m[1])) return { act: 'find', what: m[1].replace(SAYS, 'about') };
  return null;
}

const title = (p) => p.name.replace(/\.\w{1,5}$/, '').replace(/_+/g, ' ');
const kindOf = (name) => KINDS.find((k) => k.is.test(name))?.name || 'file';
const an = (word) => `a${/^[aeiou]/i.test(word) ? 'n' : ''} ${word}`;
/** "today", "yesterday", "on Friday", "on November 3", "in November 2025" */
function since(ms, now = Date.now()) {
  const at = new Date(ms), day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(), ago = Math.round((day(new Date(now)) - day(at)) / 86400e3);
  if (ago <= 0) return 'today';
  if (ago === 1) return 'yesterday';
  if (ago < 7) return `on ${at.toLocaleDateString('en-US', { weekday: 'long' })}`;
  return ago < 200 ? `on ${at.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}` : `in ${at.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}`;
}
const list = (all) => (all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`);

/** The sentence that has most of the words, short enough to be read out. */
function quote(p) {
  const hits = new Set(p.hits), all = blot(p.text).replace(/\s*\n\s*/g, '\n').match(/[^.!?\n]+(?:[.!?](?=\s|$)|\n|$)|[^\s]+/g) || [];
  let best = '', most = 0;
  for (const s of all) {
    const n = new Set(split(s).map(stem).filter((w) => hits.has(w))).size;
    if (n > most) [best, most] = [s.trim(), n];
  }
  if (best.length <= 170) return best;
  const at = Math.max(0, best.toLowerCase().search(new RegExp([...hits].map((h) => h.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean).join('|') || '$^', 'u')) - 60);
  return `${at ? '…' : ''}${best.slice(at ? best.indexOf(' ', at) + 1 : 0, at + 165).replace(/ \S*$/, '')}…`;
}

/** One of each document, best first, and only those that fit about as well as the best one. */
function fitting(found, { within = 0.75 } = {}) {
  const by = new Map();
  for (const p of found) if ((p.listed || p.covers) && !by.has(p.path)) by.set(p.path, p);
  const all = [...by.values()], best = all[0];
  return all.filter((p) => p === best || p.listed || (p.score >= best.score * within && p.covers >= best.covers * 0.9));
}

/**
 * Finds what they want.
 * @returns { open: passage } to open it, { answer, found } to say something, or null when nothing fits
 */
async function look(want, search, { now = Date.now(), fresh = async () => {} } = {}) {
  const about = clues(want.what, now);
  if (want.act === 'all') {
    const paper = stem(split(want.what).at(-1)), by = new Map();
    for (const p of await search(want.what, { most: 60, each: 1, itself: true })) if (!by.has(p.path) && split(`${title(p)} ${p.title || ''}`.replace(/[_.-]+/g, ' ')).some((w) => stem(w) === paper)) by.set(p.path, p);
    const all = [...by.values()].sort((a, b) => b.mtime - a.mtime), n = all.length, some = all.slice(0, 5), many = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'][n] || String(n);
    if (!n) return null;
    if (n === 1) return { answer: `One: “${title(all[0])}”, ${an(kindOf(all[0].name))} in ${path.basename(path.dirname(all[0].path))}. Say “open it” to see it.`, voice: `One: ${title(all[0])}.`, found: all };
    return { answer: `${many} ${want.what}${n > 5 ? ', the newest' : ''}: ${list(some.map((p) => `“${title(p)}” (${since(p.mtime, now).replace(/^on /, '')})`))}. Say “open the first” for the newest.`, voice: `${many} ${want.what}${n > 5 ? '. The newest are' : ':'} ${list(some.slice(0, 3).map(title))}${n > 3 && n <= 5 ? ', and more' : ''}.`, found: some };
  }
  if (want.act === 'list' || want.own || about.downloads || (about.when && about.when.to > now)) await fresh().catch(() => {});
  if (want.act === 'list') {
    const found = fitting(await search(about.when || about.order ? want.what : `recent ${want.what}`, { most: 6, itself: true })).filter((p) => p.listed);
    if (!found.length) return about.when ? { answer: `I see no document of yours that was saved then.`, found: [] } : null;
    if (found.length === 1) return { answer: `You saved “${title(found[0])}”, ${an(kindOf(found[0].name))} in ${path.basename(path.dirname(found[0].path))}. Say “open it” to see it.`, voice: `You saved “${title(found[0])}”.`, found };
    const spread = new Set(found.map((p) => since(p.mtime, now))).size > 1, some = found.slice(0, 5);
    return { answer: `${found.length > 5 ? 'The latest are' : `${['', '', 'Two', 'Three', 'Four', 'Five'][found.length]} files:`} ${list(some.map((p) => `“${title(p)}”${spread ? ` (${since(p.mtime, now).replace(/^on /, '')})` : ''}`))}. Say “open the first” for the newest.`, voice: `${found.length > 5 ? 'The latest are' : 'You saved'} ${list(some.slice(0, 3).map(title))}${some.length > 3 ? ', and more' : ''}.`, found: some };
  }
  let found = await search(want.what, { most: 8, each: 1, itself: true });
  // What came from the web is nothing they have worked on.
  if (want.own) found = found.filter((p) => !/[\\/]downloads[\\/]/i.test(p.path) && (/pdf/i.test(want.what) || !/\.pdf$/i.test(p.name)));
  let all = fitting(found, { within: about.order || about.when?.firm ? 0.85 : 0.75 });
  // Listed only by its day, “the notes from Monday” is no trip plan that was saved then: the word for it has to be in the name.
  const sort = about.when && all[0]?.listed && !about.kind && new RegExp(`\\b(?:${PAPERS})\\b`, 'iu').exec(want.what)?.[0];
  if (sort) {
    const so = all.filter((p) => split(title(p).replace(/[_.-]+/g, ' ')).map(stem).includes(stem(sort.toLowerCase())));
    if (!so.length) return { answer: `I found no ${sort.toLowerCase()} from then. “${title(all[0])}” was changed ${since(all[0].mtime, now)}. Say “open it” if you mean that one.`, voice: `I found no ${sort.toLowerCase()} from then. ${title(all[0])} was changed ${since(all[0].mtime, now)}.`, found: [all[0]] };
    all = so;
  }
  const best = all[0];
  if (!best || (!best.listed && best.covers < (want.act === 'open' ? SURE : 0.6))) return null;
  if (best.listed && !about.when && !about.order) return null; // "the PDF" is the one before their eyes
  if (best.listed && about.downloads && await hasNewerFile(path.dirname(best.path), best.mtime + 1000)) return null;
  // Several versions of one paper are no choice: the newest is on top. What they named by "latest" is one.
  const others = about.order ? [] : all.filter((p, i) => i && family(p.name) !== family(best.name));
  if (want.act === 'open' && !others.length && !(about.kind && !about.kind.is.test(best.name))) return { open: best, found: [best] };
  if (others.length) {
    const some = [best, ...others].slice(0, 4), names = list(some.map((p) => `“${title(p)}” (${since(p.mtime, now).replace(/^on /, '')})`));
    return { answer: `${['', '', 'Two', 'Three', 'Four'][some.length]} files fit: ${names}. ${want.act === 'open' ? 'Which one?' : 'Say “open the first”, or name one.'}`, voice: `${['', '', 'Two', 'Three', 'Four'][some.length]} files fit: ${list(some.map(title))}. ${want.act === 'open' ? 'Which one?' : ''}`.trim(), found: some, asks: want.act === 'open' };
  }
  const said = want.act === 'holds' || !split(title(best)).map(stem).some((w) => (best.hits || []).includes(w)) ? quote(best) : '';
  const place = `${an(kindOf(best.name))} in ${path.basename(path.dirname(best.path))}, last changed ${since(best.mtime, now)}${best.away ? '. It’s only in the cloud, so I know its name and not what it says' : ''}`, no = about.kind && !about.kind.is.test(best.name) ? `I found no ${about.kind.name} like that, but there is ` : '';
  return { answer: `${no || (want.act === 'holds' ? '' : 'It’s ')}“${title(best)}”, ${place}.${said ? ` It says: “${said}”` : ''} Say “open it” to see it.`, voice: `${no || (want.act === 'holds' ? '' : 'It’s ')}“${title(best)}”, in ${path.basename(path.dirname(best.path))}.${said ? ` It says: ${said}` : ''}`, found: [best] };
}

/**
 * What they worked on in a time, by the dates of their own files: for “what was I working on yesterday”, when nothing was noted of it.
 * @param w { from, to, label, words: as stems, kind, opens, latest, last: when it was, and not what } from ../rewind/skill.js
 * @returns { answer, voice, found, open } or null when the files cannot tell
 */
async function worked(w, search, { now = Date.now(), fresh = async () => {} } = {}) {
  if (w.kind && w.kind !== 'file') return null; // pages and programs are in no file
  await fresh().catch(() => {});
  const all = (await search('files', { most: 60, changed: { from: w.from ?? 0, to: w.to ?? now + 1 } })).filter((p) => p.listed && !p.away && !/[\\/]downloads[\\/]/i.test(p.path)); // what came from the web is nothing they have worked on
  const has = (p) => ((names) => w.words.every((x) => names.includes(x)))(split(`${title(p)} ${kindOf(p.name)}`.replace(/[_.-]+/g, ' ')).map(stem));
  const found = w.words.length ? all.filter(has) : all;
  if (!found.length && w.words.length && w.label) {
    // The day is remembered less well than the thing.
    const [other] = (await search('files', { most: 2000, changed: { from: 0, to: now + 1 } })).filter((p) => p.listed && !p.away && has(p));
    if (other) return { found: [other], answer: `I see none that was changed ${w.label}. “${title(other)}” was last changed ${since(other.mtime, now)}. Say “open it” to see it.`, voice: `None was changed ${w.label}. ${title(other)} was last changed ${since(other.mtime, now)}.` };
  }
  if (!found.length) return null;
  const [p] = found, when = w.label ? w.label.replace(/^./, (c) => c.toUpperCase()) + ' you' : 'You last';
  if (w.last || w.latest) return { open: w.opens && p, found: [p], answer: `You last changed “${title(p)}” ${since(p.mtime, now)}. Say “open it” to see it.`, voice: `You last changed ${title(p)} ${since(p.mtime, now)}.` };
  if (found.length === 1 || w.words.length) return { open: w.opens && p, found, answer: `${when} changed “${title(p)}”, ${an(kindOf(p.name))} in ${path.basename(path.dirname(p.path))}. Say “open it” to see it.`, voice: `${when} changed ${title(p)}.` };
  const some = found.slice(0, 4), more = found.length - some.length;
  return { found: some, answer: `${when} changed ${list(some.map((x) => `“${title(x)}”`))}${more ? `, and ${more > 50 ? 'many' : more} more` : ''}. Say “open the first” for the newest.`, voice: `${when} changed ${list(some.slice(0, 3).map(title))}${found.length > 3 ? ', and more' : ''}.` };
}

/** "The second one", "the newer one", "Halden": which of those that he named. */
function pick(t, others, last = null) {
  if (!others.length) return null;
  // Of two it is the one that was not taken, and after "which one?" the one that he named second.
  if (others.length === 2 && OTHER.test(t)) return (last && others.find((o) => o.path !== last.path)) || others[1];
  // "The February one. The newer one, I mean."
  const two = TWO.exec(t.replace(/^(open |show (?:me )?)?(?:the )?(new(?:er|est)|latest|old(?:er|est)) (?!one$|file$|document$)(.{2,40}?)(?: one| file| document)?$/i, '$1$3 $2')), words = two ? split(two[1].replace(/^(?:open|show(?: me)?|i (?:mean|want)|take)?\s*(?:the\b)?\s*/i, '').replace(/ (?:one|file|document)s?$/i, '')).map(stem) : [];
  if (words.length) {
    const fits = others.filter((o) => ((has) => words.every((w) => has.includes(w)))(split(`${title(o)} ${o.name.split('.').pop()}`.replace(/[_.-]+/g, ' ')).map(stem))).sort((a, b) => b.mtime - a.mtime);
    return fits.length ? (/^(?:new|lat)/i.test(two[2]) ? fits[0] : fits.at(-1)) : null;
  }
  const m = WHICH.exec(t), byAge = others.slice().sort((a, b) => b.mtime - a.mtime);
  if (m) {
    const w = m[1].toLowerCase();
    if (/^(?:new|latest)/.test(w)) return byAge[0];
    if (/^old/.test(w)) return byAge.at(-1);
    return w === 'last' ? others.at(-1) : others[PLACE[w]] || null;
  }
  const bare = t.replace(/^(?:open |show (?:me )?|i (?:mean|want) )?(?:the )?(?:one )?(?:(?:called|named|about|for|from|with) )?/i, '').replace(/ (?:one|file|document)$/i, ''), wanted = split(bare).map(stem);
  if (!wanted.length || wanted.length > 6) return null;
  const fits = others.filter((o) => ((has) => wanted.every((w) => has.includes(w)))(split(`${title(o)} ${o.name.split('.').pop()}`.replace(/[_.-]+/g, ' ')).map(stem)));
  return fits.length === 1 ? fits[0] : null;
}

module.exports = { wanted, look, worked, pick, title, quote, since };
