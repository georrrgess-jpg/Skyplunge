'use strict';
// One job in one program: { app: 'excel', do: 'read', args: { at: 'A1:C9' } } and what ./attach needs to know.
const { ComError } = require('./com-error');
const { attach } = require('./attach');

const PROGRAMS = { word: './word', excel: './excel', powerpoint: './powerpoint', outlook: './outlook' };
const READING = new Set(['state', 'read', 'total', 'here']);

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

function perform(com, job) {
  const { JOBS } = require(PROGRAMS[job.app]), work = Object.hasOwn(JOBS, job.do) && JOBS[job.do];
  if (!work) throw new ComError('unknown', `${job.do} is not known`);
  const ctx = attach(com, { ...job, reading: READING.has(job.do) });
  let got;
  try {
    got = job.do === 'save' || job.do === 'pdf' ? quietly(ctx, job.app, () => work(ctx, job.args)) : work(ctx, job.args || {});
  } catch (e) {
    if (e.code === 'failed' && /protected view/i.test(e.message)) throw new ComError('protected', 'it is in Protected View, so “Enable Editing” has to be pressed first', e.number);
    throw e;
  }
  // Saving under another name changes both.
  return ctx.doc ? { ...got, name: ctx.doc.get('Name'), full: ctx.doc.get('FullName'), ...(got.name && job.do !== 'save' ? { made: got.name } : {}) } : got;
}

module.exports = { perform };
