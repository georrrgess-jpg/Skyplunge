'use strict';
// A program to write in, for the tests of live typing: it has a cursor, takes its time, corrects words,
// makes signs and lists of what is typed, and the user clicks around in it.
const EventEmitter = require('node:events');

const dice = (seed) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const bare = (s) => s.replace(/\s+/g, '');

/**
 * @param o { slow: ms the program takes for each key, corrects: { word: another }, signs: it makes quotes and dots of its own, lists, indents, sends: enter sends it,
 *   blind: nobody can read it, drops: (n) => whether the n-th key is lost, text, app }
 */
function paper(o = {}) {
  const doc = { text: o.text || '', at: (o.text || '').length, keys: 0, picked: null, sent: [], queue: [], busy: null, list: 0, reads: 0, ...o };
  doc.by = '.'.repeat(doc.text.length); // whose each letter is: '.' stood there before, 'x' was typed
  const put = (s, by = 'x') => {
    if (doc.picked) (doc.by = doc.by.slice(0, doc.picked[0]) + doc.by.slice(doc.picked[1])), (doc.text = doc.text.slice(0, doc.picked[0]) + doc.text.slice(doc.picked[1])), ([doc.at] = doc.picked), (doc.picked = null);
    doc.text = doc.text.slice(0, doc.at) + s + doc.text.slice(doc.at);
    doc.by = doc.by.slice(0, doc.at) + by.repeat(s.length) + doc.by.slice(doc.at);
    doc.at += s.length;
  };
  const swap = (n, s) => {
    if (!s && doc.by.slice(doc.at - n, doc.at).includes('.')) doc.taken = (doc.taken || '') + doc.text.slice(doc.at - n, doc.at); // a letter of theirs
    doc.by = doc.by.slice(0, doc.at - n) + 'x'.repeat(s.length) + doc.by.slice(doc.at);
    doc.text = doc.text.slice(0, doc.at - n) + s + doc.text.slice(doc.at);
    doc.at += s.length - n;
  };
  const letter = (c) => {
    const line = doc.text.slice(doc.text.lastIndexOf('\n', doc.at - 1) + 1, doc.at);
    if (/[\s.,;:!?]/.test(c) && doc.corrects) {
      const word = /[^\s.,;:!?]+$/.exec(line)?.[0];
      if (word && doc.corrects[word] && doc.corrects[word] !== word) swap(word.length, doc.corrects[word]);
    }
    if (doc.signs && c === '"') c = /(?:^|\s)$/.test(line) ? '“' : '”';
    if (doc.signs && c === "'") c = '’';
    put(c);
    if (doc.signs && doc.text.slice(0, doc.at).endsWith('...')) swap(3, '…');
    if (doc.lists && c === ' ' && /^\(?[a-z0-9][.)] $/.test(doc.text.slice(doc.text.lastIndexOf('\n', doc.at - 1) + 1, doc.at))) (swap(3, ''), doc.list++);
  };
  const handle = {
    type: (s) => Array.from(s).forEach(letter),
    paste: (s) => put(s),
    enter: () => {
      if (doc.sends) return void (doc.sent.push(doc.text), (doc.text = ''), (doc.at = 0));
      const line = doc.text.slice(doc.text.lastIndexOf('\n', doc.at - 1) + 1, doc.at);
      put(`\n${doc.indents ? /^[ \t]*/.exec(line)[0] : ''}`);
    },
    softly: () => put('\n'),
    backspace: () => (doc.picked ? put('') : swap(Math.min(1 + (/[\udc00-\udfff]/.test(doc.text[doc.at - 1]) ? 1 : 0), doc.at), '')),
    left: () => ((doc.at = doc.picked ? doc.picked[0] : Math.max(0, doc.at - 1)), (doc.picked = null)),
    // Shift and an arrow: the selection grows from where the cursor is to the left.
    wider: () => ((doc.picked ||= [doc.at, doc.at]), (doc.picked[0] = Math.max(0, doc.picked[0] - 1))),
    right: () => (doc.picked ? ((doc.at = doc.picked[1]), (doc.picked = null)) : (doc.at = Math.min(doc.text.length, doc.at + 1))),
  };
  // What is sent to a slow program waits in a row, and what is read is what it has come to.
  const send = (what, arg) => {
    if (++doc.keys && (what === 'type' || what === 'backspace') && doc.drops?.(doc.keys)) return;
    if (!doc.slow) return handle[what](arg);
    doc.queue.push([what, arg]);
    doc.busy ||= setInterval(() => {
      if (doc.stands) return; // it takes nothing for a while
      const next = doc.queue.shift();
      if (next) handle[next[0]](next[1]);
      else doc.busy = clearInterval(doc.busy);
    }, doc.slow);
  };
  const input = Object.assign(new EventEmitter(), {
    window: 7, down: false, focused: [],
    raw: { exists: () => !doc.closed, anyKeyDown: () => input.down, buttonDown: () => !!doc.button, cursor: () => ({ x: 0, y: 0 }), responsive: () => !doc.hangs },
    foreground: () => input.window,
    focusWindow: (id) => (input.focused.push(id), (input.window = id), true),
    type: async (s) => {
      if (input.window !== 7) throw new Error(`“${s}” went to another window`);
      for (const c of Array.from(s)) send('type', c);
    },
    combo: async (keys) => {
      if (input.window !== 7) throw new Error(`${keys} went to another window`);
      const k = keys.at(-1);
      if (k === 'left' && keys.includes('shift')) send('wider');
      else if (['backspace', 'right', 'left'].includes(k)) send(k);
      else if (k === 'enter') send(keys.length > 1 ? 'softly' : 'enter');
    },
  });
  const read = () => (doc.blind ? null : (doc.reads++, doc.text.slice(0, doc.at)));
  Object.assign(doc, {
    input, before: async (words, { select = false } = {}) => {
      if (doc.blind || doc.picked) return null;
      const is = bare(doc.text.slice(0, doc.at)).endsWith(bare(words));
      if (!is || !select || !words.trim()) return is;
      let from = doc.at, to = doc.at;
      while (/\s/.test(doc.text[to - 1])) to--;
      for (from = to; bare(doc.text.slice(from, to)).length < bare(words).length; ) from--;
      doc.picked = [from, to];
      return true;
    },
    /** What is selected, as Windows tells it. */
    selection: async () => (doc.blind || doc.tellsNothing ? { text: '', known: false } : { text: doc.picked ? doc.text.slice(...doc.picked) : '', known: true }),
    behind: async (n, { after = 0 } = {}) => (await new Promise((r) => setTimeout(r, doc.late?.() ?? 3)), doc.picked || read() === null ? null : { text: doc.text.slice(0, doc.at).slice(-n), readonly: false, after: after ? doc.text.slice(doc.at, doc.at + after) : undefined }),
    beside: async (words, n) => {
      const at = doc.blind ? -1 : doc.text.indexOf(words);
      return at < 0 || doc.text.lastIndexOf(words) !== at ? null : doc.text.slice(at + words.length, at + words.length + n);
    },
    again: async (words) => {
      if (doc.blind) return false;
      // As Windows does it: by the letters that are not spaces, and only when it stands there once.
      const at = [], all = Array.from(doc.text, (c, i) => (/\s/.test(c) ? '' : (at.push(i), c))).join(''), w = bare(words), j = all.indexOf(w);
      if (j < 0 || all.indexOf(w, j + 1) >= 0) return false;
      doc.picked = [at[j], at[j + w.length - 1] + 1];
      return true;
    },
    /** All of it, as Windows hands it over. */
    whole: async () => (doc.blind ? '' : doc.text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()),
    /** They click into the text. */
    click: (at) => {
      doc.at = at;
      doc.picked = null;
      doc.button = true;
      input.emit('user', { x: 5, y: 5, pressed: true });
      doc.button = false;
    },
    /** They type something themselves. */
    writes: (s) => {
      input.emit('user', { x: 5, y: 5, pressed: true });
      put(s);
    },
    insert: async (s) => send('paste', s),
    end: () => clearInterval(doc.busy),
  });
  return doc;
}

const settingsOf = (over = {}) => {
  const values = { liveSpeed: 'natural', liveSlips: 'natural', ...over };
  return { values, get: (k) => values[k], set: (patch) => Object.assign(values, patch) };
};

/** A pen that writes in such a program. */
function penOn(Pen, doc, { settings = {}, seed = 11, times, blindly = false } = {}) {
  const pen = new Pen({
    input: doc.input, settings: settingsOf(settings), random: dice(seed), times: { still: 60, givesUp: 700, atMost: 6000, back: 400, ...times },
    agent: { app: () => doc.app || 'word', insert: (text, _, { plain } = {}) => doc.insert(text, plain), title: () => 'Letter' },
    ...(!blindly && { before: doc.before, behind: doc.behind, again: doc.again, beside: doc.beside, whole: doc.whole }), ...(doc.copied && { copied: doc.copied }), ...(doc.field && { field: doc.field }),
  });
  return pen;
}

module.exports = { paper, penOn, dice, settingsOf };
