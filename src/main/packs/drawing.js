'use strict';
// Diagrams, charts and infographics on the board. The model writes a few lines;
// laying out, painting and changing them happens on this machine.

const need = (agent) => {
  if (!agent.sketch) throw new Error('the board is not available');
  return agent.sketch;
};

const ACTS = { copy: 'copy', 'copy svg': 'copysvg', save: 'save', 'save svg': 'savesvg', close: 'close', bigger: 'bigger', smaller: 'smaller', left: 'left', right: 'right', center: 'center', dark: 'dark', light: 'light' };

const diagram = {
  quiet: true,
  parse: (rest) => {
    if (!rest.trim()) throw new Error('diagram needs a kind and a title, such as "diagram flow Coffee order", and lines starting with "| "');
    return { head: rest.trim(), end: rest.trim() === 'end' };
  },
  describe: (cmd) => (cmd.end ? '' : /^edit\b/i.test(cmd.head) ? 'Changing the diagram' : 'Drawing it out'),
  run: async (agent, cmd, { batch }) => {
    const sketch = need(agent);
    if (!cmd.end) return sketch.begin(cmd.head);
    for (const p of sketch.finish()) batch.notes.push(`Diagram: ${p}.`);
  },
};

module.exports = {
  order: 40,
  when: /\b(?:draw|sketch|diagram|flow ?charts?|charts?|graphs?|plot|mind ?maps?|org ?charts?|timeline|infographics?|visuali[sz]e|visuali[sz]ation|venn|gantt|roadmap|swot|matrix|pyramid|funnel|pie|architecture|compare|comparison|explain|overview|show me|illustrate|board|map out|lay out|break ?down)\b/i,
  brief: `
diagram KIND TITLE     draws a diagram, chart or infographic on a board over the screen, from the lines after it, each starting with "| ". "diagram edit" changes the one there: "| + line", "| - words", "| old => new", or another KIND
board copy             the board: copy (then key ctrl+v pastes it), save, close, bigger, left, right, dark, light`,
  section: `# Diagrams
To explain, compare, plan or show numbers. KIND: flow, net, mind, tree, sequence, timeline, cycle, steps, pyramid, funnel, venn, matrix, swot, table, gantt, bar, stacked, line, area, donut, scatter, progress, kpi, parts, or info for an infographic.
| In stock? -> Make it: yes
| Q1: $1.2M, $1.5M   under   | series: 2024, 2025
| Parent or group or date: one, two
info takes "| 41% work at home", "| donut Drinks: Tea 65, Milk 35", "| Tip: text". After a name: @icon, +colour. Real figures need "| source: ...".`,
  ops: {
    diagram,
    '|': {
      quiet: true,
      parse: (rest) => ({ text: rest }),
      describe: () => '',
      run: async (agent, cmd) => cmd.text.trim() && need(agent).add(cmd.text),
    },
    board: {
      quiet: true,
      parse: (rest) => {
        const act = ACTS[rest.trim().toLowerCase().replace(/\s+/g, ' ').replace(/^(copy|save) (?:as )?(?:png|picture|image)$/, '$1').replace(/ as /, ' ')];
        if (!act) throw new Error(`board can ${Object.keys(ACTS).join(', ')}`);
        return { act };
      },
      describe: (cmd) => ({ copy: 'Copying the picture', save: 'Saving the picture' })[cmd.act] || '',
      run: async (agent, cmd, { batch }) => {
        const { board } = need(agent);
        if (!board.current()) throw new Error('there is nothing on the board');
        if (cmd.act === 'copy') await board.copy();
        else if (cmd.act === 'copysvg') await board.copy(null, 'svg');
        else if (cmd.act === 'save' || cmd.act === 'savesvg') batch.notes.push(`Saved to ${await board.save(null, cmd.act === 'save' ? 'png' : 'svg')}.`);
        else if (cmd.act === 'close') board.close();
        else if (cmd.act === 'dark' || cmd.act === 'light') board.look(cmd.act === 'dark');
        else board.view(cmd.act);
      },
    },
  },
};
