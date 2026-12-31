'use strict';
// The file tools: PDFs, pictures, spreadsheets, zips and what fills the disk, on this PC and without a program being
// opened. The pieces are in ../toolkit; this puts them together with the rest of Bob.
const path = require('path');
const { Darkroom } = require('../toolkit/darkroom');
const { Found, meant } = require('../toolkit/found');
const { Toolkit } = require('../toolkit/toolkit');
const { ToolSkill } = require('../toolkit/skill');
const { explorer, arrange } = require('../toolkit/explorer');
const { Errands } = require('../toolkit/errands');
const { throughWindows } = require('../toolkit/wic');
const { asPdf } = require('../toolkit/letters');
const { pick } = require('../undo/pick');

module.exports = (ctx) => {
  const { talk, agent, files, shell, home, listen, makeWindow, send, onQuit } = ctx;
  // Reached when they are needed, as undo and the windows are known by parts that start after or before this one.
  const inside = () => ctx.parts.undo.inside, look = () => ctx.parts.spaces?.look;
  const darkroom = ctx.toolkit?.darkroom || new Darkroom({ makeWindow, send, listen });
  const bench = ctx.toolkit?.bench || require('../toolkit/bench')({
    ...Object.fromEntries(['shrink', 'pdfopen', 'pdfpage', 'pdfdots', 'pdfclose'].map((name) => [name, (args) => darkroom[name](args)])),
    pdfread: require('../pdf/reading').reading({ darkroom, reader: () => ctx.parts.ocr?.reader }),
  });
  let skill;
  const found = new Found({
    files, get where() { return inside().where; }, last: () => skill.fresh(),
    windows: () => look()?.windows() || [], shown: async (w) => (await look()?.shown(w)) || '', explorer: ctx.toolkit?.explorer || explorer,
  });
  const toolkit = new Toolkit({
    get review() { return ctx.parts.review; },
    found, bench, darkroom, get where() { return inside().where; }, throughWindows: ctx.toolkit?.throughWindows || throughWindows, letters: ctx.toolkit?.letters || asPdf, workshop: (file, how) => ctx.parts.pdf.workshop(file, how),
    disk: (journal) => new (require('../undo/disk').Disk)({ where: Object.assign(Object.create(inside().where), { last: null }), ...journal }),
    words: (file) => ctx.parts.ocr.skill.document(file),
    roots: async () => {
      const { where } = inside(), { home: _, ...known } = where.known(), all = [...Object.values(known), ...where.cloud].map((d) => path.resolve(d));
      return [...new Set(all)].filter((d) => !all.some((o) => o !== d && d.startsWith(o + path.sep)));
    },
  });
  const open = (at) => (shell.openPath ? shell.openPath(at) : shell.showItemInFolder(at));
  const errands = new Errands({
    toolkit, found, get where() { return inside().where; }, arrange: ctx.toolkit?.arrange || arrange,
    sticks: async () => (await (ctx.hardware || require('../pc/hardware')).sticks()) || [], open,
  });
  skill = new ToolSkill({ errands, toolkit, found, talk, agent, files, shell, get journal() { return inside().journal; }, takeBack: () => inside().takeBack(), changed: () => home?.tell('history', {}) });
  talk.use(skill);
  listen(() => ctx.windows?.().island, 'island:files', ({ paths, alone } = {}) => Array.isArray(paths) && (ctx.parts.lacking?.dropped(paths) || skill.given(paths, !!alone)));

  // --- for the model ------------------------------------------------------------------------------------
  /**
   * A line of the model's.
   * @param wish what settle() of ../packs/toolkit.js makes of it  @param said the files, as it wrote them
   * @param journal { note(step), mark(step, more) } of the job it belongs to
   * @returns what came of it: { known, files, card, show }, or null after a no
   */
  const work = async (wish, said, { signal, ask, check, journal, say }) => {
    const { where } = inside();
    if (said === 'selected' || said === 'made' || !said) wish.what = said === 'made' ? { ...meant('them'), it: true } : said ? { ...meant('these'), kind: 'file', ext: /./ } : null;
    else if (['twins', 'room', 'tidy'].includes(wish.do)) wish.in = said.replace(/[\\/]+$/, '').toLowerCase() in where.known() ? said.replace(/[\\/]+$/, '').toLowerCase() : said;
    else {
      const list = await pick(said, where, null);
      if (!list.length) throw new Error(`no files fit "${said.slice(0, 80)}"`);
      wish.files = list.map((f) => f.file);
    }
    const got = await toolkit.do(wish, { signal, ask, check, log: journal, say });
    return got && { known: got.known || got.said, files: got.files, card: skill.told(got).card, show: got.show, reused: got.reused };
  };
  require('../packs/toolkit').tools = async (wish, said, { signal, ask, check }) => {
    const now = inside(), journal = { note: (s) => now.journal.step(now.current(), s), mark: (s, m) => now.journal.mark(now.current(), s, m) };
    const got = await work(wish, said, { signal, ask, check, journal, say: (more) => agent.running && agent.emit('state', 'acting', more) });
    if (got?.files.length) {
      const made = got.files.find((f) => !got.reused?.includes(f));
      if (made) talk.emit('made', { file: got.show || made, card: got.card });
      const rows = [...(card?.rows || []), ...(got.card?.rows || [])];
      card = { type: 'files', rows: rows.slice(0, 5), more: (card?.more || 0) + (got.card?.more || 0) + Math.max(0, rows.length - 5) };
    }
    return got && got.known;
  };
  // Its last sentence comes with the card of all that it has made.
  let card = null;
  agent.prependListener('caption', (c) => c.kind === 'done' && c.text && card && !c.card && (c.card = card));
  agent.on('finished', () => (card = null));

  onQuit?.(() => darkroom.end());
  return { inside: { skill, toolkit, found, darkroom, bench, work, errands, open } };
};
