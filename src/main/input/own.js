'use strict';
/**
 * Takes the keyboard away from one of Bob's own windows. Electron then puts in front whatever window lies right under
 * it, which may be the taskbar. So the front goes to `back`, or stays with what the user has gone to by themselves.
 */
function letGo(input, win, back = null) {
  const id = back || (win.isFocused?.() ? null : input.foreground());
  win.setFocusable(false);
  if (!id) return;
  const lost = () => String(input.foreground()) !== String(id);
  if (back || lost()) input.focusWindow(id);
  // Windows may only do it a moment later. A window without a name is the taskbar or the like, where nobody has gone to type.
  for (const ms of [20, 70, 160]) setTimeout(() => lost() && !input.foregroundTitle?.() && input.focusWindow(id), ms).unref?.();
}

const LEFT_MS = 30; // in the very moment in which a window loses the keyboard, Windows cannot say yet who has it now
/** Calls `gone` when the user has left a window of Bob's for something else. */
const onLeft = (win, gone) => win.on('blur', () => setTimeout(() => !win.isDestroyed() && !win.isFocused() && gone(), LEFT_MS));

module.exports = { letGo, onLeft };
