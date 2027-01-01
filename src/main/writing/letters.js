'use strict';
// The side of the main process for letters-worker.js: decides for each field whether marks are noticed in it, and checks once
// more before one is taken. Whatever isn't sure is a no.
const path = require('node:path');
const { Worker } = require('node:worker_threads');
const { version, isProtected } = require('../private-view');
const { program } = require('./places');
const { allowed: safeWindow } = require('../translation/target');
const { secretBox } = require('./context');
const { BROWSER } = require('../know/where');

const EDIT = 50004, DOCUMENT = 50030, PANE = 50033, CUSTOM = 50025, WINDOW = 50032, GROUP = 50026, COMBO = 50003, KNOWN_MS = 10 * 60e3; // a box on a page is often a group, a search box a combo box

/**
 * @param marks () => the marks that are in use  @param blocked () => programs where they are off, such as ['keepass']
 * @param found ({ mark, after, hwnd, exe }) one was typed there
 */
function letters(ctx, { marks, blocked, found, failed }, { make = () => require('../leave').known(new Worker(path.join(__dirname, 'letters-worker.js'))) } = {}) {
  const { input } = ctx, raw = input.raw;
  let worker = null, crashes = 0, due = 0;

  /** Whether marks may work in this window at all. @returns its program, or '' */
  function where(hwnd, off = blocked()) {
    if (!hwnd || ctx.eyes?.locked || ctx.eyes?.asleep || input.share?.work?.() || String(raw.foreground()) !== String(hwnd)) return '';
    const w = raw.frontWindow?.();
    if (!w?.exe || String(w.id) !== String(hwnd) || raw.ownWindow?.(hwnd) || raw.outOfReach?.(hwnd) || isProtected(hwnd)) return '';
    const exe = program(w.exe);
    if (off.includes(exe) || !safeWindow({ ...w, exe }) || input.blocked?.(hwnd) || input.protectedGame?.(hwnd) || ctx.parts?.sidekick?.isGame?.(w)) return '';
    return exe;
  }

  // A window never turns into a private one or back, so each is asked once and not with every box. After a while its number may
  // be that of another. Only an answer is remembered: a browser that says nothing is asked again at the next box.
  const answers = new Map(); // window and program to { open, until }
  /** Whether a browser has said that this window of it is no private one. Its title does not. */
  async function open(hwnd) {
    const key = `${hwnd} ${raw.pidOf?.(hwnd) ?? ''}`, now = Date.now(), had = answers.get(key);
    if (had && now < had.until) return had.open;
    for (const [k, a] of answers) if (now >= a.until) answers.delete(k);
    const asked = (async () => {
      const info = input.windowInfo?.(hwnd), ask = async (how) => Promise.resolve(ctx.uia.address?.(hwnd, info, how)).catch(() => null);
      // The strict way finds no address bar in an app of its own window, or while something is typed in the bar. The other one looks for the same signs.
      const said = info && ((await ask({ privacy: true })) || (await ask()));
      if (typeof said?.hidden !== 'boolean') return answers.delete(key), false;
      return !said.hidden;
    })();
    answers.set(key, { open: asked, until: now + KNOWN_MS });
    return asked;
  }

  /** Where the keyboard is must be known, and known to be no password box. @param off the programs that don't count, when it is not about a mark */
  async function mayListen(hwnd, off) {
    const since = version(), exe = where(hwnd, off);
    if (!exe || (BROWSER.test(exe) && !(await open(hwnd)))) return '';
    for (let i = 0; i < 3; i++) {
      const f = await Promise.resolve(ctx.uia.focused?.({ value: false })).catch(() => null);
      if (f?.password || secretBox(f || {})) return '';
      if (f?.type && f.type !== WINDOW) return ([EDIT, DOCUMENT, PANE, CUSTOM, GROUP, COMBO].includes(f.type) || f.readonly === false) && !(await ctx.uia.focusedIsPassword()) && version() === since ? where(hwnd, off) : '';
      await new Promise((r) => setTimeout(r, 70));
    }
    return '';
  }

  async function heard(m) {
    if (m.ready) return void (crashes = 0);
    due++;
    try {
      await answer(m);
    } finally {
      due--;
    }
  }
  async function answer(m) {
    if (m.hit) {
      const exe = await mayListen(m.hwnd);
      if (exe && worker && !ctx.agent?.running && !ctx.agent?.approval) found({ mark: m.hit, after: m.after || '', hwnd: m.hwnd, exe });
      return;
    }
    const from = worker, listen = !!(await mayListen(m.hwnd));
    if (from === worker) worker?.postMessage({ place: m.place, listen });
  }

  function start() {
    if (worker || !marks().length) return;
    const mine = (worker = make());
    mine.on('message', (m) => { if (mine === worker) heard(m).catch(() => {}); });
    mine.on('error', () => { if (mine !== worker) return; worker = null; if (++crashes < 3) start(); else failed?.(); });
    mine.unref?.();
    mine.on('exit', () => { if (mine === worker) worker = null; });
    mine.postMessage({ marks: marks() });
  }
  function stop() {
    worker?.postMessage('stop');
    worker = null;
  }
  return { start, stop, get on() { return !!worker; }, /** They are in another field, and what they type there is lost until this is decided. */ get due() { return due > 0; }, change() { if (!marks().length) return stop(); if (!worker) return start(); worker.postMessage({ marks: marks() }); }, mayListen };
}

module.exports = { letters };
