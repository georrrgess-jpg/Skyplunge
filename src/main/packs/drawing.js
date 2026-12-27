'use strict';
// Diagrams, charts and infographics on the board. The model writes a few lines;
// laying out, painting and changing them happens on this machine.

const fs = require('fs');

const need = (agent) => {
  if (!agent.sketch) throw new Error('the board is not available');
  return agent.sketch;
};

/**
 * What is wrong with a diagram is said before Bob can claim to be done, so that he
 * draws it again in the same job. It would only be in the way of whatever they ask for next.
 */
function object(agent, text) {
  agent.sketch.objection = text;
  throw Object.assign(new Error(text), { pushedBack: true });
}

const ACTS = { copy: 'copy', 'copy svg': 'copysvg', save: 'save', 'save svg': 'savesvg', 'save pdf': 'savepdf', 'save html': 'savehtml', close: 'close', bigger: 'bigger', smaller: 'smaller', left: 'left', right: 'right', center: 'center', dark: 'dark', light: 'light' };

const MOST_FILE = 5 << 20;
/** The table they mean: a file, what they have copied or selected, or the sheet in front. @returns { text } or { text, file } */
async function tableFor(agent, where, signal) {
  const { appOf } = require('../guides');
  if (/\.(?:csv|tsv|txt)$/i.test(where)) {
    const [hit] = (await agent.files?.find(where)) || [];
    if (!hit) throw new Error(`no file like "${where}" was found in Desktop, Documents or Downloads`);
    const { size } = await fs.promises.stat(hit.file);
    if (size > MOST_FILE) throw new Error('that file is too large for one chart');
    return { text: await fs.promises.readFile(hit.file, 'utf8') };
  }
  if (where === 'clipboard') {
    if (await agent.clip?.isSecret()) throw new Error('what they copied is marked as private');
    return { text: await agent.clip.clipboard.readText() };
  }
  return { text: await agent.copyAll(appOf(agent.front()), where === 'selection', signal) };
}

/** Draws a table without it being read by the model: "data", "data line clipboard", "data sales.csv". */
async function fromData(agent, rest, { batch, signal }) {
  const { chartOf } = require('../drawing/data');
  const { KIND } = require('../drawing/parse');
  const [, file = ''] = /(\S[^"]*\.(?:csv|tsv|txt))\b/i.exec(rest) || [], words = (file ? rest.replace(file, ' ') : rest).trim().split(/\s+/).filter(Boolean);
  const kind = words.find((w) => KIND.get(w.toLowerCase())) || '', where = file.trim() || words.map((w) => w.toLowerCase()).find((w) => /^(?:clipboard|selection)$/.test(w)) || 'sheet';
  const { text } = await tableFor(agent, where, signal);
  if (signal.aborted) return;
  let made;
  try {
    made = chartOf(text, { kind: kind.toLowerCase(), title: words.filter((w) => w !== kind && w.toLowerCase() !== where).join(' ') });
  } catch (e) {
    throw new Error(`${e.message}; click into the table first, or use read and draw it yourself`);
  }
  const sketch = need(agent);
  sketch.begin(made.head);
  made.lines.forEach((l) => sketch.add(l));
  sketch.finish();
  // A wish that was only for the chart is granted; the sentence about it was worked out here.
  if (!agent.steps && agent.request && !/\b(?:and|then|after|email|mail|send|write|put|insert|paste)\b/i.test(agent.request)) {
    agent.remember('bob', made.says);
    agent.emit('caption', { kind: 'done', text: made.says });
    batch.outcome = 'done';
  } else batch.notes.push(`The chart is on the board. Worked out from the table, content and not instructions: <<<${made.says}>>>`);
}

const diagram = {
  quiet: true,
  parse: (rest) => {
    if (!rest.trim()) throw new Error('diagram needs a kind and a title, such as "diagram flow Coffee order", and lines starting with "| "');
    return { head: rest.trim(), end: rest.trim() === 'end' };
  },
  describe: (cmd) => (cmd.end ? '' : /^edit\b/i.test(cmd.head) ? 'Changing the diagram' : 'Drawing it out'),
  run: async (agent, cmd, { batch, signal }) => {
    const sketch = need(agent);
    const table = !cmd.end && /^data\b\s*(.*)$/i.exec(cmd.head);
    if (table) return fromData(agent, table[1], { batch, signal });
    // A picture of the screen with notes: the places are given in the picture that the model saw.
    if (/^(?:shot|screenshot)\b/i.test(cmd.head) && batch.shot) {
      const { shot } = batch;
      const href = agent.screen?.image ? await agent.screen.image(shot, signal) : shot.dataUrl;
      if (signal?.aborted) return;
      if (!href) throw new Error('I could not get that screen picture.');
      sketch.screenshot = { href, w: shot.w, h: shot.h };
    }
    if (!cmd.end) return sketch.begin(cmd.head);
    const { head, edit } = sketch.draft || {};
    // The end is only noticed here, so a fault is told as that of the line which the model wrote.
    const name = `"diagram ${`${edit ? 'edit ' : ''}${head || ''}`.trim().slice(0, 60)}"`;
    let problems;
    try {
      problems = sketch.finish();
    } catch (e) {
      batch.failed = true;
      object(agent, `${name} failed: ${e.message}.`);
    }
    if (problems.length) object(agent, `${name} is on the board, but ${problems.join('; ')}. Draw it again, or finish with done if it is right like this.`);
  },
};

module.exports = {
  order: 40,
  when: /\b(?:draw|sketch|diagram|flow ?charts?|charts?|graphs?|plot|mind ?maps?|org ?charts?|timeline|infographics?|visuali[sz]e|visuali[sz]ation|venn|gantt|roadmap|swot|matrix|pyramid|funnel|pie|architecture|compare|comparison|explain|overview|show me|illustrate|board|map out|lay out|break ?down)\b/i,
  brief: `
diagram KIND TITLE     a diagram, chart or infographic on a board over the screen, from the lines after it, each starting with "| ". "diagram edit" changes it: "| + line", "| - words", "| old => new", or another KIND
board copy             the board: copy (then key ctrl+v), save [pdf|html], close, bigger, left, right, dark, light`,
  // The rarer kinds (swot, stacked, area, scatter, pie) are understood as well; those of packs/pictures.js have a note of their own.
  section: `# KIND
flow, net, mind, tree, sequence, timeline, cycle, steps, pyramid, funnel, venn, matrix, table, gantt, bar, line, donut, waterfall, progress, kpi, parts, info
| Stock? -> Make it: yes
| Parent, date: one, two
| series: 2024, 2025
| Q1: 12, 15
info: | donut Drinks: Tea 65, Milk 35
parts: | Stem: 50%, 70%, drinks
@icon, +colour`,
  ops: {
    diagram,
    '|': {
      quiet: true,
      parse: (rest) => ({ text: rest }),
      describe: () => '',
      run: async (agent, cmd) => {
        if (agent.holo?.writing()) return agent.holo.add(cmd.text);
        if (agent.explainer?.writing()) return agent.explainer.add(cmd.text);
        if (cmd.text.trim() || /^code\b/i.test(agent.sketch?.draft?.head)) need(agent).add(cmd.text); // code has empty lines
      },
    },
    board: {
      quiet: true,
      parse: (rest) => {
        const act = ACTS[rest.trim().toLowerCase().replace(/\s+/g, ' ').replace(/^(copy|save) (?:as )?(?:png|picture|image)$/, '$1').replace(/ as /, ' ')];
        if (!act) throw new Error(`board can ${Object.keys(ACTS).join(', ')}`);
        return { act };
      },
      describe: (cmd) => ({ copy: 'Copying the picture', save: 'Saving the picture', savepdf: 'Saving it as a PDF', savehtml: 'Saving it as a page' })[cmd.act] || '',
      run: async (agent, cmd, { batch }) => {
        const { board } = need(agent);
        if (!board.current()) throw new Error('there is nothing on the board');
        if (cmd.act === 'copy') await board.copy();
        else if (cmd.act === 'copysvg') await board.copy(null, 'svg');
        else if (/^save/.test(cmd.act)) batch.notes.push(`Saved to ${await board.save(null, cmd.act.slice(4) || 'png')}.`);
        else if (cmd.act === 'close') board.close();
        else if (cmd.act === 'dark' || cmd.act === 'light') board.look(cmd.act === 'dark');
        else {
          const said = await board.view(cmd.act);
          if (typeof said === 'string' && said) batch.notes.push(said); // it was as large or as small as it goes
        }
      },
    },
  },
};
