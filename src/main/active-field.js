'use strict';
// Reuse a live search box or Run's Open field without toggling its launcher.
// A window title, a cached outline or a blinking caret alone cannot prove focus.
const { holds, plain, tidyName } = require('./outline');
const { Aborted } = require('./input');

const EDIT = 50004;
const SEARCH = /^(?:windows )?search(?: (?:box|bar|field|input|text ?box))?$/;
const RUN = /^(?:windows )?run(?: (?:dialog|menu))?(?: (?:box|bar|field|input|text ?box))?$/;
const OPEN = /^open(?: (?:box|field|input|text ?box))?$/;
const SEARCH_NAME = /^(?:search(?: (?:box|bar|field|input|text ?box))?|type here to search)$/;
const HOST = /^(?:searchhost|searchapp|searchui|startmenuexperiencehost)$/i;

function isRun(input) {
  return /^run$/i.test(input.foregroundTitle?.()) && /^explorer$/i.test(input.foregroundExe?.());
}

const runOK = (input, name) => /^&?ok$/i.test(name?.trim() || '') && isRun(input);

/** Enter may be the first instruction Bob gets, with a command already in Open. */
async function runField(bob, signal) {
  const field = await activeField(bob, { op: 'set', names: ['Open'] }, { signal });
  if (!field?.run) throw Object.assign(new Error('I could not verify the Open field in Run. Select that field and check the command first.'), { pushedBack: true });
  return field;
}

/** An unsuccessful attempt to reach a different window often means the
 * launcher still owns the keyboard. Never dismiss it or submit its text on
 * the strength of that observation alone. */
function obstruction(input) {
  if (isRun(input)) return 'Run is in front. Check the Open field and use set Open for a new entry. If you need the window behind it, focus that window first.';
  if (HOST.test(input.foregroundExe?.())) return 'Windows Search or Start is in front. Check its search field before opening it again. To work behind it, focus the intended window first.';
  return '';
}

const changed = () => Object.assign(new Error('The field taking the keyboard changed. No further keys were sent. Look at the window and field in front before continuing.'), { pushedBack: true });
const context = (bob) => String(bob.input.foreground() || '');
const top = (bob, box) => String(bob.input.windowAt?.(box.x, box.y) || '');
const same = (box, now) => now?.type === EDIT && !now.password && tidyName(now.name) === box.name && holds(box, now, 4) && holds(now, box, 4);

/** Recheck after a possible wait for approval, right before handing over the keys. */
async function verify(bob, field, signal, value = false) {
  const { box, hwnd, layer, front } = field;
  const now = await bob.uia.focused({ identity: true, value, most: 300 });
  if (signal?.aborted) throw new Aborted();
  if (!same(box, now) || (field.runtime && field.runtime !== now.runtime) || hwnd !== context(bob) || front !== bob.inFrontNow() || layer !== top(bob, box) || (field.run && !isRun(bob.input))) throw changed();
  return now;
}

/** The Run dialog can autocomplete a path or still hold its previous command.
 * A checked command cannot authorise a different one, even by one character. */
async function confirmRun(bob, field, signal, text) {
  const now = await verify(bob, field, signal, true);
  if (now.long || typeof now.value !== 'string' || now.value.length > 300 || /[\r\n\0]/.test(now.value) || (text !== undefined && now.value !== text)) {
    throw Object.assign(new Error('The text in Run could not be verified or changed. Enter was not pressed. Check the Open field.'), { pushedBack: true });
  }
  return now.value;
}

/** An explicit field name, or an opener immediately before typing. A bare
 * "press Search" may mean submit, so leave it and numbered buttons alone. */
async function activeField(bob, cmd, batch, point = null) {
  if (batch.going || cmd.id || cmd.mods?.length || (cmd.how && cmd.how !== 'click')) return null;
  const { input, uia } = bob;
  const key = cmd.op === 'key' && cmd.combos.length === 1 && cmd.combos[0].join('+');
  const label = cmd.op === 'key' ? (key === 'win+r' ? 'run' : key === 'win+s' ? 'windows search' : '') :
    cmd.op === 'click' ? cmd.label : cmd.names?.length === 1 ? cmd.names[0] : '';
  if (!label || !uia.focused) return null;
  const name = plain(label).replace(/^(?:the|my) /, '');
  const search = SEARCH.test(name), open = OPEN.test(name);
  if (!search && !open && !RUN.test(name)) return null;
  const typing = /^(?:type|write|paste|set)\s/i.test(batch.upcoming?.()?.trim() || '');
  if (key && !typing && /\b(?:hide|close|toggle|dismiss|put away)\b/i.test(bob.wish || '')) return null;
  if (cmd.op !== 'set' && !key && !typing && /^(?:search|open|run)$/.test(name)) return null;
  const run = !search && isRun(input), shell = search && HOST.test(input.foregroundExe?.());
  if ((!search && !run) || (/^windows search/.test(name) && !shell)) return null;
  const hwnd = context(bob), front = bob.inFrontNow();
  if (!hwnd || (batch.home && batch.home !== front)) throw changed();
  const now = await uia.focused({ identity: true });
  if (batch.signal?.aborted) throw new Aborted();
  if (now?.type !== EDIT || now.password || !(now.w > 0 && now.h > 0)) return null;
  const title = plain(now.name || '');
  if (run) {
    if (!OPEN.test(title)) {
      // A folder can also be called Run. Accept an unnamed edit only inside
      // the Open combo of a dialog with the standard Run controls.
      if (title) return null;
      const list = await uia.outline?.(input.foreground(), { patience: 300 }), items = list?.items || [];
      if (!items.some((r) => r.type === 50003 && OPEN.test(plain(r.name)) && holds(r, now)) ||
          !['ok', 'cancel'].every((n) => items.some((r) => r.type === 50000 && plain(r.name) === n))) return null;
    }
  } else if (!SEARCH_NAME.test(title) && !(shell && (!title || /^search\b/.test(title)))) return null;
  if (point && (Math.abs(point.x - now.x) > now.w / 2 || Math.abs(point.y - now.y) > now.h / 2)) return null;
  // Never carry text into an unrelated popup or type through a control covering this one.
  const box = { type: EDIT, name: tidyName(now.name), x: now.x, y: now.y, w: now.w, h: now.h };
  const layer = top(bob, box);
  if (input.windowAt && (!layer || (layer !== hwnd && layer !== front && !input.popupsOver?.(hwnd)?.some((id) => String(id) === layer)))) throw changed();
  if (!(await uia.lookAt?.(box.x, box.y, { ...box, check: ['focused', true] }, { strict: true }))?.mine) throw changed();
  if (batch.signal?.aborted) throw new Aborted();
  if (hwnd !== context(bob) || front !== bob.inFrontNow() || layer !== top(bob, box)) throw changed();
  return { box, hwnd, layer, front, run, shell, runtime: now.runtime };
}

module.exports = { activeField, verify, confirmRun, obstruction, isRun, runField, runOK };
