'use strict';
// A small pretend computer to walk through: screens with words and buttons, and
// what leads from one to the next, with the time that takes. For tests that
// compare how many times the model has to be asked.
const { sleep } = require('./rig');

/**
 * @param screens { name: { title, words, exe, buttons: { label: 'next screen' | (w) => {} }, keys: { combo: ... } } }
 * @param ms how long a new screen takes to show
 */
function world(r, screens, { start, ms = 60 } = {}) {
  let shown = 0;
  const w = {
    at: start, went: [start], typed: [], ms, screens,
    /** Shows a screen at once. */
    show(name) {
      const s = screens[name];
      if (!s) throw new Error(`no screen called ${name}`);
      w.at = name;
      w.went.push(name);
      r.input.windows = [{ id: s.id || 1, title: s.title, exe: s.exe || 'chrome', front: true }];
      r.input.title = s.title;
      r.uia.words = [s.title, s.words || '', ...Object.keys(s.buttons || {})].join('\n');
      r.uia.buttons = Object.fromEntries(Object.keys(s.buttons || {}).map((b, i) => [b, { x: 100 + i, y: 50 }]));
      r.views.splice(0, 9, String.fromCharCode(40 + (++shown % 7) * 12));
    },
    /** Whatever was pressed: somewhere else, or something of its own. */
    async go(to) {
      if (typeof to === 'function') return to(w);
      if (!to) return;
      await sleep(0);
      setTimeout(() => w.show(to), w.ms);
    },
    refresh: () => w.show(w.at),
  };
  const { click, type } = r.input;
  r.input.click = async (x, ...rest) => {
    await click(x, ...rest);
    const label = Object.entries(r.uia.buttons).find(([, b]) => b.x === x)?.[0];
    if (label) await w.go(screens[w.at].buttons[label]);
  };
  r.input.type = async (s) => {
    await type(s);
    w.typed.push(s);
    if (/\n$/.test(s)) await w.go(screens[w.at].keys?.enter);
  };
  r.input.onKey = (k) => w.go(screens[w.at].keys?.[k]);
  const opens = r.agent.openUrl;
  r.agent.openUrl = async (u) => {
    await opens(u);
    const hit = Object.entries(screens).find(([, s]) => s.url && u.includes(s.url));
    if (hit) await w.go(hit[0]);
  };
  const launch = r.agent.browsers.launch;
  r.agent.browsers.launch = async (name, url) => (name ? launch(name, url) : null);
  w.show(start);
  w.went.length = 1;
  return w;
}

module.exports = { world };
