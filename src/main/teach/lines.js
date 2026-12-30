'use strict';
// The steps of a skill are lines in Bob's own command language with {gaps} in
// them. This checks them, fills in the gaps, and says in plain words what each does.
const { toUrl } = require('../apps');
const { labelRisk, assess } = require('../risk');
const { RUNS } = require('../undo/where');
const { dates, meant, write, inWords } = require('./dates');

// Nothing else may be in a skill. Whatever isn't here can't be taught, imported or typed in.
const MAY = new Set(['open', 'focus', 'tab', 'press', 'set', 'type', 'write', 'paste', 'key', 'cell', 'fill', 'file', 'expect', 'until', 'wait', 'checkpoint', 'if', 'unless', 'say', 'confirm', 'yours', 'byeye', 'learned']);
const TYPES = new Set(['type', 'write', 'paste', 'fill', 'set']);
const MOST = { lines: 80, letters: 4000, params: 12 };
const SHELLS = /\b(?:cmd(?:\.exe)?|command prompt|powershell|pwsh|windows terminal|terminal|wsl|bash|git bash|regedit|registry editor|run dialog|task scheduler|group policy)\b/i;
// What else runs what is written for it. Only where something is started by its name: “python” may well be typed.
const RUNNERS = /^(?:wt|mshta|[cw]script|rundll32|regsvr32|msiexec|py(?:thon[\d.w]*)?|node|deno|ruby|perl|java|wmic|bitsadmin|certutil|installutil|msbuild|ssh|cmdkey|schtasks|mmc)(?:\.exe)?$/i;
const AWAY = /^["“']?[\\/]{2}/; // a folder of another computer: only looking there tells it who is asking
const PROGRAM_FILE = /\.(?:exe|msi|bat|cmd|ps1|vbs|js|jse|wsf|scr|com|reg|lnk|hta|jar|msix|appx)\s*$/i;
const GAP = /\{([a-z][a-z0-9_]{0,23})\}/g;

const escape = (s) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/\t/g, '\\t');
const visible = (s) => s.replace(/(?![\n\t])[\p{Cc}\p{DI}]/gu, '');
const flat = (s) => s.replace(/[|\n\r\t]+/g, ' ').replace(/\s+/g, ' ').trim();
const opOf = (line) => /^\S+/.exec(line)?.[0].toLowerCase() || '';
const gaps = (line) => [...line.matchAll(GAP)].map((m) => m[1]);

/**
 * Whether a line may be in a skill. Throws with words for the user when not.
 * @param from 'file' for one that somebody else made: there are things only the user's own may do
 */
function check(line, { from = '', resolved = false } = {}) {
  const { parseLine } = require('../parser');
  if (typeof line !== 'string' || !line.trim() || line.length > MOST.letters) throw new Error('One of the steps is empty or far too long.');
  if (/[\r\n]/.test(line) || visible(line) !== line) throw new Error('One of the steps has hidden characters in it.');
  let cmd;
  try {
    cmd = parseLine(resolved ? line : line.replace(GAP, 'x'));
  } catch (e) {
    throw new Error(`I don’t understand the step “${line.slice(0, 60)}”.`);
  }
  if (!cmd) throw new Error(`I don’t understand the step “${line.slice(0, 60)}”.`);
  for (let c = cmd; c; c = c.then) {
    if (!MAY.has(c.op) || c.id !== undefined) throw new Error(`“${line.slice(0, 60)}” is not something a skill may do.`);
    if (c.op === 'checkpoint' && (c !== cmd || !/^checkpoint\s/i.test(line.trim()))) throw new Error('A checkpoint needs a step of its own.');
    const text = [c.text, c.target, c.name, ...(c.names || [])].filter((s) => typeof s === 'string').join(' ');
    if (c.op === 'open' && /^[a-z][\w+.-]*:/i.test(c.target) && !toUrl(c.target)) throw new Error(`“${c.target.slice(0, 60)}” is not a web address that a skill may open.`);
    if (['file', 'open'].includes(c.op) && PROGRAM_FILE.test(c.name || c.target || '') && !toUrl(c.target || '')) throw new Error('A skill may not start a program file.');
    if (from !== 'file') continue;
    if (['file', 'open'].includes(c.op)) {
      const it = (c.name || c.target || '').trim();
      if (AWAY.test(it)) throw new Error('This skill wants something from another computer, which one from a file may not.');
      if (!toUrl(it) && (RUNS.test(it) || /\.(?:py[wc]?|appref-ms|iso|vhdx?|docm|xlsm|pptm|one)$/i.test(it) || (c.op === 'open' && RUNNERS.test(it)))) throw new Error('This skill wants to start something that runs what is written in it, which one from a file may not.');
    }
    if (c.op === 'learned') throw new Error('This skill has steps that only the one who learned them can do.');
    if (c.op === 'key' && c.combos.some((k) => k.includes('win') && k.some((x) => /^(?:r|x)$/.test(x)))) throw new Error('This skill wants to start something through Windows’ Run box, which one from a file may not.');
    if (['open', 'focus', 'press', 'file', 'if', 'unless'].includes(c.op) && SHELLS.test(text) && !toUrl(c.target || '')) throw new Error('This skill wants to use a command window, which one from a file may not.');
    if (TYPES.has(c.op) && (assess({ op: 'type', text: `${c.text}\n` }, { app: 'terminal', windowTitle: 'Terminal' }) || SHELLS.test(text.split(/\s/)[0]))) throw new Error('This skill has a dangerous command in it.');
  }
  return cmd;
}

/** What a date param gives today. */
const dateFor = (p, words, { now = new Date(), monthFirst = true } = {}) => {
  const d = meant(words, p.format, { now, monthFirst });
  return d ? write(d, p.format) : null;
};

/** The value of a param as it goes into a line, or null when it can't be read. */
function valueOf(p, given, about = {}) {
  const v = visible(String(given ?? p.value ?? '')).trim();
  if (p.kind !== 'date' || !v) return v || null;
  return dateFor(p, v, about);
}

/** A line with its gaps filled in. In an address and in a name a value can't do more than be a word in it. */
function fill(line, values) {
  const op = opOf(line);
  return line.replace(GAP, (all, key) => {
    if (!Object.hasOwn(values, key)) return all;
    const v = String(values[key]);
    if (op === 'open' && /^open\s+https?:/i.test(line)) return encodeURIComponent(v);
    if (TYPES.has(op)) return op === 'set' && line.indexOf(all) < line.indexOf(':') ? flat(v).replace(/[":]/g, ' ') : escape(v);
    return flat(v);
  });
}

/** Check the actual command too. A name can become a key or an address when filled in. */
function filledIn({ lines }, values, { from = '', resolved = false } = {}) {
  return lines.map((l, i) => {
    const line = fill(l, values);
    if (line !== l) {
      try {
        const actual = check(line, { from, resolved });
        // “Press [button]” must not become a keyboard shortcut, and a tab
        // name that happens to begin with “close” must not close the tab.
        let planned = check(l, { from }), now = actual;
        while (planned || now) {
          if (planned?.op !== now?.op || planned?.act !== now?.act) throw new Error('That value changes the action. Use a different label or edit the step.');
          planned = planned.then;
          now = now.then;
        }
      } catch (e) {
        throw new Error(`Step ${i + 1} can’t run. ${e.message}`);
      }
    }
    return line;
  });
}

// --- in plain words ------------------------------------------------------------------
const cut = (s, n = 70) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const KEYS = { ctrl: 'Ctrl', alt: 'Alt', shift: 'Shift', win: 'Windows', enter: 'Enter', esc: 'Esc', tab: 'Tab', space: 'Space', delete: 'Delete', backspace: 'Backspace', pagedown: 'Page down', pageup: 'Page up' };
const KNOWN = { 'ctrl+s': 'Save it', 'ctrl+p': 'Print it', 'ctrl+c': 'Copy it', 'ctrl+x': 'Cut it', 'ctrl+v': 'Paste it', 'ctrl+a': 'Select everything', 'ctrl+w': 'Close the tab', 'ctrl+t': 'Open a new tab', 'ctrl+f': 'Open the search', 'ctrl+n': 'Start a new one', 'alt+f4': 'Close the window', 'ctrl+z': 'Undo that', f5: 'Load it again', enter: 'Press Enter', 'alt+left': 'Go back' };
const keyWords = (combos) => combos.map((c) => KNOWN[c.join('+')] || `Press ${c.map((k) => KEYS[k] || k.toUpperCase()).join('+')}`).join(', then ').replace(/, then (\w)/g, (_, c) => `, then ${c.toLowerCase()}`);
const place = (target) => target.replace(/^https?:\/\/(?:www\.)?/i, '').replace(/\/$/, '');

const byName = new Set(['press', 'expect', 'until', 'checkpoint']);
const risk = (c) => (c.op === 'press' && c.names.some((n) => !!labelRisk(n))) || (c.op === 'key' && !!assess(c, { windowTitle: 'x', typed: '' })) || c.op === 'confirm' || (c.op === 'learned' && c.words.split(/ > |[“”]/).some((n) => !!labelRisk(n))) || (!!c.then && risk(c.then));

/** @returns { text, kind: 'do'|'wait'|'checkpoint'|'yours'|'eye', risky, value: what can be changed about it, with [Label] for a gap } */
function explain(line, params = []) {
  const { parseLine } = require('../parser');
  const named = Object.fromEntries(params.map((p) => [p.key, `[${p.label}]`]));
  const shown = line.replace(GAP, (all, k) => named[k] || all);
  let c;
  try { c = parseLine(shown); } catch {}
  if (!c) return { text: cut(shown), kind: 'do', risky: false, value: null };
  const text = say(c), body = c.text?.replace(/\n+$/, '');
  const value = byName.has(c.op) ? c.names.join(' | ') : { open: () => c.target, focus: () => c.target, tab: () => c.name, key: () => c.combos.map((k) => k.join('+')).join(' '), set: () => body, type: () => body, write: () => body, paste: () => body, file: () => c.name, say: () => c.text, yours: () => c.what, cell: () => c.range, confirm: () => c.text }[c.op]?.();
  const kind = { checkpoint: 'checkpoint', wait: 'wait', expect: 'wait', until: 'wait', yours: 'yours', byeye: 'eye' }[c.op] || 'do';
  return { text: text.replace(/“(\[[^\]“”]+\])”/g, '$1'), kind, risky: risk(c), value: value ?? null };
}

/** The same without leaving anything out, for one that somebody else has written. */
function inFull(line, params = []) {
  const x = explain(line, params);
  if (!x.text.includes('…')) return x;
  const named = Object.fromEntries(params.map((p) => [p.key, `[${p.label}]`]));
  return { ...x, text: `${x.text} In full: ${x.value || line.replace(GAP, (all, k) => named[k] || all)}` };
}

/** Whether steps one after the other write the name of a command window into the Start menu: "power", then "shell". */
function started(lines) {
  let open = false, typed = '';
  for (const l of lines) {
    const op = opOf(l);
    if (op === 'key') { open = /\bwin\b/i.test(l); typed = ''; continue; }
    if (op === 'wait') continue;
    if (!open || !['type', 'write', 'paste'].includes(op)) { open = false; continue; }
    typed += l.replace(/^\S+\s?/, '').replace(/\\n$/, '');
    if (SHELLS.test(typed) || RUNNERS.test(typed.trim())) return true;
  }
  return false;
}

function say(c) {
  const enter = c.enter || /\n$/.test(c.text || '') ? ' and press Enter' : '';
  const body = cut((c.text || '').replace(/\n+$/, '').replace(/\s+/g, ' '));
  switch (c.op) {
    case 'open': return `Open ${cut(place(c.target))}`;
    case 'focus': return `Go to the ${cut(c.target)} window`;
    case 'tab': return `${c.act === 'close' ? 'Close' : 'Go to'} the tab “${cut(c.name)}”`;
    case 'press': return `Press ${c.names.map((n) => `“${cut(n)}”`).join(' or ')}`;
    case 'set': return /^(?:on|off)$/.test(c.text) ? `Switch “${c.names[0]}” ${c.text}` : `Fill in “${c.names[0]}” with “${body}”${enter}`;
    case 'type': case 'write': case 'paste': return body ? `Type “${body}”${enter}` : 'Press Enter';
    case 'fill': return `Fill in the cells${c.at ? ` from ${c.at}` : ''}: ${cut(c.text.replace(/\t/g, ' | ').replace(/\n/g, ' / '))}`;
    case 'cell': return `Go to cell ${c.range}`;
    case 'file': return `Open the file “${cut(c.name)}”`;
    case 'key': return keyWords(c.combos);
    case 'expect': case 'until': return `Wait until ${c.names.map((n) => `“${cut(n, 60)}”`).join(' or ')} shows`;
    case 'learned': return `${c.words}${c.text ? `: ${cut(c.text, 50)}` : ''}`;
    case 'checkpoint': return `Check for ${c.names.map((n) => `“${cut(n, 60)}”`).join(' or ')}`;
    case 'wait': return `Wait up to ${c.ms / 1000} s`;
    case 'if': return `If “${cut(c.names[0], 40)}” shows: ${lower(say(c.then))}`;
    case 'unless': return `If “${cut(c.names[0], 40)}” doesn’t show: ${lower(say(c.then))}`;
    case 'say': return `Say “${body}”`;
    case 'confirm': return `Ask you first: ${body}`;
    case 'yours': return `You do this part: ${lower(cut(c.what, 120))}`;
    case 'byeye': return `Look for it on the screen: ${lower(cut(c.what, 120))}`;
    default: return c.op;
  }
}
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);

/** The line with another value in place of the one that explain() gives. */
function withValue(line, text) {
  const { parseLine } = require('../parser');
  const c = parseLine(line), v = visible(String(text)).trim(), op = opOf(line);
  if (!v && !['set'].includes(op)) throw new Error('That can’t be empty.');
  const enter = /\n$/.test(c.text || '') || c.enter ? '\\n' : '';
  if (op === 'set') {
    const m = /^(set\s+(?:"[^"]+"|“[^”]+”|[^:]+?)\s*:\s?)/i.exec(line);
    return `${m[1]}${escape(v)}${enter}`;
  }
  if (['type', 'write', 'paste'].includes(op)) return `${op} ${escape(v)}${enter}`;
  if (byName.has(c.op)) return `${c.op} ${labels(v, c.op)}`;
  if (c.op === 'key') return `key ${flat(v)}`;
  if (op === 'tab' && c.act === 'close') return `tab close ${flat(v)}`;
  if (op === 'confirm') return `confirm ${flat(v)}`;
  if (op === 'yours') return `yours ${flat(v)}${c.names?.length ? ` | ${c.names.join(' | ')}` : ''}`;
  if (['open', 'focus', 'tab', 'file', 'say', 'cell'].includes(op)) return `${op} ${flat(v)}`;
  throw new Error('This step has nothing to change.');
}

/** Several names for one control, in the order to try them. Only explicit edits may add alternatives. */
function labels(text, kind) {
  const names = [...new Set(text.split('|').map(flat))];
  if (names.includes('')) throw new Error('Give each alternative a name on both sides of the | mark.');
  if (names.length > (kind === 'press' ? 8 : 5)) throw new Error('Too many alternatives. Try fewer names.');
  return names.join(' | ');
}

module.exports = { inFull, started, check, fill, filledIn, valueOf, dateFor, explain, withValue, escape, flat, visible, opOf, gaps, dates, inWords, MOST, TYPES, labels };
