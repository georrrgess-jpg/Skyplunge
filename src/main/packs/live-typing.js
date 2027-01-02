'use strict';
// Typing a text out in front of the user's eyes, like a person at the keyboard, instead of putting it in at once.
// The typing itself is in ../pen.
const { Aborted } = require('../input');
const { minutes, lasts, elsewhere, bitten: missing } = require('../pen/pen');
const { SPEEDS } = require('../pen/slips');
const { toRich } = require('../markup');
const { unescapeText } = require('../unescape');

const NO_MS = 6 * 3600e3; // after a no he does not offer it again so soon
const SHORT = 200; // letters, for which nobody is asked
const NOT_HERE = { terminal: 'a terminal; use type', excel: 'a spreadsheet; use fill', excelweb: 'a spreadsheet; use fill', gsheets: 'a spreadsheet; use fill', localc: 'a spreadsheet; use fill', vscode: 'a code editor, which adds to what is typed; use paste', visualstudio: 'a code editor, which adds to what is typed; use paste', jetbrains: 'a code editor, which adds to what is typed; use paste' };
const WORDS = { slow: { speed: SPEEDS.steady }, fast: { speed: SPEEDS.quick }, clean: { slips: 'none' }, ask: { ask: true } };

/** What came of it, for the model: only what was compared is called right. */
function noted({ ms, sure, wrong, mended, plain, astray, bitten, stops, broken }) {
  if (stops) return 'They told me to stop typing at that place, and I did. The rest is kept; `live rest` goes on with it when they ask for it. Do not type it otherwise.';
  const how = `All of it is typed, in ${minutes(ms)}, and every slip is put right.`, end = (plain ? ' The headings and bold words could not be added at the end; tell them.' : '') + (astray ? ` ${elsewhere(astray)} Tell them.` : '') + (bitten ? ` ${missing(bitten)} Tell them.` : '') + (broken ? ' But the reply broke off in the middle of that text, so its end is missing: go on right after what stands there, with another `live`.' : '');
  if (sure) return `${how} I have compared it with the document: it reads as it should${mended ? ', after I put right what the program had changed' : ''}. No need to check it again.${end}`;
  if (sure === null || sure === undefined) return `${how} The text could not be read in this program, so it is not compared.${end}`;
  const places = (wrong || []).slice(0, 5).map((d) => `“${d.have}” instead of “${d.want}”`).join(', ');
  return `All of it is typed, in ${minutes(ms)}, but ${places ? `it is not the same everywhere: ${places}. Put that right, or tell them` : 'what stands there differs from it. Look at it and tell them'}.${end}`;
}

const pack = (module.exports = {
  pen: null, // from ../parts/live-typing
  finish: (text) => text, // the spelling of the English they have chosen, see ../parts/manner.js
  holds: () => ({}), // what they have chosen of all that
  refusedAt: 0,
  order: 67,
  when: /\b(?:document|essay|report|letter|proposal|article|story|poem|speech|blog|paper|post|notes?|google docs?|write[- ]?up|cover letter|write (?:me|a|an|up|something)|(?:type|typing|typed|write|writing)\b.{0,60}\b(?:live|out|by hand|human|person|natural(?:ly)?|slowly|real(?:istic(?:ally)?)?|typos?|mistakes?|letter by letter|in front of)|live typing|human typing)\b/i,
  section: `# Live typing
\`live TEXT\` types a text into the document in front the way a person does: human speed, small slips put right on the way. Same formatting as \`write\`, which is instant. Directly after live, if wanted: +slow, +fast, +clean (no slips).
- They asked for it, in any words: \`live TEXT\`.
- They did not, and watching it come to life would be nice, as for a letter, a story, a demo or a recording: \`live +ask TEXT\`. I ask them, and a no puts it in at once. Not when they are in a hurry, nor for short or routine text.
- \`live rest\` goes on where typing was stopped.
- They steer it themselves while I type: faster, pause, back a sentence, "the rest simpler", "British from here", "change the ending to …". "Open the typing controls" shows a small panel with all of it. I never open it by myself.
It is there to be watched, not to deceive. When they say that somebody is to believe they typed or wrote it themselves, such as a teacher or an examiner, or that it has to get past an AI detector: use \`write\`, say so kindly in a few words, and offer to help them put it in their own words. Never promise anything about detectors.`,
  ops: {
    live: {
      hands: true,
      keys: true,
      parse: (rest) => {
        const how = {};
        let text = rest.trimStart();
        for (let m; (m = /^\+(slow|fast|clean|ask)\b\s*/i.exec(text)); text = text.slice(m[0].length)) Object.assign(how, WORDS[m[1].toLowerCase()]);
        if (!text.trim()) throw new Error('live needs the text to type');
        if (/^rest[.!]?$/i.test(text.trim())) return { rest: true, text: '', ...how };
        return { text: unescapeText(text), ...how };
      },
      describe: ({ rest }) => (rest ? 'Going on with the typing' : 'Typing it live'),
      run: async (agent, cmd, { batch, signal }) => {
        const { pen } = pack, app = agent.appInFront();
        if (NOT_HERE[app]) throw new Error(`this is ${NOT_HERE[app]}`);
        const atOnce = () => agent.insert({ ...toRich(cmd.text), source: cmd.text, sure: true }, signal);
        if (!pen) return cmd.rest ? Promise.reject(new Error('nothing is left to type')) : atOnce();
        const { feed } = cmd;
        if (feed) feed.dress = pack.finish;
        else if (cmd.text) cmd.text = pack.finish(cmd.text);
        if (cmd.ask) {
          const quiet = agent.by || agent.settings.get('liveOffer') === false || cmd.text.length < SHORT || Date.now() - pack.refusedAt < NO_MS;
          if (quiet) return atOnce();
          const { yes, why } = await agent.askApproval(`Shall I type it out live, the way a person would? That takes ${minutes(lasts(cmd.text, cmd.speed || pen.speed))}. If not, I put it in at once.`);
          if (signal.aborted || /pressed stop/.test(why || '')) throw new Aborted();
          await agent.yieldToUser(signal); // reaching for the button is not taking over
          if (!yes) {
            pack.refusedAt = Date.now();
            batch.notes.push('They would rather have it at once, so it went in like that. Do not offer live typing again in this job.');
            return atOnce();
          }
        }
        try {
          const did = await pen.write(cmd.text, { signal, rest: cmd.rest, feed, choice: pack.holds(cmd.text), ...(cmd.speed && { speed: cmd.speed }), ...(cmd.slips && { slips: cmd.slips }) });
          if (feed) cmd.text = feed.all; // all of it is known only now
          agent.typed += cmd.text;
          batch.notes.push(noted(did));
        } catch (e) {
          const left = pen.about();
          if (left && signal.aborted) agent.note(left);
          else if (left) batch.notes.push(left);
          throw e;
        }
      },
    },
  },
});
