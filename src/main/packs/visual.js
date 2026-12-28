'use strict';
// They want to see something, and the words alone do not say how. What words do settle never gets this far, see
// ../parts/visual.js; this is for the rest, and for a wish to see something in the middle of a longer request.
const FORMS = { photos: 'refs', photo: 'refs', pictures: 'refs', build: 'build', plan: 'build', hologram: 'holo', holo: 'holo', '3d': 'holo', explain: 'explain', explanation: 'explain' };

module.exports = {
  order: 43,
  when: /\b(?:visuali[sz]e|visuals?|visually|picture (?:it|this|that|how|what)|illustrate|envision|mock-?up|looks? like|show (?:me|us) (?:what|how|why)|let me see|(?:build|construct|design) (?:me |us )?an? |(?:photos?|pictures?|images?|examples?) of|(?:in )?(?:more|greater) detail|go deeper)\b/i,
  section: `# Showing something
When they want to SEE it and the words leave open how, choose what makes it clearest, not what is easiest:
visual explain: WHAT     something that happens, works or follows from something else
visual hologram: WHAT    it has a shape, an inside or parts: a model in space
visual build: WHAT       they want to make it: its parts, in the order they go together
visual photos: WHAT      how the real thing looks
A drawn plan or numbers: \`diagram\`. What does not exist, a mood, a design: \`picture\`. "This" and "that" are your last answer, or what they point at: WHAT names it in full. "Show me my downloads" and building software are no pictures: just do them.`,
  ops: {
    visual: {
      quiet: true,
      parse(rest) {
        const m = /^\s*([a-z0-9]+)\s*:\s*(.+)$/is.exec(rest), form = m && FORMS[m[1].toLowerCase()];
        if (!form) throw new Error('visual needs one of explain, hologram, build or photos, a colon, and what to show: visual photos: craftsman houses');
        return { form, what: m[2].trim().replace(/^["“]|["”]$/g, '').slice(0, 160) };
      },
      describe: (cmd) => `${{ refs: 'Finding pictures of', build: 'Planning', holo: 'Building', explain: 'Preparing' }[cmd.form]} ${cmd.what.length > 50 ? `${cmd.what.slice(0, 49)}…` : cmd.what}`,
      async run(agent, cmd, { batch }) {
        if (!agent.visual) throw new Error('that is not available');
        const notes = [], r = await agent.visual.model(cmd.form, cmd.what, notes);
        // Nobody here knows it by heart: the model gets what it takes to make it itself.
        if (notes.length) return void batch.notes.push(notes.join('\n'));
        if (!r) throw new Error(`nothing was found for "${cmd.what}"; say so, or show it another way`);
        batch.notes.push(`It is on their screen now, which the screenshot does not show${r.answer ? `. Say about it: “${r.answer}”` : ''}. Do not show it again; finish with \`done\` unless there is more to do.`);
      },
    },
  },
};
