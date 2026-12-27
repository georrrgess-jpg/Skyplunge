'use strict';
// Capture sends "flushed" *after* the last audio, how and end messages.
// A recognizer's final transcript can arrive considerably later than key-up.
const KEY = 'Control+Shift+F8';
function holdKey(ctx) {
  const { talk, input, electron, settings } = ctx;
  const keys = electron?.globalShortcut;
  let bound = false, ticket = 0, down, wait, timer, drained = false, inserting = false;
  function reset() {
    ticket++;
    clearInterval(down);
    clearInterval(wait);
    clearTimeout(timer);
    down = wait = timer = null;
    drained = inserting = false;
  }
  function cancel() {
    const holding = down || wait || timer || inserting;
    reset();
    if (!holding) return;
    if (talk.discardTurn) talk.discardTurn();
    else talk.compose?.cancel();
  }
  function failed(id) {
    if (id !== ticket) return;
    cancel();
    talk.emit('local-caption', { kind: 'error', text: 'I couldn’t finish hearing that. Nothing was inserted.' });
  }
  function flush(reply) {
    const id = reply?.id ?? reply;
    if (id !== ticket || !timer || drained || !talk.compose?.holding) return;
    if (reply?.failed) return failed(id);
    drained = true;
    const finish = () => {
      if (talk.speaking || talk.spoken?.length || talk.stt?.writing) return;
      clearInterval(wait);
      clearTimeout(timer);
      wait = timer = null;
      inserting = true;
      Promise.resolve(talk.compose.release()).catch(() => { if (id === ticket) cancel(); });
    };
    wait = setInterval(finish, 25);
    finish();
  }
  function press() {
    const compose = talk.compose;
    if (!bound || !compose || compose.on || talk.speaking || talk.spoken?.length || talk.stt?.writing || talk.held ||
        talk.agent?.running || talk.agent?.approval || talk.scribe?.on || talk.dozing || !settings.key?.() ||
        ctx.eyes?.locked || ctx.eyes?.asleep) return;
    // start({voice:false}) sets active synchronously without warming vision.
    const id = ++ticket;
    if (!talk.active) ctx.wake({ quiet: true }).catch(() => failed(id));
    if (!compose.press()) return;
    down = setInterval(() => {
      if (!compose.holding) return reset();
      // The native wrapper reports an unreadable key state as undefined.
      // Only a confirmed release can authorize an insertion.
      let held;
      try { held = input.raw.holding(['ctrl', 'shift', 'f8']); }
      catch { return failed(id); }
      if (held === true) return;
      if (held !== false) return failed(id);
      clearInterval(down);
      down = null;
      // Missing capture, a lost connection, or an incomplete transcript must
      // cancel the whole insert. Never submit a prefix on timeout.
      timer = setTimeout(() => failed(id), 12000);
      try { if (ctx.finishSpeech(id) === false) failed(id); }
      catch { failed(id); }
    }, 28);
  }
  function configure(enable) {
    if (bound && !enable) {
      bound = false;
      cancel();
      keys.unregister(KEY);
    } else if (!bound && enable && ctx.isWin && ctx.finishSpeech && input.raw?.holding && keys?.register) {
      try { bound = keys.register(KEY, press); } catch { bound = false; }
    }
    return bound;
  }
  talk.on('compose-end', reset);
  talk.on('compose-flushed', flush);
  ctx.onQuit?.(() => configure(false));
  return { configure, get bound() { return bound; } };
}
module.exports = { KEY, holdKey };
