'use strict';
// "Open it in Google Slides", "put that deck into Canva", "open the presentation in PowerPoint": the deck that Bob made last
// goes into the program they want it in. How is in ../craft/slides/into.js; what has to be done on the screen becomes a job there.
//
//   ctx.parts.slides.into('google', { id })   the deck with this id on the shelf, or the last one
const fs = require('fs');
const { voice } = require('../daily/common');
const { into, NAMES } = require('../craft/slides/into');

const HOUR = 3600e3, FRESH_MS = HOUR, KNOWN_MS = 7 * 24 * HOUR; // “it” is what was made just now, “the deck” may be of this week
const POLITE = /^(?:(?:hey|ok(?:ay)?|now|and|then|also|great|nice|perfect|thanks|cool|please|just|bob)[,! ]+)*(?:(?:can|could|would|will) you (?:please )?)?|(?:[, ]+(?:please|for me|now|instead|too|as well|thanks|thank you|bob))*[\s.!?]*$/gi;
const IT = '(it|this|that|them|(?:the|my|this|that|your|our)(?: new| finished| last)? (?:deck|presentation|slides?|slide ?show|slide ?deck|pptx|power ?point(?: file| presentation)?)(?: (?:you|we|that you|that we)(?:[’\']ve| have)? (?:just )?made)?|[“"][^“”"]{2,80}[”"])';
const PLACE = '(?:the |my )?(google slides?|google drive|canva|(?:microsoft |ms )?power ?point)(?: website| app)?';
const WISH = new RegExp(`^(?:open|put|bring|move|send|import|upload|load|copy|get|show(?: me)?|convert|turn|export|transfer) ${IT}(?: up| over)? (?:in|into|to|on|with|inside|as) (?:a )?${PLACE}(?: (?:presentation|deck|design|file))?$`, 'i');

/** @returns { where, what } or null */
function wishOf(text) {
  const m = WISH.exec(text.trim().replace(POLITE, '').trim());
  if (!m) return null;
  return { what: m[1].toLowerCase(), where: /canva/i.test(m[2]) ? 'canva' : /power/i.test(m[2]) ? 'powerpoint' : 'google' };
}

module.exports = (ctx, ways = {}) => {
  const { agent, talk } = ctx, { jobs } = talk;

  /** The deck that is meant, or null when it is not one of Bob's, as the one that they have open themselves. */
  function meant(what, now = Date.now()) {
    const all = ctx.parts.craft?.list?.() || [], decks = all.filter((p) => p.tool === 'slides' && p.files?.length), last = decks[0], name = /^[“"](.+)[”"]$/.exec(what)?.[1];
    if (!last) return null;
    if (name) return decks.find((p) => p.title.toLowerCase() === name) || null;
    // “It” is whatever came last, and that may be a song.
    if (/^(?:it|this|that|them)$/.test(what)) return all[0] === last && now - last.at < FRESH_MS ? last : null;
    return now - last.at < (/ (?:you|we|that) /.test(what) ? Infinity : /^(?:my|this|our) /.test(what) ? FRESH_MS : KNOWN_MS) ? last : null;
  }
  const fileOf = (p) => p.files.find((f) => /\.pptx$/i.test(f.path))?.path || '';

  /** @returns { answer } at once; the way into a Google account goes on beside everything else */
  async function bring(where, { id = '', text = '', project = null } = {}) {
    const p = project || (id ? ctx.parts.craft?.get(id) : meant('the deck')), file = p && fileOf(p);
    if (!p) return { answer: 'I have made no presentation yet. Tell me what it should be about.' };
    if (!file || !fs.existsSync(file)) return { answer: `“${p.title}” isn’t where I put it any more.` };
    const how = { file, title: p.title, where, ctx, ...ways }, wish = text || `Put “${p.title}” into ${NAMES[where]}`;
    if (where === 'google' && (ways.accounts?.() || ctx.parts.connections?.accounts?.('drive') || []).length) {
      const job = jobs.aside(wish, { title: `${p.title} in Google Slides`, kind: 'craft', work: async (it, signal) => {
        const got = await into({
          ...how, signal, step: (s) => { it.detail = s; (it.steps ||= []).push(s); jobs.show(); },
          consent: ways.consent || ((q) => jobs.duringWait(it, signal, () => (ctx.parts.crew?.ask ? ctx.parts.crew.ask(q, signal, it) : agent.consent(q).then((a) => a.yes)))),
        });
        if (got.task) byHand(p, where, got);
        if (got.url) it.changed = true;
        return got.said + (got.url ? `\n\n${got.url}` : '');
      } });
      return { spent: job.spent, answer: `I’ll put “${p.title}” into Google Slides.` };
    }
    try {
      const got = await into(how);
      if (got.task) byHand(p, where, got);
      return { answer: got.said };
    } catch (e) {
      if (['Trouble', 'ComError'].includes(e.name) || e.code) return { answer: e.message };
      throw e;
    }
  }
  /** What needs the window goes to the one who works there, with the steps, and waits for its turn. */
  function byHand(p, where, { task }) {
    return jobs.lineUp(`Put my presentation “${p.title}” into ${NAMES[where]}`, { title: `${p.title} in ${NAMES[where]}`, note: `[How to do the next job, as it goes best:\n${task}]` });
  }

  voice(talk, 'slides', {
    order: 7.154, brief: 'open a presentation he made in Google Slides, Canva or PowerPoint',
    match(text, info = {}) {
      if (info.wasAsked || info.practice) return null;
      const wish = wishOf(text), project = wish && meant(wish.what);
      return project ? { care: 'certain', run: () => bring(wish.where, { text, project }) } : null;
    },
  });
  return { into: bring, wishOf };
};
module.exports.wishOf = wishOf;
