'use strict';
// Word, Excel, PowerPoint and classic Outlook from the inside; see ../office. What is certain is done here
// without the model: "make the selected text bold", "sum column B", "add a row with Tea, 4", "save this as PDF".
const path = require('path');
const { Office } = require('../office');
const { wishOf, cleaned } = require('../office/wishes');
const { list, short } = require('../undo/tell');
const pack = require('../packs/office');
const { told, spoken } = require('../office/slides-told');

const SLIDES = { recolour: 'Changing a colour in all slides', sizes: 'Setting the size of the titles', arrange: 'Lining these up', repair: 'Mending the slides', fit: 'Making the text fit', fonts: 'Changing the fonts' };

const HOW = { Sum: 'adds up to', Average: 'is on average', Max: 'is at most', Min: 'is at least' };
const amount = (n) => new Intl.NumberFormat('en', { maximumFractionDigits: 2 }).format(n);
const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

module.exports = (ctx, more = {}) => {
  const { app, agent, talk, input, onQuit } = ctx;
  const office = (pack.office = new Office({
    agent, input, documents: () => app.getPath('documents'), undo: () => ctx.parts.undo?.inside || null, ...more,
  }));
  agent.on('begin', () => office.begin());
  /** What some cells of the sheet in front read, by their addresses, for a look before "done"; see steps/believed.js. */
  agent.cells = async (at) => {
    if (office.front() !== 'excel') return null;
    const { text = '', more } = await office.ask('excel', 'read', { at }), [head = '', ...rows] = text.split('\n'), columns = head.split('\t'), out = new Map();
    for (const row of rows) row.split('\t').forEach((v, i, [n]) => i && out.set(`${columns[i]}${n}`, v));
    return more ? null : out;
  };

  /** @returns what to say, or null when the model should have a go at it */
  async function perform(key, wish, text) {
    office.now = { text, said: '' };
    const agreed = async (q) => (await agent.consent(q)).yes, done = (said, all = said + office.hint()) => ({ answer: all, voice: all });
    const { do: what, args = {} } = wish;
    office.begin();
    if (key === 'powerpoint' && what === 'check') {
      const r = await office.ask(key, what, args), said = spoken(r.found);
      return r.found.length ? { answer: `${said} Say “repair my slides” and I’ll mend what I safely can.\n\n${told(what, r, args, '').split('\n').slice(1, -1).map((l) => `- ${l}`).join('\n')}`, voice: said } : done(said);
    }
    if (key === 'powerpoint' && (SLIDES[what] || what === 'numbers')) {
      await agent.vet(SLIDES[what] || 'Adding slide numbers');
      const r = await office.ask(key, what, args), said = told(what, r, args, '').replace(/: slides fit\.$/, '. Say “make the text fit”.');
      if (what !== 'repair') return done(said);
      const count = r.did.length, left = r.left.length;
      return { answer: said, voice: `${count ? `I mended ${count === 1 ? 'one thing' : `${count} things`}.` : 'There was nothing that I could safely mend.'}${left ? ` ${left === 1 ? 'One thing is' : `${left} things are`} left for you to look at.` : ''}` };
    }
    if (what === 'pdf') {
      await agent.vet('Saving it as a PDF');
      const r = await office.pdf(key, { agreed });
      return done(r.denied ? 'I left the old file.' : `Saved as ${path.win32.basename(r.file)}, in ${path.win32.basename(path.win32.dirname(r.file)) || 'your documents'}.${r.missed?.length ? ` One thing: the total in ${r.missed[0].at} leaves out ${list(r.missed[0].left.map((l) => l.name || l.at))}, ${list(r.missed[0].left.map((l) => amount(l.value)))}.` : ''}`);
    }
    if (what === 'total') {
      const r = await office.ask(key, 'total', args), column = args.column === 'this column' ? 'This column' : args.column.length < 4 ? `Column ${args.column.toUpperCase()}` : short(args.column);
      return done(args.how === 'Count' ? `${column} has ${count(r.count, 'number')}.` : `${column} ${HOW[args.how]} ${amount(r.value)}.`);
    }
    if (what === 'about') {
      const r = await office.ask(key, 'read', {}), name = short(r.name);
      if (r.empty) return done(`${name} is empty.`);
      const head = r.head.filter(Boolean).slice(0, 6), sheets = r.sheets.length > 1 ? ` There are ${r.sheets.length} sheets: ${list(r.sheets.slice(0, 5))}.` : '';
      return done(`${name} has ${count(Math.max(0, r.rows - 1), 'row')} and ${count(r.columns, 'column')}: ${list(head)}.${sheets}`);
    }
    if (what === 'count') {
      const r = await office.ask(key, 'read', { part: 'outline' });
      return done(`${short(r.name)} has ${amount(r.words)} ${r.words === 1 ? 'word' : 'words'} on ${count(r.pages, 'page')}.`);
    }
    if (what === 'numbers' || what === 'contents') {
      await agent.vet(what === 'numbers' ? 'Adding page numbers' : 'Adding a table of contents');
      office.now.said = what === 'numbers' ? 'Every page has its number at the bottom now.' : 'The table of contents is in.';
      const r = await office.ask(key, what, args);
      return done(r.updated ? 'The table of contents is up to date.' : what === 'contents' ? `The table of contents is in, with ${count(r.headings, 'heading')}.` : office.now.said);
    }
    if (what === 'neat' || what === 'chart') {
      await agent.vet(what === 'chart' ? 'Adding a chart' : 'Tidying up the look');
      office.now.said = what === 'chart' ? 'The chart is beside your data.' : 'It has a clear head, number formats and fitting columns now.';
      const r = await office.ask(key, what, args);
      return done(what === 'chart' && r.title ? `Here’s ${short(r.title, 60)}, beside your data.${r.less ? ' I left the total out.' : ''}` : office.now.said);
    }
    if (what === 'clean') {
      await agent.vet(args.twice ? 'Taking out what is there twice' : 'Cleaning up the list');
      office.now.said = args.twice ? 'What was there twice is gone.' : 'The list is clean now.';
      const r = await office.ask(key, what, args);
      if (r.ask) return (await agreed(`${r.ask.charAt(0).toUpperCase()}${r.ask.slice(1)}?`)) ? done(cleaned(await office.ask(key, what, { ...args, sure: true }), args)) : done('I left it as it is.');
      return done(cleaned(r, args));
    }
    if (what === 'filldown' || what === 'copycolumn') {
      await agent.vet(what === 'filldown' ? 'Filling it down' : 'Copying the column');
      office.now.said = what === 'filldown' ? 'It’s filled down.' : 'The column is on the other sheet as well.';
      let r = await office.ask(key, what, args);
      if (r.ask) {
        if (!(await agreed(`${r.ask.charAt(0).toUpperCase()}${r.ask.slice(1)}?`))) return done('I left it as it is.');
        r = await office.ask(key, what, { ...args, sure: true });
      }
      if (what === 'filldown') return done(`Filled down ${count(r.n, 'row')}.${r.wrong ? ` ${count(r.wrong, 'cell')} ${r.wrong === 1 ? 'shows' : 'show'} an error now: ${list(r.errors.slice(0, 3))}.` : ''}`);
      return done(`“${short(r.title, 30)}” is on “${short(r.sheet, 31)}” now, in column ${r.column}, with ${count(r.rows, 'row')}.${r.formulas ? ' The formulas went as their results.' : ''}`);
    }
    if (what === 'totals') {
      await agent.vet('Adding a total');
      office.now.said = 'The total is below your data.';
      const r = await office.ask(key, what, args), some = r.sums.slice(0, 3).map(([name, v]) => `${short(name, 30)} ${typeof v === 'number' ? amount(v) : 'does not add up'}`);
      return done(`The total is in row ${r.row}: ${list(some)}.`);
    }
    if (what === 'sort') {
      const by = args.by.map((b) => `${/^(?:first|second|third|fourth|fifth|sixth|last|\d+\w\w) column$/i.test(b.column) ? 'the ' : ''}${b.column}${b.down ? ', descending' : ''}`).join(', then ');
      await agent.vet(`Sorting by ${by}`);
      office.now.said = `Sorted by ${by}.`;
      const r = await office.ask(key, what, args);
      if (!r.ask) return done(office.now.said);
      if (!(await agreed(`${r.ask.charAt(0).toUpperCase()}${r.ask.slice(1)}?`))) return done('I left it as it is.');
      await office.ask(key, what, { ...args, sure: true });
      return done(office.now.said);
    }
    if (what === 'hold' || what === 'filter') {
      await agent.vet(what === 'hold' ? 'Keeping the top row in view' : 'Showing all rows');
      office.now.said = what === 'hold' ? 'The top row stays in view now.' : 'All rows are showing.';
      await office.ask(key, what, args);
      return done(office.now.said);
    }
    await agent.vet(what === 'row' ? 'Adding a row' : 'Changing how it looks');
    office.now.said = what === 'row' ? `Added ${list(args.values)}.` : 'Done.';
    await office.ask(key, what, args);
    return done(office.now.said);
  }

  // After undo and the calendar, before what is selected goes to somebody else.
  talk.use({
    order: 25.01,
    match(text, { running, wasAsked }) {
      const key = running || wasAsked ? '' : office.front(), wish = key && wishOf(text, key);
      if (!wish) return null;
      return { care: 'certain', run: async () => {
        try {
          return await perform(key, wish, text);
        } catch (e) {
          if (e.code === 'nothing') return { answer: `${e.message.charAt(0).toUpperCase()}${e.message.slice(1)}.`, voice: 'That didn’t work.' };
          if (e.code) return null; // it is still on the screen, so it can be done there
          throw e;
        }
      } };
    },
  });
  onQuit?.(() => office.helper.end?.());
  return { inside: { office } };
};
