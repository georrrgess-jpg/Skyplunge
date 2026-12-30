'use strict';
// Finds the program and the document that are meant. It never starts one unless it is told to, and never
// brings one to the front: whoever is at the PC may be doing something else.
const { ComError } = require('./com-error');

const PROGRAMS = {
  word: { progid: 'Word.Application', pane: '_WwG', name: 'Word', thing: 'document', all: 'Documents', active: 'ActiveDocument', shows: 'Document' },
  excel: { progid: 'Excel.Application', pane: 'EXCEL7', name: 'Excel', thing: 'workbook', all: 'Workbooks', active: 'ActiveWorkbook', shows: 'Parent', shielded: 'Workbook' },
  powerpoint: { progid: 'PowerPoint.Application', pane: 'paneClassDC', name: 'PowerPoint', thing: 'presentation', all: 'Presentations', active: 'ActivePresentation', shows: 'Presentation' },
  outlook: { progid: 'Outlook.Application', name: 'Outlook' },
};
const bare = (name) => name.toLowerCase().replace(/\.\w{2,5}$/, '');
const tail = (path) => path.split(/[\\/]/).pop();

/** Every copy of it that runs, as { app, win }. `win` is its own object for the window, where there is one. */
function* copies(com, key, windows) {
  const { progid, pane } = PROGRAMS[key];
  for (const w of pane ? windows : []) {
    const win = com.behind(w, pane), app = win?.get('Application');
    if (app) yield { app, win };
  }
  const app = com.running(progid);
  if (app) yield { app, win: null };
}

/** A document that was opened from the internet and may only be looked at, if that is the one in front. */
function shielded(app, { all, shielded: doc = 'Document' }, title) {
  try {
    const windows = app.get('ProtectedViewWindows');
    for (let i = windows.get('Count'); i > 0; i--) {
      const w = windows.get('Item', i);
      if (!app.get(`${all}.Count`) || (title && title.startsWith(w.get('Caption')))) return w.get(doc);
    }
  } catch (e) {
    if (!['unknown', 'failed'].includes(e.code)) throw e;
  }
  return null;
}

/**
 * @param job { app: 'word', windows: the handles of its windows, the one that is meant first, title: what stands at the top of that one,
 *   doc: the document that this is about, by its full name or a part of its name, start: whether it may be started, reading: whether nothing gets changed }
 * @returns { com, app, win, doc, own: whether it was started for this }
 */
function attach(com, job) {
  const it = PROGRAMS[job.app], { windows = [], start = false } = job;
  if (!com.clsid(it.progid)) throw new ComError('missing', `${it.name} is not installed`);
  // Outlook is there only once, so with its window open this gets hold of that one.
  const fresh = () => {
    if (!start && !(job.app === 'outlook' && windows.length)) throw new ComError('closed', `${it.name} is not open`);
    const app = com.start(it.progid);
    if (job.app === 'outlook') return { app, win: null };
    // PowerPoint is there only once, so this may be the one that the user has open. One that Bob began is still out of sight.
    const own = com.tidy(() => !app.get('Visible')) === true;
    try {
      app.set('Visible', job.app === 'powerpoint' ? -1 : true);
    } catch (e) {
      if (own) shut(com, app, it); // stopped meanwhile: it would live on where nobody sees it
      throw e;
    }
    return { app, win: null, own };
  };
  const first = copies(com, job.app, windows).next().value || fresh();
  if (job.app === 'outlook' || job.do === 'create') return { com, ...first, doc: null };
  return { com, ...first, ...(job.doc ? named(com, job, it) : inFront(first, job, it)) };
}

function inFront({ app, win }, job, it) {
  const safe = shielded(app, it, job.title);
  if (safe) {
    if (job.reading) return { doc: safe };
    throw new ComError('protected', `it is in Protected View, so “Enable Editing” has to be pressed first`);
  }
  if (win) return { doc: win.get(it.shows) };
  if (!app.get(`${it.all}.Count`)) throw new ComError('nothing', `no ${it.thing} is open in ${it.name}`);
  return { doc: app.get(it.active) };
}

function named(com, job, it) {
  const open = new Map();
  for (const { app, win } of copies(com, job.app, job.windows || [])) {
    const all = app.get(it.all);
    for (let i = 1, n = all.get('Count'); i <= n; i++) {
      const doc = all.get('Item', i), full = doc.get('FullName');
      const here = { app, doc, win: win && win.get(it.shows).get('FullName') === full ? win : null };
      if (full === job.doc) return here;
      open.set(full, open.get(full)?.win ? open.get(full) : { ...here, name: doc.get('Name') });
    }
  }
  const all = [...open.values()], want = bare(tail(job.doc));
  for (const fits of [(n) => bare(n) === want, (n) => bare(n).includes(want)]) {
    const hits = all.filter((d) => fits(d.name));
    if (hits.length === 1) return hits[0];
    if (hits.length) throw new ComError('nothing', `“${tail(job.doc)}” could be ${hits.map((d) => d.name).join(' or ')}`);
  }
  throw new ComError('nothing', `no ${it.thing} called “${tail(job.doc)}” is open${all.length ? `; there is ${all.map((d) => d.name).slice(0, 6).join(', ')}` : ''}`);
}

/** Ends a program that Bob began for a job that came to nothing, unless something is open in it by now. */
function shut(com, app, it) {
  com.tidy(() => app.get(`${it.all}.Count`) === 0 && app.get('Quit'));
}

module.exports = { PROGRAMS, attach, shut };
