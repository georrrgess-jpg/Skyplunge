'use strict';
// "Hold on" before sending. Only while something serious is open in a mail or a chat - a name that isn't the receiver's, a
// weekday that is wrong, words that could hurt, a promised file that isn't there, an open gap - are the keys and the button that
// send held. A serious slip holds for one second and then goes on by itself; an open gap asks. In all other cases nothing is
// registered, and Enter goes to the program as if Bob weren't there.
const SECOND_MS = 1000;
const AGAIN_MS = 3000; // the button may have moved inside its window since, once they have done something
const KEYS = { chat: [['Enter', 'enter'], ['Control+Enter', 'ctrl+enter']], mail: [['Control+Enter', 'ctrl+enter'], ['Alt+S', 'alt+s']], print: [['Control+P', 'ctrl+p']] };
const SEND = /^(?:send(?: now)?|senden|envoyer|enviar|invia|verzenden|wyślij|skicka)(?:[\s(,.\p{Cf}].{0,30})?$/iu;
const TITLE = { name: (m) => `This goes to ${[m.who || []].flat().join(' and ') || 'somebody else'}, not to “${m.words}”`, date: (m) => (m.fix[0] ? `That day is a ${m.fix[0]}, not a ${m.words}` : 'That date is another day'), tone: () => 'Some words in it could hurt', promise: () => 'You promise a file, and nothing is attached' };

/**
 * @param open () => { kind: 'chat' | 'mail' | 'other', hwnd, marks: [serious ones], gaps: how many are open } or null
 * @param again async () => the same after a fresh look at the field
 */
function sending(ctx, { open, again, card, count = () => {}, deps = {} }) {
  const { input } = ctx, raw = input.raw, keys = ctx.electron.globalShortcut;
  const wait = deps.wait || setTimeout, stop = deps.stop || clearTimeout;
  let bound = new Map(), forKind = '', timer = null, holding = null, guard = null, guardAt = null, looking = 0, offs = [];
  let mine = null; // the window whose keys are held
  let spot = null; // what the button was last looked for in: { hwnd, frame, at, stamp }
  let stood = null; // where that window was a moment ago

  const free = () => { for (const [k, ours] of bound) if (ours) keys.unregister(k); bound.clear(); forKind = ''; mine = null; };
  const frameOf = (hwnd) => JSON.stringify(input.frame?.(hwnd) || null);
  /** Another window has the keyboard, and it is not Bob's own card. */
  const elsewhere = (hwnd) => { const f = raw.foreground(); return String(f) !== String(hwnd) && !(f && raw.ownWindow?.(f)); };
  function letGo() { stop(timer); timer = null; const was = holding; holding = null; if (was) { keys.unregister('Escape'); if (card.kind === 'hold') card.hide(); } return was; }

  /** Passes on what they have pressed. */
  async function pass(go) {
    free();
    unguard();
    try { await go(); } finally { passed = { hwnd: raw.foreground(), at: Date.now() }; }
  }
  let passed = null;
  async function ask(go) {
    if (holding) return; // pressed twice: they have seen it, and it goes on by itself
    const it = (holding = { go });
    const now = await again().catch(() => null);
    if (holding !== it) return;
    if (!now || (!now.marks.length && !now.gaps)) { holding = null; return pass(go); }
    const question = now.gaps > 0, m = now.marks[0];
    const title = question ? (now.gaps === 1 ? 'One gap is still open' : `${now.gaps} gaps are still open`) : (TITLE[m.kind] || (() => 'Look at this first'))(m);
    const p = now.at || raw.cursor();
    const say = (what) => {
      if (holding !== it || !['go', 'back', 'gone'].includes(what)) return;
      letGo();
      count(what === 'go' ? 'sentAnyway' : 'heldBack');
      // Another window by now: what they pressed was not meant for that one.
      if (what === 'go' && String(raw.foreground()) === String(now.hwnd)) pass(go);
    };
    card.show({ kind: 'hold', question, title, words: question ? `Fill ${now.gaps === 1 ? 'it' : 'them'} in first, or ${now.kind === 'other' ? 'go on' : 'send it'} as it is.` : 'I’m holding on for one second.', yes: now.kind === 'other' ? 'Print anyway' : 'Send anyway', at: p }, say);
    Object.assign(it, { hwnd: now.hwnd, say });
    keys.register('Escape', () => say('back'));
    count('held');
    if (!question) timer = wait(() => say('go'), SECOND_MS);
  }
  const press = (combo) => () => {
    const go = async () => { for (let i = 0; i < 40 && raw.anyKeyDown(); i++) await new Promise((r) => setTimeout(r, 15)); await input.combo(combo.split('+')); };
    // They have just gone to another window, and it is that one's key.
    return !holding && mine && elsewhere(mine) ? pass(go) : ask(go);
  };

  /** A window nobody sees over the button that sends. A click on it is passed on after the second. */
  function unguard() { guardAt = spot = null; looking++; if (guard && !guard.isDestroyed()) guard.hide(); }
  /** @returns the one button that sends, or null: which of two sends this one isn't known, and the keys are held all the same */
  async function button(hwnd) {
    const o = await Promise.resolve(ctx.uia.outline?.(hwnd, { max: 200, patience: 900 })).catch(() => null);
    const all = (o?.items || []).filter((i) => SEND.test((i.name || '').trim()) && i.w > 8 && i.h > 8 && i.w < 400 && i.h < 120);
    return all.length === 1 ? all[0] : null;
  }
  async function clicks({ x, y, hwnd, frame }) {
    // In the second that it was held the window may have been moved. Then the button is looked for once more, and nothing else is clicked.
    const b = frameOf(hwnd) === frame ? { x, y } : await button(hwnd);
    if (b && !elsewhere(hwnd)) await input.click(b.x, b.y);
  }
  async function cover({ hwnd }) {
    const turn = ++looking, frame = frameOf(hwnd);
    spot = { hwnd: String(hwnd), frame, at: Date.now(), stamp: raw.inputStamp?.() };
    const b = await button(hwnd);
    if (turn !== looking || !forKind) return;
    if (!b || frameOf(hwnd) !== frame) { guardAt = null; if (guard && !guard.isDestroyed()) guard.hide(); return; }
    if (!guard || guard.isDestroyed()) {
      guard = ctx.makeWindow('writing-lines', { ...ctx.FLOATING, show: false, width: 40, height: 20, title: 'Bob holds on' });
      guard.setContentProtection?.(true);
      offs = [ctx.listen(() => guard, 'signs:linesready', () => ctx.send(guard, 'signs:guard', true)),
        ctx.listen(() => guard, 'signs:guardclick', () => { const to = guardAt; if (to) ask(() => clicks(to)); })];
    }
    const a = ctx.toDip({ x: b.x - b.w / 2, y: b.y - b.h / 2 }), c = ctx.toDip({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
    guard.setBounds({ x: Math.round(a.x), y: Math.round(a.y), width: Math.max(8, Math.round(c.x - a.x)), height: Math.max(8, Math.round(c.y - a.y)) }, false);
    guardAt = { x: b.x, y: b.y, hwnd, frame };
    guard.showInactive();
  }
  /** Keeps the cover where the button is: gone at once with the window, and looked for again where it has come to rest. */
  function follows(now) {
    const id = String(now.hwnd), frame = frameOf(now.hwnd), moving = stood?.hwnd === id && stood.frame !== frame;
    stood = { hwnd: id, frame };
    if (spot && (spot.hwnd !== id || spot.frame !== frame)) unguard();
    if (moving) return;
    if (!spot || (Date.now() - spot.at >= AGAIN_MS && raw.inputStamp?.() !== spot.stamp)) cover(now).catch(() => {});
  }

  /** Called with every look at the keyboard: holds the keys exactly as long as something serious is open. */
  function sync() {
    if (holding) {
      if (guardAt && (elsewhere(guardAt.hwnd) || frameOf(guardAt.hwnd) !== guardAt.frame)) unguard();
      if (holding.hwnd && elsewhere(holding.hwnd)) holding.say('gone');
      return;
    }
    const now = open();
    if (passed && Date.now() - passed.at < 1500) return;
    const kind = now && (now.marks.length || now.gaps) ? (['chat', 'mail'].includes(now.kind) ? now.kind : now.gaps ? 'other' : '') : '';
    if (!kind) { if (forKind) { free(); unguard(); } stood = null; return; }
    if (kind !== forKind) unguard();
    forKind = kind;
    mine = now.hwnd;
    const wanted = new Map([...(KEYS[kind] || []), ...(now.gaps ? KEYS.print : [])]);
    for (const [k, ours] of bound) if (!wanted.has(k)) { if (ours) keys.unregister(k); bound.delete(k); }
    for (const [k, combo] of wanted) if (!bound.has(k)) bound.set(k, keys.register(k, press(combo))); // one that another program has is not asked for again and again
    if (kind !== 'other') follows(now);
  }
  return { sync, holding: () => !!holding, off() { letGo(); free(); unguard(); }, close() { letGo(); free(); unguard(); offs.forEach((off) => off?.()); offs = []; if (guard && !guard.isDestroyed()) guard.destroy(); guard = null; } };
}

module.exports = { sending, SECOND_MS, SEND };
