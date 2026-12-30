'use strict';
// Game questions end here, including every refusal. They cannot become a
// desktop task, a request for a second picture, or advice from general chat.
const path = require('node:path');
const { parse } = require('../sidekick/phrases');
const { Journal, field, reminder } = require('../sidekick/memory');
const { Gate } = require('../sidekick/gate');
const { Card } = require('../sidekick/window');
const { Pause, picture, identify, advise } = require('../sidekick/advice');
const page = require('../sidekick/page');

const FRESH = 5 * 60e3;
const PAUSED = 'Game help is paused. Say “resume game help” when you want it again.';
const DIRECT = 'Ask me yourself while the game is in front. I won’t take a picture for an automated request.';
const OFF = 'Memory is off in Settings. Turn it on to use your game notes.';
const NO_CLUE = 'There’s no recent clue for this game. Say “I’m stuck” for one new picture and a nudge.';
const AGAIN = 'I couldn’t verify that guidance. Nothing else will run. Ask again when you’re ready.';
const SAFE = {
  quota: 'Your OpenAI credit is used up. Add some, then ask me again.',
  auth: 'OpenAI didn’t accept your key. Check it in Settings, then ask me again.',
  rate: 'OpenAI is busy. Ask me again in a moment.',
  network: 'I lost the connection. I won’t retry or send another picture.',
};

module.exports = (ctx, options = {}) => {
  const { talk, agent, speaker, settings, home } = ctx;
  const journal = new Journal(path.join(ctx.app.getPath('userData'), 'sidekick.json'));
  const gate = new Gate(ctx, journal, options.borderless);
  const card = new Card(ctx, () => changed());
  let work, clues, expiry, status = '', speaking = false;
  const remember = () => settings.get('memory') !== false;
  const occupied = () => !talk.active || agent.approval || agent.running || talk.scribe?.on ||
    talk.jobs?.starting || talk.jobs?.current || talk.review?.current?.();
  const update = (line = '') => {
    status = line;
    changed();
  };
  // The page Play draws its games anew: a clue is on its way or on the screen, or that is over.
  const changed = () => home.tell('play', { games: true });
  const busy = () => !!work || !!card.win || speaking;
  const caption = (text) => talk.emit('caption', { kind: 'say', text, voice: '', sidekick: true });
  const notice = (text) => {
    update(text);
    caption(text);
  };
  function quiet() {
    const was = busy();
    card.hide();
    if (speaking) speaker?.stop?.();
    speaking = false;
    if (was) changed();
  }
  function forgetClues() {
    clearTimeout(expiry);
    clues = null;
  }
  function cancel() {
    work?.abort();
    quiet();
    forgetClues();
  }
  function pause(on) {
    cancel();
    journal.pause(on);
    update(on ? PAUSED : '');
  }
  function drop(id) {
    cancel();
    journal.drop(id);
    gate.forget(id);
    update();
  }
  talk.on('stopped', cancel);
  talk.on('state', ({ state }) => { if (state === 'off') cancel(); });
  talk.on('asked', () => { if (work || card.win || speaking) cancel(); });
  speaker?.on?.('silence', () => { if (speaking) (speaking = false), changed(); });
  let memory = remember();
  ctx.onSettings?.(() => {
    const enabled = remember();
    if (enabled === memory) return;
    memory = enabled;
    cancel();
    update(enabled ? '' : OFF);
  });
  const power = ctx.electron?.powerMonitor;
  power?.on?.('lock-screen', cancel);
  power?.on?.('suspend', cancel);
  ctx.onQuit?.(() => {
    cancel();
    power?.removeListener?.('lock-screen', cancel);
    power?.removeListener?.('suspend', cancel);
  });
  page(ctx, { journal, gate, status: () => status, busy, cancel, drop, pause });

  function display(target, level, text, local = false) {
    const stillHere = () => {
      try {
        return !journal.paused && !occupied() && !!gate.target(target);
      } catch { return false; }
    };
    const lost = () => {
      quiet();
      forgetClues();
      if (gate.competitive()) notice(new Pause('competitive').message);
    };
    const fallback = () => { if (stillHere()) caption(text); };
    try {
      card.show(target.area, { game: target.game.name, level, text }, stillHere, lost, fallback);
    } catch {
      card.hide();
      fallback();
    }
    if (!stillHere()) return lost();
    // Read personal notes with the local voice only. Respect silent voice mode in either case.
    if (speaker && speaker.mode() !== 'off') {
      speaker.say(text, local ? { as: 'windows' } : {});
      speaking = true;
    }
  }
  function reveal(target, level) {
    if (!clues || clues.stamp !== target.stamp || Date.now() - clues.at >= FRESH) throw new Pause(NO_CLUE);
    const { scene, lines, source } = clues, text = lines[level];
    if (remember()) journal.told(target.game, { scene, level, text, source });
    update();
    display(target, level, text);
  }
  async function answer(wish, target, signal) {
    const { game, w, area, notes } = target;
    const check = () => {
      signal.throwIfAborted();
      if (occupied() || journal.paused) throw new Pause('busy');
      gate.target(target);
    };
    if (wish.kind === 'note' || wish.kind === 'remind') {
      if (!remember()) throw new Pause(OFF);
      if (wish.kind === 'note') {
        const value = field(wish.field, wish.value);
        journal.save(game, { [wish.field]: value });
        return notice('Saved your ' + wish.field + ' for ' + game.name + ' on this PC.');
      }
      const text = reminder(notes);
      if (!text) throw new Pause('I don’t have notes for this game yet. Write down your progress on the page Play.');
      await gate.checkFocus(target);
      check();
      update();
      return display(target, 'recap', text, true);
    }
    if (wish.kind === 'level') {
      await gate.checkFocus(target);
      check();
      return reveal(target, wish.level);
    }
    if (!['stuck', 'weak', 'gear'].includes(wish.kind)) throw new Pause('Ask just one game question, like “I’m stuck” or “Weak spot?”');
    forgetClues();
    if (!settings.key()) throw new Pause('key');
    if (agent.spent >= agent.limit) throw new Pause('budget');
    await gate.checkFocus(target);
    check();
    if (!settings.key()) throw new Pause('key');
    if (agent.spent >= agent.limit) throw new Pause('budget');
    talk.setState('thinking', 'Taking one game picture');
    const photo = await picture(ctx, w.id, area, signal);
    check();
    await gate.checkFocus(target);
    check();
    talk.setState('thinking', 'Reading the game scene');
    const scene = await identify(ctx, game, wish, photo, signal, check);
    check();
    talk.setState('thinking', wish.kind === 'gear' ? 'Comparing the gear' : 'Checking a game guide');
    const result = await advise(ctx, scene, wish, remember() ? notes : null, signal, check);
    check();
    await gate.checkFocus(target);
    check();
    clues = { ...result, scene, stamp: target.stamp, at: Date.now() };
    expiry = setTimeout(forgetClues, FRESH);
    expiry.unref?.();
    reveal(target, 'nudge');
  }

  async function run(wish, { direct, turn }) {
    let target, task, timer;
    try {
      if (turn) turn.sidekick = true;
      if (!['spoken', 'typed'].includes(direct)) throw new Pause(DIRECT);
      if (wish.kind === 'pause') {
        pause(true);
        caption(PAUSED);
        return true;
      }
      if (occupied() || talk.busy > 0 || work) throw new Pause('busy');
      if (wish.kind === 'open') {
        home.open('sidekick'); // leads to the games on the page Play
        return true;
      }
      if (wish.kind === 'resume') {
        pause(false);
        caption('I’m ready to help with your game. I only take a picture when you ask.');
        return true;
      }
      quiet();
      if (journal.paused) throw new Pause(PAUSED);
      target = gate.target();
      task = work = new AbortController();
      changed();
      talk.busy = (talk.busy || 0) + 1;
      talk.request = (talk.request || 0) + 1;
      timer = setTimeout(() => task.abort(new Pause('That took too long, so I stopped. Ask again when you’re ready.')), 30000);
      timer.unref?.();
      await answer(wish, target, task.signal);
    } catch (error) {
      const reason = task?.signal.aborted ? task.signal.reason : error;
      if (task?.signal.aborted && !(reason instanceof Pause)) return true;
      if (reason?.reason === 'competitive') gate.block(target);
      if (!work || task) forgetClues();
      notice(reason instanceof Pause ? reason.message : SAFE[reason?.code] || AGAIN);
    } finally {
      clearTimeout(timer);
      if (task) {
        talk.busy = Math.max(0, talk.busy - 1);
        if (work === task) work = null;
        changed();
      }
      if (!work && !agent.running && !agent.approval && !talk.busy && talk.active) talk.setState('ready');
    }
    return true;
  }

  function match(text, info = {}) {
    if (info.practice) return null;
    const wish = parse(text);
    if (!wish) return null;
    // A bare “hint” can belong to a worksheet or quiz. A game in front always wins.
    if (!wish.direct && ['level', 'stuck', 'unclear', 'remind'].includes(wish.kind)) {
      const w = gate.front();
      // Bob's own worksheet or quiz may have focus. The external-window
      // inventory deliberately omits Bob's own windows in that case.
      if (!w || !gate.holdScreen(w)) {
        const p = ctx.parts || {};
        if ((!clues && (wish.kind === 'level' || wish.kind === 'unclear')) || p.sheets?.coach?.sheet || p.study?.quiz?.going ||
            p.study?.exam?.going || p.lab?.here?.() || p.explain?.now?.() || p['study-guides']?.current?.()?.front) return null;
      }
    }
    return { care: 'certain', all: true, run: () => run(wish, info) };
  }
  const api = {
    order: 3.01, match, cancel, drop,
    list: () => journal.list().map(({ id, name, at }) => ({ id, name, at })),
    isGame: (w) => gate.isGame(w), holdScreen: (w) => gate.holdScreen(w), competitive: (w) => gate.competitive(w),
  };
  talk.sidekick = api;
  talk.use(api);
  return api;
};
