'use strict';
// A desk for the tests of what "Carry over" reaches: the real undo, task list, widgets, calendar and Office parts in a
// home folder of their own, on the pretend Excel and Word of ../pretend-office.js. Papers and names are made up.
const { bob } = require('../undo-rig');
const { PretendCom, word, excel, outlook } = require('../pretend-office');
const { perform } = require('../../src/main/office/jobs');
const { ComError } = require('../../src/main/office/com-error');
const { shape } = require('../../src/main/carry-over/shape');
const { make } = require('../../src/main/rules/pages');
const { PagesOf } = require('./pages-of');

const EXE = { word: 'winword', excel: 'excel', outlook: 'outlook' }, TITLE = { excel: 'Excel', word: 'Word', outlook: 'Outlook' };

/** @param apps { excel: true, … }  @returns Bob with ctx, the pretend programs, `to` and `from`, and beside(fn), which is one entry in the history */
async function desk(t, { tree = {}, apps = {}, ...options } = {}) {
  const b = await bob(t, tree, options), programs = { ...(apps.excel && { excel: excel() }), ...(apps.word && { word: word() }), ...(apps.outlook && { outlook: outlook() }) }, com = new PretendCom(programs);
  const helper = { missing: new Set(Object.keys(EXE).filter((k) => !programs[k])), asked: [], async ask(j, { signal } = {}) {
    helper.asked.push(j);
    if (helper.fails) throw helper.fails;
    if (signal?.aborted) throw new ComError('stopped', 'it was stopped');
    return structuredClone(perform(com, structuredClone(j)));
  } };
  const parts = b.parts, ctx = { ...b.ctx, parts, uia: b.uia, input: b.input, agent: b.agent, talk: b.talk, clip: b.agent.clip, clipboard: b.board, now: () => Date.now() };
  parts.undo = { inside: b.undo };
  parts.widgets = b.ctx.parts.widgets;
  parts.office = require('../../src/main/parts/office')(ctx, { helper, on: true });
  /** One window for each open document, the last one in front. */
  const windows = (...more) => {
    const list = [...(programs.excel?.books || []).map((x) => ({ exe: 'excel', title: `${x.Name} - Excel` })), ...(programs.word?.docs || []).map((x) => ({ exe: 'winword', title: `${x.Name} - Word` })), ...more].map((w, i) => ({ id: i + 11, front: false, x: 0, y: 0, w: 1000, h: 700, ...w }));
    if (!list.some((w) => w.front) && list.length) list[0].front = true;
    b.input.windows = list;
    return list;
  };
  const found = [];
  ctx.files = b.files;
  ctx.files.find = async (q) => (found.push(q), (ctx.files.found || []));
  windows();
  const beside = async (fn, text = 'an invoice into Expenses') => { const g = b.undo.beside(text); try { return await g.run(fn); } finally { g.over({ outcome: 'done' }); } };
  return Object.assign(b, { ctx, helper, programs, windows, asked: found, beside, to: require('../../src/main/carry-over/to')(ctx) });
}

let last = 0;
/** One row for a target as ../../src/main/carry-over/plan.js would hand it over. @param values { label: canonical value } */
function row(target, values, { how = 'add', at = '', id = `r${++last}` } = {}) {
  return { id, how, at, cells: Object.entries(values).map(([label, value]) => {
    const field = target.fields.find((f) => f.label === label);
    if (!field) throw new Error(`no field “${label}” in ${target.fields.map((f) => f.label).join(', ')}`);
    const { put, typed } = shape({ type: field.type, value }, field);
    return { key: field.key, value, put, typed };
  }) };
}
const wish = (kind, name = '', more = {}) => ({ act: 'carry', from: { kind: 'this', name: '', what: '' }, to: { kind, name, sheet: '', ...more }, want: 'one', only: [], folder: '', count: 0 });

/** A workbook as a file: { sheet: rows }. A cell is a text, a number, { date }, { f: formula, v } or nothing. */
module.exports = { desk, row, wish, workbook: (sheets, more) => make(PagesOf(sheets, more)) };
