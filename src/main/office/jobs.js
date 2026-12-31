'use strict';
// One job in one program: { app: 'excel', do: 'read', args: { at: 'A1:C9' } } and what ./attach needs to know.
const { ComError } = require('./com-error');
const { PROGRAMS: ABOUT, attach, shut } = require('./attach');

const PROGRAMS = { word: './word', excel: './excel', powerpoint: './powerpoint', outlook: './outlook' };
const READING = new Set(['state', 'read', 'total', 'here', 'check', 'lines', 'goto']), FILES = new Set(['save', 'pdf', 'create', 'copy']);

/** A question in a window of the program would hold everything up; whether a file may be replaced was asked before. */
function quietly({ com, app }, key, work) {
  const was = app.get('DisplayAlerts');
  app.set('DisplayAlerts', { word: 0, excel: false, powerpoint: 1 }[key]);
  try {
    return work();
  } finally {
    com.tidy(() => app.set('DisplayAlerts', was));
  }
}

/** Whether the user has something in Excel that Ctrl+Z would take back now. Excel empties that list whenever a program changes a cell. */
function hasUndo({ app }) {
  try {
    return app.get('CommandBars').get('GetEnabledMso', 'Undo') === true;
  } catch (e) {
    if (e.code === 'stopped') throw e;
    return false; // then there is nothing to tell
  }
}

function perform(com, job) {
  const { JOBS } = require(PROGRAMS[job.app]), work = Object.hasOwn(JOBS, job.do) && JOBS[job.do];
  if (!work) throw new ComError('unknown', `${job.do} is not known`);
  const ctx = attach(com, { ...job, reading: READING.has(job.do) });
  const undoable = job.app === 'excel' && !READING.has(job.do) && !FILES.has(job.do) && hasUndo(ctx);
  let got;
  try {
    got = job.do === 'save' || job.do === 'pdf' ? quietly(ctx, job.app, () => work(ctx, job.args)) : work(ctx, job.args || {});
  } catch (e) {
    if (ctx.own) shut(com, ctx.app, ABOUT[job.app]);
    if (e.code === 'failed' && /protected view/i.test(e.message)) throw new ComError('protected', 'it is in Protected View, so “Enable Editing” has to be pressed first', e.number);
    throw e;
  }
  if (undoable && (got.undo || job.args?.sure)) got.emptied = true;
  // Saving under another name changes both.
  return ctx.doc ? { ...got, name: ctx.doc.get('Name'), full: ctx.doc.get('FullName'), ...(got.name && job.do !== 'save' ? { made: got.name } : {}) } : got;
}

module.exports = { perform };
