'use strict';
// Several windows at once: all in a grid, only one shown, those two put away or closed. And two things
// with one window that have no place in ./phrases.js: always on top, and an exact size.
// What is not sure to mean this goes on to the others.
const { monitorIn, N } = require('./places');

const ALL = '(?:(?:all|every(?:thing)?|each)(?: of)?(?: (?:my|the|these|those))?(?: open)?(?: (?:windows?|programs?|apps?))?|(?:my|the|these)(?: open)? (?:windows|programs|apps))';
const REST = '(?:(?:all |all of )?(?:the |my )?(?:others?|rest)(?: (?:open )?(?:windows?|programs?|apps?|of (?:the|my) (?:windows|programs|apps)))?|(?:everything|anything|all) else)';
const BUT = '(?:except|but|apart from|other than|besides|aside from)(?: for)?';
const PUTAWAY = '(?:minimi[sz]e|hide|put away|tuck away|get rid of|clear away)', CLOSE = '(?:close|quit|exit|shut(?: down)?|kill|end)';
const HERE = '(?:this|this one|it|that|(?:this|the|the current|my current) (?:window|program|app)|(?:the )?(?:window|one|app) (?:i(?:\'m| am) (?:in|on|using)|in front))';
const ON = `(?: (?:on|over|onto|across) (?:the |my |this |that )?(.{2,30}))?`;
const re = (s) => new RegExp(`^${s}$`, 'i');
const R = {
  grid: [
    re(`(?:tile|arrange|line up|lay out|organi[sz]e|spread(?: out)?|distribute|fit) ${ALL}(?: (?:evenly|neatly|out|up))*(?: (?:in|into|as) (?:a )?(?:grid|tiles|mosaic))?${ON}`),
    re(`(?:show|put|have|get|view|let me see) (?:me )?${ALL} (?:at once|at the same time|in (?:a )?(?:grid|tiles|mosaic)|as (?:a )?(?:grid|tiles))${ON}`),
    re(`(?:make|give me) (?:a |me a )?(?:grid|mosaic) (?:of|with|out of) ${ALL}${ON}`),
  ],
  top: [
    re('(?:always )?(?:keep|make|put|pin|set|have|stick|leave|hold) (.{2,40}?) (?:to |at |stay |be |so it(?:\'s| is) |so it stays )?(?:always )?(?:on|at the) top(?: of (?:everything|all|the others|(?:the |all )?other windows))?(?: all the time| always)?'),
    re('(?:always )?(?:keep|have) (.{2,40}?) (?:in front|in the foreground) (?:of everything|always|all the time)'),
    re('(?:turn on |switch on |enable )?always on top(?: (?:for|on) (.{2,40}))?'),
  ],
  untop: [
    re('(?:stop|quit) (?:keeping|pinning|having) (.{2,40}?) (?:always )?(?:on|at the) top'), re('(?:unpin|un-pin) (.{2,40}?)(?: from (?:the )?top)?'),
    re('(?:don\'t|do not) (?:keep|have) (.{2,40}?) (?:always )?(?:on|at the) top(?: any ?more)?'), re('(?:turn off|switch off|disable|no more|stop) always on top(?: (?:for|on) (.{2,40}))?'), re('(?:take|put) (.{2,40}?) off (?:the )?top'),
  ],
  exact: re('(?:make|resize|set|scale|size) (.{2,40}?) (?:to |be |at |exactly )*(\\d{3,4}) ?(?:by|x|×|times|on) ?(\\d{3,4})(?: ?(?:pixels?|px))?'),
  only: [
    re(`(?:only show|just show|show only|show (?:me )?(?:just|only)|leave only|keep only|only keep|only leave)(?: me)? (.{2,60}?)(?: open| up| on (?:the|my) screen)?`),
    re(`${PUTAWAY} (?:${ALL}|${REST}) ${BUT} (.{2,60})`), re(`${PUTAWAY} ${REST}()`),
    re(`(?:let me )?focus on (?:just |only )(.{2,60})`),
  ],
  closeRest: [re(`${CLOSE} (?:out )?(?:of )?${REST}()`), re(`${CLOSE} (?:out )?(?:of )?(?:${ALL}|${REST}) ${BUT} (.{2,60})`)],
  closeAll: re(`${CLOSE} (?:out )?(?:of )?(?:(?:all|every)(?: of)?(?: (?:my|the|these))?|my|the|these)(?: open| running)? (?:windows?|programs?|apps?|applications?)`),
  share: re('(?:(?:let|make|have|give|put) )?(.{2,40}?) (?:(?:to )?(?:take(?:s)?(?: up)?|fills?|uses?|gets?|covers?|on|in) )?(two thirds|2\\/3|(?:a|one) third|three quarters|(?:a|one) quarter|(?:one )?half)(?: of (?:the|my) (?:screen|monitor|display))?(?: (?:on|to) the (left|right)(?: side)?)?(?:,? (?:and|with) (?:(?:give|let|put) )?(.{2,40}?) (?:(?:to )?(?:take(?:s)?|gets?|have|on|in|fills?) )?(?:the rest|the other (?:half|third|quarter|part|side)|what\'s left|(?:a|one) (?:third|quarter|half)|two thirds|three quarters|half))?'),
  some: re(`(${PUTAWAY}|${CLOSE}) (?:both )?(.{2,80})`),
};
const PART = { 'two thirds': '23', '2/3': '23', third: '13', 'three quarters': '34', quarter: '14', half: '' };
// "Chrome on the left and Notepad small on the right": the small one gets a third, a big one two thirds.
const SIZED = '(?:small|smaller|little|narrow|narrower|slim|big|bigger|large|larger|wide|wider)', BIG = /^(?:big|large|wid)/i;
const UNEVEN = re(`(?:(?:put|have|place|show|snap|move|keep|set|i want|give me) )?(.{2,40}?)(?: (${SIZED}))? (?:on|to|at) the (left|right)(?: side)?,? (?:and|with|then) (?:(?:put|have|place|show|snap|move|keep) )?(.{2,40}?)(?: (${SIZED}))? (?:on|to|at) the (left|right|other)(?: side)?`);
const first = (list, t) => list.map((r) => r.exec(t)).find(Boolean) || null;
const pad = (s) => s.replace(/\s+/g, ' ').trim();

/**
 * @param t the sentence as ./phrases.js has made it plain
 * @param c { thing(name), things(names), names: of the monitors }, both tell only of windows that are open
 */
function several(t, c) {
  let m;
  const one = (said) => (!pad(said || '') || re(HERE).test(pad(said)) ? { here: true } : c.thing(pad(said)));
  const kept = (said) => (!pad(said || '') || re(HERE).test(pad(said)) ? [{ here: true }] : c.things(pad(said)));
  if ((m = first(R.grid, t))) {
    const to = m[1] ? monitorIn(m[1], c.names) || monitorIn(`${m[1]} monitor`, c.names) : null;
    return m[1] && !to && !new RegExp(`^${N}$`, 'i').test(m[1]) ? null : { act: 'grid', ...(to ? { to } : {}) };
  }
  if ((m = first(R.untop, t))) {
    const what = one(m[1]);
    return what && (/top/i.test(t) || c.pinned?.(what)) ? { act: 'top', on: false, what } : null; // "unpin this" may be a tab
  }
  if ((m = first(R.top, t))) {
    const what = one(m[1]);
    // "Put the title at the top" is about a page, and "put it on top" too as long as nothing says window.
    const sure = /\balways\b|\btop of |all the time|\bforeground\b|\bof everything\b/i.test(t) || (/^(?:always )?(?:keep|pin|hold|leave|stick)\b/i.test(t) && /\bon top\b/i.test(t));
    return what && sure ? { act: 'top', on: true, what } : null;
  }
  if ((m = R.exact.exec(t))) {
    const what = one(m[1]), w = Number(m[2]), h = Number(m[3]);
    if (!what || w < 200 || h < 150) return null;
    return what.here && !/\b(?:window|program|app)\b/i.test(m[1]) ? null : { act: 'exact', what, w, h }; // "make it 800 by 600" is most likely a picture
  }
  if ((m = UNEVEN.exec(t)) && !m[2] !== !m[5] && m[3].toLowerCase() !== m[6].toLowerCase()) {
    const a = c.thing(pad(m[1])), b = c.thing(pad(m[4])), left = m[3].toLowerCase() === 'left';
    // Only two windows that are open and are not the same one: all else goes on as before.
    if (a && b && !a.other && !b.other && (a.id || a.name) !== (b.id || b.name)) {
      const [what, rest, side] = m[2] ? [a, b, left ? 'left' : 'right'] : [b, a, left ? 'right' : 'left'];
      return { act: 'share', what, rest, much: BIG.test(m[2] || m[5]) ? '23' : '13', side };
    }
  }
  if ((m = R.share.exec(t))) {
    const what = one(m[1]), rest = m[4] ? c.thing(pad(m[4])) : null;
    if (!what || (m[4] && !rest) || (what.here && !/\b(?:window|program|app|screen|monitor)\b/i.test(t))) return null;
    const part = PART[m[2].toLowerCase().replace(/^(?:a|one) /, '')];
    if (!rest && m[3]) return { act: 'put', things: [{ ...what, spot: `${m[3].toLowerCase()}${part}` }] };
    return { act: 'share', what, rest, much: part, side: m[3]?.toLowerCase() || '' };
  }
  if ((m = first(R.closeRest, t)) && !/\btabs?\b/i.test(t)) {
    const keep = kept(m[1]);
    return keep && { act: 'closerest', keep };
  }
  if (R.closeAll.test(t) && !/^\S+ (?:my|the) (?:window|program|app|application)$/i.test(t)) return { act: 'closerest', keep: [] };
  if ((m = first(R.only, t)) && !/\b(?:tabs?|desktop)\b/i.test(t)) {
    const keep = kept(m[1]);
    return keep && (/^(?:only|just|leave|keep|show)/i.test(t) && keep.some((k) => k.here) && !/\b(?:window|program|app)\b/i.test(t) ? null : { act: 'only', keep });
  }
  // "Close Chrome and open Word" wants two different things. Read as a list it would close them both.
  if ((m = R.some.exec(t)) && /,| and | both /i.test(` ${m[2]}`) && !/(?:,| and| then) (?:then |also |just )?(?:open|start|launch|run|show|bring|keep|leave|switch|go|get|make|put|maximi[sz]e|restore) /i.test(m[2])) {
    const list = c.things(pad(m[2]).replace(/^(?:the |my )?(?:both |two )?/i, ''));
    if (list && list.length > 1 && !list.some((x) => x.here || x.other)) return { act: new RegExp(`^${CLOSE}`, 'i').test(m[1]) && !/^get rid|^clear/i.test(m[1]) ? 'closethese' : 'putaway', list };
  }
  return null;
}

/** Two and more windows as a grid of frames, side by side without a gap. The last row is shared by those that are left. */
function grid(n, work) {
  // As many columns as make the frames look most like a window: a little wider than high.
  let cols = 1, best = Infinity;
  for (let c = 1; c <= n; c++) {
    const rows = Math.ceil(n / c), off = Math.abs(Math.log(work.w / c / (work.h / rows) / 1.35)) + (rows * c - n) * 0.16;
    if (off < best) (best = off), (cols = c);
  }
  const rows = Math.ceil(n / cols), out = [];
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / cols), here = r === rows - 1 ? n - r * cols : cols, k = i - r * cols;
    const x = Math.round((work.w * k) / here), y = Math.round((work.h * r) / rows);
    out.push({ x: work.x + x, y: work.y + y, w: Math.round((work.w * (k + 1)) / here) - x, h: Math.round((work.h * (r + 1)) / rows) - y });
  }
  return out;
}

/** Windows that stay above all others. Off Windows nothing can be pinned. */
function topmost() {
  if (process.platform !== 'win32') return null;
  try {
    const user = require('koffi').load('user32.dll'), set = user.func('bool __stdcall SetWindowPos(intptr hwnd, intptr after, int x, int y, int w, int h, uint32 flags)'), look = user.func('intptr __stdcall GetWindowLongPtrW(intptr hwnd, int index)');
    const is = (id) => (Number(look(id, -20)) & 8) !== 0;
    return { is, set: (id, on) => set(id, on ? -1 : -2, 0, 0, 0, 0, 0x1 | 0x2 | 0x10) && is(id) === on }; // no move, no size, no focus
  } catch {
    return null;
  }
}

module.exports = { several, grid, topmost };
