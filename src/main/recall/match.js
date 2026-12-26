'use strict';
// Which earlier task is meant. No model is asked: the words for the things, people, files, kinds of work and places
// are held against those of each task, a rare word counting more than a common one, and then the time and whether it
// is open or finished. Taking something for an old task that is not one is worse than not noticing: where a word
// that matters fits none of them, it is none of them.
const { split, stem, EMPTY } = require('../memory/words');
const { asked, flat } = require('./ask');

// The same thing under several names. The first of each stands for all.
const SAME = 'sheet spreadsheet excel workbook worksheet|slides slide presentation deck powerpoint pptx slideshow|picture photo image pic photograph|mail email message|compare comparison|translate translation|summary summarise summarize summarisation|trip travel journey vacation|invoice bill|appointment meeting|register registration signup|sort organise organize tidy clean cleanup|rename renaming|form application|birthday bday|reply answer respond response|buy purchase order|gift present|document doc word docx|plan planning|calculate calculation|chart graph diagram|car vehicle|company firm|find look search|back backup'.split('|').map((l) => l.split(' '));
// By the word itself, as "presentation" has the same stem as the "present" for Anna. The sign keeps them apart from plain words.
const formsOf = (w) => [w, `${w}s`, `${w}ed`, `${w}ing`, `${w.replace(/e$/, '')}ing`, `${w}d`, w.replace(/y$/, 'ies'), w.replace(/y$/, 'ied'), `${w}${w.at(-1)}ed`, `${w}${w.at(-1)}ing`];
const ALIAS = new Map(SAME.flatMap((l) => l.flatMap((w) => formsOf(w).map((x) => [x, `#${l[0]}`]))));
for (const l of SAME) for (const w of l) ALIAS.set(w, `#${l[0]}`); // no form of one word is another word
const KIND = { docx: '#document', doc: '#document', odt: '#document', rtf: '#document', xlsx: '#sheet', xls: '#sheet', csv: '#sheet', ods: '#sheet', pptx: '#slides', ppt: '#slides', png: '#picture', jpg: '#picture', jpeg: '#picture' };
// Says nothing about which one it is.
const LOOSE = new Set('search hunt lookup job task work project file document thing one stuff bit part rest version whole entire last latest other old new recent earlier previous begin began start started finish finished complete made wrote did done unfinished still ever yet please time today little small big'.split(' ').map((w) => ALIAS.get(w) || stem(w)));
const FIELDS = { text: 1, words: 0.95, file: 1, where: 0.9, part: 0.8, said: 0.6 };
const ENOUGH = 0.76; // of what they call it has to fit
const CLEAR = 0.12; // so much better than the next, and it is the one
const LIKE = 0.86;

/** The words that count, with their other names taken for one: "that comparison" and "compare the" have one in common. */
function terms(s) {
  const out = new Set();
  // "May" is a month here and no verb, or the budgets for April and May would be one.
  for (const w of split(String(s).replace(/(?<!^|[.!?] )\bMay\b|(?<=\b(?:for|in|of|from|until|to|since|and) )may\b/g, 'maymonth').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').replace(/\.(?:docx?|xlsx?|pptx?|pdf|txt|csv|png|jpe?g|md)\b/gi, ' '))) {
    if (EMPTY.has(w) || (w.length < 2 && !/\d/.test(w))) continue;
    out.add(ALIAS.get(w) || stem(w));
  }
  return out;
}
const named = (s) => [...terms(s)].filter((w) => !LOOSE.has(w));

const known = new WeakMap();
/** What a task goes by: a word -> how much it counts, by where it stands. */
function faceOf(t) {
  if (known.has(t)) return known.get(t);
  const face = new Map(), put = (s, n) => terms(s).forEach((w) => face.set(w, Math.max(face.get(w) || 0, n)));
  put(t.text, FIELDS.text);
  put(t.title, FIELDS.text);
  t.words.forEach((s) => put(s, FIELDS.words));
  t.results.forEach((r) => put(r.name, r.kind === 'file' || r.kind === 'folder' ? FIELDS.file : FIELDS.where));
  t.results.forEach((r) => KIND[/\.(\w+)$/.exec(r.name)?.[1].toLowerCase()] && face.set(KIND[/\.(\w+)$/.exec(r.name)[1].toLowerCase()], 1));
  if (!t.listed && t.parts.length <= 12) t.parts.forEach((p) => put(p.what, FIELDS.part));
  put(t.said, FIELDS.said);
  known.set(t, face);
  return face;
}

/** A name of its own, a month or a number tells two alike tasks apart more than anything else. */
const TELLING = new RegExp(`^(?:\\d[\\d.]*|q[1-4]|${'january february march april maymonth june july august september october november december'.split(' ').map(stem).join('|')})$`);

/** All tasks that the words fit, the best first: [{ task, fit, sum }] */
function rank(ref, tasks, { when = null } = {}) {
  const want = named(ref), n = tasks.length || 1;
  const rare = (w) => Math.log(1 + n / Math.max(0.5, tasks.filter((t) => faceOf(t).has(w)).length)) * (TELLING.test(w) ? 1.5 : 1);
  const weight = new Map(want.map((w) => [w, rare(w)])), all = [...weight.values()].reduce((a, b) => a + b, 0);
  return tasks.map((task) => {
    const face = faceOf(task), got = want.reduce((sum, w) => sum + (face.get(w) || 0) * weight.get(w), 0);
    const inTime = !when || (task.touched >= when.from && task.at < when.to);
    return { task, fit: want.length ? got / all : inTime && when ? 1 : 0, inTime };
  }).filter((x) => x.inTime && x.fit > 0).sort((a, b) => b.fit - a.fit || b.task.touched - a.task.touched);
}

const isOpen = (t) => t.state === 'open', goes = (t) => ['running', 'waiting', 'beside'].includes(t.state);
const file = (t) => t.results.some((r) => r.kind === 'file');

/** Those of the best that nothing tells apart. Of the same thing done several times the latest is meant. */
function best(found, { prefer = null, whole = true } = {}) {
  const top = found.filter((x) => x.fit >= ENOUGH && x.fit >= found[0].fit - CLEAR);
  let some = top;
  if (prefer) {
    const those = top.filter((x) => prefer(x.task));
    if (those.length) some = those;
  }
  const seen = new Set();
  some = some.filter((x) => {
    const key = named(x.task.text).sort().join(' ');
    return !seen.has(key) && seen.add(key);
  });
  return whole ? some.map((x) => x.task) : some;
}

/**
 * What is said, held against what was done.
 * @param tasks as picture.js gives them, the latest first  @param last the task that was spoken of just now, or null
 * @returns null when it is about nothing earlier, or
 *   { how: 'on' | 'again' | 'about' | 'open' | 'which' | 'like' | 'unfinished' | 'did' | 'forget', task, tasks, ask, change, want: what was wanted of `which` }
 */
function recognise(text, tasks, { now = Date.now(), last = null, open = tasks.filter(isOpen) } = {}) {
  const said = asked(text, now);
  if (!said) return like(text, tasks);
  const one = (how, all, more = {}) => (!all.length ? null : all.length === 1 ? { how, task: all[0], ...more } : all.length > 4 ? null : { how: 'which', tasks: all.slice(0, 3), want: how, ...more });
  const { how, ask, ref = '', when, change = '' } = said, words = named(ref);
  if (how === 'left off') return open.length ? { how: 'on', task: open[0] } : null;
  if (how === 'leave') {
    const hit = words.length ? rank(ref, tasks).filter((x) => isOpen(x.task) && x.fit >= ENOUGH) : [];
    return hit.length ? one('leave', best(hit)) : null;
  }
  if (how === 'unfinished') return { how: 'unfinished', tasks: open };
  if (how === 'where were we') {
    const [t] = open.length ? open : tasks;
    return t ? { how: 'about', ask: 'far', task: t, unnamed: true } : null;
  }
  if (how === 'did') return { how: 'did', when };
  if (how === 'other') return { how: 'other' };
  if (how === 'it') {
    const t = last || (ask === 'where' ? tasks.find(file) : tasks[0]);
    return t && (ask !== 'left' || last || isOpen(t)) ? { how: 'about', ask, task: t, unnamed: true } : null;
  }
  const found = rank(ref, tasks, { when });
  if (how === 'forget') return words.length ? one('forget', best(found)) : null;
  if (how === 'on') {
    if (!words.length && !when) return null; // "carry on" alone is about what he was doing just now
    const all = found.filter((x) => isOpen(x.task) || goes(x.task));
    if (all.length && all[0].fit >= ENOUGH) return one('on', words.length ? best(all) : [all[0].task], { ask });
    // Finished, and they want more of it. "Finish the report" is then about another one.
    return said.strong && words.length && found.length && found[0].fit >= ENOUGH ? one('on', best(found), { more: true }) : null;
  }
  if (how === 'again') {
    let hits = found;
    if (!words.length && change) hits = rank(change, tasks, { when: null }).filter((x) => x.fit > 0.45).map((x) => ({ ...x, fit: Math.max(x.fit, ENOUGH) })).slice(0, 1);
    else if (!words.length && !when) return null; // "do that again" is about the last job
    else if (!words.length) return one('again', found.map((x) => x.task), { change });
    return hits.length ? one('again', best(hits, { prefer: (t) => t.state === 'done' }).slice(0, change ? 1 : 3), { change }) : null;
  }
  if (how === 'open') {
    if (!words.length && !when) return null;
    const with1 = found.filter((x) => file(x.task));
    return with1.length ? one('open', best(with1)) : null;
  }
  // A question. Without a word that fits, or with one that does not, it is about something else.
  if (!words.length) {
    // "What happened with the thing from this morning?": the time says which.
    const then = when ? found.map((x) => x.task) : [];
    return then.length && then.length <= 3 && ['what', 'done', 'far', 'where', 'left'].includes(ask) ? one('about', then, { ask, unnamed: true }) : null;
  }
  const hit = found.length && found[0].fit >= (said.loose ? 0.82 : ENOUGH) ? best(found, { prefer: ['what', 'changed', 'where', 'when'].includes(ask) ? (t) => t.state === 'done' : (t) => goes(t) || isOpen(t) }) : [];
  // A printer that stopped is no job of his that did.
  return one('about', ask === 'why' && said.loose ? hit.filter(isOpen) : hit, { ask });
}

/** What they ask for as if for the first time, but he has done or begun that very thing before. Nothing that tells the two apart may differ. */
function like(text, tasks) {
  const want = named(flat(text));
  if (want.length < 3 || flat(text).length > 400) return null;
  const mine = new Set(want);
  for (const task of tasks) {
    if (goes(task) || task.state === 'back' || task.by) continue;
    const theirs = named(task.text), has = new Set(theirs), both = want.filter((w) => has.has(w)).length;
    if (both / want.length < LIKE || both / theirs.length < 0.6) continue;
    if ([...theirs.filter((w) => !mine.has(w)), ...want.filter((w) => !has.has(w))].some((w) => TELLING.test(w))) continue;
    return { how: 'like', task };
  }
  return null;
}

const NTH = { first: 0, '1st': 0, one: 0, former: 0, second: 1, '2nd': 1, two: 1, latter: 1, third: 2, '3rd': 2, three: 2, last: -1 };
/** The answer to "which one?" @returns the task, 'none', or null when it is no answer to that */
function choose(text, tasks) {
  const t = flat(text).toLowerCase().replace(/^(?:(?:i (?:mean|meant)|the|that|uh|um|oh|no|yes|yeah|please|bob|it's|sorry|number|option)[, ]+)+/, '');
  if (/^(?:none|neither|nothing|no|nope|never ?mind|forget it|cancel|leave it)(?: of (?:them|those|these))?$/.test(t)) return 'none';
  const nth = /^(first|second|third|last|former|latter|1st|2nd|3rd|one|two|three|1|2|3)(?: one)?$/.exec(t)?.[1];
  if (nth) return tasks.at(/^\d$/.test(nth) ? Number(nth) - 1 : NTH[nth]) || null;
  if (/^(?:newest|latest|most recent|newer)(?: one)?$/.test(t)) return [...tasks].sort((a, b) => b.touched - a.touched)[0];
  if (/^(?:oldest|older|earlier)(?: one)?$/.test(t)) return [...tasks].sort((a, b) => a.touched - b.touched)[0];
  const { whenOf } = require('./ask'), { text: rest, when } = whenOf(t, Date.now()), want = named(rest);
  if (t.split(' ').length > 8 || (!want.length && !when)) return null;
  const score = (x) => (when && !(x.touched >= when.from && x.at < when.to) ? 0 : want.length ? want.filter((w) => faceOf(x).has(w)).length / want.length : 1);
  const all = tasks.map((x) => ({ x, s: score(x) })).sort((a, b) => b.s - a.s);
  return all[0].s >= 0.6 && all[0].s > (all[1]?.s ?? 0) ? all[0].x : null;
}

module.exports = { recognise, rank, choose, terms, named, like };
