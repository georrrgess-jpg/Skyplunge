'use strict';
// He waits for words that the next screen should have, and they don't come. Before the model is asked, which costs a reply and
// a picture, he finds out by himself why, as anybody at the screen would: the page is still on its way, a box had come in between
// and swallowed the press, or the page says what it wants to have first. See `expect` in packs/look-ahead.js.
const { harmless } = require('../again');
const { complaint } = require('../aftermath');
const { hitIt, locate } = require('../aim');
const { isBrowser } = require('../apps');
const { sleep } = require('../input');
const { dots } = require('../loading');
const { plain, short } = require('../outline');
const { tame } = require('../outside');
const { labelRisk } = require('../risk');
const { asks, told } = require('./box');

const TABS = 44; // the row of tabs, in which a wheel turns as long as a page is on its way
const LOOKS = 9, LOOK_MS = 80, TURNS = 3; // so many looks at it, so far apart, and in so many of them it has to have moved: a title that flashes does so once a second
const FRESH_MS = 40e3; // a press that is older has nothing to do with it any more
const ONWARD = /^(?:next(?: (?:step|page|part|question|section))?|continue|go on|proceed|weiter|suivant|continuer|siguiente|continuar|avanti|volgende|verder)$/;
const LONGEST = 140; // letters; a longer line is text about something
// What a page writes next to a box when it wants something else in it. Only counts for a line that has come with the press.
const WANTS = /\b(?:must|should|needs? to|has to|have to|required|needed|missing|enter|choose|select|pick|start(?:s|ing)? with|begin(?:s|ning)? with|in the format|as (?:dd|mm|yyyy|hh)|such as|for example|at least|at most|no more than|only (?:letters|numbers|digits)|not (?:a )?valid|invalid)\b/i;

/** Whether a browser is still fetching a page: its wheel turns, which nothing else in that row does all the time. */
async function loading(bob, signal) {
  const w = bob.front(), area = w && isBrowser(w) && bob.input.area?.(w.id), bounds = bob.batch?.shot?.bounds;
  if (!area || !bounds?.width) return false;
  const scale = bob.input.windowInfo?.(w.id)?.scale || 1, tabs = { x: area.x, y: area.y, w: area.w, h: TABS * scale }, look = () => bob.glimpse({ calm: true }).catch(() => null);
  let last = await look(), turns = 0;
  for (let i = 0; i < LOOKS && last && !signal.aborted; i++) {
    await sleep(LOOK_MS);
    const now = await look();
    if (now?.length === last.length && dots(last, now, bounds, tabs, 4) >= 2 && ++turns >= TURNS) return true;
    last = now;
  }
  return false;
}

const key = (r) => `${r.type} ${plain(r.name || '')} ${r.value || ''} ${r.on ?? r.toggle ?? ''}`;
/** Whether all that can be pressed or filled in is as it was before the press. */
function untouched(p, list) {
  if (!p.was?.length || !list?.spots?.length) return false;
  const now = new Set(list.spots.map(key));
  return list.spots.length === p.was.length && p.was.every((r) => now.has(key(r)));
}

const outline = (bob) => Promise.resolve(bob.uia.outline?.(bob.input.foreground(), { patience: 700 })).catch(() => null);

/**
 * A box had come up after the press and has been waved off, and the page is where it was: the press is made once more.
 * Only one that leads on or brings something to look at, never one that sends, buys or deletes.
 * @param p the press, as noted in aim.js  @returns whether it was made
 */
async function pressOn(bob, batch, p) {
  const { signal, notes } = batch, { input } = bob;
  if (!p?.hit?.name || p.asked || p.how !== 'click' || Date.now() - p.at > FRESH_MS || labelRisk(p.hit.name) || !(ONWARD.test(plain(p.hit.name)) || harmless(p))) return false;
  if (String(input.foreground()) !== String(p.hwnd) || input.foregroundTitle() !== p.title || (input.lastUserAt || 0) > p.at) return false;
  if (!untouched(p, await outline(bob)) || (await loading(bob, signal)) || signal.aborted) return false;
  if (await bob.yieldToUser(signal).catch(() => true)) return false;
  try {
    await hitIt(bob, (again) => locate(bob, [p.hit.name], signal, { exact: true, again }), 'click', { signal, notes: [] });
  } catch (e) {
    if (signal.aborted) throw e;
    return false;
  }
  batch.touched = true;
  batch.settled = false;
  notes.push(`A box had come in between, so I pressed “${short(p.hit.name, 40)}” once more.`);
  return true;
}

/**
 * Whether the same things are still there on the same page as at the press. What stands in the boxes may have gone.
 * @param loose a line may read another way by now, as long as no line has come or gone
 */
async function unanswered(bob, p, { loose = true } = {}) {
  const { input } = bob, before = p?.list, lines = (l) => [...(l.notes || []), ...(l.headings || [])], names = (l) => [...(l.spots || []), ...(loose ? [] : lines(l))].map((r) => plain(r.name || '')).sort().join('|') + lines(l).length;
  const inBox = !!before?.spots?.some((r) => r.front); // it was pressed in a box, and that box is still there
  if (!before?.spots?.length || String(input.foreground()) !== String(p.hwnd) || input.foregroundTitle() !== p.title) return false;
  const list = await outline(bob);
  return !!list?.spots && (inBox || !list.items.some((r) => r.front)) && names(list) === names(before);
}

/** Whether nothing at all has come of a press: the same, and no wheel turns either. */
const silent = async (bob, p, signal) => (await unanswered(bob, p, { loose: false })) && !(await loading(bob, signal));

/**
 * What the page has written since the press about why it does not go on, or ''. Only where it is still the same page: the next one
 * may well say "Enter your name" without anything being wrong.
 * @param more other words that count, besides what a page writes when it wants something
 */
async function refusal(bob, p, more = null) {
  const { input } = bob, before = p?.list;
  if (!before?.notes || Date.now() - p.at > FRESH_MS || String(input.foreground()) !== String(p.hwnd) || input.foregroundTitle() !== p.title) return '';
  const list = await outline(bob);
  if (!list?.notes || list.items.some((r) => r.front)) return '';
  const names = new Set(list.spots.map((r) => `${r.type} ${plain(r.name || '')}`)), was = before.spots.filter((r) => r.name);
  if (was.length < 2 || was.filter((r) => names.has(`${r.type} ${plain(r.name)}`)).length < was.length * 0.9) return '';
  const old = new Set([...before.notes, ...(before.headings || [])].map((n) => plain(n.name || ''))), typed = plain(`${bob.typed || ''}${bob.lastTyped || ''}`);
  const fresh = [...list.notes, ...(list.headings || [])].map((n) => (n.name || '').trim()).filter((n) => n.length > 5 && n.length <= LONGEST && !old.has(plain(n)) && !typed.includes(plain(n)));
  return fresh.filter((n) => WANTS.test(n) || complaint(n) || more?.test(n)).slice(0, 3).join(' | ');
}

/**
 * "Send request" in a box, and then he waits for words that stood behind that box all along: they prove nothing. So first the box
 * has to go, for as long as it may take. When it stays, it is told as it is.
 */
async function boxGone(bob, names, signal, ms) {
  const p = bob.pressed, { hit } = p || {}, all = [...(p?.list?.spots || []), ...(p?.list?.notes || []), ...(p?.list?.headings || [])];
  if (!hit?.front || !hit.name || Date.now() - p.at > FRESH_MS || !names.some((n) => all.some((r) => !r.front && plain(r.name || '').includes(plain(n))))) return;
  const there = async () => (await outline(bob))?.items.some((r) => r.front && r.type === hit.type && plain(r.name || '') === plain(hit.name));
  while (!signal.aborted && String(bob.input.foreground()) === String(p.hwnd) && Date.now() - p.at < ms && (await there())) await sleep(90);
}

/** A box has been waved off: the words may come now, or once what the box had come in between of is asked for again. @returns whether they are there */
async function goOn(bob, batch, names, { pressed, soon }, signal) {
  return (await bob.awaited(names, signal, { max: soon })) || ((await pressOn(bob, batch, pressed)) && (await bob.awaited(names, signal, { max: soon * 2 })));
}

/** The model may have written an `else` for it, and he has waited long enough. */
const known = (text) => Object.assign(new Error(text), { missing: true, waited: true });

/**
 * Goes on waiting for the words, as long as there is a reason to.
 * @param left ms that they still have when nothing shows why they don't come  @param soon ms between two looks at that
 * @param slow ms that a page has while its wheel turns
 * @returns whether they are there; throws when it is certain that something has to be seen to first
 */
async function keepOn(bob, names, { pressed, left, soon, slow }, signal) {
  for (let box = ''; left > 0; left -= soon) {
    const why = await refusal(bob, pressed);
    if (why) throw known(`Since that press the page says <<<${tame(why)}>>>, so “${names[0]}” will not come. Put that right first; nothing else on the page has changed`);
    // A box that asks something and stays as it is waits for an answer, however long he waits for the page behind it.
    const lies = asks(await outline(bob)), same = lies && !lies.busy && lies.key;
    if (same && same === box) throw known(`A box has come up: ${told(lies)}, so “${names[0]}” will not come. Deal with it first`);
    box = same || '';
    if (await bob.awaited(names, signal, { max: Math.min(soon, left) })) return true;
  }
  // As long as the browser's wheel turns the page is on its way.
  for (const end = Date.now() + slow; Date.now() < end && (await loading(bob, signal)); ) {
    bob.emit('state', 'acting', 'The page is still loading');
    if (await bob.awaited(names, signal, { max: soon })) return true;
  }
  return bob.awaited(names, signal, { max: 1 }); // it may have come up while he looked at the wheel
}

module.exports = { boxGone, loading, pressOn, silent, unanswered, refusal, goOn, keepOn };
