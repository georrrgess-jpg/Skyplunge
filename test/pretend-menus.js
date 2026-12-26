'use strict';
// A pretend program with deep menus, for desk() in aim-rig.js: a menu bar, drop-downs in drop-downs, a ribbon, a tree,
// right-click menus and a hamburger menu. What is chosen is kept in `chosen` as "File > Export > PDF".
//   { name, sub, key, keys, off, on, away, type }
// `how` is what the program can do: 'inside' opens by UI Automation, 'mouse' only by a click, 'liar' says that it
// opened and does not. `lag` is how long a menu takes to come.
// What was seen on real Windows: `ticks` is 'state' where a tick only shows in what older programs say of themselves, and 'none'
// where it does not show at all; `hides` for how many ms an entry says that it is out of view, Infinity for ever; `toggles` when the key
// of an open menu closes it; `stays` when it stays open after a choice; `mute` when nothing can be read in a menu; `strange` when its window does not look like that of a menu.
const MENU = 50011, TAB = 50019, TREE = 50024, BUTTON = 50000, ITEM = 50007;
const { MENU: MENU_WINDOW } = require('./pretend-uia');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function program(r, { bar = [], tabs = [], tree = [], items = [], buttons = [], how = 'inside', lag = 0, ticks = 'toggle', hides = 0, toggles = false, stays = false, mute = false, strange = false }) {
  const p = { chosen: [], opened: 0, levels: [] }, { input } = r;
  const show = () => (r.things = [...p.fixed, ...p.levels.flatMap((l) => l.things)]);
  const shut = (depth) => {
    for (const l of p.levels.splice(depth)) l.owner && (l.owner.open = l.owner.open === undefined ? undefined : 0);
    show();
  };
  /** An entry of a menu, and what happens when it is opened or chosen. */
  function entry(e, way, depth, at, type = MENU) {
    const t = { type: e.type || type, name: e.name, w: 160, h: 22, ...at, off: e.off, away: e.away, key: e.key, keys: e.keys, help: e.help, own: e.own, front: depth > 0, invokes: how !== 'mouse' && !e.sub };
    if (ticks === 'state') t.state = e.on ? 0x100010 : 0x100000;
    else if (e.on !== undefined && ticks === 'toggle') t.toggle = e.on ? 1 : 0;
    if (e.off) return t;
    if (!e.sub) return Object.assign(t, { onClick: () => (p.chosen.push([...way, e.name].join(' > ')), e.on !== undefined && (e.on = !e.on), stays || shut(0)) });
    const come = () => {
      if (p.levels[depth]?.owner === t) return;
      const put = () => {
        shut(depth);
        p.opened++;
        if (t.open !== undefined) t.open = 1;
        p.levels[depth] = { owner: t, things: e.sub.map((s, i) => entry(s, [...way, e.name], depth + 1, { x: 100 + 170 * (depth + 1), y: 60 + i * 24 })) };
        if (mute) p.levels[depth].things = [];
        if (hides) for (const k of p.levels[depth].things) (k.lies = true), hides < Infinity && setTimeout(() => (k.lies = false), hides);
        show();
      };
      lag ? setTimeout(put, lag) : put();
    };
    if (how === 'inside') Object.assign(t, { open: 0, onExpand: come, onCollapse: () => shut(depth) });
    if (how === 'liar') Object.assign(t, { open: 0, onExpand: () => {} });
    return Object.assign(t, { onClick: come });
  }
  p.fixed = [];
  bar.forEach((e, i) => p.fixed.push(entry(e, [], 0, { x: 40 + i * 70, y: 20, w: 60 })));
  buttons.forEach((e, i) => p.fixed.push(entry(e, [], 0, { x: 960 - i * 40, y: 20, w: 30 }, BUTTON)));
  // The pages of a ribbon: only what is on the chosen one is there.
  const page = [];
  tabs.forEach((e, i) => p.fixed.push(Object.assign({ type: TAB, name: e.name, x: 60 + i * 80, y: 50, w: 70, h: 24, selected: !i, fixed: true }, { onClick: () => turn(i) })));
  function turn(i) {
    p.fixed = p.fixed.filter((t) => !page.includes(t));
    page.splice(0, page.length, ...tabs[i].sub.map((e, k) => entry(e, [tabs[i].name], 0, { x: 90 + k * 100, y: 90, w: 90 }, BUTTON)));
    p.fixed.push(...page);
    p.fixed.filter((t) => t.type === TAB).forEach((t) => (t.selected = t.name === tabs[i].name));
    show();
  }
  if (tabs.length) turn(0);
  // The branches of a tree. What opens pushes the rest down.
  const branches = tree.map(function own(e) {
    return { ...e, sub: e.sub?.map(own), open: false };
  });
  function grow() {
    p.fixed = p.fixed.filter((t) => t.type !== TREE);
    let y = 130;
    (function put(list, way) {
      for (const e of list) {
        const t = { type: TREE, name: e.name, x: 100 + way.length * 12, y: (y += 22), w: 150, h: 20, selected: p.at === e, fixed: true };
        if (e.sub) Object.assign(t, { open: e.open ? 1 : 0, onExpand: () => ((e.open = true), p.opened++, grow()), onCollapse: () => ((e.open = false), grow()) });
        t.onClick = () => ((p.at = e), p.chosen.push([...way, e.name].join(' > ')), grow());
        p.fixed.push(t);
        if (e.open) put(e.sub, [...way, e.name]);
      }
    })(branches, []);
    show();
  }
  if (tree.length) grow();
  // Things with a right-click menu.
  items.forEach((e, i) => p.fixed.push({ type: ITEM, name: e.name, x: 500, y: 200 + i * 30, w: 200, h: 24, selected: false, menu: e.menu, onClick: () => {} }));
  show();
  const { click, combo } = input, { popupsOver } = r.uia.desk;
  p.shut = shut;
  r.uia.desk.popupsOver = () => (strange ? [] : mute ? p.levels.map(() => MENU_WINDOW).slice(0, 1) : popupsOver());
  r.uia.desk.siblings = () => (p.levels.length ? [MENU_WINDOW] : []);
  input.scroll = async () => void r.log.push('wheel');
  input.click = async (x, y, o = {}) => {
    const at = r.things.findLast((t) => Math.abs(t.x - x) <= t.w / 2 && Math.abs(t.y - y) <= t.h / 2 && t.menu);
    if (o.button !== 'right' || !at) return click(x, y, o);
    r.log.push(`right ${at.name}`);
    input.injectedAt = Date.now();
    await sleep(lag);
    shut(0);
    p.opened++;
    p.levels[0] = { owner: null, things: at.menu.map((s, i) => entry(s, [at.name], 1, { x: 600, y: 230 + i * 24 })) };
    show();
  };
  input.combo = async (k, signal) => {
    await combo(k, signal);
    if (/^esc/.test(k.join('+')) && p.levels.length) shut(p.levels.length - 1);
    const by = k[0] === 'alt' && k.length === 2 && p.fixed.find((t) => t.key?.toLowerCase() === `alt+${k[1]}`);
    if (by && toggles && p.levels[0]?.owner === by) shut(0);
    else if (by) by.onClick();
  };
  return p;
}

const EDITOR = [
  { name: '&File', key: 'Alt+F', sub: [
    { name: 'New\tCtrl+N' }, { name: 'Open...\tCtrl+O' }, { name: 'Open Recent', sub: [{ name: 'notes.txt' }, { name: 'plan.md' }] }, { name: 'Save\tCtrl+S', off: true }, { name: 'Save &As...\tCtrl+Shift+S', keys: 'Ctrl+Shift+S' },
    { name: 'Export', sub: [{ name: 'Image…' }, { name: 'PDF document' }, { name: 'Web page', sub: [{ name: 'One file' }, { name: 'With pictures' }] }] }, { name: 'Print...\tCtrl+P' }, { name: 'E&xit' }] },
  { name: '&Edit', key: 'Alt+E', sub: [{ name: 'Undo\tCtrl+Z' }, { name: 'Find...\tCtrl+F' }, { name: 'Delete\tDel' }, { name: 'Select All\tCtrl+A' }] },
  { name: 'F&ormat', key: 'Alt+O', sub: [{ name: 'Word Wrap', on: false }, { name: 'Font...' }] },
  { name: '&View', key: 'Alt+V', sub: [{ name: 'Zoom', sub: [{ name: 'Zoom In\tCtrl+Plus' }, { name: 'Zoom Out\tCtrl+Minus' }] }, { name: 'Status Bar', on: true }] },
  { name: '&Help', sub: [{ name: 'About' }] },
];
const RIBBON = [
  { name: 'Home', sub: [{ name: 'Paste' }, { name: 'Bold', on: false }, { name: 'Styles', sub: [{ name: 'Title' }, { name: 'Heading 1' }] }] },
  { name: 'Insert', sub: [{ name: 'Table' }, { name: 'Pictures', sub: [{ name: 'This Device...' }, { name: 'Online Pictures...' }] }] },
  { name: 'Layout', sub: [{ name: 'Orientation', sub: [{ name: 'Portrait' }, { name: 'Landscape' }] }, { name: 'Margins', sub: [{ name: 'Normal' }, { name: 'Narrow' }] }] },
];
const TREE_OF = [
  { name: 'General', sub: [{ name: 'Startup' }, { name: 'Advanced' }] },
  { name: 'Editor', sub: [{ name: 'Fonts' }, { name: 'Advanced', sub: [{ name: 'Tabs and indents' }] }] },
  { name: 'Keyboard' },
];
const FILES = [{ name: 'report.docx', menu: [{ name: 'Open' }, { name: 'Copy' }, { name: 'Show more options', sub: [{ name: 'Send to', sub: [{ name: 'Desktop (create shortcut)' }] }, { name: 'Properties' }] }] }, { name: 'plan.xlsx', menu: [{ name: 'Rename' }, { name: 'Delete' }] }];
const HAMBURGER = [{ name: 'Settings and more', sub: [{ name: 'Downloads' }, { name: 'More tools', sub: [{ name: 'Task manager' }, { name: 'Developer tools' }] }, { name: 'Print' }] }];

module.exports = { program, EDITOR, RIBBON, TREE_OF, FILES, HAMBURGER };
