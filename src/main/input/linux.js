'use strict';
// X11 input through xdotool. Used for development and automated tests; Windows
// is the shipping target.
const { execFileSync } = require('child_process');

const run = (...args) => {
  try {
    return execFileSync('xdotool', args.map(String), { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch (e) {
    if (e.code === 'ENOENT') throw new Error('xdotool is not installed');
    return '';
  }
};

const KEYS = {
  ctrl: 'ctrl', control: 'ctrl', win: 'super', meta: 'super', cmd: 'super', enter: 'Return', return: 'Return', tab: 'Tab', esc: 'Escape', escape: 'Escape',
  backspace: 'BackSpace', delete: 'Delete', del: 'Delete', insert: 'Insert', home: 'Home', end: 'End', pageup: 'Prior', pgup: 'Prior', pagedown: 'Next', pgdn: 'Next',
  up: 'Up', down: 'Down', left: 'Left', right: 'Right', arrowup: 'Up', arrowdown: 'Down', arrowleft: 'Left', arrowright: 'Right',
  playpause: 'XF86AudioPlay', volumeup: 'XF86AudioRaiseVolume', volumedown: 'XF86AudioLowerVolume', volumemute: 'XF86AudioMute', nexttrack: 'XF86AudioNext', prevtrack: 'XF86AudioPrev',
  ',': 'comma', '.': 'period', '/': 'slash', '-': 'minus', '=': 'equal', plus: 'plus', ';': 'semicolon', '[': 'bracketleft', ']': 'bracketright',
};
const keyName = (n) => KEYS[n] || (/^f\d+$/.test(n) ? n.toUpperCase() : n);
/** { x, y, w, h } from what xdotool says of a window, or null */
function boundsIn(said) {
  const [x, y, w, h] = ['X', 'Y', 'WIDTH', 'HEIGHT'].map((name) => Number(new RegExp(`^${name}=(-?\\d+)$`, 'm').exec(said)?.[1] ?? NaN));
  return [x, y, w, h].every(Number.isFinite) ? { x, y, w, h } : null;
}
const BUTTONS = { left: 1, middle: 2, right: 3 };

module.exports = {
  moveTo: (x, y) => run('mousemove', Math.round(x), Math.round(y)),
  button: (name, down) => run(down ? 'mousedown' : 'mouseup', BUTTONS[name]),
  wheel: (n, horizontal) => run('click', '--delay', 5, '--repeat', Math.max(1, Math.round(Math.abs(n))), horizontal ? (n > 0 ? 7 : 6) : n > 0 ? 5 : 4),
  keyEvent: (name, down) => run(down ? 'keydown' : 'keyup', keyName(name)),
  typeChunk: (text) =>
    text.split(/(\n)/).forEach((part) => {
      if (part === '\n') run('key', 'Return');
      else if (part) run('type', '--delay', 1, '--', part);
    }),
  cursor() {
    const m = /x:(-?\d+) y:(-?\d+)/.exec(run('getmouselocation'));
    return m ? { x: Number(m[1]), y: Number(m[2]) } : { x: 0, y: 0 };
  },
  escapeDown: () => false,
  anyKeyDown: () => false,
  foreground: () => run('getactivewindow'),
  foregroundTitle: () => run('getactivewindow', 'getwindowname'),
  listWindows() {
    const front = run('getactivewindow');
    return run('search', '--onlyvisible', '--name', '.+')
      .split('\n')
      .filter(Boolean)
      .map((id) => ({ id, title: run('getwindowname', id), minimized: false, front: id === front }))
      .filter((w) => w.title && !/^(Bob|Bob overlay|Openbox|picom)$/i.test(w.title))
      .map((w) => ({ ...w, ...boundsIn(run('getwindowgeometry', '--shell', w.id)) }));
  },
  focusWindow: (id) => (run('windowactivate', '--sync', id), true),
  closeWindow: (id) => run('windowclose', id),
  windowInfo: () => ({ x: 0, y: 0, width: 0, height: 0, scale: 1 }),
  area(id) {
    // xdotool counts the frame twice under some window managers, so xwininfo is asked.
    const said = execFileSync('xwininfo', ['-id', id], { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] }), n = (name) => Number(new RegExp(`${name}:\\s*(-?\\d+)`).exec(said)?.[1]);
    return { x: n('Absolute upper-left X'), y: n('Absolute upper-left Y'), w: n('Width'), h: n('Height') };
  },
  showForeground: (how) => run('getactivewindow', how === 'minimize' ? 'windowminimize' : 'windowsize', ...(how === 'minimize' ? [] : ['100%', '100%'])),
  vkFor: keyName,
  boundsIn,
};
