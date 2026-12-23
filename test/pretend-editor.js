'use strict';
// A pretend program with a text in it: a selection, ctrl+c, v, z and y as an editor has them, and
// what Windows can tell about it, if it can.
const toPlain = (s) => s.replace(/\r\n?/g, '\n');

/**
 * @param b the rig  @param o { text, selected, readonly, tells: Windows knows what is selected, reselects: undo selects what comes back,
 *   html: what is copied besides, password, deaf: it takes no paste, rich }
 */
function editor(b, o) {
  const e = { readonly: false, tells: true, reselects: true, window: '', ...o, from: 0, to: 0, past: [], future: [], keys: [] };
  const select = (words) => {
    const at = words ? e.text.indexOf(words) : -1;
    [e.from, e.to] = at < 0 ? [e.text.length, e.text.length] : [at, at + words.length];
    return e;
  };
  e.select = select;
  select(o.selected);
  const chosen = () => e.text.slice(e.from, e.to);
  const state = () => ({ text: e.text, from: e.from, to: e.to });
  const real = b.input.combo;
  b.input.combo = async (k, ...rest) => {
    const keys = k.join('+');
    e.keys.push(keys);
    b.input.selected = e.password ? '' : chosen();
    await real(k, ...rest);
    if (keys === 'ctrl+c' && e.html && chosen()) b.board.held['text/html'] = e.html;
    if (e.readonly || e.deaf) return;
    if (keys === 'ctrl+v') {
      const put = b.pasted.at(-1)['text/plain'];
      e.past.push(state());
      e.future = [];
      e.text = e.text.slice(0, e.from) + put + e.text.slice(e.to);
      e.from = e.to = e.from + put.length;
    }
    if (keys === 'ctrl+z' && e.past.length) {
      e.future.push(state());
      const was = e.past.pop();
      Object.assign(e, was);
      if (!e.reselects) e.from = e.to;
    }
    if (keys === 'ctrl+y' && e.future.length) {
      e.past.push(state());
      Object.assign(e, e.future.pop());
    }
  };
  b.uia.focusedIsPassword = async () => !!e.password;
  b.uia.selection = async () => (e.tells || e.password ? { text: e.password ? '' : chosen(), readonly: e.readonly, known: !e.password, password: !!e.password, name: '', type: 50030, window: e.window } : null);
  b.uia.before = async (text, { select: also } = {}) => {
    if (!e.tells) return null;
    const words = toPlain(text), ends = e.text.slice(0, e.to);
    const there = ends.endsWith(words);
    if (there && also) e.from = e.to - words.length;
    return there;
  };
  b.uia.text = async () => e.text;
  e.type = (words) => {
    e.text = e.text.slice(0, e.from) + words + e.text.slice(e.to);
    e.from = e.to = e.from + words.length;
    b.input.emit('user', { x: 1, y: 1, pressed: true });
  };
  return e;
}

module.exports = { editor };
