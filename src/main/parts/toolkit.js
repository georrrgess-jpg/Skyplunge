'use strict';
// The file tools: PDFs, pictures, spreadsheets, zips and what fills the disk, on this PC and without a program being
// opened. The pieces are in ../toolkit; this puts them together with the rest of Bob.
const path = require('path');
const { Darkroom } = require('../toolkit/darkroom');
const { Found, meant } = require('../toolkit/found');
const { Toolkit } = require('../toolkit/toolkit');
const { ToolSkill } = require('../toolkit/skill');
const { explorer } = require('../toolkit/explorer');
const { throughWindows } = require('../toolkit/wic');
const { asPdf } = require('../toolkit/letters');
const { pick } = require('../undo/pick');

module.exports = (ctx) => {
  const { talk, agent, files, home, listen, makeWindow, send, onQuit } = ctx;
  // Reached when they are needed, as undo and the windows are known by parts that start after or before this one.
  const inside = () => ctx.parts.undo.inside, look = () => ctx.parts.spaces?.look;
  const darkroom = ctx.toolkit?.darkroom || new Darkroom({ makeWindow, send, listen });
  const bench = ctx.toolkit?.bench || require('../toolkit/bench')({ shrink: (args) => darkroom.shrink(args) });
  let skill;
  const found = new Found({
    files, get where() { return inside().where; }, last: () => skill.fresh(),
    windows: () => look()?.windows() || [], shown: async (w) => (await look()?.shown(w)) || '', explorer: ctx.toolkit?.explorer || explorer,
  });
  const toolkit = new Toolkit({
    found, bench, darkroom, get where() { return inside().where; }, throughWindows: ctx.toolkit?.throughWindows || throughWindows, letters: ctx.toolkit?.letters || asPdf,
    disk: (journal) => new (require('../undo/disk').Disk)({ where: Object.assign(Object.create(inside().where), { last: null }), ...journal }),
    words: (file) => ctx.parts.ocr.skill.document(file),
    roots: async () => {
      const { where } = inside(), { home: _, ...known } = where.known(), all = [...Object.values(known), ...where.cloud].map((d) => path.resolve(d));
      return [...new Set(all)].filter((d) => !all.some((o) => o !== d && d.startsWith(o + path.sep)));
    },
  });
  skill = new ToolSkill({ toolkit, found, talk, agent, get journal() { return inside().journal; }, takeBack: () => inside().takeBack(), changed: () => home?.tell('history', {}) });
  talk.use(skill);
  listen(() => ctx.windows?.().island, 'island:files', ({ paths, alone } = {}) => Array.isArray(paths) && skill.given(paths, !!alone));

  // --- for the model ------------------------------------------------------------------------------------
  require('../packs/toolkit').tools = async (wish, said, { signal, ask, check }) => {
    const now = inside(), { where } = now;
    if (said === 'selected' || said === 'made' || !said) wish.what = said === 'made' ? { ...meant('them'), it: true } : said ? { ...meant('these'), kind: 'file', ext: /./ } : null;
    else if (wish.do === 'twins' || wish.do === 'room') wish.in = said;
    else {
      const list = await pick(said, where, null);
      if (!list.length) throw new Error(`no files fit "${said.slice(0, 80)}"`);
      wish.files = list.map((f) => f.file);
    }
    const got = await toolkit.do(wish, { signal, ask, check, log: { note: (s) => now.journal.step(now.current(), s), mark: (s, m) => now.journal.mark(now.current(), s, m) }, say: (more) => agent.running && agent.emit('state', 'acting', more) });
    if (got) {
      const { answer, card } = skill.told(got);
      if (got.files.length) talk.emit('made', { file: got.show || got.files[0], card });
      return got.known || answer;
    }
    return null;
  };

  onQuit?.(() => darkroom.end());
  return { inside: { skill, toolkit, found, darkroom } };
};
