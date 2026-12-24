'use strict';
// Two long-lived sockets to OpenAI: one for the model, one for live speech.
// Keeping them open removes connection setup from every turn.
const EventEmitter = require('events');
const WebSocket = require('ws');
const { sameWords } = require('./local');

function proxyAgent() {
  const url = process.env.HTTPS_PROXY || process.env.https_proxy;
  if (!url) return undefined;
  const { HttpsProxyAgent } = require('https-proxy-agent');
  return new HttpsProxyAgent(url);
}

// USD per 1M tokens at the standard speed. Keeping input in the cache for later
// replaces its price: `write` for half an hour, `keep` for twelve.
const PRICES = {
  'gpt-6.1-terra': { in: 1, cached: 0.05, write: 1.25, keep: 2.5, out: 5 },
  'gpt-6-luna': { in: 0.1, cached: 0.01, write: 0.125, keep: 0.25, out: 0.5 },
};
const FAST = 2; // times the standard price
const SEARCH_USD = 0.01; // for each web search
const LISTEN_PER_MINUTE = 0.017;
// The finished sentence shows up a few hundred ms before OpenAI marks it final.
const SETTLE_MS = 110;
const TAIL_MS = 200, TAIL_SILENT_MS = 300; // words trail the voice, so a pause only means something this long after it ended (the second when none have trailed in)
const TAIL_KNOWN_MS = 30; // the same when the words fill the time they talked, see ear.js

/** @param tier the speed it really ran at, as the reply reports it; `true` also means fast */
function responseCost(model, usage, tier) {
  const p = PRICES[model] || PRICES['gpt-6.1-terra'];
  const d = usage?.input_tokens_details || {};
  const cached = d.cached_tokens || 0;
  const written = d.cache_write_tokens || 0;
  const kept = Math.min(written, d.cache_write_tokens_details?.ttl_12h_tokens || 0);
  const fresh = Math.max(0, (usage?.input_tokens || 0) - cached - written);
  const usd = (fresh * p.in + cached * p.cached + (written - kept) * p.write + kept * p.keep + (usage?.output_tokens || 0) * p.out) / 1e6;
  return [true, 'fast', 'priority'].includes(tier) ? usd * FAST : usd;
}

class ApiError extends Error {
  constructor(message, code, more) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    Object.assign(this, more); // status, param
  }
}

/** "Please try again in 1.2s": how long OpenAI itself wants him to wait, in ms, or undefined. */
function restFor(message) {
  const m = /try again in (?:(\d+)m(?!s))?\s*(?:(\d+(?:\.\d+)?)\s*(ms|s)\b)?/i.exec(message || '');
  return m && (m[1] || m[2]) ? Math.ceil(Number(m[1] || 0) * 60e3 + Number(m[2] || 0) * (m[3] === 'ms' ? 1 : 1000)) : undefined;
}

function friendly(status, code, message, param) {
  if (status === 401 || code === 'invalid_api_key') return new ApiError('OpenAI rejected the API key. Check it in Settings.', 'auth');
  if (code === 'insufficient_quota' || code === 'billing_hard_limit_reached') return new ApiError('Your OpenAI account is out of credit.', 'quota');
  if (status === 429 || code === 'rate_limit_exceeded') return new ApiError('OpenAI is rate limiting this key. Try again in a moment.', 'rate', { after: restFor(message) });
  return new ApiError(message || 'OpenAI returned an error.', code || String(status || 'error'), { status, param });
}

function connect(url, key) {
  return new Promise((resolve, reject) => {
    // Tests point this at a stand-in server on this machine.
    const base = process.env.BOB_API_BASE;
    const ws = new WebSocket(base ? url.replace('wss://api.openai.com', base) : url, { agent: base ? undefined : proxyAgent(), headers: { Authorization: `Bearer ${key}` }, handshakeTimeout: 10000 });
    ws.once('open', () => {
      ws.off('error', onError);
      ws.on('error', () => {}); // close follows and is handled there
      resolve(ws);
    });
    const onError = (e) => {
      const status = Number(/Unexpected server response: (\d+)/.exec(e.message)?.[1]);
      reject(status ? friendly(status, '', `OpenAI refused the connection (${status}).`) : new ApiError("Can't reach OpenAI. Check your internet connection.", 'network'));
    };
    ws.once('error', onError);
  });
}

class ResponsesSocket {
  constructor(getKey) {
    this.getKey = getKey;
    this.lane = 0;
    this.generation = 0; // changes whenever server-side context is lost
  }

  async ready() {
    if (this.ws?.readyState === WebSocket.OPEN && Date.now() - this.openedAt < 55 * 60e3) return this.ws;
    if (this.opening) return this.opening;
    const old = this.ws;
    this.opening = connect('wss://api.openai.com/v1/responses', this.getKey())
      .then((ws) => {
        this.ws = ws;
        this.openedAt = Date.now();
        this.generation++;
        this.handlers = new Map();
        const handlers = this.handlers;
        ws.on('message', (d) => {
          let e;
          try {
            e = JSON.parse(d);
          } catch {
            return;
          }
          if (e.stream_id) handlers.get(e.stream_id)?.(e);
          else for (const h of [...handlers.values()]) h(e);
        });
        ws.on('close', () => {
          for (const h of [...handlers.values()]) h({ type: 'closed' });
          if (this.ws === ws) this.ws = null;
        });
        old?.close();
        return ws;
      })
      .finally(() => (this.opening = null));
    return this.opening;
  }

  /** Streams one response. Resolves with the completed response object. */
  async create(body, { onDelta, signal, onLate, aside } = {}) {
    const ws = await this.ready();
    if (signal?.aborted) throw new ApiError('aborted', 'aborted');
    // Requests on one lane queue up, so a new lane lets us abandon a stale one.
    // An aside runs next to the main job, in a lane of its own.
    const lane = aside ? `aside-${(this.asides = (this.asides || 0) + 1) % 6}` : `lane-${this.lane % 24}`;
    return new Promise((resolve, reject) => {
      const handlers = this.handlers;
      let quiet;
      const finish = (fn, v) => {
        clearTimeout(quiet);
        if (handlers.get(lane) === onEvent) handlers.delete(lane);
        signal?.removeEventListener('abort', onAbort);
        fn(v);
      };
      const arm = () => {
        clearTimeout(quiet);
        quiet = setTimeout(() => {
          this.lane++;
          ws.terminate();
          finish(reject, new ApiError('OpenAI stopped responding.', 'network'));
        }, 30000);
      };
      const onAbort = () => {
        this.lane++;
        finish(reject, new ApiError('aborted', 'aborted'));
        // The server still finishes an abandoned reply, so keep counting its cost.
        const late = (e) => {
          if (!/^(response\.(completed|failed|incomplete)|error|closed)$/.test(e.type)) return;
          if (handlers.get(lane) === late) handlers.delete(lane);
          if (e.response?.usage) onLate?.(e.response);
        };
        handlers.set(lane, late);
      };
      const onEvent = (e) => {
        arm();
        switch (e.type) {
          case 'response.custom_tool_call_input.delta':
            onDelta?.('tool', e.delta);
            break;
          case 'response.custom_tool_call_input.done':
            onDelta?.('written', '');
            break;
          case 'response.output_text.delta':
            onDelta?.('text', e.delta);
            break;
          case 'response.completed':
            finish(resolve, e.response);
            break;
          case 'response.incomplete':
            finish(reject, new ApiError('The reply was cut short.', 'incomplete'));
            break;
          case 'response.failed':
            finish(reject, friendly(0, e.response?.error?.code, e.response?.error?.message));
            break;
          case 'error':
            finish(reject, friendly(e.status, e.error?.code, e.error?.message, e.error?.param));
            break;
          case 'closed':
            finish(reject, new ApiError('Lost the connection to OpenAI.', 'network'));
            break;
        }
      };
      handlers.set(lane, onEvent);
      signal?.addEventListener('abort', onAbort, { once: true });
      arm();
      ws.send(JSON.stringify({ type: 'response.create', stream_id: lane, ...body }));
    });
  }

  /** Puts the beginning of a coming request in the cache. Nothing is written in reply. */
  prewarm(body) {
    return this.create(body, { aside: true });
  }

  close() {
    this.ws?.close();
    this.ws = null;
  }
}

/**
 * Live transcription. The microphone side decides what is speech, so silence
 * is never uploaded and never billed.
 * `final` fires as soon as a finished-looking sentence stops changing after the
 * speaker did. If the official version turns out different, `revised` follows.
 * Events: partial(text), final(text, turn), revised(text, turn), error(err), seconds(n)
 */
class Transcriber extends EventEmitter {
  constructor(getKey) {
    super();
    this.getKey = getKey;
    this.queue = [];
    this.reset();
    this.wanted = false;
    this.context = '';
    this.keywords = [];
    this.patience = null; // (text) => ms without new words before acting on it, or null to wait for the official version
    this.whole = null; // (text, voiced) => whether that is all that was said, as far as the voice can tell
  }

  reset() {
    for (const u of this.turns || []) clearTimeout(u.timer);
    this.turns = []; // spoken turns still being transcribed, oldest first
  }

  /** The turn an event belongs to. Turns are transcribed in order. */
  turn(id) {
    let u = this.turns.find((x) => x.id === id) || this.turns.find((x) => !x.id);
    if (!u) this.turns.push((u = { text: '' }));
    u.id = id;
    return u;
  }

  configure({ context, keywords } = {}) {
    this.context = context || '';
    this.keywords = (keywords || []).map((k) => k.replace(/[<>\r\n]/g, '').trim()).filter(Boolean).slice(0, 80);
    this.sendConfig();
  }

  sendConfig() {
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    const transcription = { model: 'gpt-live-transcribe', delay: 'medium' };
    if (this.context) transcription.prompt = this.context;
    if (this.keywords.length) transcription.keywords = this.keywords;
    this.ws.send(JSON.stringify({ type: 'session.update', session: { type: 'transcription', audio: { input: { format: { type: 'audio/pcm', rate: 24000 }, transcription, turn_detection: null } } } }));
  }

  async start() {
    this.wanted = true;
    if (this.ws?.readyState === WebSocket.OPEN) return;
    if (this.opening) return this.opening;
    this.opening = connect('wss://api.openai.com/v1/realtime?intent=transcription', this.getKey())
      .then((ws) => {
        if (!this.wanted) return ws.close();
        this.ws = ws;
        this.reset();
        ws.on('message', (d) => this.onEvent(JSON.parse(d)));
        ws.on('close', () => {
          if (this.ws !== ws) return;
          this.ws = null;
          // Anything still being transcribed is gone; tell the UI to stop waiting.
          this.emit('lost');
          this.reconnect(400);
        });
        this.sendConfig();
        const waiting = this.queue.splice(0);
        // Old speech must not turn into a surprise command minutes later.
        if (waiting.length && Date.now() - waiting[0].at > 8000) this.emit('lost');
        else for (const m of waiting) ws.send(m.data);
      })
      .finally(() => (this.opening = null));
    return this.opening;
  }

  /** Keeps trying, less and less often, for as long as Bob is meant to listen. */
  reconnect(delay) {
    clearTimeout(this.retry);
    this.retry = setTimeout(() => {
      if (!this.wanted) return;
      this.start().catch((e) => {
        if (delay === 400) this.emit('error', e);
        if (e.code !== 'auth') this.reconnect(Math.min(8000, delay * 2));
      });
    }, delay);
  }

  onEvent(e) {
    if (e.type === 'conversation.item.input_audio_transcription.delta') {
      const u = this.turn(e.item_id);
      u.text += e.delta;
      if (u.ended) u.trailed = true;
      if (!u.settled) this.emit('partial', u.text.trim());
      this.watch(u);
    } else if (e.type === 'conversation.item.input_audio_transcription.completed') {
      const u = this.turn(e.item_id);
      this.drop(u);
      const text = (e.transcript || '').trim();
      if (text) this.emit('heard', text, u.voiced);
      if (!u.settled) this.emit('final', text, u);
      else if (text && !sameWords(text, u.settled)) this.emit('revised', text, u);
    } else if (e.type === 'conversation.item.input_audio_transcription.failed') {
      const u = this.turn(e.item_id);
      this.drop(u);
      if (!u.settled) this.emit('final', '', u);
    } else if (e.type === 'error' && e.error?.code !== 'input_audio_buffer_commit_empty') {
      this.emit('error', friendly(0, e.error?.code, e.error?.message));
    }
  }

  watch(u) {
    clearTimeout(u.timer);
    if (!u.ended || u.settled || u !== this.turns.find((x) => !x.settled) || !/[.?!]["”']?\s*$/.test(u.text)) return;
    const wait = this.patience ? this.patience(u.text) : SETTLE_MS;
    if (wait === null) return;
    // "Yes." may be all that has arrived of "Yes. Not yet."
    const tail = u.ended + (this.whole?.(u.text, u.voiced) ? TAIL_KNOWN_MS : u.trailed ? TAIL_MS : TAIL_SILENT_MS) - Date.now();
    u.timer = setTimeout(() => {
      if (this.patience?.(u.text) === null) return; // something changed meanwhile, such as a question appearing
      u.settled = u.text.trim();
      this.emit('final', u.settled, u);
      const next = this.turns.find((x) => !x.settled);
      if (next) this.watch(next);
    }, Math.max(wait, tail));
  }

  drop(u) {
    clearTimeout(u.timer);
    this.turns = this.turns.filter((x) => x !== u);
  }

  send(message) {
    const s = JSON.stringify(message);
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(s);
    else {
      if (this.queue.length && Date.now() - this.queue[0].at > 8000) {
        this.queue = [];
        this.emit('lost');
      }
      this.queue.push({ at: Date.now(), data: s });
    }
  }

  audio(pcm) {
    this.send({ type: 'input_audio_buffer.append', audio: Buffer.from(pcm).toString('base64') });
    this.emit('seconds', pcm.byteLength / 48000);
  }

  /** @param voiced how long the voice was heard, in ms */
  commit(voiced) {
    this.send({ type: 'input_audio_buffer.commit' });
    let u = this.turns.find((x) => !x.ended);
    if (!u) this.turns.push((u = { text: '' }));
    u.ended = Date.now();
    u.voiced = voiced;
    this.watch(u);
  }

  /** A cough or a click, not speech. */
  discard() {
    this.send({ type: 'input_audio_buffer.clear' });
    const u = this.turns.find((x) => !x.ended);
    if (u) this.drop(u);
    this.emit('partial', '');
  }

  stop() {
    this.wanted = false;
    clearTimeout(this.retry);
    this.queue = [];
    this.reset();
    this.ws?.close();
    this.ws = null;
  }
}

const CREDIT = 'https://platform.openai.com/settings/organization/billing/overview';
const KEY_TROUBLE = {
  auth: 'OpenAI does not know this key. Copy it again from start to end, or make a new one.',
  quota: 'The key is right, but the OpenAI account has no credit. Add some, then check again.',
  network: 'I can’t reach OpenAI. Check your internet connection, then try again.',
};
/**
 * Is it a key one can work with? The line opens for an account without credit too, and only a request shows it,
 * so one of a few words is made with the small model, for less than a hundredth of a cent.
 */
async function checkKey(key, { patience = 8000 } = {}) {
  const line = new ResponsesSocket(() => key);
  let timer;
  try {
    await line.ready();
    const late = new Promise((resolve) => (timer = setTimeout(resolve, patience)));
    const ask = line.create({ model: 'gpt-6-luna', store: false, max_output_tokens: 16, input: [{ role: 'user', content: 'Say ok.' }] });
    // Any other trouble with this little request says nothing about the key.
    await Promise.race([late, ask.catch((e) => { if (['auth', 'quota'].includes(e.code)) throw e; })]);
    return { ok: true };
  } catch (e) {
    return { ok: false, code: e.code, message: KEY_TROUBLE[e.code] || e.message };
  } finally {
    clearTimeout(timer);
    line.close();
  }
}

module.exports = { connect, friendly, ResponsesSocket, Transcriber, ApiError, responseCost, checkKey, CREDIT, PRICES, FAST, SEARCH_USD, LISTEN_PER_MINUTE };
