'use strict';
// Changing a skill by hand, on its page: a step is added, moved or reworded, and "[Customer]" in a step stands
// for something that is different each time. Each function gives { lines, params } and touches nothing.
const { opOf, flat, escape, labels, withValue, explain, MOST } = require('./lines');

const GAPS = /\[([\p{L}][\p{L}\p{N} '’&/-]{0,38})\]/gu;
const KEYS = { control: 'ctrl', strg: 'ctrl', windows: 'win', return: 'enter', escape: 'esc', del: 'delete', 'page down': 'pagedown', 'page up': 'pageup' };

/** What can be added, with the words for the page. */
const STEPS = [
  { id: 'open', name: 'Open', hint: 'A program or an address' },
  { id: 'focus', name: 'Go to a window', hint: 'The name in the title bar' },
  { id: 'file', name: 'Open a file', hint: 'The full file name' },
  { id: 'press', name: 'Press', hint: 'Button or link, e.g. Save | Save now' },
  { id: 'set', name: 'Fill in', hint: 'Box: what goes in it' },
  { id: 'type', name: 'Type', hint: 'What to type where the cursor is' },
  { id: 'key', name: 'Press a key', hint: 'For example: Ctrl+S' },
  { id: 'until', name: 'Wait until it shows', hint: 'Words that show when it is ready' },
  { id: 'checkpoint', name: 'Check before continuing', hint: 'Exact label or window title, e.g. Order saved' },
  { id: 'confirm', name: 'Ask me first', hint: 'What you want to be asked' },
  { id: 'yours', name: 'Leave it to me', hint: 'What you do yourself' },
];

/** The key of a new gap: "Due date" is due_date. */
function keyFor(label, taken) {
  const base = label.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^[^a-z]+|_+$/g, '').slice(0, 20) || 'value';
  let key = base;
  for (let i = 2; taken.has(key); i++) key = `${base}_${i}`;
  return key;
}

/**
 * "[Customer]" becomes a gap: the one of that name, or a new one that is asked for each time.
 * @param was what stood there, which is what a new gap had last time
 */
function named(text, params, { was = '', literal = '' } = {}) {
  const out = [...params];
  const said = String(text).replace(GAPS, (all, label) => {
    let p = out.find((x) => x.label.toLowerCase() === label.trim().toLowerCase());
    if (!p && literal.includes(all)) return all; // these brackets were there before, and are what they are
    if (!p) {
      if (out.length >= MOST.params) throw new Error(`A skill can ask for ${MOST.params} things at most.`);
      p = { key: keyFor(label, new Set(out.map((x) => x.key))), label: label.trim(), kind: 'text', value: whatWas(text, all, was), ask: true };
      out.push(p);
    }
    return `{${p.key}}`;
  });
  return { text: said, params: out };
}
/** "Invoice for Miller" that has become "Invoice for [Customer]" had Miller there. */
function whatWas(text, gap, was) {
  const i = text.indexOf(gap), [a, b] = [text.slice(0, i), text.slice(i + gap.length)];
  return !/\[/.test(a + b) && was.length > a.length + b.length && was.startsWith(a) && was.endsWith(b) ? was.slice(a.length, was.length - b.length).trim() : '';
}

const at = (skill, i) => {
  if (!Number.isInteger(i) || !skill.lines[i]) throw new Error('That step is no longer there.');
  return skill.lines[i];
};

/** Another text in a step. */
function reworded(skill, i, value) {
  const line = at(skill, i), was = explain(line, skill.params).value || '', { text, params } = named(value, skill.params, { was, literal: was });
  return { lines: skill.lines.map((l, n) => (n === i ? withValue(l, text) : l)), params };
}

/** A step goes up or down. The waiting that belongs to it, which is not shown, goes with it. */
function moved(skill, i, by, single = false) {
  at(skill, i);
  const quiet = (l) => !single && ['expect', 'until', 'wait'].includes(opOf(l)), groups = [];
  for (const [n, l] of skill.lines.entries()) quiet(l) && groups.length && n !== i ? groups.at(-1).push(n) : groups.push([n]);
  const g = groups.findIndex((x) => x.includes(i)), to = g + Math.sign(by);
  if (!groups[to]) return null; // it is the first or the last already
  [groups[g], groups[to]] = [groups[to], groups[g]];
  return { lines: groups.flat().map((n) => skill.lines[n]), params: skill.params };
}

/** A new step. @param after the step it comes after, or the end */
function added(skill, kind, said, after = skill.lines.length - 1) {
  if (!STEPS.some((s) => s.id === kind)) throw new Error('That kind of step is not known.');
  const { text, params } = named(String(said || '').trim(), skill.params);
  if (!text) throw new Error('Say what the step is to do.');
  if (skill.lines.length >= MOST.lines) throw new Error(`A skill can have ${MOST.lines} steps at most.`);
  let line = `${kind} ${flat(text)}`;
  if (['press', 'until', 'checkpoint'].includes(kind)) line = `${kind} ${labels(text, kind)}`;
  if (kind === 'type') line = `type ${escape(text)}`;
  if (kind === 'key') line = `key ${text.toLowerCase().split(/\s*\+\s*/).map((k) => KEYS[k.trim()] || k.trim()).join('+')}`;
  if (kind === 'set') {
    const m = /^(.{1,80}?)\s*:\s*([^]+)$/.exec(text);
    if (!m) throw new Error('Write the name of the box, a colon, and what goes in it. For example: “Customer: Miller”.');
    line = `set ${flat(m[1])}: ${escape(m[2])}`;
  }
  if (after !== -1) at(skill, after);
  return { lines: [...skill.lines.slice(0, after + 1), line, ...skill.lines.slice(after + 1)], params };
}

module.exports = { STEPS, named, reworded, moved, added };
