'use strict';
// A pretend browser for the tests of where text goes and which tab is closed. Its tabs, its address bar, the box of
// "find on this page" and a page with boxes of its own are things of a pretend UI Automation, and the real worker
// reads them. It can be as unkind as real ones: swallow a shortcut, be late, take the cursor away or close the wrong tab.
const { desk, el, KINDS } = require('./aim-rig');
const { sleep } = require('./rig');
const { pretend } = require('./pretend-uia');
const { Tabs } = require('../src/main/desk/tabs');

const { BUTTON, EDIT, PAGE } = KINDS, TAB = 50019, LIST = 50003;
const NAMES = { chrome: 'Google Chrome', msedge: 'Microsoft​ Edge', firefox: 'Mozilla Firefox' };

/**
 * @param tabs [{ title, url, boxes: [things in the page], say: what its name in the strip adds, pinned, unsaved }], or only titles
 * @returns the rig, with `strip`, `at`, `bar`, `find`, `box(name)`, `focusOn(thing)`, `closed`; `deaf`: shortcuts that do nothing, `late`: how long each takes
 */
async function browser(t, tabs = ['YouTube'], { exe = 'chrome', ...options } = {}) {
  const r = await desk(t, [], options), { input, uia, talk } = r;
  let next = 1;
  const make = (tab) => {
    const o = typeof tab === 'string' ? { title: tab } : { ...tab };
    const id = next++, page = { type: PAGE, name: o.title, x: 500, y: 560, w: 1000, h: 880, value: o.url || `https://${o.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.example.com/` };
    const boxes = (o.boxes || [{ name: 'Search', x: 500, y: 160, w: 400, h: 30 }]).map((b) => ({ type: EDIT, value: '', w: 200, h: 30, ...b, in: page }));
    return { id, runtime: [42, id], url: page.value, ...o, page, boxes };
  };
  const b = Object.assign(r, {
    strip: tabs.map(make), at: 0, closed: [], deaf: new Set(), late: 0, asks: 0, went: [],
    bar: { type: EDIT, name: 'Address and search bar', x: 420, y: 62, w: 600, h: 28, value: '' },
    find: { type: EDIT, name: 'Find', x: 850, y: 135, w: 180, h: 24, value: '' }, finding: false,
  });
  const tab = () => b.strip[b.at];
  b.tab = tab;
  b.box = (name) => tab()?.boxes.find((e) => e.name === name);
  b.focused = () => r.things.find((e) => e.focused) || null;
  b.focusOn = (thing) => r.things.forEach((e) => (e.focused = e === thing));
  b.draw = (focus = b.focused()) => {
    const width = Math.min(200, 900 / Math.max(1, b.strip.length));
    let x = 10;
    const strip = b.strip.flatMap((o, i) => {
      const w = o.pinned ? 36 : width, name = `${o.title}${o.say || ''}`;
      const mine = { type: TAB, name, ...(b.side ? { x: 100, y: 150 + i * 36, w: 190 } : { x: x + w / 2, y: 20, w }), h: 30, runtime: o.runtime, selected: i === b.at, tab: o };
      x += w;
      return [mine, ...(o.pinned || b.noButtons ? [] : [{ type: BUTTON, name: 'Close', in: mine, x: mine.x + mine.w / 2 - 12, y: mine.y, w: 16, h: 16, invokes: true, onClick: () => b.close(b.wrongTab ?? b.strip.indexOf(o)) }])];
    });
    const o = tab();
    if (o) o.page.name = o.title;
    r.things = [...strip, b.bar, ...(o ? [o.page, ...o.boxes] : []), ...(b.finding ? [b.find] : [])];
    if (o && !b.bar.kept) b.bar.value = o.url === 'chrome://newtab/' ? '' : o.url;
    b.focusOn(r.things.includes(focus) ? focus : o?.page);
    const front = input.windows.find((w) => w.id === 1);
    if (front) front.title = `${o?.title} - ${NAMES[exe]}`;
    if (!o) input.windows = input.windows.filter((w) => w.id !== 1);
  };
  b.show = (i, focus) => ((b.at = i), b.draw(focus || tab().page));
  b.open = (o, where = b.strip.length) => (b.strip.splice(where, 0, make(o)), b.show(where, o === NEW ? b.bar : null));
  b.close = (i) => {
    const o = b.strip[i];
    if (!o) return;
    if (o.unsaved) return void ((b.at = i), b.draw(), (b.asks = 1));
    b.closed.push({ ...o, index: i });
    b.strip.splice(i, 1);
    if (b.at >= i && b.at > 0 && (b.at > i || b.at >= b.strip.length)) b.at--;
    b.draw(tab()?.page);
  };
  const NEW = { title: 'New Tab', url: 'chrome://newtab/' };
  input.windows = [{ id: 1, title: '', exe, front: true }];
  Object.assign(uia.desk, { exeOfWindow: () => exe, popupsOver: () => [] });
  input.popupsOver = () => (b.asks ? [77] : []);
  input.windowInfo = () => ({ x: 0, y: 0, width: 1000, height: 1000, scale: 1 });

  const does = {
    'ctrl+l': () => b.focusOn(b.bar), 'alt+d': () => b.focusOn(b.bar), f6: () => b.focusOn(b.bar),
    'ctrl+f': () => ((b.finding = true), b.draw(b.find)),
    'ctrl+t': () => b.open(NEW), 'ctrl+w': () => b.close(b.at),
    'ctrl+shift+t': () => {
      const o = b.closed.pop();
      if (o) b.strip.splice(Math.min(o.index, b.strip.length), 0, o), b.show(b.strip.indexOf(o));
    },
    esc: () => {
      const has = b.focused();
      if (has === b.bar) b.bar.value = tab().url;
      if (has === b.find) (b.finding = false), b.draw(tab().page);
    },
    'ctrl+tab': () => b.show((b.at + 1) % b.strip.length),
    enter: () => {
      const has = b.focused();
      b.went.push({ into: has?.name, text: has?.value });
      b.onEnter?.(has);
    },
  };
  const { combo } = input;
  input.combo = async (k, signal) => {
    const keys = k.join('+'), has = b.focused();
    const run = b.keys?.[keys] || does[keys];
    if (keys === 'end') return void r.log.push('key end');
    if (!run) {
      if (k.length === 1 && k[0].length === 1 && (has?.type === EDIT || has?.writes)) return void (r.log.push(`key ${keys}`), (has.value += k[0]));
      return combo(k, signal);
    }
    r.log.push(`key ${keys}`);
    const times = b.deaf.get?.(keys) ?? (b.deaf.has?.(keys) ? Infinity : 0);
    if (times > 0) return void b.deaf.set?.(keys, times - 1);
    if (b.late) setTimeout(run, b.late);
    else run();
    await sleep(1);
  };
  input.click = async (x, y, o = {}) => {
    await o.sure?.();
    const e = pretend.at(x, y);
    r.log.push(`${o.button || 'left'} ${e?.name}`);
    if (b.missed > 0) return void b.missed--;
    let into = e;
    while (into?.in && !into.onClick && ![BUTTON, EDIT, LIST, TAB].includes(into.type)) into = into.in;
    if (into?.type === TAB) {
      const i = b.strip.indexOf(into.tab);
      return void (o.button === 'middle' ? b.close(i) : b.show(i));
    }
    if (into?.type === EDIT || into?.type === LIST) b.focusOn(into);
    else if (into && !into.onClick) b.focusOn(tab().page);
    into?.onClick?.();
  };
  // Letters go out a dozen at a time, as in input/index.js. `b.steals` is what happens once so many are out.
  input.type = async (s, signal, still) => {
    const parts = s.match(/[^\n]{1,12}|\n/g) || [];
    let sent = '';
    for (const part of parts) {
      if (still && !still(sent.length)) break;
      if (part === '\n') await input.combo(['enter'], signal);
      else {
        const has = b.focused();
        if (has && (has.type === EDIT || has.writes)) (has.value = (has.all || has === b.bar && has.value === tab()?.url ? '' : has.value || '') + part), (has.all = false), has.onType?.();
        else b.lost = (b.lost || '') + part;
      }
      sent += part;
      if (b.steals && sent.length >= b.steals.after) {
        const { run } = b.steals;
        b.steals = null;
        run();
      }
      await sleep(4);
    }
    r.log.push(`type ${sent.replace(/\n/g, '')}`);
  };
  input.taps = async (key, n) => {
    const has = b.focused();
    r.log.push(`${n} ${key}`);
    if (key === 'backspace' && has?.value) has.value = has.value.slice(0, -n);
  };
  b.side = options.side; // Edge can have its tabs at the side
  b.draw();
  b.desk = new Tabs({ agent: r.agent, input, uia }); // what the desk does with tabs, as in parts/desk.js
  b.desk.review = () => b.review;
  b.part = require('../src/main/parts/in-front')({ agent: r.agent, talk, parts: { desk: { tabs: b.desk } } });
  await talk.start();
  /** Runs commands as the model would write them, after a wish in these words. */
  b.wish = async (text, ...lines) => {
    r.script.push({ text: `${lines.join('\n')}\n` }, { text: 'done ok\n' });
    talk.submit(text);
    await sleep(30);
    for (let i = 0; i < 600 && r.agent.running && !r.agent.approval; i++) await sleep(5);
    if (!r.agent.approval) await r.idle();
    return JSON.stringify(r.requests.at(-1).input);
  };
  /** Says it, for what is done without the model. */
  b.says = async (text) => {
    r.log.length = 0;
    const done = Promise.resolve(talk.submit(text)).catch(() => {});
    for (let over = false; !over && !r.agent.approval && !b.waits?.(); ) over = await Promise.race([done.then(() => true), sleep(10).then(() => false)]);
    if (!r.agent.approval && !b.waits?.()) await r.idle();
    return r.captions.at(-1);
  };
  return b;
}

module.exports = { browser, el, EDIT, LIST, BUTTON, PAGE, TAB };
