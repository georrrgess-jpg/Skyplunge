'use strict';
// "Hold on" before sending. Only while something serious is open in a mail or a chat - a name that isn't the receiver's, a
// weekday that is wrong, words that could hurt, a promised file that isn't there, an open gap - are the keys and the button that
// send held. A serious slip holds for one second and then goes on by itself; an open gap asks. In all other cases nothing is
// registered, and Enter goes to the program as if Bob weren't there.
const SECOND_MS = 1000;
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
  let bound = [], forKind = '', timer = null, holding = null, guard = null, guardAt = null, looking = 0, offs = [];

  const free = () => { for (const k of bound.splice(0)) keys.unregister(k); forKind = ''; };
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
    const mine = (holding = { go });
    const now = await again().catch(() => null);
    if (holding !== mine) return;
    if (!now || (!now.marks.length && !now.gaps)) { holding = null; return pass(go); }
    const question = now.gaps > 0, m = now.marks[0];
    const title = question ? (now.gaps === 1 ? 'One gap is still open' : `${now.gaps} gaps are still open`) : (TITLE[m.kind] || (() => 'Look at this first'))(m);
    const p = now.at || raw.cursor();
    const say = (what) => {
      if (holding !== mine || !['go', 'back', 'gone'].includes(what)) return;
      letGo();
      count(what === 'go' ? 'sentAnyway' : 'heldBack');
      // Another window by now: what they pressed was not meant for that one.
      if (what === 'go' && String(raw.foreground()) === String(now.hwnd)) pass(go);
    };
    card.show({ kind: 'hold', question, title, words: question ? `Fill ${now.gaps === 1 ? 'it' : 'them'} in first, or ${now.kind === 'other' ? 'go on' : 'send it'} as it is.` : 'I’m holding on for one second.', yes: now.kind === 'other' ? 'Print anyway' : 'Send anyway', at: p }, say);
    keys.register('Escape', () => say('back'));
    count('held');
    if (!question) timer = wait(() => say('go'), SECOND_MS);
  }
  const press = (combo) => () => ask(async () => { for (let i = 0; i < 40 && raw.anyKeyDown(); i++) await new Promise((r) => setTimeout(r, 15)); await input.combo(combo.split('+')); });

  /** A window nobody sees over the button that sends. A click on it is passed on after the second. */
  function unguard() { guardAt = null; looking++; if (guard && !guard.isDestroyed()) guard.hide(); }
  async function cover(now) {
    const mine = ++looking, o = await Promise.resolve(ctx.uia.outline?.(now.hwnd, { max: 200, patience: 900 })).catch(() => null);
    if (mine !== looking || !forKind) return;
    const all = (o?.items || []).filter((i) => SEND.test((i.name || '').trim()) && i.w > 8 && i.h > 8 && i.w < 400 && i.h < 120);
    if (all.length !== 1) return; // which of two sends this one isn't known: the keys are held all the same
    const b = all[0], at = { x: b.x, y: b.y };
    if (!guard || guard.isDestroyed()) {
      guard = ctx.makeWindow('writing-lines', { ...ctx.FLOATING, show: false, width: 40, height: 20, title: 'Bob holds on' });
      guard.setContentProtection?.(true);
      offs = [ctx.listen(() => guard, 'signs:linesready', () => ctx.send(guard, 'signs:guard', true)),
        ctx.listen(() => guard, 'signs:guardclick', () => { const to = guardAt; if (to) ask(() => { guard.hide(); return input.click(to.x, to.y); }); })];
    }
    const a = ctx.toDip({ x: b.x - b.w / 2, y: b.y - b.h / 2 }), c = ctx.toDip({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
    guard.setBounds({ x: Math.round(a.x), y: Math.round(a.y), width: Math.max(8, Math.round(c.x - a.x)), height: Math.max(8, Math.round(c.y - a.y)) }, false);
    guardAt = { ...at, hwnd: now.hwnd };
    guard.showInactive();
  }

  /** Called with every look at the keyboard: holds the keys exactly as long as something serious is open. */
  function sync() {
    if (holding) return;
    const now = open();
    if (passed && Date.now() - passed.at < 1500) return;
    const kind = now && (now.marks.length || now.gaps) ? (['chat', 'mail'].includes(now.kind) ? now.kind : now.gaps ? 'other' : '') : '';
    if (kind === forKind) return;
    free();
    unguard();
    if (!kind) return;
    forKind = kind;
    for (const [k, combo] of [...(KEYS[kind] || []), ...(now.gaps ? KEYS.print : [])]) if (keys.register(k, press(combo))) bound.push(k);
    if (kind !== 'other') cover(now).catch(() => {});
  }
  return { sync, holding: () => !!holding, off() { letGo(); free(); unguard(); }, close() { letGo(); free(); unguard(); offs.forEach((off) => off?.()); offs = []; if (guard && !guard.isDestroyed()) guard.destroy(); guard = null; } };
}

module.exports = { sending, SECOND_MS, SEND };
