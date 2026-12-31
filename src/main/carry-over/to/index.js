'use strict';
// Where values can go. Each kind of target is a file beside this one with the same six functions; here is only which of
// them is meant, and the way to it.
//   find(wish) -> [Ref], open(ref, { like }) -> Target, write(target, rows) -> Written, has(target, rows) -> Set of ids,
//   takeOut(target, rows), show(target, at)
const { Trouble } = require('../types');
const { clear, fits, pick, wordsOf } = require('./common');

module.exports = (ctx) => {
  const excel = require('./excel')(ctx), kinds = { excel, 'sheet-file': require('./sheet-file')(ctx, excel) }, made = {};
  // The others are only read in once they are needed.
  const of = (kind) => {
    if (kinds[kind]) return kinds[kind];
    if (!['form', 'document', 'calendar', 'list', 'paste'].includes(kind)) throw new Trouble('I can’t put values there.', 'no-target');
    return (made[kind] ||= require(`./${kind}`)(ctx));
  };
  /** Where a target is by now: a file may have been opened in Excel since. */
  const at = (target) => of(target.kind);

  async function sheets(wish, options) {
    const { name = '', sheet = '' } = wish.to || {}, listed = (w) => of('list').find(w, options);
    if (wish.to?.kind === 'sheet-file' && /[\\/]/.test(name)) return kinds['sheet-file'].find(wish, options);
    let trouble = null;
    const open = await excel.find(wish, options).catch((e) => { if (e.name === 'AbortError' || !name) throw e; trouble = e; return []; });
    options.signal?.throwIfAborted();
    // "The Expenses sheet" is the one that is open, and it is no question that another file on the disk has the name too.
    if (open.length) return open;
    if (!name) {
      const web = await of('paste').find(wish, options);
      if (web.length) return web;
      const list = ctx.parts.widgets ? await listed(wish) : [];
      return list.length === 1 ? list : [];
    }
    const [web, files, list] = [await of('paste').find(wish, options), await kinds['sheet-file'].find(wish, options), await listed(wish)];
    // Only the best of all kinds: a file that is called exactly that comes before a tab whose name has the word in it.
    const all = [...web, ...files, ...list], exact = all.filter((r) => fits(name, r.file || r.name) === 3 || wordsOf(r.name).join(' ') === wordsOf(name).join(' ')), out = exact.length ? exact : all;
    // "My little expenses sheet": nobody has one of that name, and exactly one that is open is called by its last word.
    if (!out.length && wordsOf(name).length > 1) {
      const near = await excel.find({ ...wish, to: { ...wish.to, name: wordsOf(name).at(-1) } }, options).catch(() => []);
      if (near.length === 1) return near;
    }
    if (!out.length && trouble) throw trouble;
    return sheet ? out.map((r) => (r.kind === 'sheet-file' ? { ...r, id: `${r.id}|${sheet.toLowerCase()}`, sheet } : r)) : out;
  }

  async function find(wish, { signal } = {}) {
    const to = wish.to || {}, options = { signal };
    if (to.ref) return [to.ref];
    switch (to.kind) {
      case 'form': return of('form').find(wish, options);
      case 'calendar': return of('calendar').find(wish, options);
      case 'document': return of('document').find(wish, options);
      case 'paste': {
        const web = await of('paste').find(wish, options);
        return web.length || !clear(to.name) ? web : sheets(wish, options);
      }
      case 'list': {
        const list = await of('list').find(wish, options);
        return list.length || !clear(to.name) ? list : sheets(wish, options);
      }
      case 'excel': case 'sheet-file': return sheets(wish, options);
      default: {
        // Only a name was said, or nothing at all.
        const got = await sheets(wish, options);
        if (got.length) return got;
        const doc = clear(to.name) ? await of('document').find(wish, options) : [];
        return doc.length ? doc : of('form').find(wish, options);
      }
    }
  }

  const path_ = (f) => String(f || '').replace(/\\/g, '/').toLowerCase();
  async function open(ref, { signal, like = null } = {}) {
    if (!ref?.kind) throw new Trouble('I don’t know where to put it.', 'no-target');
    if (ref.file && like?.file && path_(ref.file) === path_(like.file)) throw new Trouble('That is the document itself. Tell me where its values are to go.', 'no-target');
    if (ref.kind === 'paste' && !like) throw new Trouble('Many files at once I can only put into an Excel or CSV file on this PC, not into a sheet in the browser.');
    const target = await of(ref.kind).open(ref, { signal, like });
    signal?.throwIfAborted();
    return target;
  }
  return {
    find, open, pick,
    write: (target, rows, { signal } = {}) => at(target).write(target, rows, { signal }),
    has: async (target, rows) => at(target).has(target, rows),
    takeOut: async (target, rows) => at(target).takeOut(target, rows),
    show: async (target, where = '') => at(target).show(target, where),
    isForm: (w) => of('form').isForm(w),
  };
};
