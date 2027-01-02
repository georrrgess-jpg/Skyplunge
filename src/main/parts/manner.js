'use strict';
// How texts are to read for this user: the lasting choices of level, dialect and tone, for always or for one program.
// They are kept as one setting with nothing in it but keys from ../manner/lists.js and the names of programs, and are
// read by the rewriter, by what Bob writes himself and by the live typing.
const manner = require('../manner');

module.exports = (ctx) => {
  const { agent, settings } = ctx;
  let ended = null; // what was ended last, for "bring it back"
  const PROGRAM = /^[\w .+-]{1,40}$/;
  const kept = () => {
    const all = settings.get('manner') || {}, programs = {};
    for (const [name, choice] of Object.entries(all.programs || {})) {
      const c = manner.clean(choice);
      if (PROGRAM.test(name) && Object.keys(c).length) programs[name] = c;
    }
    return { always: manner.clean(all.always), programs };
  };
  const keep = (all) => settings.set({ manner: all });
  const appNow = () => { try { return agent?.appInFront?.() || ''; } catch { return ''; } };

  /** What holds for a text. Said now goes before what was chosen for this text, that before the program, that before always. */
  function inForce({ app = appNow(), said = {}, text = {}, open = true } = {}) {
    const all = kept(), choice = {}, from = {};
    const take = (some, where, lasting) => {
      for (const [k, v] of Object.entries(manner.clean(some))) if (!(k in choice) && (!lasting || k === 'dialect' || (open && k !== 'change'))) (choice[k] = v), (from[k] = where);
    };
    take(said, 'said');
    take(text, 'text');
    take(all.programs[app], 'program', true);
    take(all.always, 'always', true);
    return { choice, from };
  }
  function set(choice, { hold = 'always', program = '' } = {}) {
    const all = kept(), to = hold === 'program' ? program || appNow() : '', add = manner.clean(choice, { ends: true });
    delete add.change;
    if (hold === 'program' && !PROGRAM.test(to)) return null;
    const next = Object.fromEntries(Object.entries({ ...(to ? all.programs[to] : all.always), ...add }).filter(([, v]) => v));
    if (to) Object.keys(next).length ? (all.programs[to] = next) : delete all.programs[to];
    else all.always = next;
    keep(all);
    return view();
  }
  const list = () => {
    const { always, programs } = kept(), one = (id, name, choice) => ({ id, name, choice });
    return [...(Object.keys(always).length ? [one('always', manner.inWords(always), always)] : []), ...Object.entries(programs).map(([app, c]) => one(`program:${app}`, `${manner.inWords(c)} in ${app}`, c))];
  };
  function drop(id) {
    const all = kept(), app = String(id).replace(/^program:/, '');
    ended = { manner: structuredClone(all) };
    if (id === 'always') all.always = {};
    else delete all.programs[app];
    keep(all);
  }
  function restore() {
    if (ended) keep(ended.manner);
    ended = null;
  }
  const view = () => ({ ...kept(), levels: manner.LEVELS, dialects: manner.DIALECTS, tones: manner.TONES });
  /** A text that Bob wrote himself. */
  function finish(text, { app } = {}) {
    const { dialect } = inForce({ app }).choice;
    return dialect ? manner.swap(text, dialect).text : text;
  }
  return { inForce, set, list, drop, restore, view, finish };
};
