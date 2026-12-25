'use strict';
// The screen in words, for somebody who can't see it: where they are, what is there from the top to the bottom, what can be
// pressed, what one thing is. Out of what the windows themselves say (outline.js), so it is there at once, always in the same
// order, and free. Told in pieces of twenty seconds; "next" goes on.
const { kindOf, FIELDS } = require('../outline');

const PIECE = 300; // letters, about twenty seconds of speech
const NAMES = { button: 'button', checkbox: 'tick box', dropdown: 'list to choose from', field: 'text box', link: 'link', item: 'item', menu: 'menu item', radio: 'choice', slider: 'slider', number: 'number box', tab: 'tab', 'tree item': 'folder in the tree', row: 'row', 'text area': 'text area', column: 'column' };
const MANY = { 'tick box': 'tick boxes', 'list to choose from': 'lists to choose from', 'text box': 'text boxes', 'number box': 'number boxes', 'folder in the tree': 'folders in the tree' };
const many = (n, word) => `${n} ${n === 1 ? word : MANY[word] || `${word}s`}`;
const short = (s, n = 80) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const list = (all) => (all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`);
const stop = (s) => (/[.!?…]$/.test(s) ? s : `${s}.`);
/** "Inbox - Outlook" is "Inbox" in Outlook. */
function named({ title = '', name = '' } = {}) {
  const bare = title.replace(/\s+[-–—|]\s+[^-–—|]*$/, '').trim();
  return { program: name || title.match(/[-–—|]\s+([^-–—|]+)$/)?.[1]?.trim() || '', title: bare && bare !== name ? bare : '' };
}

/** One thing: "“Bold”, a tick box, on" */
function thing(t, { place = '' } = {}) {
  if (!t) return '';
  const kind = NAMES[t.kind || kindOf(t.type)] || 'button', state = [];
  if (t.password) state.push('for a password');
  else if (t.value) state.push(`it says “${short(t.value, 120)}”`);
  else if (FIELDS.has(t.type) && 'value' in t) state.push('empty');
  if (t.on !== undefined) state.push(kind === 'tab' || kind === 'item' || kind === 'row' ? (t.on ? 'chosen' : '') : t.on ? 'on' : 'off');
  if (t.open) state.push('open');
  if (t.off) state.push('greyed out');
  return stop([t.name ? `“${short(t.name)}”` : 'It has no name', `${/^[aeiou]/.test(kind) ? 'an' : 'a'} ${kind}`, ...state.filter(Boolean), place].filter(Boolean).join(', '));
}

/** "Where am I?" @param win { title, name of the program }  @param focus what has the keyboard, or null */
function where(win, focus) {
  if (!win) return 'No window is open in front. You’re on the desktop.';
  const { program, title } = named(win);
  const at = program ? `You’re in ${program}${title ? `: “${short(title, 100)}”` : ''}.` : `You’re in the window “${short(win.title || 'without a name', 100)}”.`;
  return `${at} ${focus?.name || focus?.type ? `The keyboard is on ${thing(focus).replace(/^It has no name/, 'something without a name')}` : 'I can’t tell what the keyboard is on.'}`;
}

/** The sentences for all of it, in the order it is read. */
function screen(win, outline) {
  const { program, title } = named(win || {}), items = outline?.items || [], front = items.filter((i) => i.front), rest = items.filter((i) => !i.front && !i.frame);
  const out = [`This is ${program || 'a window'}${title ? `, showing “${short(title, 100)}”` : ''}.`];
  if (!items.length) return [...out, 'It doesn’t tell me what is in it. Ask me to describe it, and I look at the picture.'];
  if (front.length) {
    const words = (outline.notes || []).filter((n) => n.front).slice(0, 4).map((n) => n.name).join(' ');
    out.push(`A box is in front${words ? `. It says: ${stop(short(words, 200))}` : '.'} You can choose ${list(front.filter((i) => i.name).slice(0, 8).map((i) => `“${short(i.name, 40)}”`)) || 'nothing that has a name'}.`);
  }
  const kinds = {};
  for (const i of rest) { const k = NAMES[kindOf(i.type)] || 'button'; kinds[k] = (kinds[k] || 0) + 1; }
  if (rest.length) out.push(`${front.length ? 'Behind it are' : 'There are'} ${list(Object.entries(kinds).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, n]) => many(n, k)))}.`);
  const focus = items.find((i) => i.focused);
  if (focus) out.push(`The keyboard is on ${thing(focus)}`);
  // From the top down, under the heading that each thing stands under.
  const heads = (outline.headings || []).filter((h) => !h.front && h.name), under = new Map();
  for (const i of rest.filter((x) => x.name)) {
    const h = heads.filter((x) => x.y < i.y + 4).at(-1);
    under.set(h, [...(under.get(h) || []), i]);
  }
  const say = (i) => (i.value ? `“${short(i.name, 40)}”, which says “${short(i.value, 40)}”` : `“${short(i.name, 50)}”${i.on === true ? ', on' : ''}`);
  const part = (all) => { // as many as one can hold in mind, then how many more
    const some = all.slice(0, 7).map(say);
    return all.length > 7 ? `${some.join(', ')} and ${all.length - 7} more` : list(some);
  };
  if (under.has(undefined)) out.push(`At the top: ${part(under.get(undefined))}.`);
  for (const h of heads) out.push(under.has(h) ? `Under “${short(h.name, 60)}”: ${part(under.get(h))}.` : `Then the heading “${short(h.name, 60)}”.`);
  const notes = (outline.notes || []).filter((n) => !n.front && n.name.length > 12).slice(0, 6).map((n) => stop(short(n.name, 160)));
  if (notes.length) out.push(`It also says: ${notes.join(' ')}`);
  return out;
}

/** What can be pressed, by kind: buttons first. */
function presses(outline) {
  const by = new Map();
  for (const i of (outline?.items || []).filter((x) => x.name && !x.frame)) {
    const k = NAMES[kindOf(i.type)] || 'button';
    by.set(k, [...(by.get(k) || []), i.name]);
  }
  if (!by.size) return ['Nothing here has a name. Say “show the grid” to reach any place on the screen.'];
  return [...by].sort((a, b) => (b[0] === 'button') - (a[0] === 'button')).map(([k, names]) => {
    const own = [...new Set(names)];
    return `${many(own.length, k).replace(/^\d+ (.)/, (all, c) => all.replace(c, c))}: ${own.map((n) => `“${short(n, 40)}”`).join(', ')}.`;
  });
}

/** Sentences in pieces that can be listened to; one that is longer than a piece is cut at a comma. */
function pieces(sentences, most = PIECE) {
  const out = [];
  for (const s of sentences) {
    let left = s;
    while (left.length > most) {
      const at = Math.max(left.lastIndexOf(', ', most), most * 0.5);
      out.push(left.slice(0, at + 1).trim());
      left = left.slice(at + 1).trim();
    }
    if (out.length && out.at(-1).length + left.length < most) out[out.length - 1] += ` ${left}`;
    else out.push(left);
  }
  return out.filter(Boolean);
}

const flat = (text) => String(text).replace(/[‘’]/g, "'").replace(/^(?:(?:ok|okay|now|and|so|bob|hey bob|please|tell me|can you tell me)[\s,]+)+/i, '').replace(/(?:[\s,]+(?:please|now|bob|right now|here))*[\s.!?]*$/i, '').replace(/\s+/g, ' ').trim();
const ASKS = [
  ['where', /^(?:where am i|what (?:window|program|app|page) (?:am i in|is this|is (?:open|in front)|has the focus)|which (?:window|program|app) (?:am i in|is this|is (?:open|in front))|where(?:'s| is) (?:the |my )?(?:cursor|focus|keyboard|caret)|what(?:'s| is| has) (?:the |in )?(?:focus|focused|focussed)|what am i (?:in|on))$/i],
  ['presses', /^(?:what (?:buttons|links|controls|options|choices) (?:are there|can i (?:press|click)|do i have)|read (?:me )?(?:the |all the )?(?:buttons|links|controls)|list (?:the |all the )?(?:buttons|links|controls))$/i],
  ['screen', /^(?:what(?:'s| is) (?:on|in) (?:my|the|this) (?:screen|window|display|page)|what(?:'s| is) there|describe (?:the|my|this) (?:screen|window|page)|what do you see|what can you see|read (?:me )?(?:the|my) screen)$/i],
  ['this', /^(?:what(?:'s| is) (?:this|that|under (?:the|my) (?:mouse|cursor|pointer))|what am i pointing at)$/i],
  ['top', /^(?:read (?:it|this|the (?:page|window|screen|text))(?: to me)? from the (?:top|beginning|start)|read (?:me )?(?:the whole (?:page|window)|everything on (?:the|my) (?:screen|page)))$/i],
];
const GOES = [['next', /^(?:next|more|go on|continue|and then|keep going|carry on|tell me more|what else)$/i], ['back', /^(?:back|go back|previous|before that)$/i], ['again', /^(?:again|say (?:that|it) again|repeat (?:that|it)|once more|what(?: was that)?|pardon)$/i], ['start', /^(?:from the (?:top|start|beginning)|start over|start again)$/i], ['enough', /^(?:stop|enough|that's enough|that's all|okay|ok|thanks|thank you)$/i]];
/** @param going whether he is in the middle of telling */
const asks = (text, going = false) => {
  const t = flat(text);
  if (t.length > 70) return null;
  return (going && GOES.find(([, re]) => re.test(t))?.[0]) || ASKS.find(([, re]) => re.test(t))?.[0] || null;
};

module.exports = { where, screen, presses, thing, pieces, asks, named, PIECE };
