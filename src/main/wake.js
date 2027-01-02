'use strict';
// “Hey Bob”: when his ears may wait for his name, and what happens once they
// have heard it. The listening itself is done in the hidden page, on this PC
// (renderer/wake.js). Nothing is sent anywhere until then.

const { afterName, toRest, listening } = require('./wake-words');

// Called by his name, he hears what comes next without it, for as long as it takes to read or hear an answer and
// think of another question. Then he goes back to rest: the talk in the room is not for him.
const GOES_ON = 20000;
const JUST_WOKEN = 12000; // “Hey Bob”, and then nothing
const ASKED = 60000; // he waits longer for an answer
const BUSY = 2000; // how soon he looks again when he was in the middle of something, or still talking
const FAREWELL = 2500; // “See you soon!” is still said
const TRIAL = 60000; // a test ends by itself
// Sentences in a row that were not for him, and he dozes off. To tell that costs nothing any more (addressed.js), only the
// writing down does, less than a cent for these. It used to be three, and then he missed what came next without his name.
const STRANGERS = 25;
const AGAIN = 12; // when that has happened before, or a call or a film goes on
const CALLED = 3; // whoever has called him by name knows how to
const MINUTE = 60000;
const UNDECIDED = 10000; // for the first words to be written down
const FEW_WORDS = 5; // that many without his name, and it was not for him

class Wake {
  /** @param capture, bar (channel, data) => sends it to that window  @param power Electron's powerMonitor */
  constructor({ settings, talk, agent, capture, bar, wake, rest, typing, power, mic = () => {} }) {
    Object.assign(this, { settings, talk, agent, capture, bar, wake, rest, typing, mic });
    this.dozing = false; // awake, but listening for nothing but his name: what is said in the room is paid for otherwise
    this.strangers = 0;
    this.enough = STRANGERS;
    this.away = new Set(); // 'locked', 'asleep'
    this.byName = false;
    this.trying = null; // who is told what he hears, in the test in the settings
    this.words = 0; // how much he has heard and said since he woke
    for (const [event, why, on] of [['lock-screen', 'locked', true], ['unlock-screen', 'locked', false], ['suspend', 'asleep', true], ['resume', 'asleep', false]]) {
      power?.on(event, () => {
        on ? this.away.add(why) : this.away.delete(why);
        if (on && !this.leave()) this.byName = true; // then once he is done
        this.update();
      });
    }
    talk.on('state', ({ state }) => {
      if (state === 'off') this.forget();
      else {
        this.linger();
        if (state !== 'ready' && state !== 'error') this.stir(); // "stop" has to be heard
        else if (this.strangers) this.enoughOf();
      }
      this.update();
    });
    talk.on('caption', (c) => {
      this.words++;
      this.linger();
      if (c?.text && c !== this.news && !c.maybe && c.kind !== 'error') this.forMe();
    });
    talk.on('asked', () => this.watch());
    talk.on('approval', (a) => a && this.stir());
    talk.on('stir', (keep) => {
      if (keep === true) this.cannot = true; // they want to be heard, whatever is going on
      this.stir();
    });
    talk.on('overheard', () => (this.strangers++, this.enoughOf()));
    talk.deafen = () => this.dismissed('deaf', true).answer;
    talk.use({ order: 45, match: (text, about) => this.asked(text, about) });
  }

  // --- listening --------------------------------------------------------------
  /** Never while he is awake, muted, or when nobody can be in front of the screen. */
  may() {
    const { talk, settings } = this;
    return this.dozing || !!(settings.get('wakeWord') && settings.key() && !talk.active && !talk.muted && !this.away.size);
  }

  update() {
    const { settings } = this, on = this.may();
    const how = { on, deviceId: settings.get('micId'), ease: settings.get('wakeEase'), bare: this.dozing || !!settings.get('wakeBare'), trying: !!this.trying, wanted: !!settings.get('wakeWord') }, now = JSON.stringify(how);
    if (now === this.told) return;
    this.told = now;
    this.capture('wake', how);
    this.show(this.dozing ? 'doze' : on ? 'on' : 'off');
  }

  show(ears) {
    this.ears = ears;
    this.bar('ears', ears);
  }

  /**
   * The test in the settings: is he heard, and how well? Nothing is done about it and nothing leaves the PC.
   * @param heard({ level } or { call, score } or { over })  null ends it
   */
  try(heard) {
    clearTimeout(this.trial);
    if (heard && this.talk.active && !this.leave()) throw new Error('I’m in the middle of something. Try again once I’m done.');
    const { trying } = this;
    this.trying = heard;
    if (heard) {
      this.trial = setTimeout(() => this.try(null), TRIAL);
      this.trial.unref?.();
    } else trying?.({ over: true });
    this.update();
  }

  /** The microphone would not open. The bar says so, as he cannot be called. */
  broken(why) {
    this.trying?.({ broken: why });
    if (!this.talk.active && this.ears === 'on') this.show('broken');
    if (this.dozing) (this.cannot = true), this.stir(); // he would hear nothing at all
  }

  /** It is open again, and so are his ears. */
  mended() {
    if (this.ears !== 'broken') return;
    this.told = '';
    this.update();
  }

  // --- called -----------------------------------------------------------------
  /** @param call what he was called by, as in renderer/wake-calls.js. 'bob' is his name with nothing before it */
  called({ call = 'hey' } = {}) {
    if (!this.may()) return void this.capture('mic', { on: false, deviceId: this.settings.get('micId') });
    this.bar('ears', 'called'); // before anything else, so that they see it while they still speak
    const dozed = this.dozing;
    if (dozed) this.stir();
    else this.byName = true;
    this.dozed = dozed;
    const bare = call === 'bob';
    clearTimeout(this.undecided);
    this.undecided = setTimeout(() => this.mistaken(), UNDECIDED); // never act on what nobody has checked
    this.undecided.unref?.();
    this.talk.gate = (text, final) => {
      const rest = afterName(text, { bare, final });
      if (rest !== null) clearTimeout(this.undecided);
      // “Bob” may still become “Bobby”, so his name alone has to wait for the end.
      if (!final && !rest) {
        if (rest === null && text.split(/\s+/).length >= FEW_WORDS) this.mistaken();
        return null;
      }
      if (!final) return rest;
      this.talk.gate = null;
      if (rest === null) return this.mistaken();
      return rest || 'Hey Bob';
    };
    if (!dozed) this.wake();
    this.words = 0;
    this.linger();
  }

  /** It only sounded like him. He closes his eyes again without a word. */
  mistaken() {
    clearTimeout(this.undecided);
    this.talk.gate = null;
    this.dozed ? this.doze() : this.rest();
    return null;
  }

  // --- dozing -------------------------------------------------------------------
  /** Something was for him, or from him. */
  forMe() {
    this.strangers = 0;
    this.stir();
    this.watch();
  }

  /** They have not needed him for so long that he only listens for his name. */
  watch() {
    clearTimeout(this.unused);
    const all = this.settings.get('doze') * 60e3;
    if (!(all > 0) || !this.talk.active || this.dozing) return;
    let left = all;
    const look = () => {
      left -= Math.min(MINUTE, left);
      if (left <= 0 && this.free()) return this.doze();
      this.unused = setTimeout(look, Math.min(MINUTE, Math.max(left, BUSY)));
      this.unused.unref?.();
    };
    this.unused = setTimeout(look, Math.min(MINUTE, left));
    this.unused.unref?.();
  }

  /** The television, or a call: he need not hear, and pay for, all of it. What is being said now is heard out, once. */
  enoughOf() {
    const room = this.talk.ears?.room?.() || {}, enough = this.byName ? CALLED : room.call || room.sound === 'video' ? Math.min(AGAIN, this.enough) : this.enough;
    if (this.strangers < enough || !(this.settings.get('doze') > 0)) return;
    if (!this.free(this.strangers > enough)) return;
    if (this.byName) return void this.rest();
    this.doze({ why: 'talk' });
  }

  doze({ why = '' } = {}) {
    const { talk } = this;
    if (this.dozing || this.cannot || !talk.active || talk.muted || !talk.stt.wanted || talk.live?.line) return;
    if (talk.speaking) talk.speechEnd(false);
    this.dozing = talk.dozing = true;
    this.strangers = 0;
    if (why) this.enough = AGAIN;
    clearTimeout(this.unused);
    this.update(); // first the one, then the other, so that the microphone stays open
    this.mic();
    if (!why || this.toldWhy) return;
    this.toldWhy = true; // once; from then on the bar says it
    this.news = { kind: 'say', voice: '', text: 'That didn’t sound like it was for me, so I’m dozing. Say “Hey Bob” or click me.', acts: [{ label: 'Keep listening', send: 'island:mic', data: true }] };
    talk.emit('caption', this.news);
  }

  /** He is all ears again. */
  stir() {
    if (!this.dozing) return;
    this.dozing = this.talk.dozing = false;
    this.mic();
    this.update();
    this.watch();
  }

  // --- and back to rest ---------------------------------------------------------
  /**
   * Whoever woke him with a key wants him to stay up. Called by name, he does not listen on for ever: the time runs
   * from when he has finished, and has finished talking.
   * @param ms how long, if not as long as usual
   */
  linger(ms = this.farewell ? FAREWELL : this.talk.asked ? ASKED : this.words ? GOES_ON : JUST_WOKEN) {
    clearTimeout(this.timer);
    if (!(this.byName || this.farewell) || !this.talk.active) return;
    let left = ms;
    const look = () => {
      left = this.free() ? left - BUSY : ms;
      if (left <= 0) return this.rest();
      this.timer = setTimeout(look, Math.min(BUSY, left));
      this.timer.unref?.();
    };
    this.timer = setTimeout(look, Math.min(BUSY, left));
    this.timer.unref?.();
  }

  /** Is he awake with nothing going on? @param midSentence even if somebody is speaking */
  free(midSentence = false) {
    const { talk, agent } = this;
    return talk.active && !talk.compose?.on && talk.state === 'ready' && !(agent.running || agent.approval || talk.busy > 0 || (talk.speaking && !midSentence) || talk.voice?.talking() || this.typing());
  }

  /** Goes to rest unless he is in the middle of something. */
  leave() {
    const free = this.free();
    if (free) this.rest();
    return free;
  }

  forget() {
    clearTimeout(this.timer);
    clearTimeout(this.undecided);
    clearTimeout(this.unused);
    this.dozing = this.talk.dozing = this.dozed = this.cannot = false;
    this.strangers = 0;
    this.enough = STRANGERS;
    this.byName = this.farewell = false;
    this.talk.gate = null;
  }

  // --- by asking ------------------------------------------------------------------
  /** @param about { running, wasAsked, spoken } see Session.use */
  asked(text, about = {}) {
    this.farewell &&= !('spoken' in about); // they go on after all
    const { running = false, wasAsked = false } = about, on = listening(text), to = on === null && toRest(text, { wasAsked, running });
    if (on === null && !to) return null;
    return { care: 'soon', run: async () => (to ? this.dismissed(to, running) : this.prefer(on)) };
  }

  prefer(on) {
    this.talk.emit('prefer', { wakeWord: on });
    return { answer: on ? 'Okay. When I rest, say “Hey Bob” and I’m here. Until then the sound stays on this PC.' : 'Okay, I won’t listen for my name. Use the shortcut or click me.' };
  }

  /** “That’s all.” He rests at once, but finishes what he has begun. @returns what there is to say about it, or true */
  dismissed(how, running) {
    if (how === 'deaf') {
      // Shut first, and told then: what follows is a call, or nobody's business. He rests once he has said how to get him back.
      this.talk.muted = true;
      this.mic();
      this.talk.emit('deaf');
      this.farewell = true;
      this.linger(BUSY);
      const back = this.settings.get('wakeWord') ? 'Say “Hey Bob” when you need me.' : 'Click me when you need me.';
      return { answer: `I’ve stopped listening${running ? ', and I’ll finish this first' : ''}. ${back}` };
    }
    if (how === 'rest' && !running) {
      this.rest();
      return true;
    }
    this.farewell = true;
    this.linger();
    return { answer: running ? 'Okay. I’ll finish this first, then I rest.' : 'See you soon!', ...(running ? {} : { mood: 'wave' }) };
  }
}

module.exports = { Wake };
