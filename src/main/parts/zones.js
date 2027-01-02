'use strict';
// “Call with Tokyo on Monday at nine, their time”: the hour of here is worked out on this PC, see ../tasks/zones.js, and then the calendar,
// the reminders and the alarms hear the sentence with that hour. What none of them understands goes to the model, which is told the hour.
// An hour of another place that is not certain is never taken for one of here.
const { elsewhere, asked } = require('../tasks/zones');
const { TaskSkill } = require('../tasks/skill');
const { Skill } = require('../connect/skill');

module.exports = (ctx) => {
  const { talk, agent } = ctx;
  let inside = false;
  /** Whoever keeps something for an hour. Questions and everything else are as they were. */
  const keeper = (text, info) => {
    inside = true;
    try {
      for (const s of [talk.daily?.calendar, ...talk.skills.filter((x) => x instanceof Skill || x instanceof TaskSkill)].filter(Boolean)) {
        const found = s.match(text, info);
        if (found && !found.passes) return found;
      }
      return null;
    } finally {
      inside = false;
    }
  };
  const told = (r, got) => (r?.answer && !/\?\s*$/.test(r.answer) && !got.same ? { ...r, answer: `${r.answer} That is ${got.theirs}.${got.odd}` } : r);
  const skill = {
    order: 0.57,
    match(text, info = {}) {
      if (inside || !(/\btime\b|\bwhat(?:['’]s| is)\b/i.test(text) || /\b[A-Z]{2,4}\b/.test(text))) return null;
      const answer = asked(text);
      if (answer) return { care: 'certain', run: () => ({ answer }) };
      const got = elsewhere(text);
      if (!got) return null;
      if (got.unsure) {
        // The same sentence as if it were the time here: had one of them done it, it would have been at the wrong hour.
        const wrong = keeper(text, { ...info, practice: undefined });
        return wrong ? { care: 'soon', passes: true, run: () => null } : null;
      }
      const found = keeper(got.text, info);
      return found ? { ...found, run: (...a) => { const r = found.run(...a); return r?.then ? r.then((x) => told(x, got)) : told(r, got); } } : null;
    },
  };
  talk.use(skill);
  agent.on('begin', ({ text = '', by } = {}) => {
    const got = !by && elsewhere(text);
    if (got?.at) agent.note(`Worked out on this PC for that date: ${got.theirs} is ${got.here} here.${got.odd} Use that hour, and name it as the time here`);
  });
  return { skill };
};
