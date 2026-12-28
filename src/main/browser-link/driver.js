'use strict';
// Looks at a browser's own extensions page and works it, through UI Automation like everything else Bob does on the
// screen. What is on the page is found by the ids that the browser gives its own controls, so that it works in any
// language, and by their English names where there are none. It only ever reads that one page and the window for
// choosing a folder. Whether a press has done anything is for whoever calls it to look at again.
const { setTimeout: sleep } = require('node:timers/promises');
const { BROWSERS } = require('../browsers');
const { openPlace } = require('../places');
const { isProtected } = require('../private-view');
const { CHROMIUM, FIREFOX } = require('./host-setup');

const EDIT = 50004, BUTTON = 50000;
const PAGE = {
  chrome: /^chrome:\/\/extensions\/?(?:\?.*)?$/i,
  edge: /^edge:\/\/extensions\/?(?:\?.*)?$/i,
  firefox: /^about:debugging#\/runtime\/this-firefox$/i,
};
const FOUND = {
  developer: { ids: /^(?:devMode|developer-?mode(?:-?toggle)?)$/i, names: /^developer mode$/i },
  load: { ids: /^(?:load-?unpacked(?:-?button)?)$/i, names: /^load unpacked(?: extension)?$/i },
  temporary: { ids: /^$/, names: /^load temporary add-?on/i },
  reload: { ids: /^(?:dev-reload-button|reload-?button)$/i, names: /^reload$/i },
  remove: { ids: /^remove-?button$/i, names: /^remove$/i },
  enabled: { ids: /^enable-?toggle$/i, names: /^$/ },
};
const DIALOG = '#32770'; // what Windows calls the window for choosing a file or a folder
const FIELD = /^(?:1152|1148)$/, CHOOSE = '1'; // its box for the folder or the file, and the button that takes it
const KNOWN_MS = 4000;

const same = (a, b) => String(a || '').trim().replace(/[\\/]+$/, '').toLowerCase() === String(b || '').trim().replace(/[\\/]+$/, '').toLowerCase();
const nearest = (list, at) => list.sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y))[0] || null;
/**
 * A control of one card, by where its ID or its name stands. Chrome and Firefox have the buttons at the foot of the
 * card, so what is higher up belongs to a neighbour, however near it is. So does one that another ID is nearer to.
 */
const own = (list, at, ids = []) => {
  const it = nearest(list.filter((r) => r.y >= at.y), at), far = (r) => Math.hypot(r.x - it.x, r.y - it.y);
  return it && ids.every((r) => far(r) >= far(at)) ? it : null;
};
const cannot = (message) => Object.assign(new Error(message), { cannot: true });

module.exports = ({ agent, input, uia }, { pause = sleep } = {}) => {
  const known = new Map(); // which windows show the extensions page; asking takes a while, and the title tells when to ask again

  const windows = (browser) => {
    const all = input.raw?.listWindows?.(true) || input.listWindows();
    return all.filter((w) => w.exe === BROWSERS[browser].exe && !w.minimized && !isProtected(w.id));
  };

  async function onPage(browser, w) {
    const key = browser + '|' + w.id + '|' + w.title, was = known.get(key);
    if (was && Date.now() - was.at < KNOWN_MS) return was.page;
    const info = input.windowInfo(w.id), bar = info && await uia.address(w.id, info);
    const page = PAGE[browser].test(String(bar?.address || '').trim());
    if (known.size > 40) known.clear();
    if (bar) known.set(key, { page, at: Date.now() });
    return page;
  }

  const outline = (id, max = 300) => Promise.resolve(uia.outline(id, { max, patience: 1800, words: true })).catch(() => null);
  const pick = (all, { ids, names }) => all.filter((r) => ids.test(r.automationId || '') || (names.test(r.name || '') && r.type !== 50020));

  /** The window for choosing a folder that belongs to this browser, if one is open. */
  async function chooser(w) {
    const list = await outline(w.id, 80), field = list?.items.find((r) => r.type === EDIT && FIELD.test(r.automationId || ''));
    return { id: w.id, front: !!w.front, field: field || null, value: field?.value || '',
      button: list?.items.find((r) => r.type === BUTTON && r.automationId === CHOOSE) || null };
  }

  /**
   * How far things are, from what can be seen. Nothing is pressed.
   * @returns { running, front, page, unread, developer, load, card, named, near, picker } where the controls carry their
   *          place on the screen. `named` and `near` when only its name can be seen: the ID is hidden while Developer mode is off
   */
  async function look(browser) {
    const mine = windows(browser), firefox = browser === 'firefox';
    const seen = { running: mine.length > 0, front: mine.some((w) => w.front), page: null, unread: false, developer: null, load: null, card: null, named: false, picker: null };
    const box = mine.find((w) => w.className === DIALOG);
    if (box) {
      const picker = await chooser(box);
      if (picker.field) return { ...seen, picker };
    }
    for (const w of mine) {
      if (w.className === DIALOG || !(await onPage(browser, w).catch(() => false))) continue;
      seen.page = { id: w.id, front: !!w.front };
      const list = await outline(w.id);
      if (!list) return { ...seen, unread: true };
      const controls = [...list.items, ...(list.grey || []).map((r) => ({ ...r, off: true }))], words = [...(list.notes || []), ...(list.headings || [])];
      if (!firefox) seen.developer = pick(controls, FOUND.developer).find((r) => typeof r.on === 'boolean' || r.off || r.toggle !== undefined) || null;
      seen.load = pick(controls, firefox ? FOUND.temporary : FOUND.load)[0] || null;
      const title = [...words, ...controls].find((r) => /^bob for browser$/i.test(r.name || ''));
      seen.named = !!title;
      const id = [...words, ...controls].find((r) => String(r.name).includes(firefox ? FIREFOX : CHROMIUM));
      if (id) {
        const others = words.filter((r) => r !== id && /\b[a-p]{32}\b/.test(r.name || ''));
        const version = nearest(words.map((r) => ({ ...r, number: /^(?:version:? ?)?(\d+(?:\.\d+){1,3})$/i.exec(r.name)?.[1] })).filter((r) => r.number), id);
        seen.card = { x: id.x, y: id.y, version: version?.number || '', reload: own(pick(controls, FOUND.reload), id, others), remove: own(pick(controls, FOUND.remove), id, others),
          on: browser === 'chrome' ? own(pick(controls, FOUND.enabled), id, others) : null }; // switching on a neighbour by mistake would be worse than asking
      }
      // Without the ID nothing is pressed, as a name can be anybody's. For showing where to press it is enough.
      else if (title) seen.near = { reload: own(pick(controls, FOUND.reload), title), remove: own(pick(controls, FOUND.remove), title) };
      return seen;
    }
    return seen;
  }

  /** Opens the page in a tab of its own. Browsers take no such address from outside, so Bob types it, as with every settings page. */
  async function open(browser, page, signal) {
    const { browsers } = agent;
    if (browser === 'firefox') {
      if (!await browsers.launch('firefox', page)) throw cannot('I couldn’t open Firefox.');
      return;
    }
    if (!windows(browser).some((w) => w.className !== DIALOG)) {
      const by = await browsers.launch(browser);
      if (!by) throw cannot('I couldn’t open that browser.');
      await agent.raise(by, signal);
    }
    known.clear();
    await openPlace(agent, browser + '://extensions', signal);
  }

  /** Presses one control, from the inside where that works, and with the mouse where it does not. */
  async function press(hwnd, item, what, signal) {
    await agent.vet(what, signal);
    signal.throwIfAborted();
    const r = await uia.pressIn(hwnd, item);
    if (r?.quiet) return;
    if (r?.moved) throw cannot('The page moved while I was pressing.');
    const steady = agent.steady(signal);
    await agent.bring(hwnd, signal);
    steady();
    await input.click(item.x, item.y, { signal, sure: () => {
      steady();
      if (input.windowAt && String(input.windowAt(item.x, item.y)) !== String(hwnd)) throw cannot('Something else is in front of it.');
    } });
  }

  /** Puts the exact folder into the open window and takes it, once the box is seen to say just that. */
  async function choose(browser, path, signal) {
    let { picker } = await look(browser);
    if (!picker) throw cannot('The window for choosing a folder has closed.');
    const put = await uia.setIn(picker.id, picker.field, path);
    if (!put?.quiet) {
      // It would not take it from the inside: type it, but only while that very box has the cursor.
      const steady = agent.steady(signal);
      await agent.bring(picker.id, signal);
      const at = await uia.focused?.();
      steady();
      if (at?.type !== EDIT || String(input.foreground()) !== String(picker.id)) throw cannot('The box for the folder didn’t take the cursor.');
      await input.combo(['ctrl', 'a'], signal);
      await input.type(path, signal);
    }
    await pause(120, undefined, { signal });
    ({ picker } = await look(browser));
    if (!picker?.button || !same(picker.value, path)) throw cannot('I couldn’t check that the right folder is in the box.');
    await press(picker.id, picker.button, 'Choose Bob’s own folder', signal);
  }

  return { look, open, press, choose, forget: () => known.clear() };
};
module.exports.PAGE = PAGE;
module.exports.same = same;
module.exports.cannot = cannot;
