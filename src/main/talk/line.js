'use strict';
// The telephone line: one full-duplex voice session over a WebSocket. It only knows the
// protocol. What is said on it, and what comes of it, is decided in call.js.
// Its price runs by the second, silence included, so whoever opens one closes it too.
const EventEmitter = require('events');
const { connect, friendly, ApiError } = require('../openai');

const MODEL = 'gpt-live-1.2';
const PER_MINUTE = 0.05; // USD
const BYTES_PER_MS = 48; // 24 kHz, 16 bit, mono
const START_MS = 6000; // for the line to be open
const CLOSE_MS = 15000; // for the last word about what it cost
const TOKENS = 450; // of the 500 that one piece of context may have

/** As much of it as fits in one piece of context. Letters outside English count for more. */
function fitting(text, tokens = TOKENS) {
  let left = tokens, i = 0;
  for (const c of text) {
    left -= c.charCodeAt(0) < 128 ? 0.3 : 1;
    if (left < 0) return `${text.slice(0, i).trimEnd()}…`;
    i += c.length;
  }
  return text;
}

/**
 * Events: sound(pcm), said({ text, start, end }) his words, heard({ text, start, end }) theirs,
 *         task(id) the voice wants something done and does not say what, seconds(n) billed so far,
 *         trouble({ code, message, event }) one message was refused, over({ reason, seconds }) it has ended,
 *         with `reason` 'dropped' when nobody said goodbye
 */
class Line extends EventEmitter {
  constructor({ key, voice, instructions, input = [], eagerness = 'medium' }) {
    super();
    Object.assign(this, { key, voice, instructions, input, eagerness });
    this.events = 0;
    this.seconds = 0;
    this.sent = 0; // ms of sound
    this.open = false;
  }

  /** Resolves once it can be spoken into. */
  async start() {
    this.dial = new AbortController();
    const hungUp = () => { if (this.closing) throw new ApiError('closed', 'closed'); }; // while it was still ringing
    const ws = (this.ws = await connect('wss://api.openai.com/v1/live/sessions', this.key, this.dial.signal).catch((e) => { hungUp(); throw e; }));
    if (this.closing) ws.terminate();
    hungUp();
    return new Promise((resolve, reject) => {
      this.fail = (e) => {
        clearTimeout(timer);
        this.fail = null;
        ws.terminate();
        reject(e);
      };
      const timer = setTimeout(() => this.fail?.(new ApiError('OpenAI did not answer in time.', 'network')), START_MS);
      this.begun = () => {
        clearTimeout(timer);
        this.fail = this.begun = null;
        this.open = true;
        this.startedAt = Date.now();
        resolve(this);
      };
      ws.on('message', (d) => {
        let e;
        try {
          e = JSON.parse(d);
        } catch {
          return;
        }
        this.onEvent(e);
      });
      ws.on('close', () => {
        if (this.fail) return this.fail(new ApiError('The line closed before it was open.', 'network'));
        this.ended('dropped');
      });
      this.send({
        type: 'session.start',
        session: {
          model: MODEL,
          instructions: this.instructions,
          input: this.input,
          audio: { format: { type: 'audio/pcm', rate: 24000 }, output: { voice: this.voice } },
          speech_eagerness: this.eagerness,
          delegation: { type: 'client', acknowledgement_delay_ms: 800 },
          store: false,
        },
      });
    });
  }

  send(e) {
    if (this.ws?.readyState !== 1) return '';
    const event_id = `bob_${++this.events}`;
    this.ws.send(JSON.stringify({ event_id, ...e }));
    return event_id;
  }

  /** Sound for the other side, in the order and at the pace in which it was made. */
  hear(pcm) {
    if (!this.open || this.closing || pcm.length < 2) return;
    this.sent += pcm.length / BYTES_PER_MS;
    this.ws.readyState === 1 && this.ws.send(JSON.stringify({ type: 'session.input_audio.append', audio: Buffer.from(pcm.buffer, pcm.byteOffset, pcm.length & ~1).toString('base64') }));
  }

  /**
   * @param how 'commentary' to be said in his own words, 'thinking' to know about, 'instructions' to go by
   * @param task the one that it is about, if any
   * @returns the id that comes back with trouble about it, or '' when the line is not open
   */
  tell(how, text, task = null) {
    if (!this.open || this.closing) return '';
    return this.send({ type: `session.${how}.append`, delegation_id: task, content: fitting(text) });
  }

  onEvent(e) {
    switch (e.type) {
      case 'session.started':
        this.expires = (e.session?.expires_at || 0) * 1000;
        return this.begun?.();
      case 'session.output_audio.delta':
        return void (this.closing || this.emit('sound', Buffer.from(e.delta || '', 'base64')));
      case 'session.output_transcript.delta':
        return void this.emit('said', { text: e.delta || '', start: e.start_ms, end: e.end_ms });
      case 'session.input_transcript.delta':
        return void this.emit('heard', { text: e.delta || '', start: e.start_ms, end: e.end_ms });
      case 'session.delegation.created':
        return void (this.closing || (e.delegation?.id && e.delegation.target === 'client' && this.emit('task', e.delegation.id)));
      case 'session.usage.updated':
        return this.bill(e.usage?.seconds);
      case 'session.closed':
        this.bill(e.usage?.seconds);
        return this.ended(e.reason || 'closed');
      case 'error': {
        const { code, message, param, client_event_id: event } = e.error || {};
        if (this.fail) return this.fail(friendly(0, code, message, param));
        return void this.emit('trouble', { code, message, event: event || e.client_event_id });
      }
    }
  }

  bill(seconds) {
    if (!(seconds > this.seconds)) return;
    this.seconds = seconds;
    this.emit('seconds', seconds);
  }

  /** How long it has been open, for when nobody says what it cost. */
  clock() {
    return this.startedAt ? Math.ceil(((this.endedAt || Date.now()) - this.startedAt) / 1000) : 0;
  }

  ended(reason) {
    if (this.endedAt || !this.startedAt) return;
    this.endedAt = Date.now();
    this.open = false;
    clearTimeout(this.goodbye);
    // Without the final account the clock is the best there is.
    if (reason === 'dropped') this.bill(this.clock());
    this.emit('over', { reason: this.closing && reason === 'dropped' ? 'unconfirmed' : reason, seconds: this.seconds });
    // Whoever has not answered until now does not answer a polite goodbye either.
    reason === 'dropped' ? this.ws.terminate() : this.ws.close();
  }

  /** Hangs up politely: the last message is what it all cost. */
  close() {
    if (this.closing) return;
    this.closing = true;
    if (!this.open) return void (this.dial?.abort(), this.fail?.(new ApiError('closed', 'closed')));
    if (!this.send({ type: 'session.close' })) return this.ended('dropped');
    this.ws.prod?.(); // a line that is dead by now is given up as soon as it does not answer
    this.goodbye = setTimeout(() => this.ended('dropped'), CLOSE_MS);
    this.goodbye.unref?.();
  }
}

module.exports = { Line, fitting, MODEL, PER_MINUTE, BYTES_PER_MS };
