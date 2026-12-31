'use strict';
// For the tests of what is pressed and filled in: the rig with a window full of things.
const { rig, sleep } = require('./rig');
const { pretend, MENU } = require('./pretend-uia');
const { Uia } = require('../src/main/uia');

const BUTTON = 50000, CHECK = 50002, LIST = 50003, EDIT = 50004, ITEM = 50007, RADIO = 50013, WORDS = 50020, GROUP = 50026, ROW = 50029, PAGE = 50030;
const el = (type, name, x, y, more = {}) => ({ name, type, x, y, w: 80, h: 24, ...more });

/**
 * The rig with a window full of things, and the real code all the way down to
 * a pretend UI Automation. `lag` is how long the program takes to get to each
 * click and key, which wait in one queue. `took` is how long Windows takes to answer.
 */
async function desk(t, things, options) {
  const r = rig(t, options), { uia, input } = r, { changed } = uia;
  Object.assign(pretend, { things, did: [], coarse: false, framework: 'Chrome', guess: 0, last: null });
  Object.defineProperty(r, 'things', { get: () => pretend.things, set: (list) => (pretend.things = list) });
  Object.assign(r, { lag: 0, took: {}, asked: {}, did: pretend.did });
  input.windows = [{ id: 1, title: 'App', exe: 'app', front: true }];
  input.injectedAt = 0;
  for (const k of Object.keys(uia)) delete uia[k];
  Object.setPrototypeOf(uia, Uia.prototype);
  Object.assign(uia, new Uia({ native: false }), { changed, quiet: false, desk: { windowInfo: () => ({ x: 0, y: 0, width: 1000, height: 1000, scale: 1 }), exeOfWindow: () => 'app', popupsOver: () => (r.things.some((e) => e.front) ? [MENU] : []) } });
  for (const worker of [uia, uia.scout, uia.lister]) {
    let queue = Promise.resolve(); // each does one thing at a time
    worker.ready = true;
    worker.ask = (m, patience = 180) => {
      r.asked[m.kind] = (r.asked[m.kind] || 0) + 1;
      const ms = r.took[m.kind];
      const job = (queue = queue.then(() => ms && sleep(ms)).then(() => pretend.ask(m)));
      return ms ? Promise.race([job, sleep(patience).then(() => null)]) : job;
    };
  }

  let queue = Promise.resolve();
  const sent = (fn) => ((input.injectedAt = Date.now()), r.lag ? void (queue = queue.then(() => sleep(r.lag)).then(fn)) : fn());
  const active = () => r.things.find((e) => e.focused);
  const write = (s) => {
    const e = active();
    if (!e) return;
    e.value = (e.all ? '' : e.value || '') + (e.mangle ? e.mangle(s) : s);
    e.all = false;
    e.onType?.();
  };
  input.click = async (x, y, o = {}) => sent(() => {
    const e = pretend.at(x, y);
    r.log.push(`${o.count === 2 ? 'double' : o.button || 'left'} ${e?.name}`);
    let into = e;
    while (into?.in && !into.onClick && ![BUTTON, CHECK, LIST, EDIT].includes(into.type)) into = into.in;
    r.things.forEach((k) => (k.focused = k === into && (r.focusAll || [EDIT, LIST].includes(k.type))));
    if (into?.type === CHECK && !into.stubborn) into.toggle = into.toggle ? 0 : 1;
    into?.onClick?.();
  });
  const { combo } = input;
  input.combo = async (k) => {
    await combo(k);
    const keys = k.join('+');
    sent(() => {
      const e = active();
      if ((e?.old ? keys === 'shift+end' && e.home : keys === 'ctrl+a') && e) (e.all = true), e.onSelect?.(); // `old`: a box of an older program, which knows no ctrl+a
      if (e) e.home = keys === 'home';
      if (keys === 'delete' && e?.all) e.value = '';
      if (keys === 'backspace' && e) (e.value = e.all ? '' : [...new Intl.Segmenter().segment(e.value || '')].slice(0, -1).map((k) => k.segment).join('')), (e.all = false);
      if (keys === 'ctrl+v') write(r.pasted.at(-1)['text/plain']);
    });
  };
  input.type = async (s) => (r.log.push(`type ${s}`), sent(() => write(s)));
  const { grab } = r.agent.screen;
  r.agent.screen.grab = async () => ({ ...(await grab()), bounds: { x: 0, y: 0, width: 1000, height: 500 } });
  await r.talk.start();
  /** Runs commands as the model would write them, after it was given the list. */
  r.run = async (...lines) => {
    r.script.push({ text: `${lines.join('\n')}\n` }, { text: 'done ok\n' });
    r.talk.submit('please do it');
    await sleep(30);
    for (let i = 0; i < 400 && r.agent.running && !r.agent.approval; i++) await sleep(5);
    if (!r.agent.approval) await r.idle();
    return JSON.stringify(r.requests.at(-1).input);
  };
  /** The same, saying yes to every question. Returns the questions. */
  r.runAndAgree = async (...lines) => {
    const before = r.questions.length, agree = () => setTimeout(() => r.agent.answer(true), 5);
    r.talk.on('approval', (a) => a && agree());
    r.script.push({ text: `${lines.join('\n')}\n` }, { text: 'done ok\n' });
    r.talk.submit('please do it');
    await sleep(30);
    await r.idle();
    return r.questions.slice(before).map((q) => q.question);
  };
  r.number = async () => (await uia.outline(1)).text({ w: 1000, h: 1000, bounds: { x: 0, y: 0, width: 1000, height: 1000 } });
  return r;
}

module.exports = { desk, el, KINDS: { BUTTON, CHECK, LIST, EDIT, ITEM, RADIO, WORDS, GROUP, ROW, PAGE } };
