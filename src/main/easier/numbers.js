'use strict';
// Working the PC by voice alone, without a name for anything: a number on each thing that can be pressed, and a grid for
// the places that have nothing to press. This is what is understood, and where the numbers stand; ../parts/numbers.js does it.
// Nothing in here costs anything or leaves this PC.
const { remembered } = require('../later');
const { Opened } = require('../opening');
const { kindOf, holds } = require('../outline');

const ONES = { zero: 0, oh: 0, one: 1, won: 1, two: 2, to: 2, too: 2, three: 3, four: 4, for: 4, five: 5, six: 6, seven: 7, eight: 8, ate: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const TEN = Object.keys(TENS).join('|'), ONE = Object.keys(ONES).join('|');
const N = `(?:\\d{1,3}|(?:(?:one|a|two|three)[\\s-]hundred(?:[\\s-](?:and[\\s-])?)?)?(?:(?:${TEN})(?:[\\s-](?:${ONE}))?|(?:${ONE}))|(?:one|a|two|three)[\\s-]hundred)`;

/** "Forty two", "42", "one hundred and seven" */
function count(words) {
  const t = String(words).toLowerCase().trim();
  if (/^\d+$/.test(t)) return Number(t);
  let n = 0;
  for (const w of t.split(/[\s-]+/)) {
    if (w === 'and') continue;
    if (w === 'a') n = 1;
    else if (w === 'hundred') n = (n || 1) * 100;
    else if (w in TENS) n += TENS[w];
    else if (w in ONES) n += ONES[w];
    else return NaN;
  }
  return n;
}

const re = (s) => new Opened(`^(?:${s})$`, 'i');
const NUMBERS = '(?:the |some |all the )?(?:number|label)s?(?: labels| overlay)?';
const SHOW = re(`(?:(?:show|display|give|put up|turn on|bring up|use)(?: me)? ${NUMBERS}|${NUMBERS} on|number everything|what can i (?:press|click|tap)(?: here)?)(?: (?:here|(on|for|in) (?:this|the) (?:window|page|program|app)|(?:on |for |in )?(?:the )?(taskbar|task bar)|(everywhere|on everything|for everything|on the whole screen)))?`);
const HIDE = re(`(?:(?:hide|remove|clear|turn off|switch off|take away|close|stop|no)(?: me)? (?:showing )?${NUMBERS}|${NUMBERS} off|take ${NUMBERS} away)`);
const KEEP = re(`(?:keep|leave)(?: showing)? ${NUMBERS}(?: (?:on|up|there|visible))?|always show(?: me)? ${NUMBERS}`);
const GRID = re('(?:(?:show|display|give|put up|turn on|bring up|use|open)(?: me)? )?(?:the |a )?(?:mouse |window )?grid(?: on)?(?: (?:here|please))?');
const GRID_OFF = re('(?:hide|remove|clear|turn off|switch off|close|no) (?:the )?(?:mouse )?grid|(?:mouse )?grid off');
const HOW = { press: /^(?:press|click(?: on)?|tap(?: on)?|open|choose|select|hit|push|pick|go to|activate|check|tick|untick|uncheck)$/i, double: /^double[\s-]?(?:click|tap)(?: on)?$/i, right: /^(?:right[\s-]?click(?: on)?|(?:open the )?menu (?:of|for|on))$/i, point: /^(?:hover(?: over| on)?|point (?:at|to)|move (?:(?:the )?mouse )?to|mouse to)$/i, hold: /^(?:(?:press|click) and hold|hold(?: down)?|long press)$/i, focus: /^(?:focus(?: on)?|put the cursor in|cursor in)$/i, what: /^(?:what(?:'s| is)|read(?: me| out)?|describe)$/i };
const DOES = '(?:double[\\s-]?(?:click|tap)|right[\\s-]?click|press and hold|click and hold|long press|hold down|hold|press|click|tap|open|choose|select|hit|push|pick|go to|activate|check|tick|untick|uncheck|menu (?:of|for|on)|hover|point|move(?: (?:the )?mouse)?|focus|put the cursor in|what(?:\'s| is)|read(?: me| out)?|describe)(?: (?:on|at|to|over))?';
const ON_ONE = new RegExp(`^(?:(${DOES}) )?(?:(?:the )?(?:number|label|square|box|cell|field) )?(${N})(?: times)?$`, 'i');
const TYPE = new RegExp(`^(?:type|write|enter|put|fill in) (.+?) (?:in|into|to|on) (?:(?:the )?(?:number|label|field|box) )?(${N})$`, 'i');
const DRAG = new RegExp(`^(?:drag|move|pull) (?:from )?(?:(?:the )?(?:number|label|square) )?(${N}) (?:on ?to|over to|to|into|on) (?:(?:the )?(?:number|label|square) )?(${N})$`, 'i');
const MARK = new RegExp(`^mark (?:(?:the )?(?:number|square|box|cell) )?(${N})$`, 'i');
const SCROLL = new RegExp(`^scroll (?:(?:in |on )?(?:number )?(${N}) )?(up|down)(?: (?:in |on )?(?:number )?(${N}))?$`, 'i');

const howOf = (words) => (words ? Object.keys(HOW).find((k) => HOW[k].test(words.trim())) || null : 'press');
const flat = remembered((text) => String(text).replace(/[‘’]/g, "'").replace(/^(?:(?:ok|okay|now|and|then|please|bob|hey bob)[\s,]+)+/i, '').replace(/(?:[\s,]+(?:please|now|bob))*[\s.!?]*$/i, '').replace(/\s+/g, ' ').trim());

/**
 * @param on what is up: { numbers: how many, or 0, grid: true|false }
 * @returns { act, n, to, text, where } or null when it is not about this
 */
function parse(text, on = {}) {
  const t = flat(text);
  if (!t || t.length > 200) return null;
  let m;
  if ((m = SHOW.exec(t))) return { act: 'show', where: m[2] ? 'taskbar' : m[3] ? 'everywhere' : 'window', tells: /^what/i.test(t) };
  if (HIDE.test(t)) return { act: 'hide' };
  if (KEEP.test(t)) return { act: 'keep' };
  if (GRID_OFF.test(t)) return { act: 'hide' };
  if (GRID.test(t)) return { act: 'grid' };
  if (!on.numbers && !on.grid) return null;
  if (/^(?:never ?mind|cancel|hide (?:them|it)|close (?:them|it)|(?:cancel|dismiss) (?:the )?(?:numbers?|labels|(?:mouse )?grid))$/i.test(t)) return { act: 'hide' };
  if (on.grid) {
    if (/^(?:back|go back|zoom out|out|bigger|undo)$/i.test(t)) return { act: 'out' };
    if (/^(?:mark|mark (?:it|this|here|that)|start (?:here|the drag)|drag from here|pick (?:it|this) up)$/i.test(t)) return { act: 'mark' };
    if ((m = MARK.exec(t))) return within({ act: 'mark', n: count(m[1]) }, on); // "mark 5": it is picked up in that square
    if (/^(?:drop|drag|drop (?:it|here|it here)|drag (?:it )?(?:here|to here)|let go(?: here)?)$/i.test(t)) return { act: 'drop' };
    const bare = howOf(t);
    if (bare && bare !== 'what' && bare !== 'focus') return { act: bare }; // "click": in the middle of what is chosen
  }
  if ((m = DRAG.exec(t))) return within({ act: 'drag', n: count(m[1]), to: count(m[2]) }, on);
  const twice = /^(?:click|tap|press)(?: on)? (.+) twice$/i.exec(t); // "click 5 twice" is a double click
  if ((m = ON_ONE.exec(twice ? `double click ${twice[1]}` : t))) {
    const how = howOf(m[1]), n = count(m[2]);
    if (!how || (/^(?:to|too|for|won|ate|oh)$/i.test(m[2]) && !m[1])) return null; // "too" by itself is a word
    return within({ act: on.grid && !m[1] ? 'zoom' : how, n }, on);
  }
  if (on.grid) return null;
  if ((m = TYPE.exec(t)) && !/^(?:to|too|for|won|ate|oh)$/i.test(m[2])) return within({ act: 'type', text: m[1].replace(/^["“](.*)["”]$/, '$1'), n: count(m[2]) }, on);
  if ((m = SCROLL.exec(t)) && (m[1] || m[3])) return within({ act: 'scroll', n: count(m[1] || m[3]), by: /up/i.test(m[2]) ? -5 : 5 }, on);
  return null;
}
/** A number that is not there is no number of these: with 12 on the screen, "40" may be meant for somebody else. With a verb it is asked about. */
const within = (r, on) => (on.grid && [r.n, r.to].some((n) => n !== undefined && !(n >= 1 && n <= 9)) ? null : Number.isFinite(r.n) && r.n > 0 ? r : null);

// ------------------------------------------------------------------- holding ---
const FOR = `(?: for (?:about )?(${N}|a|half a|a few)(?: and a half)? seconds?)?`;
const HOLD = new RegExp(`^(?:press and hold|hold down|push and hold|click and hold|keep holding|hold)(?: down)?(?: (?:the |my )?(.+?))??(?: down)?${FOR}$`, 'i');
const LET_GO = /^(?:let (?:it )?go(?: of (?:it|the (?:mouse|button|key|\w+(?: key)?)|everything|\w+))?|release(?: (?:it|the (?:mouse|button|key|\w+(?: key)?)|everything|\w+))?|stop holding(?: .+)?)$/i;
const KEYS = { control: 'ctrl', ctrl: 'ctrl', shift: 'shift', alt: 'alt', windows: 'win', space: 'space', 'space bar': 'space', spacebar: 'space', enter: 'enter', tab: 'tab', up: 'up', down: 'down', left: 'left', right: 'right', 'arrow up': 'up', 'up arrow': 'up', 'down arrow': 'down', 'left arrow': 'left', 'right arrow': 'right', delete: 'delete', backspace: 'backspace' };
const MOUSE = /^(?:(?:left )?mouse(?: button)?|left button|left click|click|button)$/i;
const HOLDS_ON = /^(?:on|that|this|thought|please|a (?:second|sec|minute|moment)|it there|off|my (?:calls|beer|horses)|the (?:line|door|phone))\b/i; // "hold on"

/** "Press and hold the record button for three seconds", "hold down shift", "let go" */
function holding(text) {
  const t = flat(text);
  if (LET_GO.test(t)) return { act: 'letgo' };
  const m = HOLD.exec(t);
  if (!m || t.length > 90 || HOLDS_ON.test(t.replace(/^hold /i, ''))) return null;
  const what = (m[1] || '').replace(/ (?:key|button)$/i, '').trim(), asked = /and hold|down/i.test(t);
  const s = !m[2] ? 0 : /half/i.test(m[2]) ? 0.5 : /few/i.test(m[2]) ? 3 : m[2] === 'a' ? 1 : count(m[2]);
  if (!what || MOUSE.test(m[1])) return asked || m[1] ? { act: 'hold', mouse: true, s } : null;
  const key = KEYS[what.toLowerCase()] || (/^[a-z0-9]$|^f\d{1,2}$/i.test(what) && what.toLowerCase());
  if (key) return { act: 'hold', key, s };
  return asked ? { act: 'hold', name: m[1], s } : null;
}

// ----------------------------------------------------------- the mouse by words ---
const SO = `(?:by )?(a (?:tiny )?(?:bit|little)|a lot|(${N})(?: pixels?)?)`, BY = `(?: ${SO})?`;
const WAY = '(up|down|left|right)', NUDGE = new RegExp(`^(?:(?:move|push|nudge|shift) )?(?:the |my )?(?:mouse|pointer|cursor) (?:to the )?${WAY}${BY}$`, 'i'), NUDGE_2 = new RegExp(`^(?:move|push|nudge|shift) (?:the |my )?(?:mouse|pointer) ${SO} ${WAY}$`, 'i');
const CLICKS = [[/^(?:(?:left[\s-]?)?click|click (?:here|there|it|this|that|the mouse))$/i, { button: 'left', count: 1 }], [/^double[\s-]?click(?: (?:here|there|it|this|that))?$/i, { button: 'left', count: 2 }], [/^right[\s-]?click(?: (?:here|there|it|this|that))?$/i, { button: 'right', count: 1 }], [/^triple[\s-]?click(?: (?:here|there|it|this|that))?$/i, { button: 'left', count: 3 }]];
const ROLL = /^(?:(?:start|keep|begin) scrolling(?: (up|down))?(?: (slowly|slow|fast|quickly))?|scroll (up|down)? ?(?:(slowly|fast) )?(?:until i say (?:stop|so)|and keep going|continuously))$/i;
const ROLL_NOW = /^(?:(?:a (?:bit|little)|much|scroll) )?(faster|slower|quicker|slow down|speed up)$|^(?:(?:scroll )?(up|down)|other way|turn (?:round|around))$/i;

/** "Move the mouse left a bit", "click", "start scrolling down" @param on { rolls } whether it scrolls by itself just now */
function hands(text, on = {}) {
  const t = flat(text);
  if (t.length > 60) return null;
  if (on.rolls) {
    if (/^(?:stop(?: (?:scrolling|there|it|here))?|halt|pause|hold it|that's (?:it|far enough|enough)|enough|there|wait)$/i.test(t)) return { act: 'rollstop' };
    const m = ROLL_NOW.exec(t);
    if (m) return m[1] ? { act: 'rollspeed', by: /faster|quicker|speed/i.test(m[1]) ? 1 : -1 } : { act: 'rollway', down: m[2] ? /down/i.test(m[2]) : null };
  }
  let m = ROLL.exec(t);
  if (m && !(on.scrolled && /^keep scrolling$/i.test(t))) return { act: 'roll', down: !/up/i.test(m[1] || m[3] || ''), speed: /slow/i.test(m[2] || m[4] || '') ? 1 : /fast|quick/i.test(m[2] || m[4] || '') ? 3 : 2 };
  const click = CLICKS.find(([one]) => one.test(t));
  if (click) return { act: 'click', ...click[1] };
  if ((m = NUDGE.exec(t))) return { act: 'nudge', way: m[1].toLowerCase(), by: far(m[2], m[3]) };
  if ((m = NUDGE_2.exec(t))) return { act: 'nudge', way: m[3].toLowerCase(), by: far(m[1], m[2]) };
  return null;
}
const far = (words, n) => (n ? count(n) : !words ? 80 : /lot/i.test(words) ? 320 : /tiny/i.test(words) ? 6 : 24);

// ----------------------------------------------------------------- the labels ---
const PRESSES = new Set([50033, 50026, 50006, 50025]); // kinds that say nothing: only with a name

/** What gets a number, in the order it is read: what has a name or can be written in, and buttons without one. */
function things(outline, most = 300) {
  const named = outline.items.filter((i) => i.w > 4 && i.h > 4);
  const others = (outline.spots || []).filter((s) => !s.name && !PRESSES.has(s.type) && s.w >= 10 && s.h >= 10 && s.w < 900 && !named.some((i) => holds(i, s) || (holds(s, i) && i.w * i.h * 3 > s.w * s.h)));
  const rows = [...named, ...others].slice(0, most).sort((a, b) => a.y - b.y || a.x - b.x), out = [];
  for (const r of rows) {
    const row = out.at(-1);
    if (row && r.y - row.y <= Math.max(6, Math.min(r.h, row.h, 40) / 2)) row.list.push(r);
    else out.push({ y: r.y, h: r.h, list: [r] });
  }
  return out.flatMap((r) => r.list.sort((a, b) => a.x - b.x)).map((r, i) => ({ n: i + 1, name: r.name, type: r.type, kind: kindOf(r.type), x: r.x, y: r.y, w: r.w, h: r.h, value: r.value, on: r.on, password: r.password }));
}

const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
/**
 * Where each number stands: beside what it belongs to and not on its words, nor on another number.
 * @param list things with x, y, w, h where x and y are the middle  @param room { w, h }  @param size of the letters
 * @returns [{ n, x, y, w, h, tail }] with x and y as the corner
 */
function place(list, room, size = 14) {
  const boxes = list.map((t) => ({ x: t.x - t.w / 2, y: t.y - t.h / 2, w: t.w, h: t.h })), done = [];
  const high = Math.round(size * 1.35), grid = new Map(), cell = 80;
  const near = (b, fn) => { for (let i = Math.floor(b.x / cell); i <= Math.floor((b.x + b.w) / cell); i++) for (let k = Math.floor(b.y / cell); k <= Math.floor((b.y + b.h) / cell); k++) for (const o of grid.get(`${i},${k}`) || []) fn(o); };
  const put = (b, what) => { for (let i = Math.floor(b.x / cell); i <= Math.floor((b.x + b.w) / cell); i++) for (let k = Math.floor(b.y / cell); k <= Math.floor((b.y + b.h) / cell); k++) { const at = `${i},${k}`; grid.set(at, [...(grid.get(at) || []), what]); } };
  boxes.forEach((b, i) => b.w * b.h < room.w * room.h * 0.2 && put(b, { b, i }));
  list.forEach((t, i) => {
    const b = boxes[i], w = Math.round(String(t.n).length * size * 0.62 + size * 0.7), mid = b.y + b.h / 2 - high / 2;
    const wide = b.w > w * 5, tall = b.h > high * 2.4;
    // Beside it on the left; on its upper corner; on the right; in its own empty end; then wherever it does least harm.
    const spots = [[b.x - w - 3, mid, 0], [b.x - w * 0.35, b.y - high * 0.6, 3], [b.x + b.w + 3, mid, 2], ...(wide ? [[b.x + b.w - w - 4, mid, 1]] : []), ...(tall ? [[b.x + 3, b.y + 3, 1]] : []), [b.x + b.w - w * 0.65, b.y - high * 0.6, 4], [b.x - w * 0.35, b.y + b.h - high * 0.4, 5], [b.x + b.w / 2 - w / 2, b.y - high - 1, 6], [b.x + b.w / 2 - w / 2, b.y + b.h + 1, 6]];
    let best = null;
    for (const [x, y, cost] of spots) {
      const at = { x: Math.max(1, Math.min(room.w - w - 1, x)), y: Math.max(1, Math.min(room.h - high - 1, y)), w, h: high };
      let bad = cost + (Math.abs(at.x - x) + Math.abs(at.y - y)) * 2;
      const seen = new Set();
      near(at, (o) => { if (seen.has(o)) return; seen.add(o); const part = overlap(at, o.b) / (w * high); bad += part * (o.label ? 400 : o.i === i ? 45 : 60); });
      if (!best || bad < best.bad) best = { ...at, bad };
    }
    const { bad, ...at } = best;
    put(at, { b: at, label: true });
    done.push({ n: t.n, x: Math.round(at.x), y: Math.round(at.y), w, h: high });
  });
  return done;
}

/** One of the nine parts of a box, 1 at the top left. */
const part = (box, n) => ({ x: box.x + ((n - 1) % 3) * (box.w / 3), y: box.y + Math.floor((n - 1) / 3) * (box.h / 3), w: box.w / 3, h: box.h / 3 });
const middle = (b) => ({ x: Math.round(b.x + b.w / 2), y: Math.round(b.y + b.h / 2) });

module.exports = { parse, holding, hands, count, things, place, part, middle, flat };
