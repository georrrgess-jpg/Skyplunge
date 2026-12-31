'use strict';
// Home mounts the next page before disposing of the previous one. A departing
// camera or document view must never switch protection off for its successor.
const users = new WeakMap();
// Content protection hides pixels only. UI Automation and the clipboard use
// native window handles, which Windows can supply as either numbers or bigints.
const hidden = new Map(), latest = new Map();
let change = 0;
const version = () => change;
const handles = () => [...hidden.keys()];
const active = () => hidden.size > 0;
function isProtected(hwnd, since = change) {
  if (!hwnd || (!hidden.size && since === change)) return false;
  const id = String(hwnd);
  // A slow answer can arrive after the private page has already gone away.
  return hidden.has(id) || latest.get(id) > since;
}

// These requests follow the keyboard or pointer, even when a caller supplies
// a window for its title. Check again inside the worker after any queueing.
const focus = new Set(['focus', 'selection', 'before', 'again', 'behind', 'writing', 'reword']);
function follows(kind) {
  return focus.has(kind) || kind === 'point' || kind === 'around' || kind === 'under' || kind === 'bare';
}
function blockedAt(msg, desk, blocked) {
  const unknownOrPrivate = (id) => !id || blocked(id);
  if (focus.has(msg.kind)) return unknownOrPrivate(desk?.foreground?.());
  const at = ({ x, y }) => unknownOrPrivate(desk?.windowAt?.(x, y));
  return msg.kind === 'bare' ? msg.points.some(at) : at(msg);
}

function protect(win) {
  if (!win || win.isDestroyed?.()) return () => {};
  let view = users.get(win);
  if (!view) {
    const bytes = win.getNativeWindowHandle?.();
    const hwnd = bytes && (bytes.length === 4 ? bytes.readUInt32LE() : bytes.readBigUInt64LE());
    win.setContentProtection?.(true);
    view = { count: 0, id: hwnd && String(hwnd) };
    users.set(win, view);
    if (view.id) {
      hidden.set(view.id, view);
      latest.set(view.id, ++change);
      view.closed = () => {
        if (hidden.get(view.id) === view) hidden.delete(view.id);
        users.delete(win);
      };
      win.once?.('closed', view.closed);
    }
  }
  view.count++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--view.count || users.get(win) !== view) return;
    if (view.closed) {
      win.removeListener?.('closed', view.closed);
      view.closed();
    } else users.delete(win);
    if (!win.isDestroyed?.()) win.setContentProtection?.(false);
  };
}
module.exports = { protect, isProtected, active, version, handles, follows, blockedAt };
