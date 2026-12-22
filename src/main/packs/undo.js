'use strict';
// Lets the model take back a job, its own or the one before. "Undo everything you just
// did" by itself never gets here: ../parts/undo.js handles that on this PC.

const pack = (module.exports = {
  undo: null, // (how) => what came of it, from ../parts/undo
  order: 65,
  when: /\b(?:un-?do(?:ne)?|undid|redo|revert|restore|roll(?:ed)? back|took? .{0,30}\bback|(?:put|bring|get|change|set) .{0,40}\bback|(?:like|how|as|the way) (?:it|they|things) (?:was|were)|by mistake|messed|wrong (?:file|folder|place|one)s?)\b/i,
  section: `# Taking back
\`undo\` takes back all that your last job changed in files, documents, tasks and settings, or what this one has changed so far, and says what it could not. \`undo check\` only tells, \`undo redo\` does it again. Surer than ctrl+z for more than one step.`,
  ops: {
    undo: {
      quiet: true,
      parse: (rest) => {
        const how = rest.trim().toLowerCase().replace(/[.!]$/, '');
        if (/^(?:check|try|preview)$/.test(how)) return { how: 'check' };
        if (/^(?:redo|again|undo)$/.test(how)) return { how: 'redo' };
        if (/^(?:|last|last job|job|all|everything|it|that)$/.test(how)) return { how: 'undo' };
        throw new Error('undo stands alone, or with check or redo. For one step in a program: key ctrl+z');
      },
      describe: ({ how }) => (how === 'check' ? 'Looking at what I did' : how === 'redo' ? 'Doing it again' : 'Taking it back'),
      run: async (agent, { how }, { batch }) => {
        if (!pack.undo) throw new Error('that is not possible here');
        batch.notes.push(await pack.undo(how, batch));
        if (how !== 'check') batch.touched = true; // windows may have closed, and text gone
      },
    },
  },
});
