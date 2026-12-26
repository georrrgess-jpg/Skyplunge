'use strict';
// How an earlier task stands, in a sentence or two that are true: with its parts and numbers, where the result is and
// what stopped it. And the one line that the model gets when he goes on with it.
const { cut, brief } = require('./picture');

const NUMBERS = 'none one two three four five six seven eight nine ten eleven twelve'.split(' ');
const DAYS = 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ');
const say = (n) => NUMBERS[n] || String(n);
const upper = (s) => s.replace(/^./, (c) => c.toUpperCase());
const low = (s) => (/^[A-Z][a-z]+(?:\s|$)/.test(s) ? s.replace(/^./, (c) => c.toLowerCase()) : s).replace(/[.\s]+$/, '');
const quoted = (t) => `“${t.title}”`;
const and = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);

/** "today at 9:05", "yesterday", "on Tuesday", "on May 8" */
function day(at, now = Date.now()) {
  const start = (x) => new Date(x).setHours(0, 0, 0, 0), days = Math.round((start(now) - start(at)) / 864e5);
  if (days <= 0) return now - at < 10 * 60e3 ? 'just now' : `today at ${new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
  if (days === 1) return 'yesterday';
  return days < 7 ? `on ${DAYS[new Date(at).getDay()]}` : `on ${new Date(at).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}`;
}

const openOf = (t) => t.parts.filter((p) => p.state === 'open'), leftOf = (t) => t.parts.filter((p) => p.state === 'left');
/** "Four of six are done." */
const sum = ({ count: c }) => (c ? `${upper(say(c.done))} of ${say(c.of)} ${c.done === 1 ? 'is' : 'are'} done` : '');
/** "Open: book the hotel and rent the car." */
function open(t, most = 4) {
  const all = openOf(t).map((p) => (t.listed ? cut(p.what, 40) : low(cut(p.what, 50))));
  if (!all.length) return '';
  return all.length > most ? (t.listed ? `Next is ${all[0]}` : `Open: ${all.slice(0, most - 1).join(', ')} and ${all.length - most + 1} more`) : `Open: ${and(all)}`;
}
const STOPS = { stopped: 'You stopped it', cut: 'It was cut off', failed: 'It did not work out', done: 'I left it at that' };
const stop = (t, now) => (t.stop === 'ask' ? `I was waiting for your answer${t.said ? `: “${t.said}”` : ''}` : `${STOPS[t.stop] || 'It ended'} ${day(t.touched, now)}`);

const files = (t) => t.results.filter((r) => r.kind === 'file' || r.kind === 'folder');
/** Where what came of it is. @param checks of check() in parts/recall.js: name -> { there, changed } */
function where(t, checks = new Map()) {
  const all = files(t), gone = all.filter((r) => checks.get(r.name)?.there === false), here = all.filter((r) => !gone.includes(r));
  const out = [];
  if (here.length) out.push(`${here.length > 3 ? `${here.length} files, the last one` : 'It’s in'} ${and(here.slice(-(here.length > 3 ? 1 : 3)).map((r) => `“${r.name}”${r.folder ? ` in ${r.folder}` : ''}`))}${here.some((r) => checks.get(r.name)?.changed) ? ', which has been changed since' : ''}`);
  if (gone.length) out.push(`${and(gone.slice(0, 2).map((r) => `“${r.name}”`))} ${gone.length === 1 ? 'is' : 'are'} no longer where I put ${gone.length === 1 ? 'it' : 'them'}`);
  const sent = t.results.filter((r) => r.kind === 'sent');
  if (!all.length && sent.length && (!t.said || t.state === 'open')) out.push(`With your okay I did this: ${low(sent.at(-1).name)}`);
  if (!all.length && !sent.length) {
    const w = t.results.find((r) => r.kind === 'window');
    if (w) out.push(`I worked on it in “${w.name}”`);
  }
  return out;
}

const sentence = (parts) => parts.filter(Boolean).map((s) => `${upper(s).replace(/[.\s]+$/, '')}.`).join(' ').replace(/”\?\./g, '?”').replace(/([!?])\.(?=\s|$)/g, '$1');

/**
 * The answer to a question about a task.
 * @param ask what they want to know, see ask.js  @param did what he changed, in words, from the history
 * @returns { answer, offer: whether going on with it is worth a question }
 */
function answer(t, ask, { now = Date.now(), checks, did = [], unnamed = false } = {}) {
  const name = unnamed ? quoted(t) : '', when = day(t.touched, now), said = t.said && t.stop !== 'ask' ? t.said : '';
  const it = (yes, more) => sentence([yes, ...more]);
  if (t.state === 'running') return { answer: it(`I’m on ${name || 'it'} right now`, [sum(t), open(t)]) };
  if (t.state === 'waiting') return { answer: it(`${name || 'That'} is waiting its turn and has not begun yet`, []) };
  if (t.state === 'beside') return { answer: it(`I’m on ${name || 'it'} on the side`, [t.doing]) };
  if (t.state === 'back') return { answer: it(`I did ${name || 'that'} ${day(t.at, now)}, and it was taken back again`, []) };
  const place = where(t, checks);
  if (t.state === 'open') {
    const far = sum(t), told = [open(t), stop(t, now)];
    if (ask === 'where' && place.length) return { answer: it(place[0], [...place.slice(1), far ? `It isn’t finished: ${far.toLowerCase()}` : 'It isn’t finished', open(t)]), offer: true };
    if (ask === 'when') return { answer: it(`I began ${name || 'it'} ${day(t.at, now)} and did not finish`, [far, open(t)]), offer: true };
    if (ask === 'why') return { answer: it(stop(t, now), [t.stop === 'failed' || !far ? said : '', far, open(t)]), offer: true };
    if (ask === 'changed' && did.length) return { answer: it(did.join('. '), [`It isn’t finished${far ? `: ${far.toLowerCase()}` : ''}`, open(t)]), offer: true };
    return { answer: it(`${name ? `${name}: ` : ask === 'done' && far ? 'Not all of it. ' : ''}${(name ? far.toLowerCase() : far) || `${name ? 'it' : 'It'} isn’t finished`}`, [...told, !far && t.stop === 'failed' ? said : '']), offer: true };
  }
  const left = leftOf(t), rest = left.length ? `Left out: ${and(left.slice(0, 3).map((p) => `${low(p.what)}${p.why ? ` (${p.why})` : ''}`))}` : '';
  if (ask === 'where') return { answer: place.length ? it(place[0], [...place.slice(1)]) : it(`${name || 'That'} left no file behind that I know of`, [said]) };
  if (ask === 'when') return { answer: it(`${upper(when)}`, [said || place[0]]) };
  if (ask === 'left') return { answer: it(rest || `Nothing. ${name || 'It'} was finished ${when}`, [place[0]]) };
  if (ask === 'changed') return { answer: it(did.length ? did.join('. ') : said || `I finished ${name || 'it'} ${when}`, [did.length ? '' : place[0]]) };
  if (ask === 'why') return { answer: it(`${name || 'It'} was finished ${when}`, [rest, said, place[0]]) };
  if (ask === 'what') return { answer: it(said || `It was finished ${when}`, [rest, place[0], said ? `That was ${when}` : '']) };
  return { answer: it(`${ask === 'done' || ask === 'many' ? 'Yes, ' : ''}${ask === 'done' || ask === 'many' ? 'that was' : `${name || 'It'} was`} done ${when}`, [rest, said, place[0]]) };
}

/** All that is open, for "what did you leave unfinished?" */
function unfinished(all, now = Date.now()) {
  if (!all.length) return 'Nothing is left unfinished that I know of.';
  const one = (t) => `${quoted(t)}${t.count ? `, ${say(t.count.done)} of ${say(t.count.of)} done` : ''} (${day(t.touched, now)})`;
  const some = all.slice(0, 3).map(one);
  return `${all.length === 1 ? 'One thing' : `${upper(say(all.length))} things`}: ${some.join('; ')}${all.length > 3 ? `; and ${all.length - 3} more in my history` : ''}.`;
}

/** "Which one: A, or B?" Told apart by their day when they are called the same. */
function which(all, now = Date.now()) {
  const names = all.map((t) => `“${brief(t.title, 52)}”`), one = names.map((n, i) => (names.indexOf(n) !== names.lastIndexOf(n) ? `the one from ${day(all[i].touched, now).replace(/^on /, '')}` : n));
  return `Which one: ${one.length === 2 ? one.join(' or ') : `${one.slice(0, -1).join(', ')} or ${one.at(-1)}`}?`;
}

/**
 * For the model, in one line: what is done, where it is, and where to begin.
 * @param how 'on' to go on, 'again' to do it once more with `change`, 'like' for what may be a new one
 */
function line(t, how, { now = Date.now(), checks = new Map(), change = '' } = {}) {
  const done = t.parts.filter((p) => p.state === 'done').map((p) => cut(p.what, 50)), left = openOf(t).map((p) => cut(p.what, 50));
  const results = t.results.slice(-5).map((r) => {
    const c = checks.get(r.name);
    return `${r.file && c?.there !== false ? cut(r.file, 140) : r.name}${r.kind === 'sent' ? ' (happened; never do it twice)' : c?.there === false ? ' (gone now)' : c?.open ? ' (open in a window)' : c?.changed ? ' (they have changed it since: keep that)' : c?.there ? ' (still there, unchanged)' : ''}`;
  });
  const facts = [
    done.length && `Done: ${t.count.done > 8 ? `${t.count.done} of ${t.count.of}` : done.join('; ')}.`,
    left.length && `Open: ${left.slice(0, 8).join('; ')}${left.length > 8 ? ` and ${left.length - 8} more` : ''}.`,
    leftOf(t).length && `Could not be done then: ${leftOf(t).slice(0, 4).map((p) => cut(p.what, 50)).join('; ')}.`,
    results.length && `From it: ${results.join('; ')}.`,
    t.words.length && `They also said: ${t.words.slice(-3).map((w) => `“${cut(w, 100)}”`).join(', ')}.`,
    t.said && how !== 'on' && `You told them: “${cut(t.said, 140)}”.`,
  ].filter(Boolean).join(' ');
  const head = `“${cut(t.text, 300)}”, ${day(t.touched, now)}`;
  if (how === 'again') return `They mean your earlier job ${head}, which is ${t.state === 'done' ? 'finished' : 'not finished'}. ${facts} Do the same once more${change ? `, with this difference: ${cut(change, 200)}` : ''}, in the same form, as a new file or entry: the old one stays as it is`;
  if (how === 'like') return `You had this job before: ${head}. ${facts} ${t.state === 'done' ? 'Look whether that is what they need before you make a second one; if they want it new, make it' : 'Unless they want it begun afresh, go on with that one'}, and say so in a few words`;
  if (how === 'more') return `This is about your earlier job ${head}, which was finished. ${facts} They want more of it, so work on what is there`;
  return `You go on with your job ${head}. ${facts} ${left.length ? `Begin with “${left[0]}” and do nothing of the rest again` : 'Look how far it is, and do nothing twice'}`;
}

module.exports = { answer, unfinished, which, line, day, sum, open, stop, where, files, say, quoted };
