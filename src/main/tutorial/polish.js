'use strict';
// Makes the words of a tutorial nicer. Only words go to the model, never a picture, and what looks like a secret stays here.
const { blot } = require('../memory/secrets');

const BRIEF = `You edit a step-by-step tutorial for people who have never done it. For every step you give a short heading that is an instruction, and one or two spoken sentences for the narrator: warm, plain, concrete, saying what to do and, where it is clear from the steps, why. Never invent buttons, places, reasons or results that the steps do not show. Keep every name in “quotes” exactly as it is, with its quotes, in the heading. Say what the user said in "note" in good words. No numbers of steps, no "simply" or "just", no emoji, no dashes between clauses.
Shape: {"title": "How to …", "intro": "one sentence on what one can do afterwards", "steps": [{"title": "…", "say": "…"}]} with exactly as many steps, in the same order.`;

const names = (s) => s.match(/“[^”]+”/g) || [];
const line = (v, most) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, most) : '');

/** @param once ../text/once.js  @returns { title, intro, steps } with the new words, or null when nothing fit came back */
async function polish(once, t, signal) {
  const words = { title: t.title, steps: t.steps.map((s) => ({ do: blot(s.title), in: s.place || undefined, note: s.say && s.say !== `${s.title}.` ? blot(s.say) : undefined })) };
  const got = await once.data(BRIEF, { tutorial: JSON.stringify(words) }, 'Write the words of this tutorial.', { signal });
  if (!Array.isArray(got?.steps) || got.steps.length !== t.steps.length) return null;
  return {
    title: line(got.title, 90) || t.title, intro: line(got.intro, 240),
    steps: t.steps.map((s, i) => {
      const title = line(got.steps[i]?.title, 200), say = line(got.steps[i]?.say, 500);
      // What it is called on the screen is what they will look for, so a heading without it is not taken.
      return { ...s, title: title && names(s.title).every((n) => title.includes(n)) ? title : s.title, say: say || s.say };
    }),
  };
}

module.exports = { polish };
