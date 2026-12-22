'use strict';
// “Hey Bob”: when his ears may wait for his name, and what happens once they
// have heard it. The listening itself is done in the hidden page, on this PC
// (renderer/wake.js). Nothing is sent anywhere until then.

const BACK_TO_REST = 30000; // called by his name, he goes back to rest when nobody wants anything more
const ASKED = 60000; // and waits longer for an answer
const UNDECIDED = 10000; // for the first words to be written down
const FEW_WORDS = 5; // that many without his name, and it was not for him

const HEY = 'hey|hay|hei|hi|he|eh|ey|ay|a|oh|yo|hello|um|uh';
const BOB = '(?:hey|hay|he)?b(?:o|a|u)[bp]'; // as it may be written down
const FIRST = new RegExp(`^\\W*(?:(?:\\S+\\s+)?(?:hey|hay|hi|hello)\\W+|(?:(?:${HEY})\\W+)*)${BOB}(?![\\p{L}\\p{N}'’])[\\s,.!?…-]*`, 'iu');

/**
 * The second look, at the words themselves.
 * @returns what was said after his name, '' for his name alone, or null when he wasn't called
 */
function afterName(text) {
  const m = FIRST.exec(text);
  return m && text.slice(m[0].length);
}

const LISTEN = /^(?:please )?(?:(?:start |keep )?listen(?:ing)? (?:out )?for your name|wake up when (?:i|you hear me) (?:say|call) (?:your name|hey bob)|(?:turn|switch) on (?:the )?(?:hey bob|wake ?word)|(?:turn|switch) (?:the )?(?:hey bob|wake ?word) on)(?: please)?$/;
const DONT = /^(?:please )?(?:(?:stop|quit) listening (?:out )?for your name|don't (?:listen for|wake up to) your name(?: any ?more)?|(?:turn|switch) off (?:the )?(?:hey bob|wake ?word)|(?:turn|switch) (?:the )?(?:hey bob|wake ?word) off)(?: please)?$/;

class Wake {
  /** @param capture, bar (channel, data) => sends it to that window  @param power Electron's powerMonitor */
  constructor({ settings, talk, agent, capture, bar, wake, rest, typing, power }) {
    Object.assign(this, { settings, talk, agent, capture, bar, wake, rest, typing });
    this.away = new Set(); // 'locked', 'asleep'
    this.byName = false;
    for (const [event, why, on] of [['lock-screen', 'locked', true], ['unlock-screen', 'locked', false], ['suspend', 'asleep', true], ['resume', 'asleep', false]]) {
      power?.on(event, () => {
        on ? this.away.add(why) : this.away.delete(why);
        if (on && !this.leave()) this.byName = true; // then once he is done
        this.update();
      });
    }
    talk.on('state', ({ state }) => {
      if (state === 'off') this.forget();
      else this.linger();
      this.update();
    });
    talk.on('caption', () => this.linger());
    talk.use({ order: 45, match: (text) => this.asked(text) });
  }

  // --- listening --------------------------------------------------------------
  /** Never while he is awake, muted, or when nobody can be in front of the screen. */
  may() {
    const { talk, settings } = this;
    return !!(settings.get('wakeWord') && settings.key() && !talk.active && !talk.muted && !this.away.size);
  }

  update() {
    const on = this.may(), deviceId = this.settings.get('micId'), now = `${on} ${deviceId}`;
    if (now === this.told) return;
    this.told = now;
    this.capture('wake', { on, deviceId });
    this.show(on ? 'on' : 'off');
  }

  show(ears) {
    this.ears = ears;
    this.bar('ears', ears);
  }

  /** The microphone would not open. The bar says so, as he cannot be called. */
  broken() {
    if (!this.talk.active && this.ears === 'on') this.show('broken');
  }

  // --- called -----------------------------------------------------------------
  called() {
    if (!this.may()) return void this.capture('mic', { on: false, deviceId: this.settings.get('micId') });
    this.byName = true;
    clearTimeout(this.undecided);
    this.undecided = setTimeout(() => this.mistaken(), UNDECIDED); // never act on what nobody has checked
    this.undecided.unref?.();
    this.talk.gate = (text, final) => {
      const rest = afterName(text);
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
    this.wake();
    this.linger();
  }

  /** It only sounded like him. He closes his eyes again without a word. */
  mistaken() {
    clearTimeout(this.undecided);
    this.talk.gate = null;
    this.rest();
    return null;
  }

  // --- and back to rest ---------------------------------------------------------
  /** Whoever woke him with a key wants him to stay up. Called by name, he does not listen on for ever. */
  linger() {
    clearTimeout(this.timer);
    if (!this.byName || !this.talk.active) return;
    this.timer = setTimeout(() => this.leave() || this.linger(), this.talk.asked ? ASKED : BACK_TO_REST);
    this.timer.unref?.();
  }

  /** Goes to rest unless he is in the middle of something. */
  leave() {
    const { talk, agent } = this;
    if (!talk.active || talk.state !== 'ready' || agent.running || agent.approval || talk.busy > 0 || talk.speaking || talk.voice?.talking() || this.typing()) return false;
    this.rest();
    return true;
  }

  forget() {
    clearTimeout(this.timer);
    clearTimeout(this.undecided);
    this.byName = false;
    this.talk.gate = null;
  }

  // --- by asking ------------------------------------------------------------------
  asked(text) {
    const t = text.toLowerCase().replace(/’/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();
    const on = LISTEN.test(t);
    if (!on && !DONT.test(t)) return null;
    return {
      care: 'soon',
      run: async () => {
        this.talk.emit('prefer', { wakeWord: on });
        return { answer: on ? 'Okay. When I rest, say “Hey Bob” and I’m here. Until then the sound stays on this PC.' : 'Okay, I won’t listen for my name. Use the shortcut or click me.' };
      },
    };
  }
}

module.exports = { Wake, afterName };
