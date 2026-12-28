'use strict';
// "Something cosy for my café": a mood, and no collection has pictures by mood. For such a wish alone one short question
// goes to the model: which plain things would one look for? What it answers is only ever used as words to search with.
const { cap } = require('./words');
const { RUDE } = require('./say');

const WAIT_MS = 4500;
const BRIEF = `Somebody wants pictures as references, and says it vaguely. Name what to look for in a photo archive that only understands plain names of things.
{"title":"2 to 4 words for the board","searches":["3 searches of 2 to 3 plain English words each, all different: things, rooms, materials or places one can photograph"],"kind":"photo" or "drawing" or ""}`;

const words = (s) => (typeof s === 'string' ? s.replace(/[^\p{L}\p{N} '-]/gu, ' ').replace(/\s+/g, ' ').trim() : '');
const fair = (s) => s.length > 2 && s.length < 48 && s.split(' ').length < 7 && !RUDE.test(s);

/** @returns the plan with better words in it, or as it was when nothing useful came in time */
async function think(once, plan, wish, { signal } = {}) {
  const stop = AbortSignal.any([AbortSignal.timeout(WAIT_MS), ...(signal ? [signal] : [])]);
  const got = await once.data(BRIEF, { wish: String(wish).slice(0, 200) }, 'What should be looked for?', { signal: stop }).catch(() => null);
  const searches = [...new Set((Array.isArray(got?.searches) ? got.searches : []).map(words).filter(fair))].slice(0, 3), title = words(got?.title);
  if (searches.length < 2) return plan;
  return { ...plan, title: fair(title) ? cap(title) : plan.title, main: searches[0], mains: searches, photo: searches, drawing: searches.map((s) => `${s} illustration`), kind: plan.kind || (['photo', 'drawing'].includes(got.kind) ? got.kind : ''), thought: true };
}

module.exports = { think, BRIEF };
