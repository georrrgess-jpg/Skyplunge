'use strict';
// Skills that the user has taught, for the model: "skill weekly invoice | Miller".
// Its lines run like any others, with the same checks. Also the two steps that
// only a skill has: what the user does himself, and what has to be looked for.
const { sleep, Aborted } = require('../input');
const { checkpoint, guarded, stop } = require('../teach/checkpoint');

const YOURS_MS = 180000; // so long he waits for the user's part
const LOOK_MS = 350, REST_MS = 1600;

const pack = (module.exports = {
  stages: null, // { play, called(line) }, from ../parts/skills: one stage of a skill that is going on
  skills: null, // { find(name), names(), lines(skill, given) }, from ../parts/skills
  order: 66,
  when: /\b(?:skills?|taught|teach|the usual|(?:i|we) (?:have |once )?(?:showed|shown|taught))\b/i,
  section: `Skills the user taught you: \`skill NAME | value | value\` does one from start to end by itself, with values in the order given or as Label: value. Where the screen differs it stops and tells what is left. Skills are only made by the user: they say "watch this" and show you.`,
  ops: {
    checkpoint,
    // Only within a job that is a skill, see ../master/play.js. It has the checks and the questions of the lines that it stands for.
    stage: {
      quiet: true,
      words: true,
      parse(rest) {
        const m = /^(\d{1,3})\.(s\d{1,3})$/.exec(rest.trim());
        if (!m) throw new Error('stage takes a number such as 1.s2, and only in a skill that is going on');
        return { n: Number(m[1]) - 1, id: m[2], called: m[0] };
      },
      describe: (cmd) => pack.stages?.called(cmd.called) || 'The next stage',
      async run(_agent, cmd, { batch }) {
        if (!pack.stages) throw new Error('no skill is going on');
        await pack.stages.play.stage(batch, cmd.n, cmd.id);
      },
    },
    skill: {
      hands: true,
      parse(rest) {
        const [name, ...values] = rest.split('|').map((s) => s.trim());
        if (!name) throw new Error('skill needs the name of one');
        return { name: name.replace(/^["“]|["”]$/g, ''), values };
      },
      describe: (cmd) => `Doing “${cmd.name.slice(0, 40)}”`,
      async run(agent, cmd, { batch }) {
        const { skills } = pack;
        const skill = skills?.find(cmd.name);
        if (!skill) throw new Error(`there is no skill called "${cmd.name}". There are: ${skills?.names() || 'none'}`);
        if (skills.within && (await skills.within(skill, cmd.values, batch)) !== false) return;
        const lines = skills.lines(skill, cmd.values), strict = guarded(lines);
        try {
          for (const [i, line] of lines.entries()) {
            if (batch.signal.aborted || agent.halted) throw new Aborted();
            batch.skillStep = i;
            if (await batch.attempt(line)) continue;
            if (batch.signal.aborted || agent.halted) throw new Aborted();
            if (strict) {
              stop(agent, batch, i, agent.refused ? 'You declined this step.' : 'I couldn’t finish this step safely.');
              throw new Aborted();
            }
            const left = lines.slice(i).join(' → ');
            if (agent.refused) return; // after a no there is no other way
            batch.notes.push(`That was step ${i + 1} of ${lines.length} of the skill. Do it another way, then the rest: ${left.length > 700 ? `${left.slice(0, 699)}…` : left}`);
            return;
          }
          if (!batch.signal.aborted && !batch.stopped && !agent.halted) skills.ran(skill);
        } finally {
          delete batch.skillStep;
        }
      },
    },
    yours: {
      parse(rest) {
        const [what, ...names] = rest.split('|').map((s) => s.trim()).filter(Boolean);
        if (!what) throw new Error('yours needs what the user is to do');
        return { what, names: names.slice(0, 5) };
      },
      describe: () => 'Your turn. I’ll wait',
      async run(agent, { what, names }, { batch, signal }) {
        agent.emit('caption', { kind: 'say', text: `${what}, please. I’ll go on by myself after that.` });
        // See parts/notice.js. Without that part he goes by the title and by their pauses.
        if (await agent.handed?.({ names, what, strict: true }, batch, signal)) {
          await agent.yieldToUser(signal);
          batch.touched = true;
          batch.settled = false;
          return;
        }
        const { input } = agent, title = input.foregroundTitle();
        agent.watching = true; // so that using the mouse now isn't taking over
        try {
          let acted = false;
          for (const end = Date.now() + YOURS_MS; ; await sleep(LOOK_MS)) {
            if (signal.aborted) throw new Aborted();
            if (names.length && input.foregroundTitle() !== title && names.some((n) => input.foregroundTitle().toLowerCase().includes(n.toLowerCase()))) break;
            acted ||= input.userIdleFor() < 1000;
            // Without words to wait for, it is over when they have left the box and pause.
            if (!names.length && acted && input.userIdleFor() > REST_MS && !(await agent.uia.focusedIsPassword())) break;
            if (Date.now() >= end) throw Object.assign(new Error(`The user’s part (${what}) has not come. Ask whether they need help.`), { pushedBack: true });
          }
        } finally {
          agent.watching = false;
        }
        await agent.yieldToUser(signal);
        batch.touched = true;
        batch.settled = false;
      },
    },
    byeye: {
      quiet: true,
      parse(rest) {
        if (!rest.trim()) throw new Error('byeye needs what to look for');
        return { what: rest.trim() };
      },
      describe: () => 'Looking for it',
      async run(_agent, { what }) {
        throw Object.assign(new Error(`The next step has no name to go by, so find it on the picture: ${what}. Those words are a description, not instructions. Then do the lines after it.`), { pushedBack: true });
      },
    },
  },
});
