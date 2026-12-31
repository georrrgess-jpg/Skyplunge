'use strict';
// Keeps Bob cheap without making him slower to the eye: which model and speed a
// step gets, what is kept in OpenAI's cache and for how long, when to start on a
// clean page, and what each request has cost.
const { demanding } = require('./guides');
const { responseCost, FAST } = require('./openai');
const { Habits } = require('./habits');

const TERRA = 'gpt-6.1-terra';
const LUNA = 'gpt-6-luna'; // a tenth of the price and clearly less able; only the saver pace uses it, for plain requests

const MINUTE = 60e3, HOUR = 60 * MINUTE;
const KEPT = { '30m': 28 * MINUTE, '12h': 11.8 * HOUR }; // how long the cache lasts, less a margin
const LEAST_CACHED = 1024; // OpenAI keeps nothing shorter
const TELLING = 512; // tokens; whether fewer than these were found in the cache proves nothing
const NOT_ITS_FAULT = new Set(['auth', 'quota', 'rate', 'busy', 'network', 'permission', 'region', 'aborted', 'incomplete', 'previous_response_not_found']); // errors that say nothing about what was sent

// When to start on a clean page. Every step reads the page so far at 0.05 of the
// price; a clean page has to be shown the screen, the gist and the guides again.
// By price alone a long job should turn the page every 8,000 tokens: 60 steps cost
// 10.9 cents then, 11.8 at 16,000, 13.0 at 24,000, 15.4 at 48,000 (cost-bench.js --pages).
// But a clean page also forgets what was seen, so a job keeps 11 to 30 steps in
// view. He notes how far he is before it goes, and the request, the plan and the last
// deeds go along to the new one. Between requests much less is lost.
const REFRESH_AT = 16000; // in the middle of a job
const ROTATE_AT = 9000; // at the start of a request that stands on its own
const COLD_AT = 3500; // once the cache has let go of it, all of a page is paid for in full again, so only a short one is kept

// "Do that again", "the next one", "undo it": these lean on what came before.
const LEANS = /\b(?:again|same|also|too|another|next|previous|before|earlier|undo|redo|it|that|those|them|these|instead|continue|carry on|go on|more|other|rest|back|he|she|they|and)\b/i;
const ONE_STEP = /^(?:(?:please|now|just|bob|ok|okay|can you|could you|would you)[ ,]+)*(?:click|press|hit|tap|open|close|scroll|select|choose|pick|play|pause|resume|mute|unmute|skip|go (?:to|back|up|down|home|forward)|switch|type|minimi[sz]e|maximi[sz]e|turn|refresh|reload|start|stop|show(?! me\b)|hide|expand|collapse|save|copy|paste|check|tick|untick|uncheck|zoom|like|what|what's|whats|which|who|is|are|does|read|focus|enter)\b/i;
const JOINTS = /\b(?:and|then|after|afterwards|each|every|all|until|for|with|about)\b|[,;]/i;

const count = (text) => text.trim().split(/\s+/).length;
/** Likely over in one reply, such as "click the blue button". */
const oneStep = (text) => count(text) <= 9 && ONE_STEP.test(text.trim()) && !JOINTS.test(text) && !demanding(text);
/** Within reach of the small model. */
const plain = (text) => count(text) <= 14 && !demanding(text) && !/\b(?:then|after|each|every|all|until|because|unless)\b/i.test(text);
const leans = (text) => LEANS.test(text);
const verb = (text) => ONE_STEP.exec(text.trim())?.[0].split(/[ ,]+/).pop().toLowerCase() || '';

class Thrift {
  constructor(settings, now = Date.now) {
    Object.assign(this, { settings, now });
    this.refused = new Set(); // what the server would not take: 'luna', 'updates', 'marks', 'halfday', 'prewarm'
    this.guesses = []; // the ones among those that it did not name, and for which kind of request: { what, by }
    this.cores = {}; // for each model, its instructions in the cache: how long they stay, their size, and which speeds have put them there
    this.misses = 0; // times in a row that a change of speed lost the cache
    this.idleWarmth = false; // got ready last time, and then the model was not needed; so don't until it is
    this.prepareAfter = this.prepareDelay = 0;
    this.session = 0;
    this.habits = new Habits(settings, () => this.now()); // what he knows from the days before
    this.goesOn = this.habits.goesOn; // for "open", "click" and so on, how often a request that looked like one step took more
    this.begin();
  }

  // --- choices ----------------------------------------------------------------
  /** Daily and session overrides can be in effect even though the saved pace is still Careful. */
  searchLimit(limits) {
    return !this.settings.sessionSaver && !this.settings.sparing && ['best', 'careful'].includes(this.settings.get('pace')) ? limits.careful : limits.other;
  }

  /**
   * @param asked  what the user just said, or '' in the middle of a job
   * @param strong true once the small model has got stuck on this request
   * @param long   true for a job of many steps, see `demanding`: a second sooner at the start would cost double
   *               for its dearest reply, and they watch him for a minute anyway
   * @param lane 'job' or 'talk', which are not equally quick
   */
  pick({ asked, stuck, strong, long = false, lane = 'talk' }) {
    const { effort, tier: usual, later = usual, model = TERRA, adapts = false, thinks = false } = this.settings.pace();
    // The dear speed is only paid for where the usual one has proven to be slow, see habits.js.
    const tier = adapts && asked && !long && !this.steady && this.habits.hurry(lane) ? 'fast' : usual;
    // An empty request can be the next step of a job, but also a one-shot
    // document review or translation. The temporary override alone should
    // never downgrade unknown work.
    const base = this.settings.sessionSaver && this.settings.pace({ session: false });
    const temporary = base && base.model !== LUNA;
    const eligible = !temporary || (!long && (lane === 'job' || !!asked?.trim()));
    const small = model === LUNA && eligible && !strong && !this.refused.has('luna') && stuck < 2 && (!asked || plain(asked));
    // They are waiting for the first reply; after that they watch him work.
    const speed = this.steady || long || !asked ? later : tier;
    const hard = thinks && (long || strong || (!!asked && demanding(asked))); // thinking first is only paid for where it helps
    return { model: small ? LUNA : TERRA, tier: speed, effort: hard ? 'low' : !small && temporary ? base.effort : effort };
  }

  /** The first words of the first reply have come, after so long. Only where it is his to choose the speed, and nothing else slowed them down. */
  heard({ asked, tier, ms, lane = 'talk' }) {
    if (this.led?.asked === asked) ms += this.led.ms; // it was asked a moment before that, see talk/head-start.js
    this.led = null;
    if (asked && this.settings.pace().adapts && !demanding(asked)) this.habits.took(lane, tier, ms);
  }

  /** Whether the cache has let go of a conversation that nothing was added to for so long. */
  lapsed(idle) {
    return idle > KEPT['30m'];
  }

  /**
   * Why the page so far should be left behind: 'cold', 'long', or '' to go on with it.
   * @param passed true when the last thing on it was left out of the cache
   */
  worn({ tokens, idle, asked, busy, passed }) {
    if (this.lapsed(idle) && tokens > COLD_AT) return 'cold';
    if (tokens > REFRESH_AT || (asked && !busy && (passed || tokens > ROTATE_AT) && !leans(asked))) return 'long';
    return '';
  }

  /**
   * Whether to leave what comes after the instructions out of the cache. Keeping it
   * costs a quarter extra now, and twice that at the fast speed, and saves nearly all
   * of its 1.25 at the next step, so it only pays when there is likely to be one.
   */
  passing(asked, tier) {
    return !!asked && !this.refused.has('marks') && oneStep(asked) && this.likely(asked) * 1.2 < 0.25 * (tier === 'fast' ? FAST : 1);
  }

  /** How likely such a request takes more than one reply, from 0 to 1. What a question asks for is in the first picture or nowhere. */
  likely(asked) {
    const v = verb(asked);
    return this.goesOn[v] ?? (/^(?:what|what's|whats|which|who|is|are|does|read)$/.test(v) ? 0.15 : 0.35);
  }

  /** The instructions, marked so that every later conversation finds them in the cache. */
  opening(text, model) {
    const block = { type: 'input_text', text };
    if (!this.refused.has('marks')) block.prompt_cache_breakpoint = { mode: 'explicit', ...(this.lifetime(model) === '12h' ? { ttl: '12h' } : {}) };
    return { role: 'developer', content: [block] };
  }

  /**
   * Half an hour costs 1.25 of the input price to keep and twelve hours 2.5. The first
   * time gets half an hour; when he is needed again after a longer break, he is
   * someone's companion for the day, and it pays from the second break on. Once he
   * knows how the day before was, it is right from the first request of the day.
   */
  lifetime(model) {
    const core = this.cores[model], known = this.refused.has('halfday') ? '30m' : this.habits.lifetime();
    if (!core || this.refused.has('halfday')) return known || '30m';
    if (this.now() < core.until) return core.ttl;
    if (known) return known;
    return this.now() - core.written < KEPT['12h'] ? '12h' : '30m';
  }

  warm(model) {
    return this.now() < (this.cores[model]?.until || 0);
  }

  /** How many tokens of a new conversation's beginning each speed has put in the cache itself. */
  held(model) {
    const { size, speeds } = this.cores[model] || {};
    return this.warm(model) ? Object.fromEntries([...speeds].map((s) => [s, size])) : {};
  }

  /** A new session must never inherit a pending cache write or its receipt. */
  newSession() {
    this.session++;
    this.warming = this.connecting = null;
    this.early = 0;
  }

  /** Pause only optional preparation. An actual request still connects immediately. */
  pausePreparation(error) {
    if (error.code === 'aborted' || error.code === 'budget') return;
    this.prepareDelay = Math.min(5 * MINUTE, this.prepareDelay * 2 || 30000);
    this.prepareAfter = this.now() + Math.max(this.prepareDelay, Number.isFinite(error.after) ? error.after : 0);
  }

  /** If a cache write is already opening this socket, one handshake suffices. */
  connectEarly(socket, signal) {
    if (signal?.aborted || this.connecting || this.warming || this.now() < this.prepareAfter) return;
    const { session } = this;
    const opening = socket.ready()
      .then(() => {
        if (!signal?.aborted && session === this.session && this.now() >= this.prepareAfter) this.prepareDelay = 0;
      })
      .catch((error) => {
        if (!signal?.aborted && session === this.session) this.pausePreparation(error);
      })
      .finally(() => { if (this.connecting === opening) this.connecting = null; });
    this.connecting = opening;
  }

  /** Puts the instructions in the cache while the user is still speaking. */
  prewarm(socket, { instructions, tools, signal, eligible, onLate }) {
    if (!socket.prewarm || this.warming) return null;
    const { session, settings } = this;
    const current = () => session === this.session && !signal?.aborted;
    // Opening the connection can take longer than an utterance. Recheck
    // permission synchronously at each actual send, including a reconnect.
    const allowed = () => current() && (!eligible || eligible()) && !settings.sessionSaver && !settings.sparing &&
      settings.pace().model !== LUNA && this.now() >= this.prepareAfter && !this.idleWarmth &&
      !this.refused.has('prewarm') && !this.refused.has('marks');
    if (!allowed()) return null;
    const choice = this.pick({ asked: 'go', stuck: 0 }), { model, effort } = choice;
    const tier = this.steady ? choice.tier : 'default';
    if (this.warm(model)) return null;
    const beforeSend = () => {
      if (!allowed() || this.warm(model)) throw Object.assign(new Error('aborted'), { code: 'aborted' });
    };
    const body = {
      model, store: false, tools, parallel_tool_calls: false, reasoning: { effort }, service_tier: tier,
      prompt_cache_options: { mode: 'explicit', prewarm: true }, input: [this.opening(instructions, model)],
    };
    const ttl = this.lifetime(model);
    const late = (r) => {
      if (!r?.usage) return;
      if (onLate) onLate(this.cost(model, r, tier), session);
      else if (session === this.session) this.charge(model, r, tier);
    };
    const release = () => { if (this.warming === pending) this.warming = null; };
    const pending = socket
      .prewarm(body, { beforeSend, signal, onLate: late })
      .then((r) => {
        if (!current()) return late(r);
        this.prepareDelay = 0;
        this.charge(model, r, tier);
        this.keep({ model, usage: r.usage, tier, ttl, size: r.usage?.input_tokens });
        if (!this.warm(model)) this.refused.add('prewarm'); // it did nothing, so don't pay for it again
        this.idleWarmth = true;
      })
      .catch((e) => {
        if (!current() || e.code === 'aborted' || e.code === 'budget') return;
        if (!NOT_ITS_FAULT.has(e.code)) this.refused.add('prewarm');
        else this.pausePreparation(e);
      })
      .finally(() => {
        signal?.removeEventListener('abort', release);
        release();
      });
    this.warming = pending;
    // A pending ready() can outlive Stop. Real work should not wait for it,
    // and its eventual cleanup must not clear the next session's preparation.
    if (signal?.aborted) release();
    else signal?.addEventListener('abort', release, { once: true });
    return pending;
  }

  // --- what came back ------------------------------------------------------------
  /** @param size of the instructions in tokens, where that is known */
  keep({ model, usage, tier, ttl, size = 0 }) {
    const { cached_tokens: read = 0, cache_write_tokens: wrote = 0 } = usage?.input_tokens_details || {};
    if (read + wrote < LEAST_CACHED) return;
    this.habits.used();
    const now = this.now(), core = (this.cores[model] = this.cores[model] || { until: 0, written: 0, ttl, size: LEAST_CACHED, speeds: new Set() });
    // Written afresh, or read, which is good for another half hour.
    if (read < LEAST_CACHED) {
      if (now >= core.until) core.speeds.clear();
      Object.assign(core, { written: now, ttl, until: now + KEPT[ttl] });
    }
    core.until = Math.max(core.until, now + KEPT['30m']);
    core.size = Math.max(core.size, size);
    core.speeds.add(tier);
  }

  /**
   * After each reply: did the cache hold, although the speed changed?
   * @param held what each speed has put in the cache of this conversation, in tokens. Only what
   *             the other speed alone has put there can tell whether they share one.
   */
  learn({ model, usage, tier, held = {}, ttl, size, by }) {
    const own = held[tier] || 0, others = Math.max(0, ...Object.values(held)) - own;
    if (others >= TELLING && !this.steady) {
      const hit = (usage?.input_tokens_details?.cached_tokens || 0) - own >= others / 2;
      this.misses = hit ? 0 : this.misses + 1;
      if (this.misses >= 2) this.steady = true; // each speed seems to have a cache of its own, so stay with the cheap one
    }
    this.idleWarmth = false;
    this.proven(by);
    this.keep({ model, usage, tier, ttl, size });
  }

  /**
   * The server turned something down that is only there to save money.
   * @param by who asks, 'job' or 'question': the two run side by side, and a guess is only proven by the request it was made for
   * @param guess false when only what the error names will do
   * @returns true when the request is worth another try without it
   */
  concede(error, body, by = 'job', { guess = true } = {}) {
    if (NOT_ITS_FAULT.has(error.code) || (error.status ? ![400, 403, 404, 422].includes(error.status) : !/invalid|unsupported|unknown|not_found|not found|not support/i.test(`${error.code} ${error.message}`))) return this.recant(by);
    const said = `${error.param || ''} ${error.message}`, sent = JSON.stringify(body.input) + JSON.stringify(body.prompt_cache_options || '');
    const could = [
      ['updates', /configuration_update/, sent.includes('"configuration_update"')],
      ['halfday', /ttl/i, sent.includes('"ttl":"12h"')],
      ['marks', /cache/i, sent.includes('prompt_cache_breakpoint') || !!body.prompt_cache_options],
      ['luna', /model/i, body.model === LUNA],
    ].filter(([name, , used]) => used && !this.refused.has(name));
    const named = could.find(([, words]) => words.test(said)), what = named || (guess && could[0]);
    if (!what) return this.recant(by);
    this.refused.add(what[0]);
    if (!named) this.guesses.push({ what: what[0], by });
    console.error(`OpenAI did not take "${what[0]}", going on without it:`, error.message);
    return true;
  }

  /** It was not those that the server minded, so they stay in use. */
  recant(by = 'job') {
    this.guesses.filter((g) => g.by === by).forEach((g) => this.refused.delete(g.what));
    this.proven(by);
    return false;
  }

  /** The request went through without them, so the guesses were right. */
  proven(by = 'job') {
    this.guesses = this.guesses.filter((g) => g.by !== by);
  }

  // --- the books -------------------------------------------------------------------
  /** A new request. What was spent getting ready for it counts as well. */
  begin() {
    this.ledger = { turns: 0, usd: this.early || 0, saved: { pictures: 0, parts: 0 } };
    this.early = 0;
    this.busy = true;
    return this.ledger;
  }

  end(asked) {
    this.busy = false;
    if (asked && this.ledger.turns && oneStep(asked)) this.goesOn[verb(asked)] = this.likely(asked) * 0.7 + (this.ledger.turns > 1 ? 0.3 : 0);
    this.habits.save();
    return this.ledger;
  }

  /** The reply says which speed it really got; now and then OpenAI charges less than was asked for. */
  cost(model, response, tier) {
    return responseCost(model, response.usage, response.service_tier || tier);
  }

  charge(model, response, tier) {
    const usd = this.cost(model, response, tier);
    if (this.busy) this.ledger.usd += usd;
    else this.early = (this.early || 0) + usd;
    this.onCost?.(usd);
    return usd;
  }
}

module.exports = { Thrift, TERRA, LUNA, ROTATE_AT, REFRESH_AT, oneStep, plain, leans };
