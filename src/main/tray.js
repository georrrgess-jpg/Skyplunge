'use strict';
// The sign beside the clock: what it says when the pointer is on it, and a menu that offers only what can be done right now.
const MAX = 127; // characters, more of them Windows does not show
const keysOf = (accel = '') => String(accel).replace('Control', 'Ctrl');
const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const BUSY = new Set(['thinking', 'acting', 'watching', 'drawing', 'asking', 'yielding', 'soon']);
const under = (jobs) => (jobs?.items || []).filter((j) => ['running', 'background', 'waiting'].includes(j.state));

/** @param now { state, detail, question, plan: { steps, at }, jobs: { items }, muted, dozing, shortcut } */
function trayTip(now) {
  const { state, detail, question, plan, muted, dozing, shortcut } = now, more = under(now.jobs).length;
  const keys = keysOf(shortcut);
  if (question) return cut(`Bob asks: ${question}`, MAX);
  if (BUSY.has(state)) {
    const step = plan?.steps?.length > 1 ? `Step ${plan.at} of ${plan.steps.length}: ${plan.steps[plan.at - 1]}` : detail || (state === 'thinking' ? 'Thinking' : 'Working');
    return cut(`Bob: ${step}`, MAX - 12) + (more > 1 ? `\n${more} jobs` : '');
  }
  if (more) return `Bob: ${more === 1 ? '1 job' : `${more} jobs`} under way`;
  if (state === 'off') return `Bob is resting${keys ? `\n${keys} wakes him` : ''}`;
  if (dozing) return 'Bob is dozing\nSay “Hey Bob” or click';
  return muted ? 'Bob is awake, the microphone is off' : 'Bob is listening';
}

/** @param does { toggle, type, stop, mic, tasks, home, settings, quit } @returns the lines of the menu, for Menu.buildFromTemplate */
function trayMenu(now, does) {
  const off = now.state === 'off', busy = BUSY.has(now.state) || under(now.jobs).length > 0;
  const line = { type: 'separator' };
  // The keys stand there to be learned. They are not taken a second time, that is what registerShortcut does.
  const keys = now.shortcut ? { accelerator: now.shortcut, registerAccelerator: false } : {};
  return [
    { label: cut(trayTip({ ...now, shortcut: '' }).split('\n')[0], 60).replace(/&/g, '&&'), enabled: false },
    line,
    now.question ? { label: 'Answer him', click: does.type, ...keys } : { label: off ? 'Wake Bob' : now.dozing ? 'Listen again' : 'Let Bob rest', click: does.toggle, ...keys },
    ...(busy ? [{ label: 'Stop everything', click: does.stop }] : []),
    ...(now.question ? [] : [{ label: 'Type to Bob', click: does.type }]),
    ...(off || now.dozing ? [] : [{ label: 'Microphone', type: 'checkbox', checked: !now.muted, click: does.mic }]),
    line,
    { label: 'Your tasks', click: does.tasks },
    { label: 'Open Bob’s window', click: does.home },
    { label: 'Settings', click: does.settings },
    line,
    { label: 'Quit Bob', click: does.quit },
  ];
}

/** A right-click on the bar, or the menu key: the same, and where the bar stands. In the box to write in it is what every such box has. */
function barMenu(now, does, { at = 0.5, writing = false } = {}) {
  if (writing) return [...['cut', 'copy', 'paste'].map((role) => ({ role })), { type: 'separator' }, { role: 'selectAll' }];
  const side = at < 0.34 ? 0 : at > 0.66 ? 1 : 0.5;
  return [
    ...trayMenu(now, does).slice(2, -1),
    { label: 'Where the bar stands', submenu: [['Left', 0], ['Middle', 0.5], ['Right', 1]].map(([label, to]) => ({ label, type: 'radio', checked: to === side, click: () => does.place(to) })) },
  ];
}

module.exports = { trayTip, trayMenu, barMenu };
