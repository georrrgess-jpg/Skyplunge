'use strict';
// "Work on a PDF" in Bob's window with the real part, the real jobs and the real hidden page behind it, for the tests of the
// page and to look at it by hand. Only the dialogs of Windows, the question and the reader of pictures are pretend.
const { open: opens, clean, skip } = require('./documents-home');
const { dark } = require('./pdf-dark');
const { JOBS } = require('../src/main/pdf/jobs');

/** The part behind the page, and what a test may look at. @param read (args) stands in for the reader of pictures */
async function tools({ read } = {}) {
  const { ask } = await dark(), ran = [];
  const darkroom = Object.fromEntries(['pdfopen', 'pdfpage', 'pdfclose', 'picture', 'shrink'].map((n) => [n, (args) => ask(n, args)]));
  const bench = async (act, { job, ...o }, { signal, report = () => {} } = {}) => {
    ran.push(job);
    const got = await JOBS[job]({ ...o, bytes: new Uint8Array(o.bytes) }, { report, ask: (n, args) => (n === 'pdfread' ? (read ? read(args) : null) : ask(n, args)) });
    signal?.throwIfAborted();
    return got;
  };
  return { ran, toolkit: { inside: { bench, darkroom, found: { find: async () => ({ files: [] }), front: () => null } } } };
}
async function open(t, { yes = true, about = {}, read, ...more } = {}) {
  const asked = [], own = await tools({ read });
  const agent = { askApproval: async (question, how) => (asked.push({ question, how }), { yes: typeof yes === 'function' ? yes() : yes }), limit: 5, spent: 0 };
  const r = await opens(t, { page: 'pdf', ...more, parts: { toolkit: own.toolkit }, ctx: { agent, ...more.ctx } });
  const { known } = r.ctx.parts.paperwork;
  r.ctx.parts.paperwork.known = () => ({ ...known?.(), ...about });
  /** Until the tool has nothing more to do. */
  r.quiet = async () => { await r.p.waitForFunction(() => !document.querySelector('.dk-body[inert]')); await r.p.waitForTimeout(80); };
  /** Until the pictures of the pages in sight are there. */
  r.drawn = async () => { await r.quiet(); await r.p.waitForFunction(() => [...document.querySelectorAll('.pd-leaf')].some((l) => l.querySelector('img').naturalWidth > 0)); await r.p.waitForTimeout(400); };
  r.sample = async () => { await r.p.locator('.k-example').click(); await r.drawn(); };
  r.sign = async () => {
    const b = await r.p.locator('.pd-canvas').boundingBox(), at = (x, y) => r.p.mouse.move(b.x + b.width * x, b.y + b.height * y, { steps: 6 });
    for (const line of [[[0.2, 0.7], [0.26, 0.2], [0.33, 0.35], [0.26, 0.5], [0.36, 0.72]], [[0.4, 0.6], [0.44, 0.5], [0.47, 0.65], [0.52, 0.5], [0.56, 0.66], [0.62, 0.52], [0.7, 0.6], [0.82, 0.45]]]) {
      await at(...line[0]);
      await r.p.mouse.down();
      for (const p of line.slice(1)) await at(...p);
      await r.p.mouse.up();
    }
  };
  return { ...r, asked, ran: own.ran };
}
module.exports = { open, tools, clean, skip };
