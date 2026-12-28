'use strict';
// Bob with all his parts and with settings that really hold what is set in them, for the tests of how he handles himself.
// What the app does once a setting is changed (a broadcast to the windows) is counted, and presses on his bar can be made.
const { everyone, sleep } = require('./all-parts');
const { Settings, DEFAULTS } = require('../src/main/settings');

const RIGHT = { id: 7, label: 'Dell', bounds: { x: 1600, y: 0, width: 1920, height: 1080 }, workArea: { x: 1600, y: 0, width: 1920, height: 1040 }, scaleFactor: 1 };

/**
 * @param had what the settings are at, where that is not as at first
 * @param options { screens: two monitors, front: his window is in front, ... those of all-parts.js }
 */
async function himself(t, had = {}, { screens = 1, front = false, ...options } = {}) {
  const pages = options.pages || new Map(), b = await everyone(t, { real: true, pages, ...options }), { ctx, talk, agent } = b;
  const store = Object.assign(Object.create(Settings.prototype), { values: { ...structuredClone(DEFAULTS), ...had }, save() {}, key: () => 'k' });
  // The parts have this very object already.
  for (const k of ['get', 'set', 'try', 'view']) ctx.settings[k] = store[k].bind(store);
  for (const k of ['values', 'trial']) Object.defineProperty(ctx.settings, k, { get: () => store[k], configurable: true });
  const captions = []; // whole, with their card and what can be pressed
  talk.on('caption', (c) => captions.push(c));
  const told = [], shown = { broadcasts: 0, closed: 0 };
  // As in the app, whoever wants to know of the settings hears of every change, see `settled` in ../src/main/main.js.
  talk.on('prefer', (patch) => {
    store.set(patch);
    shown.broadcasts++;
    for (const fn of b.settled) fn({ ...store.view() });
  });
  const win = { isVisible: () => front, isFocused: () => front, isDestroyed: () => false, close: () => shown.closed++, getBounds: () => ({ x: 0, y: 0, width: 900, height: 700 }) };
  ctx.home.window = () => (front ? win : null);
  ctx.home.tell = (page, data) => told.push([page, data]);
  if (screens > 1) {
    const [first] = ctx.screen.getAllDisplays();
    ctx.screen.getAllDisplays = () => [first, RIGHT];
    ctx.eyes.displays = ctx.screen.getAllDisplays;
  }
  /** Says it, or types it. @returns the caption that came of it, and what he waits for a yes to */
  async function say(text, how = {}) {
    const from = captions.length, was = agent.approval, done = talk.submit(text, { spoken: false, direct: 'typed', ...how });
    let over = false;
    done.finally(() => (over = true));
    for (const at = Date.now(); !over && !(agent.approval && agent.approval !== was) && Date.now() - at < 4000;) await Promise.race([done, sleep(3)]);
    const c = captions.slice(from).findLast((x) => ['done', 'ask', 'error', 'say'].includes(x.kind)) || {};
    return { ...c, asks: agent.approval && agent.approval !== was ? agent.approval.question : '', over: done };
  }
  /** The answer to his question, and what he says then. */
  async function answer(yes) {
    const from = captions.length;
    agent.answer(yes);
    await sleep(15);
    return captions.slice(from).findLast((x) => x.kind === 'done') || {};
  }
  /** A press on his bar. */
  const press = async (channel, data) => { await b.page(channel, data); await sleep(5); };
  return { ...b, captions, store, pages, told, shown, say, answer, press, get: (k) => store.get(k) };
}

module.exports = { himself, sleep, RIGHT };
