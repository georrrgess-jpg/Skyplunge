'use strict';
// The sign beside the clock: what it says when the pointer is on it, and a menu that offers only what can be done right now.
const MAX = 127; // characters, more of them Windows does not show
const keysOf = (accel = '') => String(accel).replace('Control', 'Ctrl');
const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const BUSY = new Set(['thinking', 'acting', 'watching', 'drawing', 'asking', 'yielding', 'soon']);
const under = (jobs) => (jobs?.items || []).filter((j) => ['running', 'background', 'waiting'].includes(j.state));
const PAGES = [['coach', 'Cost coach'], ['quick', 'Desktop tools'], ['dinner', 'Dinner planner']];
const oneLine = (s) => String(s).replace(/\s+/g, ' ').trim();

/** @param now { state, detail, question, plan: { steps, at }, jobs: { items }, muted, dozing, shortcut } */
function trayTip(now) {
  const { state, detail, question, plan, muted, dozing, shortcut } = now, jobs = under(now.jobs), more = jobs.length;
  const keys = keysOf(shortcut);
  if (question) return cut(`Bob asks: ${oneLine(question)}`, MAX);
  if (state === 'error') return 'Bob: Something went wrong';
  if (BUSY.has(state)) {
    // A planned step can still be on file while Bob waits for the user.
    let status = detail || (state === 'thinking' ? 'Thinking' : 'Working');
    if (state === 'yielding') status = detail || 'Waiting for you';
    else if (state === 'asking') status = 'Waiting for your answer';
    else if (plan?.steps?.length > 1 && plan.steps[plan.at - 1]) status = `Step ${plan.at} of ${plan.steps.length}: ${plan.steps[plan.at - 1]}`;
    const count = more > 1 ? `\n${more} jobs` : '';
    return cut(`Bob: ${oneLine(status)}`, MAX - count.length) + count;
  }
  if (more) {
    const status = jobs.every((j) => j.state === 'waiting') ? 'waiting' : 'under way';
    return `Bob: ${more === 1 ? '1 job' : `${more} jobs`} ${status}`;
  }
  if (state === 'off') return cut(`Bob is resting${keys ? `\n${keys} wakes him` : ''}`, MAX);
  if (dozing) return 'Bob is dozing\nSay “Hey Bob” or click';
  return muted ? 'Bob is awake, the microphone is off' : 'Bob is listening';
}

// Global shortcuts are already registered. Menus only display them.
const showKeys = (accelerator) => accelerator ? { accelerator, registerAccelerator: false } : {};
const line = { type: 'separator' };

function controls(now, does) {
  const off = now.state === 'off', busy = now.question || BUSY.has(now.state) || under(now.jobs).length > 0;
  const pages = does.openPage ? does.pages?.() || [] : [];
  const links = PAGES.filter(([page]) => pages.includes(page)).map(([page, label]) => ({
    label, click: () => { if (does.pages().includes(page)) does.openPage(page); },
  }));
  const keys = showKeys(now.shortcut);
  return [
    now.question ? { label: 'Answer him', click: does.type, ...keys } : { label: off ? 'Wake Bob' : now.dozing ? 'Listen again' : 'Let Bob rest', click: does.toggle, ...keys },
    ...(busy ? [{ label: 'Stop everything', click: does.stop, ...showKeys(now.stopKey) }] : []),
    ...(now.question ? [] : [{ label: 'Type to Bob', click: does.type }]),
    ...(off || now.dozing ? [] : [{ label: 'Microphone', type: 'checkbox', checked: !now.muted, click: does.mic, ...showKeys(now.muteKey) }]),
    line,
    ...(does.tasks ? [{ label: 'Your tasks', type: 'checkbox', checked: !!now.tasksOpen, click: does.tasks }] : []),
    { label: 'Open Bob’s window', click: does.home },
    ...(links.length ? [{ label: 'Quick access', submenu: links }] : []),
    { label: 'Settings', click: does.settings },
  ];
}

function trayMenu(now, does) {
  return [
    { label: cut(trayTip(now).split('\n')[0], 60).replace(/&/g, '&&'), enabled: false },
    line,
    ...controls(now, does),
    line,
    { label: 'Quit Bob', click: does.quit },
  ];
}

/** A right-click on the bar, or the menu key: the same, and where the bar stands. In the box to write in it is what every such box has. */
function barMenu(now, does, { at = 0.5, writing = false } = {}) {
  if (writing) return [...['cut', 'copy', 'paste'].map((role) => ({ role })), { type: 'separator' }, { role: 'selectAll' }];
  const items = controls(now, does);
  if (!does.place) return items;
  const side = at < 0.34 ? 0 : at > 0.66 ? 1 : 0.5;
  return [
    ...items, line,
    { label: 'Bar position', submenu: [['Left', 0], ['Middle', 0.5], ['Right', 1]].map(([label, to]) => ({ label, type: 'radio', checked: to === side, click: () => does.place(to) })) },
  ];
}

module.exports = { trayTip, trayMenu, barMenu };
