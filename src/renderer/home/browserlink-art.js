// The drawings of the Browser link page: how he and the browsers stand to one another, and where to press in each
// browser. Drawn here, as a photo would be of somebody else's window, in one language and out of date by next month.
const NS = 'http://www.w3.org/2000/svg';
function s(tag, props = {}, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(props)) if (v !== undefined && v !== null) el.setAttribute(k, v);
  el.append(...kids.flat().filter(Boolean));
  return el;
}
const box = (x, y, width, height, rx, cls) => s('rect', { x, y, width, height, rx, class: cls });
const line = (x, y, w, cls = 'faint') => box(x, y, w, 5, 2.5, cls);
const words = (x, y, text, cls = '', anchor = 'start') => s('text', { x, y, class: cls, 'text-anchor': anchor }, text);
const drawing = (w, h, cls, ...kids) => s('svg', { viewBox: `0 0 ${w} ${h}`, class: cls, 'aria-hidden': 'true', focusable: 'false' }, ...kids);

/** He on one side, a browser on the other, and what is between them. @param state new, almost, connected or attention */
export function link(state) {
  const el = drawing(250, 132, 'bl-link-art',
    s('path', { class: 'wire', d: 'M61 66C78 66 82 66 118 66' }),
    s('circle', { class: 'halo', cx: 35, cy: 66, r: 32 }), s('circle', { class: 'dot', cx: 35, cy: 66, r: 21 }),
    s('g', { class: 'window' }, box(118, 19, 124, 94, 11, 'pane'), s('path', { class: 'edge', d: 'M118 40H242' }),
      ...[0, 1, 2].map((n) => s('circle', { cx: 130 + n * 9, cy: 29.5, r: 2.5, class: 'faint' })), box(160, 25, 70, 9, 4.5, 'faint'),
      line(132, 54, 62, 'soft'), line(132, 67, 94), line(132, 78, 82), line(132, 89, 52)),
    s('g', { class: 'badge' }, s('circle', { cx: 90, cy: 66, r: 12 }),
      state === 'connected' ? s('path', { d: 'M84.5 66.500l4 4 7-8' }) : state === 'attention' ? s('path', { d: 'M90 60v7m0 4.500v.200' }) : null));
  el.dataset.state = state;
  return el;
}

const toggle = (x, y, on) => s('g', { class: on ? 'switch on' : 'switch' }, box(x, y, 24, 13, 6.5), s('circle', { cx: x + (on ? 17.5 : 6.5), cy: y + 6.5, r: 4.5 }));
/** A button with its words. The one that is meant wears the light of the page. */
const press = (x, y, w, text, cls = '') => s('g', { class: 'button ' + cls }, box(x, y, w, 19, 5), words(x + w / 2, y + 13, text, 'small', 'middle'));
const spot = (x, y, w, h) => s('g', { class: 'spot' }, box(x - 5, y - 5, w + 10, h + 10, 9, 'here'),
  s('path', { class: 'hand', d: `M${x + w - 4} ${y + h - 3}l12 5-5.2 2.2-2.2 5.200z` }));
const refresh = (x, y) => s('path', { class: 'stroke', d: `M${x + 9.3} ${y + 2.5}a5 5 0 1 0 1 4M${x + 10} ${y}v3.500h-3.5` });

/** His own card on the page of extensions. */
function card(x, y, w, browser) {
  const firefox = browser === 'firefox';
  return s('g', { class: 'card' }, box(x, y, w, 58, 8, 'pane'), s('circle', { class: 'dot', cx: x + 17, cy: y + 17, r: 7 }),
    words(x + 31, y + 20.5, 'Bob for Browser', 'strong'), line(x + 31, y + 28, firefox ? 40 : w * .42),
    firefox ? [press(x + w - 120, y + 35, 50, 'Reload'), press(x + w - 58, y + 35, 50, 'Remove')] : [press(x + 9, y + 35, 48, 'Remove'), refresh(x + w - 54, y + 38), toggle(x + w - 34, y + 38, true)]);
}

/** The window for choosing a folder. @param at 'paste' or 'choose' */
function picker(firefox, at) {
  const field = [73, 128, 170, 19], ok = [165, 156, 78, 19];
  return drawing(320, 204, 'bl-page-art', box(24, 14, 272, 176, 10, 'pane'), words(38, 33, firefox ? 'Select manifest file' : 'Select the extension directory', 'strong'),
    s('path', { class: 'edge', d: 'M24 43H296M100 43V116M24 116H296' }), ...[0, 1, 2, 3].map((n) => line(37, 55 + n * 14, 46 - (n % 2) * 12)),
    ...[0, 1, 2].map((n) => s('g', { class: 'row' }, s('path', { class: 'folder', d: `M113 ${53 + n * 19}h5l2 2h8v8h-15z` }), line(136, 57 + n * 19, 74 - n * 13))),
    words(66, 141, firefox ? 'File:' : 'Folder:', 'small', 'end'), box(...field, 5, 'field'),
    at === 'choose' ? words(80, 141, firefox ? '…\\firefox\\manifest.json' : '…\\browser-extension\\chromium', 'small path') : s('path', { class: 'caret', d: 'M80 132v11' }),
    press(...ok.slice(0, 3), firefox ? 'Open' : 'Select Folder', at === 'choose' ? 'meant' : ''), press(249, 156, 38, 'Cancel'),
    at === 'choose' ? spot(...ok) : spot(...field));
}

/** Where to press at a step. @param seen { step, picking, developer } */
export function picture(browser, { step, picking }) {
  const firefox = browser === 'firefox', edge = browser === 'edge';
  if (picking) return picker(firefox, picking);
  const on = !['page', 'developer'].includes(step), side = edge ? 104 : firefox ? 92 : 0, left = side + 14, wide = 320 - left - 14;
  const inside = [], page = step === 'page';
  const load = firefox ? [left + wide - 128, 60, 128, 19] : edge ? [left + wide - 74, 60, 74, 19] : [14, 72, 78, 19];
  const flip = edge ? [68, 121, 24, 13] : [282, 52, 24, 13], own = firefox ? [left, 92, wide] : edge ? [left, 92, wide] : [14, 104, 172];
  if (side) inside.push(s('path', { class: 'edge', d: `M${side} 44V204` }), firefox ? words(12, 68, 'This Firefox', 'small on') : words(12, 65, 'Extensions', 'strong'), line(12, 80, 52), ...(edge ? [line(12, 93, 60)] : [line(12, 93, 44)]));
  if (firefox) inside.push(words(left, 73, 'Extensions', 'strong'), press(...load.slice(0, 3), 'Load Temporary Add-on…', step === 'folder' ? 'meant' : ''));
  else {
    inside.push(edge ? words(left, 73, 'Installed', 'strong') : words(14, 62, 'Extensions', 'strong'));
    inside.push(edge ? s('text', { x: 12, y: 121, class: 'small' }, s('tspan', { x: 12 }, 'Developer'), s('tspan', { x: 12, dy: 10 }, 'mode')) : words(275, 62, 'Developer mode', 'small', 'end'), toggle(...flip.slice(0, 2), on));
    if (on) inside.push(press(...load.slice(0, 3), 'Load unpacked', step === 'folder' ? 'meant' : ''), !edge && press(98, 72, 78, 'Pack extension'));
  }
  const mine = ['reload', 'connect', 'gone'].includes(step);
  if (mine) inside.push(card(...own, browser));
  else inside.push(s('g', { class: 'others' }, box(...own, 46, 8, 'pane'), line(own[0] + 31, own[1] + 14, 60), line(own[0] + 31, own[1] + 26, own[2] * .4), !edge && !firefox && box(196, 104, 110, 46, 8, 'pane')));
  const [x, y, w] = own;
  const at = { page: [60, 24, 210, 14], developer: flip, folder: load, reload: firefox ? [x + w - 120, y + 35, 50, 19] : [x + w - 56, y + 36, 15, 15], gone: firefox ? [x + w - 58, y + 35, 50, 19] : [x + 9, y + 35, 48, 19] }[step === 'connect' ? 'reload' : step];
  return drawing(320, 204, 'bl-page-art', box(1, 1, 318, 202, 12, 'pane'), ...[0, 1, 2].map((n) => s('circle', { cx: 14 + n * 9, cy: 9.5, r: 2.5, class: 'faint' })),
    s('path', { class: 'edge', d: 'M1 44H319' }), s('path', { class: 'stroke', d: 'M18 26l-5 5 5 5M30 26l5 5-5 5' }), box(60, 22, 210, 17, 8.5, 'field'),
    words(72, 34, firefox ? 'about:debugging' : browser + '://extensions', page ? 'small on' : 'small'),
    s('g', { class: page ? 'later' : '' }, ...inside.filter(Boolean)), at && spot(...at));
}
