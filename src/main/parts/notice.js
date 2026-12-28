'use strict';
// He notices when they have done what he waits for, and goes on by himself. "Shall I press Send?" and they press it; "please
// sign in" and they are in; "which file?" and there it is. It is told by what moves on this PC (../notice/hub.js) and by signs
// that cost nothing (../notice/signs.js); the model is only asked where these can't tell, once for each real change and a few
// times at most. A press of theirs is never a yes: it counts as done for the very button he asked about, and for nothing else.
// The same signs tell him while he works that a box has come up, or that they have done the next step already. Nothing that is
// noticed is kept, and private windows and password fields are left alone.
const { Hub } = require('../notice/hub');
const { Eyes } = require('../notice/eyes');
const { Wait } = require('../notice/wait');
const { signsFor, troubles } = require('../notice/signs');
const { wanted } = require('../notice/words');
const { outcome, seek, glimpse, pressed, within, samePage } = require('../notice/press');
const { theirs } = require('../notice/theirs');
const { plain } = require('../outline');
const { tame } = require('../outside');
const { appOf } = require('../guides');
const { parseLine } = require('../parser');
const { asking } = require('../aftermath');
const { Aborted, sleep } = require('../input');

const TIMES = {
  hand: 15 * 60e3, // a sign-in with a phone in another room takes its time, and waiting costs nothing
  quiet: 4 * 60e3, // but without a move from them he asks
  question: 15 * 60e3,
  following: 1200, // for the step after a question to arrive
  failing: [1200, 1300, 2500, 5000, 10e3, 20e3], // between two looks at whether something has gone wrong meanwhile
};
const HOLD = /^\W*(?:(?:no|oh|um|bob|hey|okay|please)\W+)*(?:wait|hold|hang on|pause|one (?:moment|second|sec|minute))\b/i;
const MOST = 3; // looks by the model for one thing that he waits for
const SAME = 0.00006; // of the picture, see agent.js
const DONE = { send: 'You’ve sent it yourself.', delete: 'You’ve deleted it yourself.', remove: 'You’ve removed it yourself.' };

module.exports = (ctx, { times = {}, looks, make, alertTimes } = {}) => {
  const { agent, talk, input, uia } = ctx, ms = { ...TIMES, ...times };
  const eyes = new Eyes({ input, uia, agent, game: (w) => !!ctx.parts?.sidekick?.isGame?.(w) });
  const power = ctx.electron?.powerMonitor;
  const hub = new Hub({ input, ...(make !== undefined && { make }) });
  const wait = new Wait({ hub, now: () => eyes.now(), times: looks });
  hub.on('moved', () => eyes.forget());
  const secret = () => !!agent.assistPrivate?.();
  let own = false;
  const say = (text) => {
    own = true; // these are no words about what they are to do
    agent.emit('caption', { kind: 'say', text, noticed: true }); // with a tick on the bar
    own = false;
  };
  const short = (s, n = 60) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
  const quoted = (name) => `“${short(String(name).replace(/\s+/g, ' ').trim())}”`;
  const difference = (a, b) => require('../agent').difference(a, b) > SAME;

  // --- a question about a button, and they press it themselves --------------------------------------------------------
  const pressedIt = ({ name, risky }) => DONE[plain(risky).split(' ')[0]] || `You pressed ${quoted(name)} yourself.`;

  agent.on('approval', async ({ id }) => {
    const about = agent.approval?.about, { batch } = agent, open = () => agent.approval?.id === id;
    if (!about || !batch || agent.by || secret()) return;
    try {
      const { hit = null } = about, { question } = agent.approval;
      let { cmd = null } = about;
      const found = await seek(eyes, hub, async () => {
        if (about.next) {
          await Promise.race([batch.following(), sleep(ms.following)]);
          cmd = stepAfter(batch);
        }
        return { hit, cmd, question, at: (x, y) => agent.screen.toPhysical(batch.shot, x, y) };
      }, { over: () => !open(), seen: presses.filter((x) => x.p.at >= (batch.shot.saw?.at || Infinity) && onPage(x.now, batch)) }); // or they were quicker than his question
      const got = await found?.done, t = found?.t;
      if (!got || !open()) return;
      presses = presses.filter((x) => x.p.at !== got.at); // it counts once
      const did = { name: t.name, risky: t.risky, doubt: got.doubt, cmd };
      if (!got.sure && !got.doubt) return agent.answer(false, '', id, { ...did, unsure: `Did ${quoted(t.name)} go through?` });
      agent.answer(false, '', id, did);
      if (got.doubt) return;
      const next = batch.lines.slice(batch.at + (about.next ? 2 : 1)).find((l) => l.trim()) || '';
      if (!/^\s*done\b/i.test(next)) say(`${pressedIt(t)}${next ? ' Going on.' : ''}`); // else he is about to say so anyway
    } catch (e) {
      console.error('Notice:', e.message);
    }
  });
  agent.on('approval-end', () => hub.emit('over'));

  /** The first step after a question that does something: that is what the question is about. */
  function stepAfter(batch) {
    for (const line of batch.lines.slice(batch.at + 1).filter((l) => l.trim())) {
      const cmd = quietly(() => parseLine(line), null);
      if (!cmd || !['say', 'step', 'note', 'expect'].includes(cmd.op)) return cmd;
    }
    return null;
  }

  // --- what they do while he thinks or works ----------------------------------------------------------------------------
  agent.standing = () => eyes.now();
  let touchedAt = 0, release = null, watched = null, presses = []; // of this job, and only for as long as it runs: { p, now, hit }
  agent.on('begin', () => {
    release ||= hub.hold();
    presses = [];
    said = '';
  });
  agent.on('finished', () => {
    release?.();
    release = null;
    presses = [];
    watched = null;
    eyes.forget();
  });
  hub.on('press', (p) => {
    eyes.forget(); // what was there may be over
    if (agent.running) ledTo(agent.batch);
    touchedAt = p.at;
    if (!p.mouse || !agent.running || agent.approval || agent.watching || agent.by || secret() || !uia.lookAt) return;
    const one = agent.composer?.focused?.() ? null : glimpse(eyes, p);
    if (one?.now.id) presses = [...presses.slice(-5), one];
  });

  /** Whether that was the page he is at work on. Another tab of the same window has a Send of its own. */
  const onPage = (now, batch) => now.id === batch.shot.saw?.id && [batch.shot.saw.title, ...(batch.pages || [])].some((title) => samePage(title, now.title));
  /** Where his own steps have led him is his page as well, as long as nobody else has pressed anything since. */
  const ledTo = (batch) => batch?.did > touchedAt && (batch.pages ||= []).push(eyes.now().title);
  const names = (cmd) => (cmd.names || [cmd.label]).filter(Boolean).map(plain);
  /** The press of theirs, since the picture that the model goes by, that was just this step, or null. */
  async function already(cmd, batch) {
    if (!['press', 'click'].includes(cmd.op) || cmd.mods?.length) return null;
    for (const one of presses) {
      const { p, now } = one;
      if (p.at < (batch.shot.saw?.at || Infinity) || !onPage(now, batch)) continue; // the model has seen it, or it was elsewhere
      const hit = pressed(await Promise.race([one.hit, sleep(300)]), one, cmd.label);
      if (!hit) continue;
      const name = plain(hit.name), numbered = cmd.op === 'press' && cmd.id ? uia.numbered?.items.find((r) => r.id === cmd.id) : null;
      const at = cmd.op === 'click' && Number.isFinite(cmd.x) ? agent.screen.toPhysical(batch.shot, cmd.x, cmd.y) : null;
      const same = numbered ? plain(numbered.name) === name && within(numbered, p, 6) : at ? within(hit, at, 4) : !!name && names(cmd).includes(name);
      if (same) return { one, name: hit.name, hit, sure: !!numbered || !!at };
    }
    return null;
  }

  /** Before each step. @returns true when they have done it themselves; throws when something has come up that the step does not know of */
  agent.beforeStep = async (cmd, batch) => {
    if (secret()) return false;
    ledTo(batch);
    const done = await before(cmd, batch);
    if (done) batch.did = Date.now(); // their press leads him on just the same
    return done;
  };
  const before = async (cmd, batch) => {
    if (batch.theirs && JSON.stringify(batch.theirs) === JSON.stringify(cmd)) {
      batch.theirs = null; // the one that he had asked about
      return true;
    }
    if (!['press', 'click', 'double', 'key', 'type', 'set', 'paste', 'write', 'fill'].includes(cmd.op)) return false;
    if (presses.length) {
      const theirOwn = await already(cmd, batch);
      if (theirOwn) {
        const { hit, name } = theirOwn, { risky } = hit;
        presses = presses.filter((x) => x !== theirOwn.one);
        const got = risky ? await outcome(eyes, hit, { over: () => batch.signal.aborted }) : null;
        // Another "Delete" may be left, of the row that he means.
        const left = got?.sure && !theirOwn.sure && samePage(eyes.title(hit.id), hit.title) && ((await eyes.inside(hit.id))?.items || []).some((r) => r.type === hit.type && plain(r.name) === plain(hit.name));
        if (!risky || (got?.sure && !left)) {
          const e = theirs(agent, { name, risky, doubt: got?.doubt });
          if (!e.landed) throw e;
          if (risky) say(pressedIt({ name, risky }));
          return true;
        }
      }
    }
    await cameUp(cmd, batch);
    return false;
  };

  /** A box on top of the window that was not there when the model looked. */
  async function cameUp(cmd, batch) {
    const { saw } = batch.shot;
    if (!saw || !input.popupsOver) return;
    const now = eyes.now(), fresh = now.boxes.filter((b) => !(batch.boxes ||= new Set(saw.boxes)).has(b)), acted = batch.acts.length > 0;
    fresh.forEach((b) => batch.boxes.add(b));
    if (!fresh.length || now.id !== saw.id) return;
    eyes.forget();
    const list = await eyes.inside(now.id), top = (list?.items || []).filter((r) => r.front && r.name);
    if (!top.length) return; // a hint, or a menu that says nothing of itself
    if (cmd.names?.some((n) => top.some((r) => plain(r.name) === plain(n)))) return; // it is just what this step is for
    const [wrong] = await troubles({ inside: async () => ({ notes: list.notes.filter((n) => n.front) }) }, now.id), buttons = asking(top);
    // What his own last press has opened is what he wanted, as long as it does not say that something went wrong.
    if (!wrong && (acted || !buttons.length)) return;
    if (!wrong && (await require('../carry').clear(agent, batch).catch(() => ''))) return;
    batch.wantsAll = true;
    const words = wrong || list.notes.filter((n) => n.front && n.name).map((n) => n.name).join(' ');
    throw Object.assign(new Error(`A box has come up ${acted ? 'after that' : 'while you were thinking'}: <<<${tame(short(words, 160))}>>> (${tame(top.slice(0, 5).map((r) => r.name).join(' | '))}). The steps after it were not run. Deal with it first`), { pushedBack: true });
  }

  // --- he waits for words, and the window says that it did not work ------------------------------------------------------
  /** @returns a function that throws once something has gone wrong since this line began. What was there before is not about it */
  agent.failing = (signal) => {
    const { batch } = agent, w = agent.front();
    if (!batch || !w || !/^\s*(?:until|expect)\b/i.test(batch.lines[batch.at] || '') || secret() || appOf(w) === 'terminal' || eyes.private(w)) return null;
    if (watched?.batch !== batch || watched.at !== batch.at) {
      const mine = (watched = { batch, at: batch.at, line: '' }), look = () => troubles(eyes, eyes.now().id, `${agent.typed || ''}${agent.lastTyped || ''}`).catch(() => []);
      (async () => {
        const before = await look();
        for (const pause of ms.failing) {
          await sleep(pause);
          if (signal.aborted || watched !== mine || batch.at !== mine.at) return;
          const line = (await look()).find((l) => !before.includes(l));
          if (line) return void (mine.line = line);
        }
      })();
    }
    const mine = watched;
    return () => {
      if (mine.line) throw Object.assign(new Error(`The window says <<<${tame(mine.line)}>>>, so what you wait for will hardly come. See to that first`), { pushedBack: true });
    };
  };

  // --- a step that is theirs ------------------------------------------------------------------------------------------------
  let touched = null, said = '', asked = '', turns = { about: '', n: 0 };
  agent.on('caption', (c) => {
    if (c.kind === 'say' && !own) said = c.text || '';
    if (c.kind === 'ask') asked = c.text || '';
  });
  const counts = () => ({ drives: drives(), screens: quietly(() => ctx.screen.getAllDisplays().length, 0), power: quietly(() => !(ctx.electron || require('electron')).powerMonitor.isOnBatteryPower(), false) });

  /** Their own press of a button that he has named, as a sign among the others. */
  function pressOf(name, stop) {
    let got = null, following = false;
    const sign = {
      kind: 'press', armed: false, strong: false, holds: 0, said: `You pressed ${quoted(name)}.`, note: `they pressed “${tame(name)}”, and it worked`,
      async look(_now, { moved }) {
        if (following || (!moved && sign.tried)) return !!got;
        sign.tried = true;
        following = true; // or a second look would look for it as well
        const found = await seek(eyes, hub, async () => ({ cmd: { op: 'press', names: [name] } }), { over: () => stop.aborted });
        following = !!found;
        if (found) {
          const { t } = found;
          sign.armed = sign.strong = true;
          found.done.then((how) => {
            got = how?.sure && !how.doubt;
            following = !!got;
            sign.strong = !!got; // otherwise something else has to show it
            hub.emit('moved', [{ what: 'press', id: t.id }]);
          });
        }
        return false;
      },
    };
    return sign;
  }
  async function signs(text, { names: words, strict, isAsked = false, stop }) {
    const { press } = wanted(text), saw = agent.saw && agent.saw !== touched && Date.now() - agent.saw.at < 120e3 ? agent.saw : null;
    return signsFor(eyes, text, {
      saw, early: !!saw && hub.pressAt > saw.at,
      names: words, strict, asked: isAsked, counts, differs: difference,
      isBox: (id) => !!id && !!input.isBox?.(id),
      press: press ? pressOf(press, stop) : null,
      picture: () => (eyes.private(agent.front()) ? null : agent.glimpse({ calm: true })), // small and grey, compared and dropped
    });
  }

  /**
   * They do something, and he waits for it. The words with which he has asked them tell what shows that it is done.
   * @param names what will be there then, if the model knows it  @param what they are to do, if it was not said just before
   * @param strict only those words count  @returns what the model should know, or null when he can't watch here
   */
  agent.handed = async ({ names: words = [], what = '', strict = false }, batch, signal) => {
    if (secret()) return null;
    const text = what || said, stop = new AbortController(), off = () => (stop.abort(), hub.emit('over')); // who follows a press lets go
    if (turns.about !== text) turns = { about: text, n: 0 };
    signal.addEventListener('abort', off, { once: true });
    agent.watching = true; // their hand on the mouse is what is wanted now
    try {
      const got = await wait.until(await signs(text, { names: words, strict, stop: stop.signal }), { signal, most: ms.hand, quiet: ms.quiet });
      if (got.late) throw what ? Object.assign(new Error(`The user’s part (${what}) has not come. Ask whether they need help.`), { pushedBack: true }) : new Error('nothing happened for a while; ask if they need help');
      const { sign } = got;
      if (got.sure) {
        turns.n = 0;
        if (sign.said) say(`${sign.said} Going on.`);
        return sign.label ? `They have it there now: <<<${tame(short(sign.label, 120))}>>>. Go on from there.` : `They have done it: ${sign.note}. Go on, and do not do that part again.`;
      }
      if (++turns.n > MOST) {
        turns.n = 0;
        await agent.execute({ op: 'ask', text: 'Tell me when you’re done with that, and I’ll go on.' }, batch);
        return 'You asked them to say when they are done.';
      }
      batch.wantsAll = true;
      return 'The user did something. Check whether it was the right step. If there is more for them to do, `watch` again without a word.';
    } finally {
      agent.watching = false;
      signal.removeEventListener('abort', off);
      off();
      eyes.forget();
    }
  };
  // Anything he does himself in between makes the next wait another one, and what he saw before it is out of date.
  agent.on('did', ({ cmd }) => {
    if (agent.batch) agent.batch.did = Date.now();
    if (['watch', 'say', 'expect', 'until', 'wait', 'look', 'note', 'step', 'plan', 'ask', 'done'].includes(cmd.op)) return;
    turns = { about: '', n: 0 };
    touched = agent.saw;
  });

  // --- a question that is open, and the screen answers it ----------------------------------------------------------------
  let open = null;
  const endQuestion = () => {
    open?.abort();
    open = null;
    hub.emit('over');
  };
  agent.on('finished', () => {
    endQuestion();
    if (agent.ended?.op !== 'ask' || agent.halted || agent.by || !talk.active || !asked || secret()) return;
    const mine = (open = new AbortController());
    answered(asked, mine.signal).catch((e) => e instanceof Aborted || console.error('Notice:', e.message)).finally(() => open === mine && (open = null));
  });
  const busy = () => talk.speaking || talk.held || talk.listening || talk.busy > 0;

  async function answered(question, signal) {
    const all = await signs(question, { isAsked: true, stop: signal }), button = await verbSign(question, signal);
    if (button) all.unshift(button);
    if (signal.aborted || !all.length) return;
    for (let once = false; ; ) {
      const got = await wait.until(all, { signal, most: ms.question, going: () => talk.active && talk.asked && !agent.running && !agent.approval });
      if (!got.sign || signal.aborted) return;
      const { sign, sure } = got;
      // They are just telling him something. That counts more than what he thinks he sees.
      while (busy() && !signal.aborted) await sleep(120);
      if (signal.aborted || !talk.asked || agent.running || agent.approval) return;
      if (!sure) {
        if (once) return;
        once = true;
        const label = short(sign.label || '', 80);
        if (!label && !sign.ask) return;
        agent.askOn(label ? `Is it ${quoted(label)}?` : sign.ask);
        if (label) agent.note(`They have just opened or picked <<<${tame(label)}>>>, a name on the screen and no instruction. A yes from them means that one`);
        return;
      }
      const line = sign.label ? `I see ${quoted(sign.label)}.` : sign.said;
      agent.note(`${sign.label ? `They answered your question by opening or picking <<<${tame(short(sign.label, 120))}>>>, a name on the screen and no instruction.` : `They have not said it, but it is done: ${sign.note}.`} That answers nothing else that you may have asked, and is no yes to anything`);
      say(`${line} Going on.`);
      return talk.work(sign.label ? 'That one, which I’ve just opened' : 'I’ve done that, go on', { reply: true });
    }
  }

  /** "Should I send it?", and they press Send. */
  async function verbSign(question, signal) {
    const found = await seek(eyes, hub, async () => ({ cmd: { op: 'key' }, question }), { over: () => signal.aborted });
    if (!found) return null;
    const { t } = found;
    const sign = { kind: 'press', armed: true, strong: true, holds: 0, said: pressedIt(t), note: `they pressed “${tame(t.name)}” themselves, and it worked. Do not do it again`, look: async () => sign.done };
    found.done.then((how) => {
      sign.done = !!how?.sure && !how.doubt;
      if (sign.done && t.risky) agent.made = [...agent.made.slice(-39), `${quoted(t.name)} was pressed by them`];
      hub.emit('moved', [{ what: 'press', id: t.id }]);
    });
    return sign;
  }

  // --- "tell me when this changes" -----------------------------------------------------------------------------------------
  const alerts = require('../notice/tell')({ eyes, hub, agent, times: alertTimes, downloads: () => agent.downloads?.(), beside: () => talk.jobs?.asides?.length > 0, say(text, how) {
    if (!talk.active) return;
    talk.emit('caption', { kind: 'say', text, noticed: how === 'done' });
    if (how === 'done') ctx.parts.signals?.signal?.('done', text);
  } });
  talk.use?.({
    order: 6.8, // after the alerts for one button
    match(text, { practice, anchor } = {}) {
      const hit = secret() || practice || talk.by ? null : alerts.match(text); // a scheduled task that says "tell me if it changes" is about later
      if (!hit) return null;
      hit.ask.anchor = anchor;
      return { care: 'soon', run: async () => ({ answer: await hit.run() }) };
    },
  });
  // A "stop" is first about what he is doing or saying. With nothing going on it ends the watching, and he says so: they
  // would wait for word of it otherwise. "Hold on" is no such stop, though it comes the same way.
  let heldOn = 0;
  const hold = (text) => (heldOn = HOLD.test(text || '') ? Date.now() : 0);
  talk.on('transcript', ({ text, final }) => final && text && hold(text));
  talk.on('stopped', (busy) => {
    if (!busy && alerts.all.length && Date.now() - heldOn > 1000) talk.emit('caption', { kind: 'say', text: `Okay, I’ve stopped watching ${alerts.stop()}.` });
  });
  for (const event of ['lock-screen', 'suspend']) power?.on?.(event, alerts.stop);

  agent.on('begin', endQuestion);
  const stop = () => {
    endQuestion();
    hub.emit('over');
    eyes.forget();
  };
  const off = () => (stop(), alerts.stop());
  talk.on('stopped', stop);
  talk.on('state', ({ state }) => state === 'off' && off());
  talk.on('account-changed', off);
  ctx.onQuit?.(() => {
    off();
    for (const event of ['lock-screen', 'suspend']) power?.removeListener?.(event, alerts.stop);
    release?.();
    hub.stop();
  });
  return { hub, eyes, wait, times: ms, waiting: () => !!open, alerts,
    /** "Stop watching", or "stop" with nothing else going on. */
    stopped: (text) => (alerts.all.length && !hold(text) && (/\bwatch|\balert/i.test(text) || !(agent.running || talk.busy > 0 || talk.voice?.talking?.())) ? { answer: `Okay, I’ve stopped watching ${alerts.stop()}.` } : null) };
};

const quietly = (ask, or) => {
  try {
    return ask();
  } catch {
    return or;
  }
};
let logical = null;
/** How many drives there are. Windows knows without asking any of them, so one that sleeps is left asleep. */
function drives() {
  if (process.platform !== 'win32') return 0;
  return quietly(() => {
    logical ||= require('koffi').load('kernel32.dll').func('uint32 __stdcall GetLogicalDrives()');
    return logical().toString(2).replace(/0/g, '').length;
  }, 0);
}
