'use strict';
// One step of what a tutorial video has shown: "learned s4 Set “Width” | 1200", or with the skill it belongs to in front,
// "learned <skill>/s4". The words are for whoever reads the list; how it is done is known to ../video/follow.js. Only Bob
// writes these lines, from a list the user has seen, so the model is told nothing of them.
const pack = (module.exports = {
  job: null, // (skill id or '') => { step(id, batch, value) }, from ../parts/video
  order: 67,
  ops: {
    learned: {
      hands: true,
      parse(rest) {
        const m = /^(?:([\w-]{1,60})\/)?(s\d{1,3})(?:\s+([^|]*))?(?:\|\s*(.*))?$/.exec(rest.trim());
        if (!m) throw new Error('learned needs a step of something that was learned from a video');
        return { of: m[1] || '', step: m[2], words: (m[3] || '').trim(), text: (m[4] || '').trim() };
      },
      describe: (cmd) => cmd.words.slice(0, 60) || 'The next step',
      async run(agent, cmd, { batch }) {
        const job = pack.job?.(cmd.of);
        if (!job) throw new Error('what was learned from that video is no longer there');
        await job.step(cmd.step, batch, cmd.text);
      },
    },
  },
});
