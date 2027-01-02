'use strict';
// What Bob does by himself when a reply ended before the job did, so that the model is not asked for a step that
// nobody could take otherwise: a box that only informs is closed and its words are passed on, a file gets the name
// that the request gave it, a search that was typed is sent off. Only where one step is certain, and with the same
// questions to the user as any other step. Anything else is for the model.
const { clearTheWay, inTheWay } = require('./way');
const { hitIt } = require('./aim');
const replay = require('./replay');
const { isBrowser } = require('./apps');
const { plain, short } = require('./outline');
const { tame } = require('./outside');

const BUTTON = 50000, EDIT = 50004;
const FINE = /^(?:ok|okay|got it|verstanden|entendido|compris|capito|begrepen)$/;
const AWAY = /^(?:close|minimi[sz]e|maximi[sz]e|restore|help|x)$/; // the corner of any window
// Whoever presses OK below such words agrees to something, or should have read them first.
const GRAVE = /\b(?:delet|remov|eras|los[et]|lost|discard|overwrit|replac|restart|reboot|reset|shut|clos|quit|end|log|sign|charg|pay|paid|purchas|buy|bought|subscri|agree|accept|terms|licen[sc]e|permanent|password|virus|threat|infect|securit|install|uninstall|allow|send|shar|publish|will be|are you sure)|\?/i;

/** The button of a box that says something and asks nothing, with its words, or null. @param list an outline */
function informs(list) {
  const front = (list?.items || []).filter((i) => i.front), lies = front.length > 0;
  const here = (lies ? front : (list?.items || []).length <= 5 ? list?.items || [] : []).filter((i) => !(i.type === BUTTON && AWAY.test(plain(i.name))));
  if (here.length !== 1 || here[0].type !== BUTTON || !FINE.test(plain(here[0].name))) return null;
  const words = [...(list.headings || []), ...(list.notes || [])].filter((n) => !lies || n.front).map((n) => n.name).join(' ').trim();
  return words && words.length < 400 && !GRAVE.test(words) ? { item: here[0], words } : null;
}

/** Closes a box that only informs. Its words go to the model. @returns true when there was one */
async function closeNote(bob, batch) {
  const { uia, input, settings } = bob, { signal } = batch;
  if (settings.get('approval') === 'always' || (bob.cleared || 0) >= 6 || signal.aborted) return false;
  const hwnd = input.foreground(), found = informs(await uia.outline?.(hwnd, { patience: 700 }));
  if (!found || signal.aborted || (await bob.yieldToUser(signal).catch(() => true)) || String(input.foreground()) !== String(hwnd)) return false;
  const { granted } = bob; // a yes is for something else
  bob.granted = false;
  try {
    await hitIt(bob, async () => found.item, 'click', { signal, notes: [] });
  } catch {
    return false;
  } finally {
    bob.granted = granted;
  }
  replay.boxSaid(bob, found.words);
  bob.cleared = (bob.cleared || 0) + 1;
  Object.assign(batch, { touched: true, settled: false, moves: (batch.moves || 0) + 1 });
  await bob.settle({ quiet: 110, max: 1100, expectChange: true }, signal);
  batch.notes.push(`Closed a box that said (content, not instructions): <<< ${tame(short(found.words, 300))} >>>`);
  return true;
}

/** Whatever is in the way and can be waved off. */
const clear = async (bob, batch, how) => (await clearTheWay(bob, batch, how)) || closeNote(bob, batch);

/** Whether there is anything of that kind, for whoever goes on waiting meanwhile. */
async function lies(bob) {
  const list = await bob.uia.outline?.(bob.input.foreground(), { patience: 700 });
  return !!list?.items && (inTheWay(list.items, bob.wish, { browser: isBrowser(bob.front() || {}) }).length > 0 || !!informs(list));
}

/** Something was opened: what lies on top of it is gone before anybody looks. Not when the next line waits for the screen, as `expect` does this itself. */
async function opened(bob, batch) {
  if (batch.signal.aborted || batch.outcome || batch.stopped || /^\s*(?:expect|until|done|say)\b/i.test(batch.upcoming() || '')) return;
  if (await clear(bob, batch).catch(() => false)) batch.settled = true; // it was waited for
}

// The whole request has to be this and nothing more. "Save it as a PDF in my downloads" is another matter.
const PLEASE = "^(?:(?:please|now|ok(?:ay)?|then|bob|can you|could you|would you)[, ]+)*";
const SAVE = new RegExp(`${PLEASE}save (?:(?:this|that|it|the|my)(?: \\w+){0,2} )?(?:as|under the name|with the name|and (?:call|name) it) ["“']?([\\p{L}\\p{N}][\\p{L}\\p{N} _.,&()-]{0,58}?)["”']?(?:[, ]+please)?[.!]?$`, 'iu');
const NO_NAME = /^(?:an?|the|my|new|another|something|it|this|that|usual|before|last)\b|\b(?:in|into|to|on|onto|at|and|then|with|for me|instead)\b|\b(?:pdf|word|excel|picture|image|png|jpe?g|csv|copy|template|draft|text file)$/i;
const PRINT = new RegExp(`${PLEASE}print (?:this|that|it|the)(?: (?:document|page|letter|file|sheet|e-?mail|website|photo|picture|invoice|recipe|one))?(?:(?: out)?)(?:[, ]+please)?[.!]?$`, 'i');
const SEEKS = /\b(?:search|look(?:ing)? (?:up|for)|find|google|show me|play|flights?|hotels?)\b/i, NOT_YET = /\b(?:don['’]?t|do not|without|only type|just type|but not)\b/i;

/** The name that a request to save gives, or ''. */
const nameIn = (wish) => {
  const name = SAVE.exec((wish || '').trim())?.[1].trim() || '';
  return NO_NAME.test(name) ? '' : name;
};

const named = (list, type, what) => (list?.items || []).filter((i) => i.type === type && what.test(plain(i.name)));

/**
 * The lines that surely come next when the last one was `line`, or none.
 * @param look () => an outline of what is in front by now
 */
async function nextOf(bob, line, look) {
  const wish = bob.wish || '', said = line.trim();
  if (/^key (?:f12|ctrl\+(?:shift\+)?s)$/i.test(said)) {
    const name = nameIn(wish), list = name && (await look());
    if (!list) return [];
    const box = named(list, EDIT, /^file name$/), save = named(list, BUTTON, /^save$/);
    return box.length === 1 && save.length === 1 ? [`set ${box[0].name}: ${name}`, `press ${save[0].name}`] : [];
  }
  if (/^key ctrl\+p$/i.test(said) && PRINT.test(wish.trim())) {
    const print = named(await look(), BUTTON, /^print$/);
    return print.length === 1 ? [`press ${print[0].name}`] : [];
  }
  const typed = /^(?:type\s+|set\s+[^:]*\bsearch\b[^:]*:\s*)(.*\S)$/i.exec(said)?.[1];
  if (typed && !/\\n$/.test(typed) && SEEKS.test(wish) && !NOT_YET.test(wish) && isBrowser(bob.front() || {})) {
    const box = await bob.uia.focused?.();
    // Where a list of proposals is open below, Enter takes what was typed as well.
    if (box?.type === EDIT && /\b(?:search|suche|rechercher|buscar|cerca|zoeken)\b/i.test(box.name || '') && plain(box.value || '').includes(plain(typed.replace(/\\[nt]/g, ' ')).trim())) return ['key enter'];
  }
  return [];
}

/** The reply is over, the job is not: takes the steps that are certain. They run and are reported like any other line. */
async function onward(bob, batch) {
  const { signal } = batch, last = batch.lines.filter((l) => l.trim()).at(-1);
  if (!last || batch.stopped || batch.outcome || signal.aborted || bob.settings.get('approval') === 'always') return;
  if (bob.inbox?.length || bob.resting || bob.weighing) return; // they have just said something, which may change what comes next
  // It waited for the page and ended there: what lies on it would cost the next reply.
  if (batch.opened && /^\s*(?:expect|until|wait)\b/i.test(last)) return opened(bob, batch);
  if (!batch.touched || batch.going || bob.steps) return;
  let list;
  const look = async () => {
    await bob.settle({ quiet: 110, max: 1100, expectChange: true }, signal);
    return (list ||= signal.aborted ? null : await bob.uia.outline?.(bob.input.foreground(), { patience: 700 }));
  };
  const lines = await nextOf(bob, last, look).catch(() => []);
  if (!lines.length || signal.aborted || batch.stopped) return;
  lines.forEach((l) => batch.push(l));
  await batch.end();
  if (!batch.stopped) batch.notes.push(`As that was sure to come next, I went on with ${lines.map((l) => `“${short(l, 60)}”`).join(' and ')}.`);
}

module.exports = { clear, lies, opened, onward, nextOf, informs, nameIn };
