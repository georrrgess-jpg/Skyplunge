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
const EARS_URL = 'wss://api.openai.com/v1/realtime?intent=transcription';
const FAST = 2; // times the standard price
const SEARCH_USD = 0.01; // for each web search
const LISTEN_PER_MINUTE = 0.017; // with words that come while they speak; see listen.js for the other way
// The finished sentence shows up a few hundred ms before OpenAI marks it final.
const SETTLE_MS = 110;
const TAIL_MS = 200, TAIL_SILENT_MS = 300; // words trail the voice, so a pause only means something this long after it ended (the second when none have trailed in)
const QUIET_MS = 30e3, PROD_MS = 5000; // a reply that stops for so long is given up, and the line is asked meanwhile
const ABANDONED_MS = 300e3, SPENT = () => {}; // for how long the bill of a reply that nobody waits for any more is waited for, and what then has its lane
const LATE_MS = 8000; // speech older than this must not turn into a surprise command
const OTHERWISE = new Set(['auth', 'quota', 'rate', 'busy', 'network', 'permission', 'region', 'model_not_found']); // refused for a reason that no setting changes
const GIVE_UP_MS = 10e3; // words that take longer than this to be written down don't come any more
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

/** What OpenAI wrote, fit for the log and the screen: no key, no account numbers, and nothing long that was sent to it. */
const plainly = (s) => String(s || '')
  .replace(/\bsk[-_][\w*.…-]*[\w*]/gi, '…')
  .replace(/\b(?:org|proj|user|sess|req)[-_](?=\w*\d)\w+/gi, '…') // a number of theirs, and not a word such as user-provided
  .replace(/(?<!\w)(['"`“])[^'"`“”]{40,}(['"`”])/g, '$1…$2')
  .replace(/\s+/g, ' ').trim().slice(0, 300);

/** For bob.log: what it was, in one line, with what OpenAI itself said about it. */
function reasonOf(e) {
  if (e?.name !== 'ApiError') return String(e?.stack || e);
  return `${[e.was || e.code, e.status, e.param].filter(Boolean).join(', ')}: ${e.said || e.message}`;
}

/** An error of theirs as one of his. `said` is what OpenAI wrote and `was` its own name for it, for when his words do not tell enough. */
function friendly(status, code, message, param) {
  return Object.assign(sorted(status, code, message, param), { said: plainly(message), was: code || '' });
}

function sorted(status, code, message, param) {
  // A key with limited permissions is turned away like a wrong one, so what it lacks counts first.
  if (/^(?:missing_scopes?|insufficient_permissions?|permission_denied)$/.test(code) || /missing scopes?\b|insufficient permissions/i.test(message)) return new ApiError('Your OpenAI key is not allowed to do that. Give it “All” permissions, or make a new key that has them.', 'permission', { status, param });
  if (/^unsupported_country/.test(code)) return new ApiError('OpenAI does not answer from the country that you seem to be in. A VPN can be the reason.', 'region', { status, param });
  if (status === 401 || code === 'invalid_api_key') return new ApiError('OpenAI rejected the API key. Check it in Settings.', 'auth');
  if (code === 'insufficient_quota' || code === 'billing_hard_limit_reached') return new ApiError('Your OpenAI account is out of credit.', 'quota');
  if (status === 429 || code === 'rate_limit_exceeded') return new ApiError('OpenAI is rate limiting this key. Try again in a moment.', 'rate', { after: restFor(message) });
  if (status >= 500 || /^(?:server_error|overloaded\w*|internal\w*error)$/.test(code)) return new ApiError('OpenAI has trouble of its own right now. Try again in a minute.', 'busy', { status: status || 500 });
  if (code === 'model_not_found' || /does not have access to (?:the )?model\b/i.test(message)) return new ApiError('Your OpenAI account can’t use a model that I need. It may need some credit first, at platform.openai.com.', 'model_not_found', { status, param });
  return new ApiError(message || 'OpenAI returned an error.', code || String(status || 'error'), { status, param });
}

/**
 * Asks something that a single word may settle. OpenAI closes a reply only a while after its last word, and with
 * such a one nothing is worth waiting for: what it cost is written down once it is closed.
 * @param settled (all so far) => true when the rest makes no difference
 * @param charge  gets the whole reply, whenever that comes
 * @returns what it says
 */
function wordOf(socket, body, { settled, charge, onText, signal, beforeSend }) {
  return new Promise((resolve, reject) => {
    let all = '', over = false;
    const onDelta = (type, delta) => {
      if (type !== 'text') return;
      all += delta;
      onText?.(all);
      if (!over && settled(all)) (over = true), resolve(all);
    };
    socket.create(body, { signal, aside: true, onLate: charge, onDelta, beforeSend }).then((response) => {
      charge(response);
      resolve(all || (response.output || []).filter((o) => o.type === 'message').flatMap((o) => o.content).map((c) => c.text || c.refusal || '').join(' '));
    }, reject);
  });
}

const BEAT_MS = 20e3; // how often a quiet line is asked whether it is still there
const PONG_MS = 2500; // and how long it has for the answer, or longer where every answer is slow

/**
 * A line can be dead without anybody being told: the PC slept, the Wi-Fi changed. Whatever is sent into it then is
 * gone, and nothing comes back, for minutes. So it is asked now and then, and hung up when it doesn't answer.
 */
function heartbeat(ws) {
  let asked = 0, limit = 0; // no limit until it has answered once: a proxy may swallow the question
  const heard = () => (ws.heardAt = Date.now());
  heard();
  ws.on('message', heard);
  ws.on('pong', () => {
    if (asked) limit = Math.max(PONG_MS, (heard() - asked) * 3);
    asked = 0;
  });
  /** @param after only when it has been quiet for so long */
  ws.prod = (after = 0) => {
    if (asked || ws.readyState !== WebSocket.OPEN || Date.now() - ws.heardAt < after) return;
    const at = (asked = Date.now());
    ws.ping();
    if (!limit) return;
    // A little later again, so that an answer that is only waiting for a busy Bob is still read.
    setTimeout(() => setTimeout(() => asked === at && (ws.heardAt < at ? ws.terminate() : (asked = 0)), 60), limit);
  };
  const beat = setInterval(ws.prod, BEAT_MS);
  beat.unref?.();
  ws.on('close', () => clearInterval(beat));
  ws.prod();
}

function connect(url, key, signal) {
  if (signal?.aborted) return Promise.reject(new ApiError('aborted', 'aborted'));
  if (!key) return Promise.reject(new ApiError('I need your OpenAI key for that. You can add it in Settings.', 'auth')); // nothing to knock with, so nobody is asked
  return new Promise((resolve, reject) => {
    // Tests point this at a stand-in server on this machine.
    const base = process.env.BOB_API_BASE;
    const ws = new WebSocket(base ? url.replace('wss://api.openai.com', base) : url, { agent: base ? undefined : proxyAgent(), headers: { Authorization: `Bearer ${key}` }, handshakeTimeout: 10000 });
    const cancel = () => {
      reject(new ApiError('aborted', 'aborted'));
      ws.terminate();
    };
    const settled = () => signal?.removeEventListener('abort', cancel);
    ws.once('open', () => {
      settled();
      ws.off('error', onError);
      ws.on('error', () => {}); // close follows and is handled there
      heartbeat(ws);
      resolve(ws);
    });
    const onError = (e) => {
      settled();
      const status = Number(/Unexpected server response: (\d+)/.exec(e.message)?.[1]);
      reject(status ? shut(status) : new ApiError("Can't reach OpenAI. Check your internet connection.", 'network'));
    };
    ws.once('error', onError);
    signal?.addEventListener('abort', cancel, { once: true });
    // Why he is not let in stands in the answer, which is only there for those who read it.
    ws.once('unexpected-response', (req, res) => {
      let all = '', over = false;
      const done = () => {
        if (over) return;
        over = true;
        settled();
        clearTimeout(timer);
        reject(shut(res.statusCode, all));
        ws.off('error', onError);
        ws.on('error', () => {});
        req.destroy();
      };
      const timer = setTimeout(done, 2000);
      res.on('data', (d) => (all += d).length > 20e3 && done());
      for (const e of ['end', 'error', 'close']) res.on(e, done);
    });
  });
}

/** He was not let in. @param body what came with it: OpenAI's reason, or a page of something in between that is not OpenAI */
function shut(status, body = '') {
  let e = null;
  try {
    e = JSON.parse(body).error;
  } catch {}
  if (e?.message) return friendly(status, e.code, e.message, e.param);
  return Object.assign(friendly(status, '', `OpenAI refused the connection (${status}).`), { said: '' });
}

class ResponsesSocket {
  constructor(getKey) {
    this.getKey = getKey;
    this.lane = 0;
    this.generation = 0; // changes whenever server-side context is lost
    this.account = 0; // independent of seamless reconnects on the same key
    this.owner = new AbortController();
  }

  get accountSignal() { return this.owner.signal; }

  async ready() {
    if (this.retired?.()) throw new ApiError('aborted', 'aborted');
    if (this.ws?.readyState === WebSocket.OPEN && Date.now() - this.openedAt < 55 * 60e3) return this.ws;
    if (this.opening) return this.opening;
    const old = this.ws, dial = this.dial = new AbortController();
    const opening = this.opening = connect('wss://api.openai.com/v1/responses', this.getKey(), dial.signal)
      .then((ws) => {
        if (this.opening !== opening || dial.signal.aborted) {
          ws.terminate();
          throw new ApiError('aborted', 'aborted');
        }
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
      .finally(() => {
        if (this.opening === opening) this.opening = this.dial = null;
      });
    return opening;
  }

  /** Streams one response. Resolves with the completed response object. */
  async create(body, options = {}) {
    const account = this.account;
    try {
      return await this.once(body, options);
    } catch (e) {
      // The line was dead, or died before a word had come. A question that stands by itself is simply asked again.
      if (this.account !== account || !e.cut || !options.aside || body.previous_response_id || options.signal?.aborted) throw e;
      return this.once(body, options);
    }
  }

  async once(body, { onDelta, signal, onLate, aside, beforeSend } = {}) {
    const account = this.account;
    if (signal?.aborted) throw new ApiError('aborted', 'aborted');
    const ws = await this.ready();
    if (signal?.aborted || account !== this.account || this.retired?.()) throw new ApiError('aborted', 'aborted');
    // A slow connection can outlive the permission to use a window. This
    // synchronous check runs after readiness, before installing any handlers.
    beforeSend?.();
    this.checkBudget?.();
    if (signal?.aborted || account !== this.account) throw new ApiError('aborted', 'aborted');
    // Requests on one lane queue up, so a new lane lets us abandon a stale one.
    // An aside runs next to the main job, in a lane of its own.
    const base = aside ? `aside-${(this.asides = (this.asides || 0) + 1) % 8}` : `lane-${this.lane % 24}`;
    // A slow reply can outlive a full rotation, especially when recording
    // usage for a cancelled request. Never give its reply to a newer caller.
    let lane = base;
    for (let i = 2; this.handlers.has(lane); ++i) lane = `${base}-${i}`;
    return new Promise((resolve, reject) => {
      const handlers = this.handlers;
      let quiet, begun = false;
      const finish = (fn, v) => {
        clearTimeout(quiet);
        if (handlers.get(lane) === onEvent) handlers.delete(lane);
        signal?.removeEventListener('abort', onAbort);
        fn(v);
      };
      const arm = (left = QUIET_MS) => {
        clearTimeout(quiet);
        quiet = setTimeout(() => {
          ws.prod?.();
          if (left > PROD_MS) return arm(left - PROD_MS);
          this.lane++;
          ws.terminate();
          finish(reject, new ApiError('OpenAI stopped responding.', 'network'));
        }, Math.min(left, PROD_MS));
      };
      // The provider can report chargeable work even when no usable reply
      // was returned. Completed responses are charged by the success path.
      const receipt = (response) => {
        if (response?.usage || response?.output?.some((o) => o.type === 'web_search_call')) onLate?.(response);
      };
      const onAbort = () => {
        this.lane++;
        finish(reject, new ApiError('aborted', 'aborted'));
        // The server still finishes an abandoned reply, so keep counting its cost.
        // Should it never do so, all that hangs on it (pictures too) is let go, but nobody else gets that lane.
        let over;
        const wait = () => {
          clearTimeout(over);
          over = setTimeout(() => handlers.get(lane) === late && handlers.set(lane, SPENT), ABANDONED_MS);
          over.unref?.();
        };
        const late = (e) => {
          if (!/^(response\.(completed|failed|incomplete)|error|closed)$/.test(e.type)) return wait();
          clearTimeout(over);
          if (handlers.get(lane) === late) handlers.delete(lane);
          receipt(e.response);
        };
        handlers.set(lane, late);
        wait();
      };
      const onEvent = (e) => {
        arm();
        if (e.type !== 'closed') begun = true;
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
            receipt(e.response);
            break;
          case 'response.failed':
            finish(reject, friendly(0, e.response?.error?.code, e.response?.error?.message));
            receipt(e.response);
            break;
          case 'error':
            finish(reject, friendly(e.status, e.error?.code, e.error?.message, e.error?.param));
            break;
          case 'retired':
            finish(reject, new ApiError('aborted', 'aborted'));
            break;
          case 'closed':
            finish(reject, new ApiError('Lost the connection to OpenAI.', 'network', { cut: !begun }));
            break;
        }
      };
      handlers.set(lane, onEvent);
      signal?.addEventListener('abort', onAbort, { once: true });
      arm();
      try {
        ws.prod?.(3000);
        ws.send(JSON.stringify({ type: 'response.create', stream_id: lane, ...body }));
      } catch (e) {
        finish(reject, e);
      }
    });
  }

  /** Puts the beginning of a coming request in the cache. Nothing is written in reply. */
  prewarm(body, { beforeSend, signal, onLate } = {}) {
    return this.create(body, { aside: true, beforeSend, signal, onLate });
  }

  close() {
    // A key change retires pending handshakes as well as the socket already
    // in use. An old close or finally must not affect the new connection.
    this.account++;
    this.generation++;
    const ws = this.ws, dial = this.dial, owner = this.owner;
    this.owner = new AbortController();
    this.ws = null;
    this.opening = this.dial = null;
    owner.abort(new ApiError('aborted', 'aborted'));
    dial?.abort();
    if (this.handlers) {
      for (const notify of [...this.handlers.values()]) notify({ type: 'retired' });
      this.handlers.clear();
    }
    ws?.close();
  }

  /** The PC slept: whatever was open is not any more, whether it says so or not. */
  renew() {
    this.ws?.terminate();
  }
}

/**
 * Live transcription. The microphone side decides what is speech, so silence
 * is never uploaded and never billed.
 * `final` fires as soon as a finished-looking sentence stops changing after the
 * speaker did. If the official version turns out different, `revised` follows.
 * What has been said is kept until it is written down. If the line drops before that, even in the
 * middle of a sentence, the next one gets all of it.
 * Events: partial(text), final(text, turn), revised(text, turn), error(err), seconds(n),
 *         lost() what was said is gone, back() it can hear again after an error
 */
class Transcriber extends EventEmitter {
  constructor(getKey) {
    super();
    this.getKey = getKey;
    this.takes = []; // what was said and is not written down yet: { sound, ended, voiced, turn }
    this.down = null; // why there is no line
    this.wait = 400; // until the next try
    this.reset();
    this.wanted = false;
    this.context = '';
    this.keywords = [];
    this.without = new Set(); // settings that OpenAI does not take, see cure()
    this.unsure = false; // the settings were sent, and nobody has said yet that they are fine
    this.patience = null; // (text) => ms without new words before acting on it, or null to wait for the official version
    this.whole = null; // (text, voiced) => whether that is all that was said, as far as the voice can tell
  }

  reset() {
    for (const u of this.turns || []) clearTimeout(u.timer);
    this.turns = []; // spoken turns still being transcribed, oldest first
    this.retired = new Set(); // item IDs only, scoped to this connection
  }

  /** A delayed or duplicate transcript must never be matched to the next recording. */
  retire(id) {
    if (!id) return;
    this.retired.add(id);
    if (this.retired.size > 128) this.retired.delete(this.retired.values().next().value);
  }

  /** The turn an event belongs to. Turns are transcribed in order. */
  turn(id, partial = false) {
    if (!id || this.retired.has(id)) return;
    let u = this.turns.find((x) => x.id === id) || this.turns.find((x) => !x.id);
    if (!u) {
      const t = this.takes.at(-1);
      if (!partial || !t || t.ended || this.turns.some((x) => !x.ended)) return;
      this.turns.push((u = { text: '', mark: t.mark }));
    }
    if (!partial && !u.ended) return;
    u.id = id;
    return u;
  }

  configure({ context, keywords } = {}) {
    this.context = context || '';
    this.keywords = (keywords || []).map((k) => k.replace(/[<>\r\n]/g, '').trim()).filter(Boolean).slice(0, 80);
    this.sendConfig();
  }

  model() {
    return { model: 'gpt-live-transcribe', delay: 'medium' };
  }

  sendConfig() {
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    const transcription = this.model();
    if (this.context) transcription.prompt = this.context;
    if (this.keywords.length) transcription.keywords = this.keywords;
    for (const name of this.without) delete transcription[name];
    this.extras = Object.keys(transcription).filter((name) => name !== 'model');
    this.unsure = true;
    this.ws.send(JSON.stringify({ type: 'session.update', session: { type: 'transcription', audio: { input: { format: { type: 'audio/pcm', rate: 24000 }, transcription, turn_detection: null } } } }));
  }

  async start() {
    this.wanted = true;
    if (this.ws?.readyState === WebSocket.OPEN) return void this.ws.prod?.(3000);
    if (this.opening) return this.opening;
    clearTimeout(this.retry);
    // A new start can follow stop before the first handshake finishes. Only
    // the current connection may receive hints or sound, or schedule a retry.
    const dial = (this.dial = new AbortController());
    const opening = connect(EARS_URL, this.getKey(), dial.signal)
      .then((ws) => {
        if (this.opening !== opening || !this.wanted) return ws.terminate();
        this.ws = ws;
        this.reset();
        ws.on('message', (d) => {
          if (this.ws !== ws || !this.wanted) return;
          let event;
          try { event = JSON.parse(d); } catch { return; }
          if (event?.type) this.onEvent(event);
        });
        ws.on('close', () => {
          if (this.ws !== ws) return;
          this.ws = null;
          this.reset();
          if (!this.wanted) return;
          // Recover a dropped word at once. If repeated handshakes succeed
          // but that same speech never gets through, back off its replays
          // just as we would failed connections. A fresh turn starts at zero.
          const first = this.takes[0];
          this.reconnect(first ? first.retry || 0 : 400);
          for (const t of this.takes) t.retry = this.wait;
        });
        this.sendConfig();
        this.replay();
        const back = !!this.down;
        this.down = null;
        this.wait = 400;
        if (back) this.emit('back');
      })
      .catch((e) => {
        if (this.opening !== opening) return;
        this.down = e;
        if (this.wanted && !['auth', 'quota', 'region'].includes(e.code)) this.reconnect(this.wait);
        throw e;
      })
      .finally(() => {
        if (this.opening === opening) this.opening = null;
      });
    return (this.opening = opening);
  }

  /** Says again what the line that dropped, or was not there yet, has not written down. */
  replay() {
    if (this.takes.some((t) => t.ended && Date.now() - t.ended > LATE_MS)) this.giveUp();
    for (const t of this.takes) this.say(t);
  }

  say(t) {
    let bytes = 0;
    for (const audio of t.sound) {
      if (!this.send({ type: 'input_audio_buffer.append', audio })) break;
      bytes += Buffer.byteLength(audio, 'base64');
    }
    if (bytes) this.emit('seconds', bytes / 48000);
    if (!t.ended || !this.send({ type: 'input_audio_buffer.commit' })) return;
    this.turns.push((t.turn = { text: '', ended: Date.now(), voiced: t.voiced, mark: t.mark }));
  }

  /** Takes over what another line was to write down, see listen.js. Not in the middle of a sentence of its own. */
  adopt(t) {
    this.takes.push(t);
    if (t.ended) this.expire(t);
    if (this.ws?.readyState === WebSocket.OPEN) this.say(t);
  }

  /** What was said before this comes too late now, if it ever does. */
  giveUp() {
    this.clearEnded();
    this.emit('lost');
  }

  /** Session resets its list of submitted turns together. Keep the current
   * recording, which has not yet been submitted and can still finish. */
  clearEnded() {
    for (const t of this.takes) if (t.ended) clearTimeout(t.timer);
    this.takes = this.takes.filter((t) => !t.ended);
    const unknown = this.turns.some((u) => u.ended && !u.id);
    for (const u of this.turns) if (u.ended) this.drop(u);
    // The other listening path can fail while this socket still works.
    // Without an item ID we cannot distinguish a late reply from a new
    // one. Replace the socket but keep any ongoing recording for replay.
    if (unknown && this.ws) {
      const { ws } = this;
      this.ws = null;
      this.reset();
      ws.close();
      if (this.wanted) this.reconnect(this.takes.length ? 0 : 400);
    }
  }

  /** Keeps trying, less and less often, for as long as Bob is meant to listen. */
  reconnect(delay) {
    clearTimeout(this.retry);
    this.wait = Math.min(8000, Math.max(400, delay * 2));
    this.retry = setTimeout(() => {
      if (!this.wanted) return;
      const known = this.down;
      this.start().catch((e) => !known && this.emit('error', e));
    }, delay);
  }

  /**
   * Bob can hear without the names, the hint and the pace that he sends along. Where OpenAI turns one of them down, he
   * goes on without it instead of not hearing at all. What was being said is told again over the new line.
   * @returns whether that is taken care of, so that nobody needs to know
   */
  cure(e, error) {
    if (!this.ws) return false;
    if (e.error?.code === 'session_expired') return this.ws.terminate(), true; // every line has an end, and the next one is there at once
    if (OTHERWISE.has(error.code) || !(this.unsure || /^session\b/.test(e.error?.param || ''))) return false;
    const about = `${e.error?.param || ''} ${e.error?.message || ''}`, named = this.extras.filter((name) => new RegExp(`\\b${name}\\b`).test(about));
    const drop = named.length ? named : this.extras;
    if (!drop.length) return false;
    drop.forEach((name) => this.without.add(name));
    this.emit('noted', `Listening goes on without ${drop.join(', ')}: ${reasonOf(error)}`);
    this.ws.terminate();
    return true;
  }

  /** OpenAI does not write it down, and there is nothing to leave out. */
  refusal(error) {
    if (['auth', 'quota', 'region'].includes(error.code)) {
      this.stop(); // another connection with this account cannot fix it
      this.emit('lost');
    }
    this.emit('error', error);
  }

  onEvent(e) {
    if (/^(?:transcription_)?session\.updated$/.test(e.type)) this.unsure = false;
    else if (e.type === 'input_audio_buffer.committed') this.turn(e.item_id);
    else if (e.type === 'conversation.item.input_audio_transcription.delta') {
      const u = this.turn(e.item_id, true);
      if (!u) return;
      u.text += e.delta;
      if (u.ended) u.trailed = true;
      if (!u.settled) this.partial(u.text.trim(), u);
      this.watch(u);
    } else if (e.type === 'conversation.item.input_audio_transcription.completed') {
      const u = this.turn(e.item_id);
      if (!u) return;
      this.drop(u);
      const text = (e.transcript || '').trim();
      if (text) this.emit('heard', text, u.voiced);
      if (!u.settled) this.final(text, u);
      else if (text && !sameWords(text, u.settled)) this.revised(text, u);
    } else if (e.type === 'conversation.item.input_audio_transcription.failed') {
      const u = this.turn(e.item_id);
      if (!u) return;
      this.drop(u);
      if (!u.settled) this.final('', u);
    } else if (e.type === 'error' && e.error?.code === 'input_audio_buffer_commit_empty') {
      // There will be no acknowledgement or transcript for this commit.
      const u = this.turns.find((x) => x.ended && !x.id);
      if (!u) return;
      this.drop(u);
      this.final('', u);
    } else if (e.type === 'error') {
      const error = friendly(0, e.error?.code, e.error?.message, e.error?.param);
      if (!this.cure(e, error)) this.refusal(error);
    }
  }

  // What it tells the others, in one place each.
  partial(text) {
    this.emit('partial', text);
  }

  final(text, u) {
    this.emit('final', text, u);
  }

  revised(text, u) {
    this.emit('revised', text, u);
  }

  watch(u) {
    clearTimeout(u.timer);
    if (!u.ended || u.settled || u !== this.turns.find((x) => !x.settled) || !/[.?!]["”']?\s*$/.test(u.text)) return;
    const wait = this.patience ? this.patience(u.text) : SETTLE_MS;
    // It waits for the finished transcript, or for a last word: that he has heard it can be seen before.
    if (!u.caught && (wait === null || wait > 100)) (u.caught = true), this.emit('caught', u.text.trim());
    if (wait === null) return;
    // "Yes." may be all that has arrived of "Yes. Not yet."
    const tail = u.ended + (this.whole?.(u.text, u.voiced) ? TAIL_KNOWN_MS : u.trailed ? TAIL_MS : TAIL_SILENT_MS) - Date.now();
    u.timer = setTimeout(() => {
      if (this.patience?.(u.text) === null) return; // something changed meanwhile, such as a question appearing
      u.settled = u.text.trim();
      this.written(u);
      this.final(u.settled, u);
      const next = this.turns.find((x) => !x.settled);
      if (next) this.watch(next);
    }, Math.max(wait, tail));
  }

  drop(u) {
    clearTimeout(u.timer);
    this.retire(u.id);
    this.turns = this.turns.filter((x) => x !== u);
    this.written(u);
  }

  /** Its sound is not needed any more. */
  written(u) {
    const t = this.takes.find((x) => x.turn === u);
    clearTimeout(t?.timer);
    this.takes = this.takes.filter((x) => x !== t);
  }

  send(message) {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(message));
    return true;
  }

  audio(pcm) {
    const audio = Buffer.from(pcm).toString('base64'), seconds = pcm.byteLength / 48000;
    let t = this.takes.at(-1);
    if (!t || t.ended) this.takes.push((t = { sound: [], mark: this.mark }));
    t.sound.push(audio);
    if (this.send({ type: 'input_audio_buffer.append', audio })) this.emit('seconds', seconds);
  }

  /** @param voiced how long the voice was heard, in ms */
  commit(voiced) {
    const t = this.takes.at(-1);
    if (!t || t.ended) return;
    this.send({ type: 'input_audio_buffer.commit' });
    let u = this.turns.find((x) => !x.ended);
    if (!u) this.turns.push((u = { text: '' }));
    u.mark = t.mark;
    u.ended = Date.now();
    u.voiced = voiced;
    this.watch(u);
    Object.assign(t, { ended: u.ended, voiced, turn: u });
    this.ws?.prod?.(1000);
    if (this.down) this.emit('error', this.down); // they have said something, and nobody has heard it yet
    this.expire(t);
  }

  /** What takes too long is given up. */
  expire(t) {
    t.timer = setTimeout(() => {
      const why = this.down;
      this.ws?.terminate?.();
      this.giveUp();
      if (!why) this.emit('error', new ApiError('That took OpenAI too long. Please say it again.', 'network'));
    }, Math.max(0, GIVE_UP_MS - (Date.now() - t.ended)));
    t.timer.unref?.();
  }

  /** A cough or a click, not speech. */
  discard() {
    this.send({ type: 'input_audio_buffer.clear' });
    if (this.takes.length && !this.takes.at(-1).ended) this.takes.pop();
    const u = this.turns.find((x) => !x.ended);
    if (u) this.drop(u);
    this.emit('partial', '');
  }

  /** Drop pending speech without closing an otherwise idle, reusable line.
   * A socket with outstanding work must go too. An unacknowledged recording
   * has no item ID yet, so its replies cannot safely share the next line. */
  cancel({ muted = false } = {}) {
    const wanted = this.wanted && !muted, account = ['auth', 'quota', 'region'].includes(this.down?.code);
    if (this.opening || this.takes.length || this.turns.length || this.waiting?.length) this.disconnect();
    clearTimeout(this.retry);
    this.wanted = wanted;
    this.context = '';
    this.keywords = [];
    this.mark = null;
    // He still listens, so the line is there again before the next word, and that is not the one to wait for it.
    if (wanted && !this.ws && !account) this.retry = setTimeout(() => this.wanted && this.start().catch(() => {}), 0);
  }

  stop() {
    this.disconnect();
    this.context = '';
    this.keywords = [];
    this.mark = null;
  }

  disconnect() {
    this.wanted = false;
    this.opening = null;
    this.dial?.abort(); // one that still rings is hung up as well
    this.dial = null;
    clearTimeout(this.retry);
    for (const x of this.takes) clearTimeout(x.timer);
    this.takes = [];
    this.down = null;
    this.wait = 400;
    this.unsure = false;
    this.without.clear(); // the next names may be fine
    this.reset();
    const { ws } = this;
    this.ws = null;
    ws?.close();
  }

  renew() {
    this.ws?.terminate();
  }
}

const CREDIT = 'https://platform.openai.com/settings/organization/billing/overview';
const KEY_TROUBLE = {
  auth: 'OpenAI does not know this key. Copy it again from start to end, or make a new one.',
  quota: 'The key is right, but the OpenAI account has no credit. Add some, then check again.',
  network: 'I can’t reach OpenAI. Check your internet connection, then try again.',
  permission: 'This key is not allowed to do what I need. Make a new one with “All” permissions.',
};
const EARS_MS = 3000; // for the look at whether he may listen with it

/** Would OpenAI write down what is said, with this key? One way of listening is enough, see listen.js. @returns why not, or null, also when it does not say */
async function deafWith(key, patience, signal) {
  let ws, timer;
  const dial = new AbortController(), stop = () => dial.abort();
  signal?.addEventListener('abort', stop, { once: true });
  const late = new Promise((resolve) => (timer = setTimeout(resolve, patience, null)));
  const stopped = new Promise((resolve) => dial.signal.addEventListener('abort', () => resolve(null), { once: true }));
  const may = (model) => new Promise((resolve) => {
    ws.removeAllListeners('message');
    ws.on('close', () => resolve(null));
    ws.on('message', (d) => {
      let e;
      try { e = JSON.parse(d); } catch { return; }
      if (e?.type === 'error') resolve(friendly(0, e.error?.code, e.error?.message, e.error?.param));
      else if (/session\.updated$/.test(e?.type)) resolve(null);
    });
    ws.send(JSON.stringify({ type: 'session.update', session: { type: 'transcription', audio: { input: { format: { type: 'audio/pcm', rate: 24000 }, transcription: { model }, turn_detection: null } } } }));
  });
  const look = (async () => {
    try {
      ws = await connect(EARS_URL, key, dial.signal);
      return (await may('gpt-transcribe')) && (await may('gpt-live-transcribe'));
    } catch (e) {
      return e.code === 'network' ? null : e;
    }
  })();
  try {
    return await Promise.race([look, late, stopped]);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
    dial.abort(); // still ringing: nobody waits for it any more
    ws?.terminate(); // nothing was said on it, so there is nothing to wait for
  }
}
/**
 * Is it a key one can work with? The line opens for an account without credit too, and only a request shows it,
 * so one of a few words is made with the small model, for less than a hundredth of a cent. Whether he may listen
 * with it is looked at as well, without any sound, which costs nothing.
 * @returns { ok, code, message }, and when the key is fine but something else is not, `but` says what
 */
async function checkKey(key, { patience = 8000 } = {}) {
  const line = new ResponsesSocket(() => key), over = new AbortController(), deaf = deafWith(key, Math.min(patience, EARS_MS), over.signal);
  let timer, odd = null;
  try {
    await line.ready();
    const late = new Promise((resolve) => (timer = setTimeout(resolve, patience)));
    const ask = line.create({ model: 'gpt-6-luna', store: false, max_output_tokens: 16, input: [{ role: 'user', content: 'Say ok.' }] });
    // Any other trouble with this little request says nothing about the key. He tells of it, as it may stop him later.
    await Promise.race([late, ask.catch((e) => { if (['auth', 'quota', 'permission', 'region'].includes(e.code)) throw e; odd = e; })]);
    const why = await deaf, quote = (e) => (e.said ? ` It says: “${e.said}”` : '');
    const but = why ? `OpenAI does not let me listen with it, so you can only type to me.${why.code === 'permission' ? ' Make a new key with “All” permissions.' : quote(why)}`
      : odd && !['network', 'rate', 'busy', 'model_not_found', 'incomplete'].includes(odd.code) && odd.said ? `OpenAI refused a small question.${quote(odd)}` : '';
    return { ok: true, ...(but && { but }) };
  } catch (e) {
    return { ok: false, code: e.code, message: KEY_TROUBLE[e.code] || e.message };
  } finally {
    clearTimeout(timer);
    over.abort();
    line.close();
  }
}

module.exports = { connect, friendly, reasonOf, wordOf, ResponsesSocket, Transcriber, ApiError, responseCost, checkKey, GIVE_UP_MS, LATE_MS, CREDIT, PRICES, FAST, SEARCH_USD, LISTEN_PER_MINUTE };
