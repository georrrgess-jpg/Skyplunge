'use strict';
// Pretend programs for the tests of "do what this video does": menus that open windows with boxes and buttons in them,
// tools, and a picture that changes when something does. What was done is written down in `deeds`, so that a run can be
// compared with what the video wanted. Built on pretend-menus.js, so all of it goes through Bob's real way to press.
const { desk } = require('./aim-rig');
const { program } = require('./pretend-menus');
const { pretend } = require('./pretend-uia');

const BUTTON = 50000, CHECK = 50002, EDIT = 50004, WORDS = 50020;

/**
 * @param world { title, bar, buttons, shown: [things in the window], windows: { name: { on: 'File > Export As' or a
 *   button, title, fields: { Width: '640', Smooth: false }, buttons: { OK: 'ok' closes it, 'more' opens another window } } },
 *   keys: { 'ctrl+e': 'Export' } }
 */
async function studio(t, world, options) {
  const r = await desk(t, [], options), { input } = r;
  const deeds = [], state = { open: null };
  const p = program(r, { bar: structuredClone(world.bar || []), buttons: structuredClone(world.buttons || []), tabs: structuredClone(world.tabs || []), how: world.how || 'inside' });
  const fields = [];
  input.title = world.title;
  input.windows[0].title = world.title;
  const top = (s) => s.split(' > ').map((n) => n.replace(/&(?=\w)/g, '').replace(/\t.*$/, '').replace(/(?:\.{3}|…)$/, ''));
  function shut() {
    p.fixed = p.fixed.filter((x) => !fields.includes(x));
    fields.length = 0;
    state.open = null;
    input.title = world.title;
    p.shut(0);
  }
  function open(name) {
    shut();
    const w = world.windows[name];
    if (!w) return;
    state.open = name;
    if (w.title) input.title = w.title;
    let y = 520;
    fields.push({ type: WORDS, name: w.head || name, x: 300, y, w: 200, h: 24 });
    for (const [label, value] of Object.entries(w.fields || {})) {
      y += 34;
      if (typeof value === 'boolean') { const f = { type: CHECK, name: label, x: 300, y, w: 160, h: 24, toggle: value ? 1 : 0 }; f.said = f.toggle; fields.push(f); } else fields.push({ type: EDIT, name: label, x: 300, y, w: 160, h: 24, value, was: value, writes: true });
    }
    let x = 120;
    for (const [label, then] of Object.entries(w.buttons || {})) fields.push({ type: BUTTON, name: label, x: (x += 110), y: y + 50, w: 90, h: 28, onClick: () => { settle(); deeds.push(`press ${label}`); state.changed = (state.changed || 0) + 1; world.windows[then] ? open(then) : shut(); } });
    p.fixed.push(...fields);
    p.shut(0);
  }
  /** What stands in the boxes now, as deeds. */
  function settle() {
    for (const f of fields) {
      if (f.type === EDIT && f.value !== f.was) { deeds.push(`set ${f.name} ${f.value}`); f.was = f.value; }
      if (f.type === CHECK && f.toggle !== f.said) { deeds.push(`set ${f.name} ${f.toggle ? 'on' : 'off'}`); f.said = f.toggle; }
    }
  }
  const { push } = Array.prototype;
  p.chosen.push = (way) => {
    const n = push.call(p.chosen, way), name = top(way), whole = name.join(' > ');
    settle();
    deeds.push(`press ${whole}`);
    state.changed = (state.changed || 0) + 1;
    const w = Object.entries(world.windows || {}).find(([, v]) => [v.on].flat().includes(whole) || [v.on].flat().includes(name.at(-1)));
    if (w) open(w[0]);
    return n;
  };
  const { combo } = input;
  input.combo = async (k, signal) => {
    await combo(k, signal);
    const keys = k.join('+');
    if (keys === 'esc') return;
    if (state.open) return; // the keyboard is in that window then: Ctrl+A marks what stands in its box
    if (world.keys && keys in world.keys) { settle(); deeds.push(`key ${keys}`); state.changed = (state.changed || 0) + 1; world.windows?.[world.keys[keys]] && open(world.keys[keys]); }
  };
  const print = () => { // a picture of 4,000 dots that is another one as soon as anything in the window is
    let h = 7;
    const s = JSON.stringify([state.changed, state.open, r.things.map((x) => [x.name, x.value, x.toggle, x.selected, x.open])]), a = new Uint8Array(4000).fill(120);
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    for (let i = 0; i < 60; i++) { h = (h * 1103515245 + 12345) >>> 0; a[h % 4000] = h >>> 24; }
    return a;
  };
  if (world.still) { const same = print(); r.agent.glimpse = async () => same; } // a program that never shows what it did
  else if (world.blinks) { const calm = new Uint8Array(4000).fill(120), blink = calm.slice().fill(0, 10, 14); r.agent.glimpse = async () => (Date.now() % 1060 < 530 ? calm : blink); } // only a caret comes and goes
  else r.agent.glimpse = async () => print();
  const { grab } = r.agent.screen;
  r.agent.screen.grab = async (...a) => ({ ...(await grab(...a)), look: print() });
  return { r, p, deeds, state, settle, open, shut, pretend };
}

/** Runs lines as known ones, as a skill does. */
async function follow(r, lines, more = {}) {
  let failed = null;
  r.agent.follow({ text: 'do what this video does', lines, done: 'done', how: 'by a video', failed: (batch) => { failed = batch; r.agent.halt(); }, ...more });
  for (let i = 0; i < 4000 && r.agent.running; i++) await new Promise((go) => setTimeout(go, 5));
  return failed;
}

module.exports = { studio, follow };
