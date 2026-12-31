'use strict';
// "set Search: lamps" and then "key enter": in a page the text goes into the box from the inside, without the cursor, and Enter
// would go to whatever has it. So the cursor is put into the box first. Costs no request, and nothing at all when it is there already.
const { sleep } = require('../input');
const { short } = require('../outline');

const FOLLOWS = /^(?:shift\+)?(?:enter|return|tab|down|up)$/;
const RECENT_MS = 6000, WAIT_MS = 200;
const covers = (box, p) => !!p && Math.abs(p.x - box.x) <= (box.w + 8) / 2 && Math.abs(p.y - box.y) <= (box.h + 8) / 2;

/** Before a key. @param combo its keys  @throws when the box can't be given the cursor: then the key would land anywhere */
async function stay(bob, combo, signal) {
  const { input, uia } = bob, box = bob.filled;
  if (!box?.quiet || !FOLLOWS.test(combo.join('+')) || Date.now() - box.at > RECENT_MS) return;
  bob.filled = { ...box, quiet: false }; // the key after this one is about wherever this one leads
  if (String(input.foreground()) !== String(box.hwnd) || (input.injectedAt || 0) > box.at) return; // something was pressed since, and the key belongs to that
  if (covers(box, await uia.focused())) return;
  const took = await uia.act?.(box.hwnd, box.item, 'focus');
  for (const end = Date.now() + WAIT_MS; !signal.aborted; await sleep(15)) {
    if (covers(box, await uia.focused())) return;
    if (Date.now() >= end) break;
  }
  if (signal.aborted || took) return; // it has taken it, and only does not tell
  throw Object.assign(new Error(`the cursor is not in “${short(box.name, 40)}”, so ${combo.join('+')} was not pressed; press the button for it, or click the box first`), { pushedBack: true });
}

module.exports = { stay };
