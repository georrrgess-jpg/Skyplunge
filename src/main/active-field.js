'use strict';
// Reuse a live search box or Run's Open field without toggling its launcher.
// A window title, a cached outline or a blinking caret alone cannot prove focus.
const { holds, plain, tidyName } = require('./outline');
const { Aborted, sleep } = require('./input');

const EDIT = 50004;
const SEARCH = /^(?:windows )?search(?: (?:box|bar|field|input|text ?box))?$/;
const RUN = /^(?:windows )?run(?: (?:dialog|menu))?(?: (?:box|bar|field|input|text ?box))?$/;
const OPEN = /^open(?: (?:box|field|input|text ?box))?$/;
const SEARCH_NAME = /^(?:search(?: (?:box|bar|field|input|text ?box))?|type here to search)$/;
const SEARCH_HOST = /^(?:searchhost|searchapp|searchui)(?:\.exe)?$/i;
const START_HOST = /^startmenuexperiencehost(?:\.exe)?$/i;
const searchHost = (exe) => SEARCH_HOST.test(exe) || START_HOST.test(exe);

function isRun(input) {
  // File Explorer can be showing an ordinary folder named Run. The Run
  // dialog is fixed-size. Do not enumerate the desktop just to check it.
  return /^run$/i.test(input.foregroundTitle?.()) && /^explorer(?:\.exe)?$/i.test(input.foregroundExe?.()) &&
    !input.raw?.sizable?.(input.foreground());
}

// An explicit open request is different from a request to toggle a Win key.
// Even if UI Automation is busy, never toggle an already visible launcher.
function launcherInFront(input, which) {
  if (which === 'run') return isRun(input);
  return which === 'search' && searchHost(input.foregroundExe?.());
}

const pasteKey = (combo) => ['ctrl+v', 'ctrl+shift+v', 'shift+insert'].includes(combo.join('+'));
const enterKey = (combo) => /^(?:enter|return)$/.test(combo.at(-1));

function searchWindow(input, field, previous) {
  // Enter on the Start menu itself is an ordinary keyboard action. Only
  // treat it as Search when we have actually verified its Search edit.
  const open = field?.shell ? launcherInFront(input, 'search') : SEARCH_HOST.test(input.foregroundExe?.());
  const current = open ? String(input.foreground() || '') : '';
  if ((open && !current) || (previous !== undefined && current !== previous)) {
    throw Object.assign(new Error('Search changed while waiting. Enter was not pressed.'), { pushedBack: true });
  }
  return current;
}

// A model choosing Win+S to *open* Search is different from the user
// asking for those keys themselves. A stray "close" elsewhere in a
// multi-step request must never authorize toggling a launcher.
function launcherKey(bob, batch, cmd, combo) {
  const key = combo.join('+'), which = key === 'win+r' ? 'run' : key === 'win+s' ? 'search' : '';
  if (!which || cmd.combos.length > 1 || batch.going || /^\s*(?:type|write|paste|set|key|click|press)\b/i.test(batch.upcoming?.() || '')) return which;
  const wish = String(bob.request || bob.wish || '').trim().toLowerCase().replace(/\s+/g, ' ')
    .replace(/^(?:(?:hey )?bob[,\s]+)?(?:please )?(?:(?:could|can|would|will) you )?(?:please )?/, '').replace(/(?:,? please)?[.!?]*$/, '');
  const keys = /^(?:(?:press|hit|tap|use) (?:the )?)?win(?:dows)?(?: key)?\s*(?:\+|-|plus|and)\s*([rs])(?: shortcut)?$/.exec(wish);
  if (keys && keys[1] === combo[1]) return '';
  const dismiss = /^(hide|close|toggle|dismiss|put away) (?:the |my )?(.+)$/.exec(wish);
  if (!dismiss || !(which === 'run' ? RUN : SEARCH).test(dismiss[2])) return which;
  if (dismiss[1] !== 'toggle' && !launcherInFront(bob.input, which)) throw changed();
  return '';
}

// A model can queue a paste or Enter on the very next line, even if the
// user asked only to open the window. Keep a live identity for such input.
async function modelLauncher(bob, which, signal, arrivingUntil) {
  const field = await activeLauncher(bob, which, signal, arrivingUntil);
  if (!field?.runtime) throw changed();
  return field;
}

// Start can route bare typing into Search without an edit of its own.
// Once Search itself owns the keys, require its actual field.
function textLauncher(input) {
  const exe = input.foregroundExe?.();
  if (SEARCH_HOST.test(exe)) return 'search';
  return /^explorer(?:\.exe)?$/i.test(exe) && launcherInFront(input, 'run') ? 'run' : '';
}

// A model can start at Ctrl+V, without first asking to open the launcher.
// Pin the edit before any approval that could move focus.
async function prepareInput(bob, batch, cmd) {
  const key = cmd.op === 'key' && cmd.combos[0];
  if (key && !pasteKey(key) && key.join('+') !== 'ctrl+a') return;
  const which = !batch.activeField && !batch.opening && textLauncher(bob.input);
  if (which) batch.activeField = await modelLauncher(bob, which, batch.signal);
  const field = batch.activeField;
  if (key || !(field?.run || field?.shell)) return;
  if (field.shell || cmd.op !== 'type') field.needEmpty = !field.selected && !field.entered;
  if (field.shell && cmd.op === 'type') {
    bob.clicked = null;
    field.expected = (field.selected ? '' : field.expected || '') + cmd.text;
    field.selected = false;
  }
}

function reuseField(bob, batch, field, cmd) {
  if ((field.run || field.shell) && !field.runtime) throw changed();
  batch.activeField = field;
  batch.opening = null;
  if (cmd?.op === 'set') {
    if (field.run || field.shell) field.expected = cmd.text;
    return;
  }
  // No click went out. Do not retry an earlier press or count the
  // unchanged picture as a failure. Reuse grants no permission to type.
  bob.pressed = bob.landing = null;
  bob.granted = false;
  // Ordinary search boxes can auto-replace and report their old contents
  // after a click. Windows Search must never quote a previous private query.
  bob.clicked = field.shell ? null : { at: Date.now(), x: field.box.x, y: field.box.y, typed: bob.typed };
  batch.notes.push(field.run ? 'Run is open. The Open field has the keyboard. Use set Open to replace an earlier command.' : 'The search field already has the keyboard. Type the query directly or use set Search to replace it.');
}

// Win+R and Win+S return before the launcher necessarily owns the keyboard.
// Only wait when another command actually needs it. A different app taking
// focus is a stop, never the recipient of the queued keystrokes.
async function receiveLauncher(bob, batch) {
  const { which, previous, until } = batch.opening;
  while (!launcherInFront(bob.input, which) && Date.now() < until) {
    const current = context(bob);
    if (current && current !== previous) throw changed();
    if (batch.signal.aborted) throw new Aborted();
    await sleep(20);
  }
  batch.activeField = await modelLauncher(bob, which, batch.signal, until);
  batch.opening = null;
}

/** Recheck an explicit “paste here” without reading the text in the field. */
async function editorField(bob, step, signal, previous) {
  const { input, uia } = bob;
  const sameWindow = () => {
    const current = bob.front();
    return current && !current.bubble && String(current.id) === String(step.editorId)
      && current.title === step.editorTitle && current.exe === step.editorExe
      && context(bob) === String(step.editorId);
  };
  try {
    if (!sameWindow()) throw changed();
    const field = await uia.focused?.({ identity: true });
    if (signal.aborted) throw new Aborted();
    if (!sameWindow() || field?.type !== EDIT || field.password !== false || !field.runtime || field.off ||
        (previous && (previous.runtime !== field.runtime || previous.name !== field.name))) throw changed();
    return field;
  } catch (e) {
    if (signal.aborted || e.name === 'Aborted') throw new Aborted();
    throw changed();
  }
}

async function activeLauncher(bob, which, signal, arrivingUntil) {
  if (!launcherInFront(bob.input, which)) return null;
  try {
    const field = await activeField(bob, { op: 'set', names: [which === 'run' ? 'Open' : 'Windows Search'] }, { signal, arrivingUntil });
    if (field && launcherInFront(bob.input, which)) return field;
  } catch (e) {
    if (e.pushedBack || e.name === 'Aborted') throw e;
  }
  if (signal?.aborted) throw new Aborted();
  const what = which === 'run' ? 'Run’s Open field' : 'the Windows Search box';
  throw Object.assign(new Error(`I couldn’t verify ${what}. I left the window and its text alone.`), { pushedBack: true });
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
  if (searchHost(input.foregroundExe?.())) return 'Windows Search or Start is in front. Check its search field before opening it again. To work behind it, focus the intended window first.';
  return '';
}

const changed = () => Object.assign(new Error('The field taking the keyboard changed. No further keys were sent. Look at the window and field in front before continuing.'), { pushedBack: true });
const context = (bob) => String(bob.input.foreground() || '');
const top = (bob, box) => String(bob.input.windowAt?.(box.x, box.y) || '');
const same = (box, now) => now?.type === EDIT && !now.password && tidyName(now.name) === box.name && holds(box, now, 4) && holds(now, box, 4);

function stillHere(bob, field) {
  const { box, hwnd, layer, front, run, shell } = field;
  if (hwnd !== context(bob) || front !== bob.inFrontNow() || layer !== top(bob, box) ||
      (run && !isRun(bob.input)) || (shell && !launcherInFront(bob.input, 'search'))) throw changed();
}

async function checkPoint(bob, field, signal) {
  const { box, runtime } = field;
  const hit = await bob.uia.lookAt?.(box.x, box.y, { ...box, check: ['focused', true], direct: true }, { strict: true });
  if (signal?.aborted) throw new Aborted();
  if (!hit?.mine || hit.password || hit.off || hit.away || (runtime && hit.runtime !== runtime)) throw changed();
  stillHere(bob, field);
}

/** Recheck after a possible wait for approval, right before handing over the keys. */
async function verify(bob, field, signal, value = false) {
  if (signal?.aborted) throw new Aborted();
  stillHere(bob, field);
  // A same-window popup may cover the verified location during consent.
  // The focused value, if needed for Run, must be the final read.
  if (field.run || field.shell) await checkPoint(bob, field, signal);
  const now = await bob.uia.focused({ identity: true, value: value || !!field.needEmpty, most: 300 });
  if (signal?.aborted) throw new Aborted();
  stillHere(bob, field);
  if (!same(field.box, now) || now.off || now.away || (field.runtime && field.runtime !== now.runtime) ||
      ((field.run || field.shell) && now.password !== false)) throw changed();
  if (field.needEmpty) {
    if (now.long || now.value !== '') {
      const hint = field.run ? 'Use set Open to replace an earlier command.' : 'Use set Search to replace an earlier query.';
      throw Object.assign(new Error('I couldn’t verify that the field was empty. Nothing was entered. ' + hint), { pushedBack: true });
    }
    field.needEmpty = false;
  }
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

/** Never quote a private query in a prompt or model report. Match what was
 * typed, or compare the live query on both sides of the user's decision.
 * Moving through results by arrow key may put focus on the result itself. */
async function confirmSearch(bob, field, signal, combo, name) {
  const hwnd = searchWindow(bob.input, field);
  if (!hwnd || (field && !field.shell)) throw changed();
  if (!field && (!name || SEARCH_NAME.test(plain(name)))) field = await modelLauncher(bob, 'search', signal);
  const live = async () => {
    if (!field) {
      if (name !== await bob.uia.focusedName() || hwnd !== searchWindow(bob.input)) throw changed();
      return name;
    }
    const now = await verify(bob, field, signal, true);
    if (now.long || typeof now.value !== 'string' || (field.expected !== undefined && now.value !== field.expected)) throw changed();
    return now.value;
  };
  const before = await live();
  const mode = bob.settings.get('approval');
  if (mode === 'always' || (mode === 'risky' && (!field?.entered || combo.length > 1) && combo.join('+') !== 'ctrl+enter')) {
    const elevated = combo.includes('ctrl') && combo.includes('shift');
    await bob.permit('Open the current Windows Search result' + (elevated ? ' as administrator?' : '?'), signal);
    if (before !== await live()) throw changed();
  }
}

/** An explicit field name, or an opener immediately before typing. A bare
 * "press Search" may mean submit, so leave it and numbered buttons alone. */
async function activeField(bob, cmd, batch, point = null) {
  if (cmd.op === 'key') {
    const which = cmd.combos.length === 1 && launcherKey(bob, batch, cmd, cmd.combos[0]);
    if (!which || !launcherInFront(bob.input, which)) return null;
    return modelLauncher(bob, which, batch.signal);
  }
  if (batch.going || cmd.id || cmd.mods?.length || (cmd.how && cmd.how !== 'click')) return null;
  const { input, uia } = bob;
  const label = cmd.op === 'click' ? cmd.label : cmd.names?.length === 1 ? cmd.names[0] : '';
  if (!label || !uia.focused) return null;
  const name = plain(label).replace(/^(?:the|my) /, '');
  const search = SEARCH.test(name), open = OPEN.test(name);
  if (!search && !open && !RUN.test(name)) return null;
  const typing = /^(?:type|write|paste|set)\s/i.test(batch.upcoming?.()?.trim() || '');
  if (cmd.op !== 'set' && !typing && /^(?:search|open|run)$/.test(name)) return null;
  const run = !search && isRun(input), shell = search && searchHost(input.foregroundExe?.());
  if ((!search && !run) || (/^windows search/.test(name) && !shell)) return null;
  const hwnd = context(bob), front = bob.inFrontNow();
  if (!hwnd || (batch.home && batch.home !== front)) throw changed();
  let now = await uia.focused({ identity: true });
  // A newly opened window can own the keyboard a frame before its edit.
  // Retry a missing reading only, never a different or protected control.
  for (let i = 0; !now && i < 2 && batch.arrivingUntil > Date.now() + 40; i++) {
    if (batch.signal?.aborted) throw new Aborted();
    await sleep(35);
    if (batch.signal?.aborted) throw new Aborted();
    if (hwnd !== context(bob) || front !== bob.inFrontNow() || !launcherInFront(input, run ? 'run' : 'search')) throw changed();
    now = await uia.focused({ identity: true });
  }
  if (batch.signal?.aborted) throw new Aborted();
  if (now?.type !== EDIT || now.combo || now.password || now.off || now.away || !(now.w > 0 && now.h > 0) || ((run || shell) && now.password !== false)) return null;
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
  const field = { box, hwnd, layer, front, run, shell, runtime: now.runtime };
  await checkPoint(bob, field, batch.signal);
  return field;
}

module.exports = { activeField, activeLauncher, launcherInFront, launcherKey, modelLauncher, receiveLauncher, reuseField, textLauncher, prepareInput,
  pasteKey, enterKey, searchWindow, confirmSearch,
  editorField, verify, confirmRun, obstruction, isRun, runField, runOK };
