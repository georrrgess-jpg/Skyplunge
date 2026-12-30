'use strict';
// One round of live typing in the middle of a document, while the cursor jumps to other places without a word. For the tests
// that play many of them, in real time (pen-race.test.js) and in time that passes by itself (pen-jumps.test.js).
const { Pen } = require('../src/main/pen/pen');
const { paper, penOn, dice } = require('./pen-paper');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (is, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(5)) if (is()) return true; return false; };
const BEFORE = 'What we know of the town so far. The river runs through it, and most of the houses stand on the western side.\n', AFTER = ' The other towns on the river are older than this one, but none of them has a market of its own.';
const TEXT = 'The morning market opens before the sun is up, and the first people there are always the bakers. They bring bread, and they talk about the weather. Then the others come, one by one, and by noon it is over.';

const LINES = 'The morning market opens before the sun is up.\nThe first people there are always the bakers. They bring “bread”, and they talk about the weather.\nThen the others come, one by one — and by noon it is over.';

/** Whether this is what should stand there but for some letters of his in one wrong place. */
function onlyAdded(text, theirs, mine = TEXT) {
  for (let n = 0; n <= mine.length; n++) {
    const all = BEFORE + mine.slice(0, n) + theirs, more = text.length - all.length;
    if (more < 0 || more > 60) continue;
    let i = 0;
    while (i < all.length && all[i] === text[i]) i++;
    if (all.slice(i) === text.slice(i + more)) return true;
  }
  return false;
}

/**
 * Types into the middle of a document, while the cursor goes to other places without a word.
 * @param o { lines: a text of several lines, steer: what he is told meanwhile, web: in a browser }
 */
async function round(seed, { lines = false, steer = '', web = false } = {}) {
  const mine = lines ? LINES : TEXT;
  const some = dice(seed * 7919 + 3), of = (list) => list[Math.floor(some() * list.length)];
  const doc = paper({ text: BEFORE + of([AFTER, AFTER, '', ' ']), slow: of([0, 0, 0, 6, 25]), late: () => 1 + some() * of([4, 40]) });
  const theirs = doc.text.slice(BEFORE.length), pen = penOn(Pen, doc, { seed: seed + 5, times: { still: 60, givesUp: 2500, back: 300 } });
  doc.at = BEFORE.length;
  let error = null, left = null;
  pen.on('left', (l) => (left = l));
  if (web) pen.agent.inBrowser = () => true;
  const jumps = [];
  const done = pen.write(mine, { speed: of([900, 2400, 4000]) }).catch((e) => (error = e));
  await until(() => pen.now || error);
  for (let i = of([1, 2, 3]); i > 0; i--) pen.steer('faster');
  if (steer) setTimeout(() => pen.steer(steer), 400 + some() * 1500);
  for (let i = of([1, 1, 2]); i > 0 && !error; i--) {
    const at = doc.text.length + 5 + some() * 60;
    await until(() => doc.text.length > at || !pen.now, 30000);
    await sleep(some() * 60);
    if (!pen.now) break;
    // Anywhere, or a few letters away, which looks most like his own place.
    const to = some() < 0.4 ? doc.at + of([-7, -3, -2, -1, 1, 2, 5]) : Math.floor(some() * doc.text.length);
    jumps.push(`at ${doc.text.length - BEFORE.length - theirs.length} from ${doc.at} to ${to}`);
    doc.at = Math.max(0, Math.min(doc.text.length, to));
    await sleep(2500);
  }
  await done;
  if (doc.slow) await until(() => !doc.queue.length);
  doc.end();
  return { doc, error, left, jumps, whole: doc.text === BEFORE + mine + theirs, theirs, mine };
}

/**
 * What is wrong with it, or ''. A letter that was taken and given back at once is no loss, and of two spaces side by side nobody can say whose is whose:
 * the text settles it. All that stood there has to stand there, in its order, and nothing is there twice when he says that he is done.
 */
function wrong({ doc, error, whole, theirs, mine, jumps }) {
  const about = `${jumps.join('; ')}; slow ${doc.slow}\n${doc.text}\n${error?.message || ''}`;
  if (whole) return '';
  if (!onlyAdded(doc.text, theirs, mine)) return `${doc.taken ? `“${doc.taken}” is taken from them` : 'it is not what it was'}. ${about}`;
  return error ? '' : `he takes it for finished. ${about}`; // else he has stopped, and there is no more than some letters of his too many
}

module.exports = { round, wrong, onlyAdded, sleep, until, BEFORE, AFTER, TEXT, LINES };
