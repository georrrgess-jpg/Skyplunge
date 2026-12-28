'use strict';
// The video that is in front, for as long as its tab is open: which one it is, what was asked about it, the places that
// answered, and what he is to tell when it comes. Everything here lives in memory and goes with the tab.
const { timeOf, spokenTime } = require('./captions');
const { agrees, lookAsk, differs, BACK } = require('./answer');
const { estimate } = require('./listen');
const { problem } = require('./player');
const { Aborted } = require('../input');

const FRESH_MS = 12 * 60e3; // so long "other places?" and questions without the word "video" still mean this one
const POLL_MS = 30e3;       // how often he looks whether the tab is still there
const NEAR_S = 2.5;         // so many seconds before the place he says that it comes

const cents = (usd) => (usd < 0.01 ? 'less than a cent' : usd < 1 ? `about ${Math.max(1, Math.round(usd * 100))} cent${Math.round(usd * 100) === 1 ? '' : 's'}` : `about $${usd.toFixed(2)}`);
const both = (text, at) => ({ answer: text.replace('{t}', timeOf(at)), voice: text.replace('{t}', spokenTime(at)) });

class Session {
  /**
   * @param deps { front(signal) => the player of the video in front, or throws with words for the user, visit(url, signal) => one in Bob's own browser,
   *   ask(request, signal, paid) => object, read(still) => the words on it or null, listen(player, options) => rows, tell({ answer, voice }) for
   *   what comes unasked, changed() for the page, settings: () => { jump, stills }, now, later(fn, ms), poll }
   */
  constructor(deps) {
    Object.assign(this, { now: Date.now, later: (fn, ms) => { const t = setTimeout(fn, ms); t.unref?.(); return t; }, poll: POLL_MS, settings: () => ({ jump: true, stills: true }) }, deps);
    this.reset();
  }

  reset() {
    this.player = null;
    this.places = null; // { q, list: [seconds], i }
    this.last = null; // the last answer, for the page
    this.points = null;
    this.alert = null;
    this.offer = null; // what he has asked: { kind: 'listen' | 'goto', ... }
    this.talkedAt = 0;
    this.hearing = null; // { part } while he listens
    this.usd = 0;
  }

  get film() { return this.player?.film || null; }
  get fresh() { return !!this.film && this.now() - this.talkedAt < FRESH_MS; }
  /** How much of a sentence the video knows, 0 to 1. */
  words(text) { return this.film?.cues.length ? this.film.index.find(text, 1).known : 0; }

  /** The video in front, or the one behind a link, with its captions. */
  async load({ link, signal } = {}) {
    let next;
    if (link) next = this.player?.url === link ? this.player : await this.visit(link, signal);
    else if (this.player?.kind === 'own' && (await this.player.open())) next = this.player;
    else next = await this.front(signal, this.player);
    if (next !== this.player) {
      const { offer } = this;
      this.close();
      this.offer = offer;
      this.player = next;
    }
    const was = this.film, film = await this.player.load(signal);
    if (was !== film) { this.places = this.points = this.last = null; if (was) this.quiet(); }
    this.talkedAt = this.now();
    this.watch();
    this.changed?.();
    return film;
  }

  /** The captions go with their tab. */
  watch() {
    clearTimeout(this.watching);
    const { player } = this;
    if (!player) return;
    this.watching = this.later(async () => {
      if (this.player !== player) return;
      if (await player.open().catch(() => false)) this.watch();
      else if (this.player === player) this.close();
    }, this.poll);
  }

  close() {
    clearTimeout(this.watching);
    this.quiet();
    this.hearing?.stop?.();
    this.player?.close();
    this.reset();
    this.changed?.();
  }

  async model(request, signal) {
    return this.ask(request, signal, (usd) => (this.usd += usd));
  }

  // --- without captions ---------------------------------------------------------------------------------------------
  /** Says that there are none, and what listening would cost. The yes comes with `then`, which goes on from there. */
  offerListening(film, then) {
    if (film.locked) return { answer: `This video offers no captions, and it is copy-protected, so I can’t listen to it either.` };
    if (film.live || !film.length) return { answer: 'This is a live video without captions. I can’t answer questions about it.' };
    if (this.player.kind === 'link' && !film.link) return { answer: 'This video offers no captions, and I can’t open its page myself to listen.' };
    const { minutes, usd } = estimate(film.length);
    this.offer = { kind: 'listen', key: film.key, then, minutes, usd };
    this.changed?.();
    return { ask: true, answer: `This video offers no captions. I can listen to it once in the background: ${minutes} minute${minutes > 1 ? 's' : ''}, ${cents(usd)}. The sound goes to OpenAI and isn’t kept. Shall I?` };
  }

  async listenNow(signal, progress = () => {}) {
    const { player, offer } = this, film = this.film;
    this.offer = null;
    if (!film || !offer || film.key !== offer.key) throw problem('novideo', 'That video isn’t open any more.');
    let ear = player;
    const ctl = new AbortController(), stop = () => ctl.abort(new Aborted());
    signal?.addEventListener('abort', stop, { once: true });
    this.hearing = { part: 0, stop };
    this.changed?.();
    try {
      if (player.kind === 'link') { // their tab stays as it is: he opens the page once more for himself, unseen and without a sound
        ear = await this.visit(film.link, ctl.signal);
        const s = await ear.state(ctl.signal);
        if (Math.abs((s.length || 0) - film.length) > Math.max(4, film.length * 0.05)) throw problem('own', 'In my own browser this page shows another video, perhaps because you’re signed in and I’m not. So I can’t listen to it.');
      }
      const rows = await this.listen(ear, { length: film.length, signal: ctl.signal, spent: (usd) => (this.usd += usd), on: (part) => { if (!this.hearing) return; this.hearing.part = part; progress(part); this.changed?.(); } });
      if (this.player !== player) throw new Aborted();
      const cues = rows.map(([at, to, text]) => ({ at, to, text }));
      if (!cues.length) throw problem('nosound', 'I listened, but nobody speaks in this video.');
      player.heard(cues);
      this.talkedAt = this.now();
    } finally {
      signal?.removeEventListener('abort', stop);
      if (ear !== player) ear.close();
      this.hearing = null;
      this.changed?.();
    }
    return offer.then;
  }

  // --- a question ---------------------------------------------------------------------------------------------------
  /** Puts the video there and plays. @returns '' or what stood in the way */
  async show(at, back = BACK, signal) {
    if (!this.settings().jump) return '';
    try { await this.player.seek(Math.max(0, at - back), true, signal); return ''; } catch (e) { if (signal?.aborted) throw e; return ` ${e.video ? e.message : 'I couldn’t jump there, though.'}`; }
  }

  /** @param sure it is plainly about this video, so that "it doesn't say" is an answer  @returns { answer, voice } or null when it is not about it after all */
  async question(q, { link, signal, sure = true } = {}) {
    const film = await this.load({ link, signal });
    if (!film.cues.length) return sure ? this.offerListening(film, { act: 'ask', q }) : null;
    let r = null, first = film.question(q);
    for (let anew = false; ; anew = true) {
      const it = anew ? film.question(q, { anew }) : first;
      const data = await this.model(it.ask, signal);
      if (it.all) { film.kept = true; }
      film.asked++;
      r = film.checked(data, q);
      if (r?.found || anew || it.all && r) break;
      if (!sure && !r?.found && first.found.known < 0.75) break;
    }
    if (!r?.found) {
      if (!sure) return null;
      // An answer whose proof was not to be found counts for nothing, and so does the model's word that there is none, once.
      this.last = { q, found: false, text: r?.near ? `The video doesn’t answer that. The closest it comes: ${r.near.replace(/[.!]+$/, '')}.` : 'The video doesn’t answer that.' };
      this.places = null;
      this.changed?.();
      return { answer: this.last.text };
    }
    const check = await this.picture(r, signal), missed = await this.show(r.at, BACK, signal);
    const more = film.elsewhere(q, [r.at]), all = [r.at, ...[...r.others, ...more].filter((s, i, a) => Math.abs(s - r.at) > 25 && a.findIndex((x) => Math.abs(x - s) <= 25) === i)];
    this.places = { q, list: all.slice(0, 9), i: 0 };
    this.last = { q, found: true, text: r.text, at: r.at, said: r.said, check, places: this.places.list };
    this.talkedAt = this.now();
    this.changed?.();
    const out = both(`${r.text.replace(/([^.!?…])$/, '$1.')} That’s at {t}.`, r.at), extra = `${check.differs ? ` But the picture shows ${check.differs} there, not ${r.value}.` : ''}${film.listened || !film.auto || !r.value || check.same || check.differs ? '' : ' The captions were made by a machine, so check it by ear.'}${missed}`;
    return { answer: out.answer + extra, voice: out.voice + extra };
  }

  /** A number or a name is looked at in the picture of that second. @returns { same } | { differs } | {} when the picture says nothing about it */
  async picture(r, signal) {
    if (!r.value || !this.settings().stills || this.film.locked) return {};
    let shot;
    try { shot = await this.player.still(r.at + 1, 960, signal); } catch (e) { if (signal?.aborted) throw e; return {}; }
    if (!shot?.image) return {};
    if (agrees(r.value, r.kind, await this.read?.(shot).catch(() => null)) === 'same') return { same: true };
    const data = await this.model(lookAsk(r.value, r.said, shot.image), signal).catch((e) => { if (signal?.aborted) throw e; return null; });
    const other = differs(data, r.value, r.kind);
    return other ? { differs: other } : data?.shows === 'same' ? { same: true } : {};
  }

  async more(step = 1, signal) {
    const p = this.places;
    if (!p) return { answer: 'Ask me something about the video first.' };
    await this.load({ signal });
    if (this.places !== p) return { answer: 'Another video is in front now. Ask me about that one.' };
    const i = p.i + step;
    if (!p.list[i]) return { answer: step < 0 ? 'That was the first place.' : p.list.length > 1 ? 'That was the last place I found.' : 'That’s the only place I found.' };
    p.i = i;
    const missed = await this.show(p.list[i], BACK, signal), left = p.list.length - 1 - i;
    this.changed?.();
    const out = both(`It comes up at {t} too.${left > 0 && step > 0 ? ` ${left} more.` : ''}`, p.list[i]);
    return { answer: out.answer + missed, voice: out.voice + missed };
  }

  /** From the page: a time that was clicked. */
  async at(seconds, signal) {
    if (!this.player) throw problem('novideo', 'That video isn’t open any more.');
    await this.player.seek(Math.max(0, seconds), true, signal);
    this.talkedAt = this.now();
    return { answer: `At ${timeOf(seconds)}.` };
  }

  async main(n = 5, { link, signal } = {}) {
    const film = await this.load({ link, signal });
    if (!film.cues.length) return this.offerListening(film, { act: 'points', n });
    const data = await this.model(film.points(n), signal), got = film.checkedPoints(data, n);
    film.kept = true;
    film.asked++;
    if (!got.points.length) return { answer: 'I couldn’t pick out main points that really stand in the video. Ask me about something in it instead.' };
    this.points = { n, ...got };
    this.changed?.();
    const few = got.points.length < n ? `I found ${got.points.length}.` : '';
    return { list: true, answer: [got.about, few, got.points.map((p) => `${timeOf(p.at)} ${p.text}`).join('\n')].filter(Boolean).join('\n'), voice: [got.about, `The ${got.points.length} points are on the Videos page. Click a time to go there.`].filter(Boolean).join(' ') };
  }

  /** Where something is dealt with: by words when they are clear about it, and the model otherwise. */
  async find(what, { after = 0, signal } = {}) {
    const film = this.film, t = film.topic(what, after);
    if (t.sure || !film.cues.length) return t.at === null ? null : { at: t.at, chapter: t.chapter || '' };
    const hits = t.hits.length ? t.hits : film.index.find(what, 8).hits, data = await this.model(film.place(what, hits, after), signal);
    if (film.kept || !hits.length) film.kept = true;
    const place = film.second(Number(data?.at), data?.quote);
    return place && place.at >= after - 5 ? { at: place.at, chapter: '' } : null;
  }

  async goto(what, { link, signal, sure = true } = {}) {
    const film = await this.load({ link, signal });
    if (!film.cues.length && !film.chapters.length) return sure ? this.offerListening(film, { act: 'goto', what }) : null;
    const hit = await this.find(what, { signal });
    if (!hit) return sure ? { answer: `I don’t find “${what}” in this video.` } : null;
    await this.player.seek(hit.chapter ? hit.at : hit.at - BACK, true, signal);
    this.last = null;
    this.places = { q: what, list: [hit.at, ...film.elsewhere(what, [hit.at])].slice(0, 9), i: 0 };
    this.changed?.();
    return both(hit.chapter ? `Here’s the chapter “${hit.chapter}”, at {t}.` : 'That starts at {t}.', hit.at);
  }

  async intro({ link, signal } = {}) {
    const film = await this.load({ link, signal });
    let hit = film.intro();
    if (!hit && film.cues.length) {
      const early = await this.find('the end of the introduction, where the speaker begins with the actual content', { signal });
      if (early && early.at < Math.max(300, film.length * 0.35)) hit = { at: early.at, how: 'model' };
    }
    if (!hit) return film.cues.length ? { answer: 'I can’t tell where the introduction ends. The video seems to start right away.' } : this.offerListening(film, { act: 'intro' });
    if (hit.at <= film.at + 1) return { answer: 'You’re past the introduction already.' };
    await this.player.seek(hit.at, true, signal);
    return both('It starts at {t}.', hit.at);
  }

  async time(at, { link, signal } = {}) {
    const film = await this.load({ link, signal });
    if (film.length && at > film.length) return { answer: `The video is only ${timeOf(film.length)} long.` };
    await this.player.seek(at, true, signal);
    return both('At {t}.', at);
  }

  // --- tell me when -------------------------------------------------------------------------------------------------
  quiet() {
    clearTimeout(this.alert?.timer);
    const was = this.alert;
    this.alert = null;
    return was;
  }

  async tellWhen(what, { link, signal } = {}) {
    const film = await this.load({ link, signal });
    if (!film.cues.length && !film.chapters.length) return this.offerListening(film, { act: 'alert', what });
    const { at: now = 0, length } = film, ahead = await this.find(what, { after: now + 1, signal });
    if (!ahead) {
      const before = await this.find(what, { signal }).catch((e) => { if (signal?.aborted) throw e; return null; });
      if (!before || before.at > now) return { answer: `I don’t find “${what}” in this video, so I couldn’t tell you.` };
      this.offer = { kind: 'goto', at: before.at };
      return { ask: true, ...both('That was already at {t}. Shall I go back there?', before.at) };
    }
    this.quiet();
    this.alert = { what, at: ahead.at, key: film.key };
    this.changed?.();
    this.check();
    const wait = Math.max(0, ahead.at - now);
    return { answer: `Okay, I’ll tell you. It comes at ${timeOf(ahead.at)}, in ${wait < 90 ? 'about a minute' : `about ${Math.round(wait / 60)} minutes`}.`, voice: `Okay, I’ll tell you, in ${wait < 90 ? 'about a minute' : `about ${Math.round(wait / 60)} minutes`}.`, length };
  }

  /** Looks how far the video is, as seldom as it can: people jump about and pause. */
  check() {
    const { alert, player } = this;
    if (!alert) return;
    const again = (s) => { if (this.alert === alert) alert.timer = this.later(look, Math.min(this.poll, Math.max(400, s * 1000))); };
    const look = async () => {
      if (this.alert !== alert || this.player !== player) return;
      let s;
      try { s = await player.state(); } catch { return again(8); } // an ad, or a page that is being drawn anew
      if (this.alert !== alert) return;
      if (s.key !== alert.key) { this.quiet(); this.changed?.(); return; }
      const left = alert.at - s.at;
      if (left <= NEAR_S && left > -20) {
        this.quiet();
        this.talkedAt = this.now();
        this.changed?.();
        return this.tell({ answer: `Now it gets to “${alert.what}”.` });
      }
      if (left <= -20) {
        this.quiet();
        this.changed?.();
        return this.tell(both(`You’ve gone past “${alert.what}”. It was at {t}.`, alert.at));
      }
      again(s.paused ? 5 : Math.max(0.4, (left - NEAR_S) / (s.rate || 1) * 0.9));
    };
    look();
  }

  /** What was heard while he listened for an answer. */
  async yes(signal, progress) {
    const { offer } = this;
    if (!offer) return null;
    if (offer.kind === 'goto') { this.offer = null; await this.player.seek(offer.at, true, signal); return both('At {t}.', offer.at); }
    const then = await this.listenNow(signal, progress);
    return this.again(then, signal);
  }

  /** Goes on with what was asked for before he listened. */
  again(then, signal) {
    switch (then?.act) {
      case 'ask': return this.question(then.q, { signal });
      case 'points': return this.main(then.n, { signal });
      case 'goto': return this.goto(then.what, { signal });
      case 'intro': return this.intro({ signal });
      case 'alert': return this.tellWhen(then.what, { signal });
      default: return { heard: true, then };
    }
  }

  /** For the page. */
  view() {
    const { film, player, last, points, places, alert, offer, hearing } = this;
    return { film: film && { title: film.title, by: film.by, name: film.name, length: film.length, captions: film.cues.length > 0, listened: !!film.listened, auto: !!film.auto, locked: !!film.locked, live: !!film.live, chapters: film.chapters.slice(0, 80), kind: player.kind },
      last, points, place: places ? places.list[places.i] : null, alert: alert && { what: alert.what, at: alert.at }, offer: offer?.kind === 'listen' ? { minutes: offer.minutes, usd: offer.usd } : null, hearing: hearing ? { part: hearing.part } : null, usd: this.usd };
  }
}

module.exports = { Session, cents };
