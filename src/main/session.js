'use strict';
// One "press the button and talk" session: speech in, decisions about who
// handles it (this machine or the model), and state out to the interface.
const EventEmitter = require('events');
const { AsyncLocalStorage } = require('node:async_hooks');
const { plan, planEarly, rehearse, careFor, isStop, isUnfinished, waitsFor, clean } = require('./local');
const { hums } = require('./breath');
const path = require('path');
const shown = require('./pictured');
const { findWindow, isBrowser, pickTab, shortNames } = require('./apps');
const { classifyAnswer } = require('./risk');
const { inFront: beforeThem } = require('./in-front');
const calmYes = require('./calm-yes');
const { echoes, spared } = require('./agreed');
const { activeLauncher, launcherInFront, editorField } = require('./active-field');
const { clicksOf } = require('./pace');
const { menuRoute } = require('./menus/spoken');
const { open: openOffer, asQuestion } = require('./packs/offer');
const { answered: toOffer, which } = require('./crew/offers');
const { inFull, whenOver } = require('./crew/unfold');
const { Listener, LISTEN_PER_MINUTE, join, meant, GOES_ON } = require('./listen');
const { aloud } = require('./spoken');
const { judge, missing } = require('./over');
const { Stops } = require('./stops');
const { smallTalk, sums, weatherQuestion, isQuestion } = require('./quick');
const { facts } = require('./facts');
const { vocabulary, isPrivate, namesIn } = require('./hearing');
const { mend, heardDestination, plainly, madeUp, bare, script, alike } = require('./heard');
const { chatter } = require('./chatter');
const { labelOf, SITES } = require('./phrases');
const { VERBS } = require('./asked');
const { beside, asksAbout } = require('./talk/beside');
const { During } = require('./talk/during');
const { Answers } = require('./talk/answers');
const { begun: rightAtTheStart, noNoise } = require('./language');
const system = require('./system');
const { later } = require('./later');
const { clampSize } = require('./ink');
const { Jobs, sort, titleOf, unsuccessful } = require('./jobs');
const { placeOf, openings } = require('./routines');
const { Meant, doubtful } = require('./meant');
const { Ahead, rest } = require('./ahead');
const { SENTENCE } = require('./chat');
const { weighs } = require('./sense/advice');
const { told: isTold } = require('./sense/told');
const { serious } = require('./sense/care');
const { readings, pieces, onward, switched, refused, pardon } = require('./plainer');
const dialect = require('./dialect');
const { mended, takenBack, sameHalf } = require('./talk/changed');
const { unhurried } = require('./crew/whose');
const { mended: putRight } = require('./mended');
const { quieting } = require('./talk/quiet');
const { numbered } = require('./sense/items');
const { loses } = require('./sense/kept');
const { halves, alarms } = require('./talk/halves');
const { sameDay, howsTheDay, wishes, asking, some, skips, kindOf, theirWords, holds, inTurn, withRing } = require('./talk/wishes');
const { reasoned, reasonFirst } = require('./talk/reason'), { straight } = require('./language');
const { opening: openingIn, inFront } = require('./crew/opening'), { starts } = require('./crew/wishes');
const unpraised = (t) => require('./crew/made').unpraised(t); // it brings all the workshops along, which a start can do without
const { heard: heardAll, all: allOf, here: partsHere, does: hasDeeds } = require('./sense/covers');
const { spelled } = require('./sense/refs');
const { mendTerms } = require('./hearing-terms');
const { shared, inOrder } = require('./talk/shared');
const { pageTitle } = require('./guides');
const { aboutFront } = require('./talk/in-front');
const { Opener } = require('./talk/opener');
const { trouble } = require('./talk/troubles');
const { Wrong } = require('./talk/wrong');
const { Missing, waves } = require('./talk/missing');
const { HeadStart } = require('./talk/head-start');
const { Notes } = require('./talk/notes');
const { addressed } = require('./talk/addressed');
const { ForHim } = require('./talk/for-him');
const { directAfterName } = require('./wake-words');
const { keyed, zoneOf } = require('./meant-field');
const { typeInto } = require('./typing');
const aim = require('./aim');
const { tabStep, whichTab } = require('./desk/sure-tabs');
const { searching, siteOf, landing, onSite, stillThere } = require('./talk/search');

const SOFT_MS = 3 * 3600e3; // so long after "the baby is asleep" the end of a job is only shown
const HOLD_MS = 1500; // how long half a sentence waits for its other half, unless breath.js knows better
const THINK_MS = 4500; // and how long when they have said that they are thinking
const SEEMS_MS = 700; // until the words of what they said are usually there
const TRAILS_MS = 60; // and so much longer than they do it still hears them
const LET_GO_MS = 2500; // what a stopped job was at may take so long to let go
const LAG_MS = 96; // so much later than they do the microphone notices that they speak
const STIRS_MS = 130; // somebody may just be about to go on
const WENT_ON_MS = 2500; // what they add this soon after the last word belongs to it
const REST_MS = 25e3; // for this long "Anna" is the answer to "Send it to whom?"
const ORDER = new RegExp(`^(?:(?:hey|ok|okay|so|and then|then|now|please|bob|can you|could you)[,.!]?\\s+)*(?:${VERBS}|play|pause|remind|stop|draw|schedule)\\b`, 'i');
const CARES = ['now', 'soon', 'certain'];
const PATIENCE = { now: 35, soon: 90, certain: null }; // ms of no new words; null waits for the official transcript
const SIMPLE_MS = 20; // the transcriber's independent check for trailing words still applies
const THANKS = /^(?:(?:ok(?:ay)?|alright|all right|got it|thanks|thank you|bob)\b\W*)+$/i; // no yes, and nothing new either
const OFFHAND_MS = 10000; // this soon after Bob spoke up by himself, "okay" may be for that
const REMEMBER_MS = 120000; // for this long, "the same in Edge" is about what he did last
const ABOUT = 'A person giving short spoken commands to Bob, an assistant that controls their Windows computer.';
const GO_ON = /^(?:(?:yes|ok(?:ay)?|please|and)[, ]+)*(?:go on|continue|carry on|keep going)[ ,.!]*(?:please|reading)?[.! ]*$/i; // while there is something left to read
const ALOUD = 260, LITTLE = 90, ADVICE = 400; // letters of an answer that are read out, about 18 seconds, a rest too short to be left out, and what advice with its reason takes
const ALL_OF_IT = /\b(?:story|tale|poem|joke|song|sing|rhyme|prayer|recite|read|aloud|out loud|in detail|everything|full|whole)\b/i; // that is for listening to
const READ_ON_MS = 180000; // for this long he can go on with it
const INKED_MS = 90e3, UNDRAW = /^(?:(?:please|no|ok(?:ay)?|bob)[\s,]+)*(?:undo|erase|remove|delete|clear|take back|take away) (?:that|it|this|those|them)(?:[\s,]+(?:please|bob|again))*[.!]*$/i;
const ONWARD_MS = 90000; // for this long "and tomorrow?" goes on from the last answer
const UNHEARD_MS = 700; // a voice for that long, and no words: he says so
const AGAIN_MS = 60e3; // what is said twice within that was meant for him after all
const BESIDE_MS = 15e3; // so long after an answer beside a job the next line waits until it is spoken
const TALKING_MS = 45000; // for this long after a word with Bob, a bare "hello" is meant for him
const OTHER_MS = 4000; // "Hey Siri." A pause, then one request for Siri
// Titles of pages that stand between you and the page you asked for.
const IN_THE_WAY = /^(?:sign in|log ?in|choose an account|who[’']s using|before you continue|consent|verify)/i;
const WELCOME = /^(?:welcome to (?:google |microsoft )?(?:chrome|edge|brave|vivaldi|firefox)|make .{2,12} your own|set up|google chrome$|chrome$|microsoft edge$)/i;
const SUFFIX = / [-–—] (?:[^-–—]{1,30} [-–—] )?(?:google chrome|microsoft\W+edge|brave|vivaldi|(?:mozilla )?firefox)$/i;
const WAY_OUT = ['Stay signed out', 'Continue without an account', 'Use without an account', 'Continue without signing in', "Don't sign in", 'Reject all', 'Not now', 'No thanks', 'Maybe later', 'Skip', 'Start browsing']; // the last one ends Chrome's welcome
const BRANDS = { youtube: 'YouTube', github: 'GitHub', gitlab: 'GitLab', linkedin: 'LinkedIn', ebay: 'eBay', chatgpt: 'ChatGPT', tiktok: 'TikTok', whatsapp: 'WhatsApp', imdb: 'IMDb', bbc: 'BBC', 'bbc news': 'BBC News', cnn: 'CNN', espn: 'ESPN', npm: 'npm', onedrive: 'OneDrive', soundcloud: 'SoundCloud', duckduckgo: 'DuckDuckGo', tripadvisor: 'TripAdvisor' };
const SITE_NAMES = Object.keys(SITES).map((n) => BRANDS[n] || n.replace(/(?:^| )\w/g, (c) => c.toUpperCase()));
const languages = later(() => new Intl.DisplayNames(['en'], { type: 'language' }));
const labelsOf = (steps) => steps.map((s) => [s.kind, s.app?.name || s.target || s.window || s.combo || s.name || ''].join(' ')).join();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const interrupted = (reason = 'This request was interrupted. Check what changed before asking again.') => ({ ok: false, reason, retryBlocked: true });

/** "This list", "these words" are in front of them, and nothing that Bob has made. */
const LEANS = /\b(?:again|same|another|continue|carry on|go on|keep going|resume)\b/i; // what he makes of these depends on what was before
const THIS_ONE = /\b(?:this|these) (?:list|text|paragraph|sentence|e-?mail|letter|message|note|document|page|table|word|line|title|heading|article)s?\b/i;
const MURMUR = /^\W*(?:m+-?h+m+|mm+|uh-?huh|hm+|huh)\W*$/i;

const STAYS = new Set(['read', 'known', 'known in brief']); // what was read in the words stays the same until he acts, unlike what is to be done about them
const SURELY = new Set(['whole', 'writes', 'costly', 'asks', 'known']), MAYBE_MS = 1000; // when it is likely enough that nothing follows, see over.js
const PASSED = Symbol('passed'); // a part that took a sentence at once saw that it is for somebody else after all
/** "Actually forget it, my neighbour got it", right after a reminder: that one is meant, whatever else is being made. */
const TAKES_BACK = /\b(?:cancel|forget|scratch|never ?mind)(?: (?:it|that))?$/i;

class Session extends EventEmitter {
  constructor({ agent, socket, screen, input, apps, uia, settings, saveScreenshot, voice, chat, weather }) {
    super();
    this.setMaxListeners(80); // each part of him listens to it
    Object.assign(this, { agent, socket, screen, input, apps, uia, settings, saveScreenshot, voice, chat, weather });
    if (chat) chat.front ||= () => beforeThem(this); // a question may be about what they are looking at
    this.skills = [];
    this.combining = new AsyncLocalStorage();
    this.requests = new AsyncLocalStorage();
    this.account = 0;
    this.system = system;
    this.names = []; // what was opened or gone to in this session, newest first
    this.tongues = new Set(); // alphabets that they have been heard to speak in, see madeUp()
    this.active = false;
    this.quiet = false;
    this.cost = 0;
    this.epoch = 0; // bumped by every stop, so queued shortcuts give up
    this.stopped = new AbortController(); // the same for what is waiting right now; a new one after every stop
    this.chain = Promise.resolve();
    this.forHim = new Meant();
    this.stops = new Stops(); // how this person talks; parts/speech.js has it kept
    this.micGeneration = 0; // capture echoes this on each start, before the pre-roll
    this.resetSpeech();
    this.stt = new Listener(() => settings.key());
    this.stt.thrifty = () => settings.sessionSaver || settings.sparing || settings.get('listening') === 'thrifty';
    this.stt.lively = () => this.lively();
    this.stt.on('partial', (t, all) => this.onPartial(t, all));
    this.stt.on('caught', (t) => this.onCaught(t));
    this.stt.on('final', async (t, turn) => {
      await this.onFinal(t, turn);
      if (this.signed) this.setState('ready'); // nothing came of it
    });
    this.stt.on('revised', (t, turn) => this.onRevised(t, turn));
    this.stt.on('lost', () => {
      // Losing the queue also loses the label that made its words private.
      // Retire that capture before any late transcript can become a command.
      if (this.compose?.on || this.spoken.some((u) => u.compose || u.assistRoute)) return this.discardTurn();
      if (this.signed) this.setState('ready');
      this.resetSpeech();
      this.emit('transcript', { text: '', final: true });
    });
    this.stt.on('error', (e) => this.fail(e, null, null, 'listening'));
    this.stt.on('back', () => {
      if (!this.active || this.state !== 'error' || this.agent.running) return;
      this.emit('caption', { kind: 'clear' }); // it is no longer true
      this.setState('ready');
    });
    this.stt.on('seconds', (s, perMinute = LISTEN_PER_MINUTE) => this.addCost((s / 60) * perMinute, true, null, 'listen'));

    this.ahead = new Ahead(this);
    this.stt.patience = (t) => {
      if (this.compose?.on || this.agent.approval || this.protectedSpeech()) return null; // a yes must be the whole answer
      if (this.gate) t = directAfterName(t) || t;
      if (!this.scribe?.on && (this.otherVoice(t) || this.personal(t))) return null;
      if (this.held) return this.patienceFor(t);
      return this.weigh(() => {
        const read = this.reading(this.heardAs(t).text);
        if (!read.parts) return this.patienceFor(read.text);
        const waits = read.parts.map((part) => this.patienceFor(part));
        return waits.includes(null) ? null : Math.max(110, ...waits);
      });
    };

    // Whatever is said gets the name of the task it is for. And what is said during a job by anybody but the job
    // itself, such as the answer to a question in between, might be what the next "okay" is for. So might anything
    // at all that comes while a question is open: whoever asks says nothing more until it is answered.
    this.on('caption', (c) => {
      this.answers.mouth.passes(c);
      if (!('by' in c)) c.by = (c.spent ? c.spent.by : this.relays ? agent.by : this.by) || null;
      // An answer beside the job and what the job itself says do not cut each other off.
      if (c.text && (c.aside || Date.now() < this.besideTill) && this.voice?.talking?.()) c.more = true;
      if (c.aside) this.besideTill = Date.now() + BESIDE_MS;
      if (c.text && /^(?:done|say|ask)$/.test(c.kind)) [this.lastLine, this.lastVoice] = [c.text, c.voice || undefined];
      if (c.text && c.kind !== 'ask' && (agent.approval || (agent.running && !this.relays))) this.cameUp();
    });
    agent.whose = () => this.by || null;
    agent.on('cost', (usd, kind) => this.addCost(usd, false, agent.by, kind));
    agent.on('late-paid', (receipt) => this.emit('late-paid', receipt));
    agent.on('state', (state, detail) => this.setState(state, detail));
    agent.on('caption', (c) => {
      this.asked = c.kind === 'ask';
      this.relays = true;
      this.emit('caption', c);
      this.relays = false;
    });
    agent.on('ignored', () => this.emit('overheard'));
    agent.on('plan', (p) => this.emit('plan', p));
    agent.on('jobs', (j) => this.emit('jobs', j));
    agent.on('style', (s) => this.emit('style', s));
    agent.on('approval', (a) => this.emit('approval', a));
    agent.on('approval-end', () => this.emit('approval', null));
    agent.on('draw', (d) => {
      this.inked = Date.now(); // since when something of his is on the screen
      this.emit('draw', d);
    });
    agent.on('clear', () => this.wipe());
    agent.on('error', (e) => this.fail(e, agent.by));
    agent.on('finished', () => this.active && this.setState('ready'));
    this.jobs = new Jobs(this);
    this.wrong = new Wrong(this);
    this.missing = new Missing(this);
    this.during = new During(this);
    this.answers = new Answers(this);
    this.threads = this.answers.threads; // all that he has going, for those who show it
    this.ears = new ForHim(this); // was that said to him?
    this.notes = new Notes(() => this.footing()); // what the skills have said no to, for one sentence
    this.head = new HeadStart(this); // what can begin while he waits to be sure that they are done
    this.phrase = phrase;
    this.opener = new Opener();
    input.on('panic', () => this.stopEverything());

    this.env = {
      findApp: (n) => this.apps.find(n, 80),
      findWindow: (n, exact) => findWindow(this.windows(), n, exact),
      browsing: () => this.windows().some(isBrowser),
      hasBrowser: (key) => !!(key && this.agent.browsers?.find?.(key)),
      inked: () => this.inked,
      apps: () => this.apps.list,
      windows: () => this.windows(),
      front: () => this.windows().find((w) => w.front),
      tabs: () => this.agent.strip?.names || [],
      last: () => (this.last && Date.now() - this.last.at < REMEMBER_MS ? this.last : null),
    };
  }

  /** Whether the microphone is off. Main sets this. */
  get muted() {
    return this.quiet;
  }

  set muted(on) {
    if (this.quiet === on) return;
    this.quiet = on;
    if (on) {
      // Drop the unfinished request before the last capture callback arrives.
      // A reconnect while muted must not even send the previous window names.
      this.stt.keywords = [];
      this.listeningFor = null;
      this.discardTurn();
      this.live?.cancel?.();
    }
  }

  discardTurn({ notifyMic = true } = {}) {
    this.head.drop();
    if (this.compose?.on) {
      const before = this.micGeneration;
      this.compose.cancel();
      // Restoring a temporary microphone can synchronously mute it again.
      if (this.micGeneration !== before) return;
    }
    const hearing = this.speaking || this.listening || this.spoken.length || this.held;
    // The recognizer may have already posted a result. Clearing spoken
    // must not make that result look like a new, unrelated request.
    this.waitForSpeech = true;
    this.speaking = false;
    this.heard = null;
    this.hearsVoice = undefined;
    this.micGeneration++;
    if (notifyMic) this.emit('discard-mic');
    this.ahead.over();
    this.resetSpeech();
    this.listeningFor = null;
    this.hint = undefined;
    this.stt.cancel?.({ muted: this.muted });
    this.listens(false);
    if (hearing) this.emit('transcript', { text: '', final: true });
    if (this.signed && !this.agent.running && !this.agent.approval && !this.busy && this.active) this.setState('ready');
    this.signed = false;
  }

  /**
   * To make out what a sentence is, the same words are looked at from a dozen sides, by every part. Nothing changes
   * meanwhile, so what they were found to be is kept until his mind is made up, and no longer.
   */
  weigh(decide) {
    if (this.weighed) return decide();
    this.weighed = this.thought(); // from a moment ago, about the same sentence
    try {
      return decide();
    } finally {
      this.weighed = null;
    }
  }

  /**
   * He makes up his mind about one sentence in several steps: what was really said, whether it is over, whether it was for
   * him. As long as he has done nothing about it, all of them may use what the first has found.
   */
  onOne(sentence) {
    const outer = this.mulls;
    this.mulls = { map: new Map(), as: this.stands() };
    try {
      return sentence();
    } finally {
      this.mulls = outer;
    }
  }

  /** What an answer of the parts may depend on, and what can change while one sentence is dealt with. */
  stands() {
    const { agent } = this;
    return [agent.running, agent.approval, agent.offered, agent.goal, this.asked, this.held, this.scribe?.on, this.request, this.epoch, this.passing, this.lastLine, this.busy];
  }

  /** The same for what a skill has said no to. That is kept longer, until he acts, so it also counts what is on the screen. */
  footing() {
    const { agent } = this, front = agent.front?.(), windows = this.windows();
    return [agent.running, agent.approval, agent.offered, agent.goal, this.asked, this.scribe?.on, this.epoch, this.passing, this.lastLine, this.busy, this.last, this.jobs?.current, front?.id, front?.title, windows.length];
  }

  thought() {
    const { mulls } = this;
    if (!mulls) return new Map();
    const now = this.stands();
    if (now.some((x, i) => x !== mulls.as[i])) Object.assign(mulls, { map: new Map(), as: now });
    return mulls.map;
  }

  /** @param what kind of question it is  @param text the words  @param find the answer, when it is not known yet */
  ponder(what, text, find) {
    const id = `${what}:${text}`, get = STAYS.has(what) ? () => this.notes.fact(id, find) : find;
    if (!this.weighed) return get();
    if (!this.weighed.has(id)) this.weighed.set(id, get());
    return this.weighed.get(id);
  }

  /** The open windows. One sentence asks for them many times over, so they are looked up once for each. */
  windows() {
    if (!this.seen || Date.now() - this.seen.at > 60) this.seen = { list: this.input.listWindows(), at: Date.now() }; // the time after looking, which can take a while
    return this.seen.list;
  }

  /**
   * Adds something that understands requests of its own, before anything else looks at them.
   * @param skill { match(text, { running, wasAsked, spoken, direct }) } gives null, or { run, care }:
   *   run() does it and resolves to { answer, voice, card } to show and say, { given } to have the quick lane
   *   answer from these passages, or null to pass it on after all;
   *   care is 'now', 'soon' or 'certain', as for instant commands.
   *   skill.order says who is asked first when several might understand it; the lowest number is.
   */
  use(skill) {
    this.skills.push(skill);
    this.skills.sort((a, b) => (a.order ?? 50) - (b.order ?? 50));
  }

  /**
   * Does this as soon as the running job and those before it are over, or now if there is none.
   * @returns an id for dropJob
   */
  enqueue(text, options) {
    return this.jobs.enqueue(text, options);
  }

  /** Takes one job out, waiting, running or alongside; the others go on. */
  dropJob(id) {
    this.jobs.drop(id);
  }

  /** Those that understand it, one after the other: the next is only asked when the one before passes it on. `own`: it is about his own things on the screen, and nothing to a job in hand. */
  *skillsFor(text, about = {}) {
    const { notes } = this;
    notes.settle();
    for (const s of this.skills) {
      if (this.passing && s.yields && (s.yields !== 'it' || !THIS_ONE.test(text))) continue;
      const now = { running: this.agent.running, wasAsked: this.asked, beside: () => this.answers.elsewhere(text), ...about }, found = (!about.brief || s.brief || s.briefly) && notes.ask(s, text, now);
      if (!found || (about.brief && !s.brief && !found.brief) || !(now.running || now.wasAsked || heardAll(notes.double(s), text, now, found))) continue;
      yield s.own || s.spot || s.heeds === 'all' ? { ...found, own: !!s.own, spot: !!s.spot, sees: s.heeds === 'all', makes: !!(s.yields || found.makes) } : found; // sees: it takes several things and gives each its place; makes: something new comes of it
      notes.close(); // it was tried, and passed on: whatever it has done, the others look anew
    }
  }

  skillFor(text, about) {
    const find = () => this.skillsFor(text, about).next().value || null, how = Object.keys(about || {}).join();
    return how && (how !== 'brief' || !about.brief) ? find() : this.ponder(how || 'skill', text, find);
  }

  /** What of it can be done here. "Keep going" with a repetition paused may be about that, whatever has happened since. */
  understand(text) {
    return this.ponder('plan', text, () => (this.jobs.carriesOn(text) || this.corrected?.(text) || this.notInFront?.(text) ? { steps: [], complete: false } : plan(text, this.env)));
  }

  /** What exists by name here: programs, sites, open windows and tabs, and what the parts add. Kept until one of them changes. */
  namesHere() {
    const { strip } = this.agent, tabs = (!isPrivate(strip?.title) && strip?.names) || [], windows = this.windows().map((w) => w.title).filter((w) => !isPrivate(w)), { list } = this.apps;
    const id = [list.length, ...windows, ...tabs].join('\n');
    if (this.around?.id !== id || this.around.list !== list) {
      const programs = list.map((a) => {
        const short = shortNames(a.name).at(-1), at = a.name.toLowerCase().indexOf(short);
        return at < 0 ? a.name : a.name.slice(at, at + short.length);
      });
      const all = [...programs, ...(programs.some((n) => /^visual studio code$/i.test(n)) ? ['VS Code'] : []), ...SITE_NAMES, ...[...windows, ...tabs].flatMap(namesIn)];
      this.around = { id, list, names: [...new Map(all.filter((n) => n.length > 2 && n.length < 28).map((n) => [n.toLowerCase(), { name: n, proper: true }])).values()] };
    }
    return this.around.names;
  }

  /** Does it make sense here? @param all or without what is wrapped around it, or as several requests */
  sense(t, all = true) {
    if (isStop(t) || this.understand(t).complete || this.knows(t)) return true;
    if (!all) return false;
    const read = this.reading(t);
    return read.text !== t || !!read.parts;
  }

  /**
   * The sentence that was said, where the transcriber wrote what only sounds like it. See heard.js.
   * @returns { text, from, to }: the same text when there is nothing to put right
   */
  heardAs(text) {
    return this.weigh(() => this.hearAs(text));
  }

  hearAs(text) {
    if (this.heardLast?.was === text && this.heardLast.request === this.request) return this.heardLast.is;
    const { agent } = this, was = text, as = { text: (text = this.scribe?.on ? text : plainly(text)) };
    let is = as;
    if (text && !agent.running && !agent.approval && !this.asked && !this.held && !this.scribe?.on && !this.corrected?.(text)) {
      if (!this.sense(text)) {
        const does = (t) => labelsOf(this.understand(t).steps), some = this.understand(text).steps.length;
        // Several wishes in one are taken by the crew in nearly any words, so that proves no mishearing: "make a note of the address" is not "off".
        const takes = (t) => this.sense(t, false) && (this.understand(t).complete || !this.skillFor(t)?.hands);
        is = mend(text, { names: this.namesHere(), pairs: this.misheard?.(), knows: (t) => takes(t) || (!some && this.understand(t).steps.length > 0 && 'partly'), risky: (t) => this.understand(t).steps.some((s) => s.closes || s.kind === 'close' || /^(?:shutdown|restart|sleep|lock|signout)$/.test(s.kind)), same: (a, b) => !!does(a) && does(a) === does(b) }) || as;
      }
      if (!is.ask) is = heardDestination(is.text, t => this.understand(t), t => this.skillFor(t)) || is;
    }
    // "Exclude the top face", with Blender in front: extrude. Only what nobody here understands as it stands.
    if (is === as && text && !this.scribe?.on && !this.corrected?.(text)) {
      const said = mendTerms(text, { front: this.windows().find((w) => w.front)?.title, known: (t) => this.sense(t, false) });
      if (said.from) is = said;
    }
    this.heardLast = { was, request: this.request, is };
    return is;
  }

  patienceFor(t) {
    return this.weigh(() => this.waitAfter(t));
  }

  waitAfter(t) {
    const skill = this.skillFor(t);
    if (skill) return PATIENCE[skill.care || 'soon'];
    if (this.agent.running || this.held) return 110;
    if (smallTalk(t)) return PATIENCE.now;
    const p = this.understand(t);
    const wait = PATIENCE[careFor(p)];
    if (p.complete && p.steps.length === 1 && wait === PATIENCE.now && !this.asked && !this.scribe?.on) {
      const [s] = p.steps;
      if (s.kind === 'scroll' || (s.kind === 'open' && !s.query && (s.app || siteOf(s))) ||
          (s.kind === 'key' && /^(?:ctrl\+(?:shift\+)?tab|volumeup|volumedown|nexttrack|prevtrack)$/.test(s.combo))) return SIMPLE_MS;
    }
    return p.complete || wait === null ? wait : 110;
  }

  /**
   * Whether all of it is understood on this PC, without the model.
   * @param brief and is over at once: a job of theirs, a letter or a search is not, and what follows it may be about it
   */
  knows(text, brief = false) {
    return this.weigh(() => this.ponder(brief ? 'known in brief' : 'known', text, () => this.isKnown(text, brief)));
  }

  isKnown(text, brief) {
    // A complete local plan is known even when a skill will take priority.
    // The actual handoff below still asks those skills first.
    if (!brief && !this.agent.running && this.understand(text).complete) return true;
    let skill = this.skillFor(text, brief ? { brief } : {});
    // One that only has a word for the model ("list", with a widget on the screen) does not stand in the way of who does it, as in submit().
    if (skill?.weak) for (const s of this.skillsFor(text, brief ? { brief } : {})) if (!s.weak) { skill = s; break; }
    if (brief && !skill && this.skillFor(text)) return false;
    return !!((skill && !skill.weak) || smallTalk(text) || sums(text) || facts(text) || (this.weather && weatherQuestion(text)) || (!this.agent.running && this.understand(text).complete));
  }

  /**
   * Whether anybody but the makers (`yields`, or 'it' for those who only have what is plainly in front) does this as it stands. “Turn off the music” a minute after a beat was made is no wish for
   * another beat, and with a film in the works “make this a heading” is still about the page in front.
   * @param about what was made: a word of it means it, as “the timer” does in an app that is one
   */
  others(text, about = '') {
    const word = (t) => (String(t).toLowerCase().match(/[a-z]{4,}/g) || []).filter((w) => !/^(?:make|made|with|this|that|from|into|some|game|music|songs?|video|film|movie|picture|photo|document|page|file|slides?|screen|window)$/.test(w));
    if (this.passing || (!/^(?:please )?turn .*\b(?:on|off|up|down)\b/i.test(text) && word(text).some((w) => word(about).includes(w)))) return false;
    const { weighed } = this;
    Object.assign(this, { passing: true, weighed: new Map() }); // what is found without the makers is only true in here
    try {
      return this.sense(text);
    } finally {
      Object.assign(this, { passing: false, weighed });
    }
  }

  /**
   * The sentence as somebody here understands it: as it is, without what is wrapped around it, as what
   * goes on from the last answer, or cut into requests that each are understood. See plainer.js.
   * @returns { text, parts }: the sentence itself when nobody does, so that the model hears every word
   */
  reading(text) {
    return this.weigh(() => this.ponder('read', text, () => {
      const read = this.readAs(text);
      // A launcher can still contain an earlier command. Splitting off a
      // later "paste" or "press Enter" would discard that context.
      if (read.parts?.some((p) => this.understand(p).steps.some((s) => s.launcher || s.editorId))) return { text, deep: true };
      if (read.parts && !read.parts.some(withRing) && whenOver(text)) return { text, deep: true }; // "when it's done, turn off the music": none of them waits
      const parts = read.parts && sameDay(text, read.parts, (p) => this.knows(p));
      if (read.parts && !parts) return { text, deep: true };
      return parts ? { ...read, parts } : read;
    }));
  }

  readAs(text) {
    const as = { text };
    if (this.agent.approval || this.asked || isStop(text) || this.corrected?.(text) || this.jobs.carriesOn(text)) return as;
    // He has just drawn on the screen: that is meant, and not the last letters in the program behind it.
    if (this.inked > (this.agent.actedAt || 0) && Date.now() - this.inked < INKED_MS && !this.agent.running && UNDRAW.test(text.trim())) return { text: 'clear the drawings' };
    // "At 7, wait, no, 7:30": what they ended up with comes first, or somebody takes "wait, no" for a part of it.
    // "Draw a dog. No saving." describes a constraint on the drawing.
    if (this.agent.studio?.paintAsSaid?.(text) || this.scribe?.begins?.(text)) return as; // a letter, which is written down as it is said
    const counted = !this.agent.running && this.counted(text);
    if (counted) return { text, parts: counted };
    // A day for a day and a thing for a thing before anything wilder, and with what they want besides: "… at nine, sorry, ten, and mute the sound".
    const right = putRight(text);
    for (const t of new Set([...(right === text ? [] : [right]), ...mended(text)])) {
      const two = !this.agent.running && t === right && this.halves(t);
      if (two?.parts) return { ...two, text };
      if (this.knows(t) && !loses(text, t)) return { text: sameHalf(text, t) };
    }
    // "A timer for twelve minutes for the eggs and another one for forty for the bread", "…, oh and how long is it until Easter?"
    const full = !this.agent.running && inFull(text), two = full && full !== text && this.readAs(full);
    if (two) return two.parts ? { text, parts: two.parts } : two;
    // "Add butter, no wait, not butter, add cheese to my shopping list": taken apart, its first half would be a wish for somebody else.
    if (/^(?:(?:and|also|please) )*(?:add|put|and|also) .*\b(?:no|not|wait|forget|scrap|scratch|actually|sorry)\b.* (?:to|on) (?:my|the|our) (?:[\w'-]+ ){0,4}list\W*$/i.test(text) && this.knows(text)) return as;
    if (/^(?:add|put|write) .* (?:to|on|onto|in) (?:my|the|our) (?:[\w'-]+ ){0,4}list[,;. ]+(?:(?:oh|and|but),? )?(?:no|wait|actually|sorry|scratch|scrap|forget|not|hang on|hold on|never ?mind|leave out|skip|drop)\b/i.test(text) && require('./widgets/phrases').takenBack(text)) return as;
    const order = this.jobOrder?.(text); // "drop the logo, I don't need it any more", see crew/order.js
    if (order) return Array.isArray(order) ? { text, parts: order } : { text: order };
    // "With eggs and, uh, bread", "can you like merge these". What is to be written down as it stands is known already.
    const quiet = noNoise(text).replace(/\b((?:can|could|would) you|and|to) like,? (?=\w)/gi, '$1 ');
    if (quiet !== text && !this.knows(text) && this.knows(quiet) && !loses(text, quiet)) return { text: quiet };
    // "That invitation ... it should say ... oh what's it called ... the Swan": whoever looks for a word asks nobody for it.
    const sure = unhurried(text);
    if (sure !== text && !this.knows(text) && this.knows(sure)) return { text: sure };
    // "Unmute it", right after the microphone was muted, is not about the sound.
    const it = this.said && Date.now() - this.said.at < ONWARD_MS && switched(text, this.said.text);
    if (it && this.knows(it)) return { text: it };
    if (!this.agent.running) {
      const day = howsTheDay(text, (p) => this.knows(p)); // "what's Thursday like, am I free?"
      if (day) return { text: day };
      const two = this.halves(text), known = (p) => this.besides(p);
      // One of the halves is for the model: what else can be done here at once is taken out of it first.
      const more = two?.parts?.some((p) => !known(p)) && some(text, { known });
      if (two) return more && more.length > two.parts.length ? { text, parts: more } : two;
    }
    // "Put off the bluetooth" is no line for a list, see dialect/.
    const about = { terms: this.terms?.() || [] }, meantBy = dialect.sure(text, about).find((t) => this.knows(t));
    if (meantBy) return { text: meantBy };
    const half = this.onHand?.(text).find((t) => this.knows(t)); // "and hotels there", see hand/again.js
    if (half) return { text: half };
    if (this.knows(text)) {
      // The crew takes any sentence with work in it, and would hand out the alarm at its end as well.
      // And a reminder or a note would have all that follows as its words, work and all.
      const taker = this.agent.running ? null : this.skillFor(text), out = taker && (taker.hands || (!taker.makes && ['reminder', 'note'].includes(kindOf(text)))) && some(text, { known: (p) => this.besides(p) });
      return out ? { text, parts: out } : as;
    }
    const last = this.answered && Date.now() - this.answered.at < ONWARD_MS && this.answered.request === this.request ? this.answered : null;
    const front = this.windows().find((w) => w.front);
    // "And then zip the folder": work on files waits for the job, which may still be at them.
    const later = this.agent.running && sort(text)?.kind === 'later';
    const other = [...onward(text, last), ...readings(text, { browser: !!front && isBrowser(front), named: (n) => this.named(n), title: front && !isPrivate(front.title) ? pageTitle(front.title).split(/\s[-–—|]\s/)[0].slice(0, 60).trim() : '', amid: this.agent.running || this.chatted }), ...dialect.readings(text, about)].find((t) => isStop(t) || (this.knows(t) && !this.skips(text, t) && !(later && this.skillFor(t)?.files)));
    if (other) return { text: other };
    // "Close the other one", with two windows of that program: it has a name. Only for what is done to a window.
    const byName = !this.agent.running && /\bother\b/i.test(text) && spelled(partsHere(text, (t) => t)?.[0] || text, this.windows()), step = byName && this.understand(byName);
    if (step?.complete && step.steps.length === 1 && /^(?:close|focus|open|window)$/.test(step.steps[0].kind)) return { text: byName };
    const inBrief = (p) => this.inBrief(p), each = !this.agent.running && partsHere(text, inBrief);
    if (each && (each.length < 2 || holds(text, each))) return each.length > 1 ? { text, parts: inOrder(each, text) } : { text: each[0] };
    // While a job runs, a second half may be meant for that.
    if (!this.agent.running) for (const way of [shared(text, (n) => this.named(n)), ...pieces(text)].filter((w) => w && holds(text, w))) {
      const parts = way.map(inBrief);
      if (parts.every(Boolean)) return { text, parts: inOrder(parts, text) };
    }
    const few = !this.agent.running && some(text, { known: (p) => this.besides(p) });
    return few ? { text, parts: few } : as;
  }

  /** The same for what stands beside something that the model does: a question is answered here whoever else has one. */
  besides(p) {
    return this.inBrief(p) || (asking(p) && this.knows(p) && !this.skillFor(p)?.hands ? p : '');
  }

  /** A reading that has left out something which he can do as well. */
  skips(text, reading) {
    // "A handout for my scouts, they're ten or eleven": for whoever makes it, the reason says for whom and with what.
    const front = openingIn(text, starts), why = (reasoned(text) || reasonFirst(text))?.why || (front.tells && front.said) || inFront(unpraised(text), reading); // what they like about the last thing is no part of the next
    if (why && !reading.toLowerCase().includes(straight(why).toLowerCase()) && this.skillFor(reading)?.makes) return true;
    return skips(text, reading, (p) => this.knows(p, true) && !smallTalk(p) && unpraised(`${p}. so be it`) !== 'so be it'); // "I like the jingle. Now make …": praise is no order
  }

  /** The words in which a piece that stands beside others is understood here and over at once, or nothing. */
  inBrief(p) {
    return this.ponder('in brief', p, () => (this.knows(p, true) ? p : [...readings(p, { named: (n) => this.named(n) }), ...dialect.readings(p, { terms: this.terms?.() || [] })].find((t) => this.knows(t, true) && !this.skips(p, t)) || (/^(?:open|show(?: me)?|pull up|bring up) \S/i.test(p) && this.desktopCommand?.(p, null) ? p : ''))); // a page of his own is no skill; "go to" may mean a tab
  }

  /** "One, … Two, …": they have said themselves where each wish ends. What the model does need not keep the others waiting. @returns the parts, or null */
  counted(text) {
    const all = numbered(text), here = all?.map((p) => [this.inBrief(p), p].find((t) => t && this.knows(t) && !loses(p, t)) || '');
    if (!here?.some(Boolean) || (inTurn(all.join('. ')) && !here.every(Boolean))) return null;
    return here.every(Boolean) ? here : [...here.filter(Boolean), all.filter((_, i) => !here[i]).join('. ')];
  }

  /**
   * "Open Word and set a timer for 20 minutes": whoever knows about timers would set one, and Word would stay shut.
   * See talk/halves.js. @returns { text, parts }, { text, deep: true } when it takes the model as a whole, or null
   */
  halves(text) {
    const two = alarms(text);
    if (two?.every((p) => this.knows(p))) return { text, parts: two };
    const asks = (p) => (asking(p) && this.knows(p) ? p : '');
    // What takes words of theirs along would swallow the next wish, see talk/wishes.js.
    const both = (p) => { const at = alarms(p); return at?.every((x) => this.knows(x)) ? at : null; }; // "set an alarm for 6:45 and one for 7"
    const own = wishes(text, { known: (p) => this.inBrief(p) || (both(p) ? p : asks(p)) }), takes = own?.parts?.slice(0, -1).some((p) => kindOf(p));
    if (own?.deep) return { text, deep: true };
    if (own?.ask && !own.parts) return { text: own.whole, ask: own.ask };
    if (own && (takes || (!this.understand(text).complete && !['all', 'sees'].some((k) => this.skillFor(text)?.[k] && !this.skillFor(text).weak)))) return { text, parts: own.parts.flatMap((p) => both(p) || [p]), ...(own.ask && { ask: own.ask }) };
    const ways = pieces(text).filter((w) => holds(text, w));
    if (ways.length && this.skillFor(text)?.all) return null; // "move it to the left and make it bigger" is one wish, and is taken back as one
    if (!ways.length || this.understand(text).complete) return null;
    // `spot`: such a skill does it at once and takes no words of theirs along, as a switch of Windows.
    const known = (p) => this.knows(p, true), atOnce = (p) => this.understand(p).complete || !!this.skillFor(p, { brief: true })?.spot;
    return halves(text, ways, { known, here: atOnce, alone: (p) => this.knows(p), taken: () => this.knows(text) });
  }

  /** Several wishes beside a job, when every one of them is done here at once and none can be meant for the job. @returns them, or null */
  amid(text) {
    const all = this.understand(text);
    if ((all.complete && all.steps.every((s) => s.kind === 'key')) || ['all', 'sees'].some((k) => this.skillFor(text)?.[k])) return null; // somebody knows all of it as one
    // The sound, the music and a program are nothing that a job could take for its own; "press Enter" is.
    const own = ({ steps, complete }) => complete && steps.length === 1 && steps.every((s) => (s.kind === 'open' ? s.app : s.kind === 'key' && (s.media || /^volume/.test(s.combo))));
    const known = (p) => this.inBrief(p) || (own(this.understand(p)) ? p : '');
    const parts = wishes(text, { known })?.parts;
    return parts?.every(known) && !parts.some((p) => this.answers.asks(p)) ? parts : null;
  }

  /** The job goes on and neither waits for them nor hears of them. What came of them is one line. */
  async sideBySide(parts, options) {
    const { epoch } = this, batch = { epoch, lines: [] };
    try {
      for (const part of parts) {
        const result = await this.combining.run(batch, () => this.submit(part, { ...options, whole: true }));
        if (epoch !== this.epoch || !this.active) return interrupted();
        if (unsuccessful(result)) return result;
      }
    } finally {
      this.tellAll(batch);
    }
  }

  /** Whether a word is the name of a program or a page as it stands. What only looks like one is a guess. */
  named(name) {
    const [s] = this.understand(`open ${name}`).steps, [has, is] = [s?.app?.name || s?.title || s?.note, name].map((x) => String(x || '').toLowerCase().replace(/[^\p{L}\d]/gu, ''));
    return s?.kind === 'open' && !!is && has.includes(is);
  }

  // Collect only this request's own replies. Background jobs, reminders,
  // private captions and other simultaneous requests keep their own voice.
  emit(name, ...args) {
    // Late callbacks can still settle receipts and release resources. They
    // must not refill the new account's bar, screen reader or approval card.
    if (this.fromPreviousAccount() && ['caption', 'local-caption', 'speak', 'asked', 'draw', 'made', 'plan'].includes(name)) return false;
    if (name === 'caption' && !this.relays) {
      const batch = this.combining?.getStore(), c = args[0];
      if (batch?.lines && batch.epoch === this.epoch && !c.by && !c.aside && !c.spent?.by) {
        if (c.kind === 'done' && c.text) return batch.lines.push(c) > 0;
        if (c.kind === 'error' || c.kind === 'ask') batch.lines.length = 0;
      }
    }
    return super.emit(name, ...args);
  }

  /** "Remind me at 5 to stretch and open the calculator": the reminder has all of it, and he asks whether to open it now as well. */
  offerNext(request, told) {
    const said = told.answer ?? told.text; // from a skill, or what he has shown already
    if (told === true || !said || told.kind === 'ask' || this.agent.approval || this.asked || this.agent.offered) return;
    const question = `Should I ${request.replace(/[?.!\s]+$/, '')} now as well?`;
    Object.assign(told, { [told.answer === undefined ? 'text' : 'answer']: `${said.replace(/(?<=[\p{L}\d”])$/u, '.')} ${question}`, ...(told.voice ? { voice: `${told.voice} ${question}` } : {}) });
    this.agent.offered = { question, request, at: Date.now() };
  }

  /** Several requests in one breath, one after the other, and one line about all of it. */
  async together(parts, options = {}) {
    const { epoch, jobs } = this, batch = { epoch, lines: [] };
    const submission = jobs.submitting();
    try {
      for (const [i, part] of parts.entries()) {
        const drawings = [];
        const onDrawing = (done) => {
          drawings.push(Promise.resolve(done).catch(() => interrupted('I couldn’t confirm that the drawing finished.')));
          options.onDrawing?.(done);
        };
        const { result, helpers } = await jobs.duringPart(() => this.combining.run(batch, () => this.submit(part, { ...options, whole: true, onDrawing })));
        const failed = [result, ...await Promise.all(drawings)].find(unsuccessful);
        if (epoch !== this.epoch || !this.active) return interrupted();
        if (failed) return i ? { ...failed, retryBlocked: true } : failed;
        if (this.agent.running) {
          // If one part needs the agent, the remaining parts still belong
          // to the same group. Dependents wait for the last of them.
          const current = jobs.current, before = current?.source || current;
          if (!before || (submission && before !== submission)) return interrupted();
          if (i < parts.length - 1) {
            const rest = jobs.lineUp(parts.slice(i + 1).join(' and '), { after: [before, ...helpers], group: before.group });
            jobs.redirect(before, rest);
          }
          return;
        }
        if ((submission && jobs.starting !== submission) || this.agent.approval || this.asked) return interrupted();
        if (helpers.length && i < parts.length - 1) {
          // "I'll look into that" may arrive long before the actual report.
          const rest = parts.slice(i + 1).join(' and '), behind = { after: helpers, group: submission?.group };
          if (!jobs.onPaper?.(rest, behind)) jobs.lineUp(rest, behind); // "then print it" is no key for whatever is in front by then
          return;
        }
      }
      if (options.also && batch.lines?.length) this.offerNext(options.also, batch.lines.at(-1));
    } finally {
      this.tellAll(batch);
    }
  }

  /** One line about all that was done in one breath. */
  tellAll(batch) {
    const told = batch.lines;
    batch.lines = null; // timers inherited from a completed request retain no text
    const line = (key) => told.map((c) => c[key] ?? c.text).filter(Boolean).map((s) => (/[.!?…]$/.test(s) ? s : `${s}.`)).join(' ');
    if (told.length && batch.epoch === this.epoch) this.emit('caption', { ...Object.assign({}, ...told), text: line('text'), voice: line('voice'), stock: false });
  }

  wipe() {
    this.inked = false;
    this.emit('clear');
  }

  resetSpeech() {
    this.spoken = []; // for each utterance sent off: what it could be answering, and if Bob was talking
    this.early = []; // steps already started while the user was still speaking
    this.held = this.sent = this.open = this.how = null;
    this.otherUntil = 0;
    clearTimeout(this.holdTimer);
  }

  /** Something was said or shown that nobody had asked for just then. */
  cameUp() {
    this.up = Date.now();
  }

  /**
   * "What time is it?" while a question of his is open: done at once, and the question stays. What he says to it has
   * come up in between, so a yes right after it is asked about once more, see doubt().
   * @returns whether it was one of those and is done
   */
  async meanwhile(text, { spoken, turn }) {
    const { approval } = this.agent;
    const epoch = this.epoch;
    if (!beside(text, approval.question, !!(this.weather && weatherQuestion(text, { forBob: true })))) return false;
    this.nextRequest();
    for (const skill of this.skillsFor(text, { wasAsked: false, spoken })) {
      const told = await (async () => skill.run())().catch((e) => void console.error('In between:', e.message));
      if (epoch !== this.epoch || !this.active) return true;
      if (told?.given) return this.answers.ask(text, { given: told.given, sources: told.sources, turn });
      if (told && told !== true && !told.local) this.say(text, told, { aside: true });
      if (told) return true;
    }
    if (await this.quick(text, { spoken, aside: true, turn })) return true;
    if (epoch !== this.epoch || !this.active) return true;
    return !!(await this.jobs.hear(text, { turn }));
  }

  /**
   * A yes may be for what came up just before the question, or in the middle of it. Then it takes a second one.
   * @returns true when this one does not count
   */
  doubt(text, began = 0) {
    const { up = 0, doubted = 0, reminded = 0 } = this, now = Date.now();
    if (up <= reminded && (began || now) > reminded) return false; // he has just put the question to them again
    if (up <= doubted || (up < this.agent.approval.at && now - up > OFFHAND_MS)) return false;
    // Without a "yes" or "okay" of Bob's own, which would drown out theirs.
    const line = this.meant?.(text) ? 'That was for the reminder. And my question?' : 'Just to be sure: was that for my question?';
    this.emit('caption', { kind: 'say', text: line, stock: true });
    this.doubted = Date.now();
    return true;
  }

  /**
   * @param by the task that it was spent for, if any
   * @param kind what it went on: 'think' | 'listen' | 'speak' | 'search' | 'picture' | 'call'
   */
  addCost(usd, onlyHere, by, kind = 'think', session = this.agent.thrift?.session) {
    if (session !== this.agent.thrift?.session) {
      this.emit('late-paid', { usd, kind });
      if (by) this.emit('spent', { usd, by });
      return;
    }
    this.cost += usd;
    this.emit('paid', { usd, kind });
    if (by) this.emit('spent', { usd, by });
    if (onlyHere) this.agent.spent += usd;
    this.emit('cost', this.cost);
  }

  setState(state, detail = '') {
    if (!this.active) return;
    // A picture that is still being made keeps him busy, and the red button in reach.
    const job = !this.agent.running && this.agent.studio?.job;
    if (state === 'ready' && job && !job.stop.signal.aborted) [state, detail] = ['drawing', 'Drawing'];
    this.state = state;
    this.signed = false;
    this.emit('state', { state, detail });
    if (this.lively()) this.stt.expect();
  }

  async start({ voice = true } = {}) {
    if (this.active) return;
    this.active = true;
    this.waitForSpeech = false;
    this.cost = 0;
    this.last = null;
    this.names = [];
    this.lastTalk = Date.now();
    this.asked = false; // Bob is waiting for an answer
    this.chatted = false; // the last thing he did was answer a question
    this.resetSpeech();
    this.agent.resetSession();
    this.input.speed = this.settings.get('mouse');
    this.input.startWatching();
    this.screen.followCursor();
    this.emit('cost', 0);
    this.setState('ready');
    // A typed shortcut should work even while offline. The agent and screen
    // open their own connections on demand when an actual task needs them.
    const warm = [];
    if (voice) {
      if (this.speculative() && !this.holdScreen()) warm.push(this.socket.ready(), this.screen.ensure());
      warm.push(this.listen());
      this.voice?.warm();
    }
    this.rehearse();
    const failed = (await Promise.allSettled(warm)).find((r) => r.status === 'rejected');
    if (failed && this.active) this.fail(failed.reason);
  }

  /** Once: the first sentences take long otherwise. See local.js, and talk/warm.js for the parts. */
  rehearse() {
    rehearse(this.env, [smallTalk, sums, weatherQuestion, isQuestion, isUnfinished, (t) => facts(t), (t) => hums(t), (t) => meant(t), (t) => judge({ text: t }), (t) => mended(t), (t) => mend(t, { names: this.namesHere(), knows: () => false }), (t) => aloud(t)], this.skills.map((s) => (t) => s.match(t, { running: false, wasAsked: false, practice: true })));
  }

  async listen() {
    this.listeningFor = null;
    this.tellHint(this.hintNow({ start: true }));
    await this.stt.start();
  }

  /**
   * What helps to write down the next sentence right: who speaks, what he has just asked them, in what languages, and the names
   * that are likely now. What he asked comes first, as the answer is nearly always in it; not where it takes a yes, which nothing
   * may put in their mouth.
   */
  hintNow({ start = false } = {}) {
    if (this.agent.assistPrivate?.()) return { context: ABOUT, keywords: [], asked: '' };
    const { strip } = this.agent, asked = !start && !this.agent.approval && (this.asked || this.agent.offered?.among) && this.lastLine ? this.lastLine.replace(/\s+/g, ' ').slice(0, 160) : '';
    const tongues = [...new Set((this.languages?.() || []).map((l) => l.split('-')[0].toLowerCase()))].slice(0, 3);
    const speak = tongues.some((l) => l !== 'en') ? ` They speak ${tongues.map((l) => languages().of(l)).join(' or ')}, and names may be in another language.` : '';
    const front = start ? '' : this.windows().find((w) => w.front && !isPrivate(w.title))?.title, here = this.expected?.(front);
    // In a job they speak of the job: the words of its trade come before those of the window in front.
    if (here && this.agent.running) here.trade = [...new Set([...this.expected(this.agent.goal?.words() || '').trade.slice(0, 5), ...here.trade])];
    const keywords = vocabulary({ near: asked ? namesIn(asked) : [], theirs: this.theirNames?.(), apps: this.apps.list, ...here, ...(start ? {} : { windows: this.windows().map((w) => w.title), tabs: (!isPrivate(strip?.title) && strip?.names) || [], recent: this.names }) });
    return { context: `${ABOUT}${speak}${asked ? ` Bob has just asked them: “${asked}”` : ''}`, keywords, asked };
  }

  tellHint(hint) {
    this.hint = hint; // it comes back as a sentence now and then, when nobody speaks
    this.stt.configure(hint);
  }

  /**
   * Tells the transcriber which names to expect, when somebody starts to speak and other
   * ones are on screen. What is open is nobody's business while nobody talks, or while he is muted.
   */
  attune() {
    if (this.muted || this.spoken.length || this.stt.writing) return; // an earlier sentence is still being written down
    const hint = this.hintNow(), id = [hint.context, ...hint.keywords].join('\n');
    if (id === this.listeningFor) return;
    this.listeningFor = id;
    this.tellHint(hint);
  }

  async setVoice(on) {
    if (!this.active) return;
    if (on) await this.listen().catch((e) => this.fail(e));
    else {
      this.discardTurn();
      this.live?.cancel?.();
      this.stt.stop();
    }
  }

  fromPreviousAccount() {
    const account = this.requests?.getStore()?.account;
    return account !== undefined && account !== this.account;
  }

  localTask() {
    return !!this.requests?.getStore()?.localOnly;
  }

  /** Invalidate a whole request, including the time between provider calls.
   * Do not reset the spending limit, session total or saved local work. */
  accountChanged() {
    this.account++;
    if (this.active) this.stopEverything();
    else {
      this.giveUp();
      this.jobs.clear();
      this.agent.halt();
      this.answering?.abort();
      this.clearing?.abort();
    }
    this.chat?.resetAccount?.();
    this.wrong.forget();
    this.ears.forget();
    this.names = [];
    this.heardLast = this.unread = this.last = this.answered = null;
    this.lastLine = this.lastVoice = '';
    this.asked = this.chatted = false;
    this.nextRequest();
    this.agent.clearAccount();
    this.emit('account-changed');
  }

  // Replacing a key must also retire audio sockets authenticated with the
  // old one. A typed session, a muted mic and a sleeping mic must stay quiet.
  keyChanged(voice) {
    this.discardTurn();
    this.live?.cancel?.();
    this.stt.stop();
    if (voice && this.active && !this.muted && !this.dozing) return this.setVoice(true);
  }

  end() {
    if (!this.active) return;
    this.giveUp();
    this.answering?.abort();
    this.clearing?.abort();
    this.jobs.clear();
    this.agent.halt();
    this.active = false;
    this.ears.forget();
    this.discardTurn({ notifyMic: false });
    this.voice?.rest();
    this.stt.stop();
    this.input.stopWatching();
    this.screen.release();
    this.emit('approval', null);
    this.wipe();
    this.emit('state', { state: 'off', detail: '' });
    this.emit('discard-mic'); // let wake-word listening claim the same track before releasing it
  }

  giveUp() {
    this.epoch++;
    this.otherUntil = 0;
    this.pendingPage = this.missing.open = null;
    this.ahead.over();
    this.head.drop();
    this.stopped.abort();
    this.stopped = new AbortController();
    this.answers.over();
  }

  /**
   * Double Escape, the Stop button, or saying "stop".
   * @param text what they have said, if it was said: "be quiet" and "shh" end what he is saying, and not what he is doing; "cancel that" while he is at the mouse ends what he does
   * there, and not what they have asked for besides
   */
  stopEverything(text = '') {
    if (!this.active) return void this.emit('stopped', false); // a task may just be about to begin
    const hush = text && !this.agent.approval && (this.agent.running || this.jobs.asides.some((j) => !j.ended) || this.jobs.queue.length) && quieting(text);
    if (hush) return this.hush(hush);
    const one = (this.agent.running || this.busy > 0) && /\b(?:cancel|stop|drop|forget|scrap) (?:it|that|this)\b|\bnever ?mind\b/i.test(text) && !/\b(?:everything|all)\b/i.test(text);
    const wasBusy = [this.agent.running || this.busy > 0 || !!this.agent.studio?.job, this.jobs.clear({ beside: one })].some(Boolean); // what was waiting is off as well
    const on = one ? this.jobs.asides.filter((j) => !j.own && !j.ended) : [];
    this.giveUp();
    this.last = null;
    this.discardTurn();
    this.voice?.stop();
    this.answering?.abort();
    this.clearing?.abort();
    this.agent.halt();
    this.agent.studio?.job?.stop.abort();
    this.wipe();
    if (wasBusy) this.emit('caption', { kind: 'done', text: `Stopped.${on.length === 1 ? ` “${on[0].title}” goes on.` : on.length ? ` The ${on.length} others go on.` : ''}`, voice: '' });
    this.asked = false; // whatever he wanted to know, it is off as well
    this.emit('stopped', wasBusy);
    this.setState('ready');
  }

  /** He says no more of this, and his work goes on. @param softer when somebody sleeps: nothing that is over is told aloud for a while */
  hush({ softer = false } = {}) {
    this.discardTurn();
    this.voice?.stop();
    this.answering?.abort();
    this.softUntil = softer ? Date.now() + SOFT_MS : this.softUntil;
    this.emit('hushed');
    if (!this.agent.running) this.setState('ready');
  }

  // --- microphone ---------------------------------------------------------
  /**
   * Are their words needed while they are still speaking? "Stop" must count at once, a yes and what comes with it
   * is weighed word by word, and a live conversation goes by them. See listen.js.
   */
  lively() {
    return !!(this.agent.running || this.busy > 0 || this.agent.approval || this.agent.studio?.job || this.live?.wanted?.());
  }

  /** The speech detector hears a voice in what follows, or none any more. */
  voiced(on) {
    if (this.speaking) this.hearsVoice = on;
  }

  audio(pcm) {
    // Both ordinary and wake-word pre-roll follow mic:start. Anything outside
    // that turn (including the tail after Stop) must not open a new recording.
    if (!this.active || !this.speaking || this.muted || this.dozing) return;
    this.stt.audio(pcm, this.hearsVoice);
    if (!this.heard?.compose) this.live?.hears(pcm);
    this.ahead.sound(pcm);
  }

  /** How it sounded where they stopped, and for how long it has been quiet. The end of the turn comes right after it. */
  sounded(how) {
    if (this.speaking) this.how = how && Number.isFinite(how.quiet) ? how : null;
  }

  /** Somebody may be about to go on, which takes a moment to be sure of. */
  stirs() {
    this.stirred = Date.now();
    this.head.stirs();
    if (this.held && !this.speaking && this.holdTill - Date.now() < STIRS_MS) this.waitForMore(this.held, STIRS_MS);
  }

  /** The bar shows that he listens: while they speak, and for as long as he waits for the rest. */
  listens(on, after = 0) {
    clearTimeout(this.listensTimer);
    if (after) return void (this.listensTimer = setTimeout(() => this.listens(on), after)).unref?.();
    if (this.listening !== on) this.emit('hearing', (this.listening = on));
  }

  speechStart(generation = this.micGeneration) {
    if (generation !== this.micGeneration || !this.active || this.dozing || this.muted) return;
    this.waitForSpeech = false;
    this.speaking = true;
    this.head.stirs();
    this.hearsVoice = undefined;
    this.how = null;
    this.ahead.start();
    this.heard = { compose: !!this.compose?.on, approval: this.agent.approval, overBob: !!this.voice?.talking(), began: Date.now() - LAG_MS, epoch: this.epoch };
    if (this.agent.assistRoute) this.heard.assistRoute = this.agent.assistRoute();
    // "Open the…" and a stop says nothing: he waits for the rest of that anyway. What sounded whole does.
    if (this.held?.ended && !this.held.must) this.stops.stopped(this.heard.began - this.held.ended);
    this.halfStopped = false;
    clearTimeout(this.holdTimer);
    // Never talk over the user. In a live conversation it takes more than a cough, see talk/call.js.
    if (this.heard.compose || this.heard.assistRoute || !this.live?.begins()) {
      this.answers.mouth.cut();
      this.voice?.stop();
      if (this.answering) this.answering.hushed = true;
    }
    this.voice?.check?.();
    this.attune();
    if (!this.agent.running) {
      this.screen.followCursor();
      this.comes();
    }
    this.stt.start().catch(() => {}); // no-op unless the connection was lost
    this.listens(true);
  }

  /** A game may have come to the front since the last request, even while the stream was starting. */
  holdScreen() {
    if (this.agent.assistPrivate?.()) {
      this.screen.release();
      return true;
    }
    if (!this.sidekick?.holdScreen?.()) return false;
    const { screen } = this;
    if (screen.opening) screen.opening.promise.then(() => {
      if (this.sidekick?.holdScreen?.()) return screen.release();
    }).catch(() => {});
    else screen.release();
    return true;
  }

  speculative() {
    return !this.settings.sessionSaver && !this.settings.sparing && !this.ears.unlikely && !this.scribe?.on && !this.compose?.on && !this.agent.approval && !this.live?.line;
  }

  /** They have begun to speak or to type, so a request comes in a moment: what it needs is got ready meanwhile. */
  comes({ typing = false } = {}) {
    if (!this.active || this.agent.running) return;
    if (this.holdScreen()) return;
    // Opening the composer, dictating, and replying to an approval do not
    // warrant a paid cache write. Still get the local accessibility tree ready.
    const speculate = !typing && !this.muted && !this.dozing && !(this.agent.spent >= this.agent.limit) && this.speculative();
    if (!speculate) return this.agent.prepare({ speculate: false });
    this.screen.ensure().catch(() => {});
    const { micGeneration, request, stopped: { signal } } = this, speech = this.speaking && this.heard;
    const eligible = () => this.active && !this.muted && !this.dozing && this.micGeneration === micGeneration &&
      (!speech || (this.speaking && this.heard === speech)) && this.request === request && this.speculative() && !this.sidekick?.holdScreen?.();
    const onLate = (usd, session) => {
      if (!this.active) this.emit('late-paid', { usd, kind: 'think' });
      else this.addCost(usd, true, null, 'think', session);
    };
    this.agent.prepare({ speculate, signal, eligible, onLate });
    this.agent.thrift?.connectEarly?.(this.socket, signal);
  }

  speechEnd(valid) {
    if (!this.active || this.dozing || this.muted || !this.speaking) return;
    this.speaking = false;
    this.ahead.over();
    const { how } = this;
    this.how = null;
    // Whether they are done is known once the words are there. Until then it looks as if he still listened, and he does.
    this.listens(false, valid && how ? SEEMS_MS : 0);
    if (valid) {
      Object.assign(this.heard, { how, ended: Date.now() - (how ? how.quiet + TRAILS_MS : 0) });
      this.spoken.push(this.heard);
      this.stt.commit(this.ahead.ear.voiced);
      if (!this.agent.running && !this.ears.unlikely && !this.holdScreen() && this.speculative()) this.agent.nearly?.(); // until their words are there
    } else {
      this.stt.discard();
      if (this.answering) this.answering.hushed = false; // only a cough
      if (this.held) this.waitForMore(this.held);
    }
    if (!this.heard?.compose && !this.heard?.assistRoute) this.live?.ends();
  }

  // A protected utterance stays local even after a focus change. In
  // particular, partial transcripts must never start shortcuts or chat.
  protectedSpeech(heard = this.spoken[0] || this.heard) {
    if (!this.agent.assistRoute) return null;
    const route = heard?.assistRoute || this.agent.assistRoute();
    if (route && heard) heard.assistRoute = route;
    return route;
  }

  /** A firm address to another program takes priority even in the middle of a conversation.
   * An open question and the emergency stop still take their plain answers. */
  otherVoice(text, heard = this.spoken[0] || this.heard) {
    if (!text || this.gate || this.scribe?.on || this.ears.blames(text)) return '';
    const reply = this.agent.approval || this.asked || this.agent.offered || this.live?.line;
    const waiting = this.otherUntil && (heard?.began || Date.now()) < this.otherUntil;
    return addressed(text, reply ? null : this.env.front, waiting && !isStop(text));
  }

  /** These requests have their own handlers. Neither a guess nor a live voice may act on them. */
  personal(text) {
    return this.weigh(() => this.ponder('personal', text, () => this.isPersonal(text)));
  }

  isPersonal(text) {
    return this.compose?.match(text, { direct: null }) || this.paperwork?.match(text) || (this.daily && require('./daily/common').direct(this,text)) || this.lens?.match(text) || this.play?.match(text) || this.sidekick?.match(text, { direct: null }) ||
      this.translation?.match(text, { running: this.agent.running, wasAsked: this.asked, direct: null });
  }

  /** @param all whether that is everything they have said so far, for certain */
  onPartial(text, all = false) {
    return this.onOne(() => this.halfSaid(text, all));
  }

  halfSaid(text, all) {
    if (this.compose?.on || (this.spoken[0] || this.heard)?.compose) return this.ahead.over();
    if (!this.active || this.muted || this.waitForSpeech) return;
    if (text && !this.scribe?.on && madeUp(text, { languages: this.languages?.() || [], hint: this.hint, known: () => true }) && !this.tongues.has(script(text))) return;
    if (this.gate && !(text = this.gate(text, false))) return; // called by his name: is it really there? See wake.js
    const heard = this.spoken[0] || this.heard;
    if (heard?.epoch !== undefined && heard.epoch !== this.epoch) return;
    if (this.protectedSpeech(heard)) {
      this.ahead.over();
      if (text && isStop(text)) this.stopEverything(text);
      return;
    }
    if (!this.scribe?.on && (this.otherVoice(text, heard) || this.personal(text))) return this.ahead.over();
    this.emit('transcript', { text: this.held ? `${this.held.text} ${text}` : text, final: false });
    if (heard?.overBob && this.voice?.isEcho(text)) return void this.live?.words(text, true);
    if (this.scribe?.on) return; // every word is only written down, see parts/dictation.js
    this.live?.words(text);
    // "Stop" must not wait for the end of the sentence.
    if (!this.halfStopped && (this.agent.running || this.busy > 0 || this.agent.studio?.job) && isStop(text) && !this.answers.taken(text)) {
      this.halfStopped = true;
      this.stopEverything(text);
      return;
    }
    // Act while listening: "open Chrome and..." opens Chrome mid-sentence.
    if (this.agent.running || this.held || this.collecting || (this.speaking && this.spoken.length)) return;
    if (this.agent.approval || this.review?.hold(text) || this.jobs.carriesOn(text)) return this.ahead.over();
    // What is begun before the sentence is over had better be for him.
    if (!this.gate && !this.ears.surely(text, heard)) return this.ahead.over();
    const sky = /weather|rain|snow|umbrella|cold|hot|warm|temperature|forecast/i.test(text) && weatherQuestion(text);
    let fresh = planEarly(text, this.env).slice(this.early.length);
    // "Open Paint and…" may be a single drawing request. Starting Paint
    // early would claim the whole sentence before the drawing skill sees it.
    if (this.agent.studio && fresh.some((s) => [s.target, s.app?.name, s.orOpen, s.w?.exe]
      .some((n) => /^(?:(?:m\.?\s*s\.?|microsoft)\s*)?paint(?:\.exe)?$/i.test(n)))) return this.ahead.over();
    // Ahead checks skills itself, when the voice pauses. Only a shortcut or
    // forecast starting right now needs to ask all of them mid-word as well.
    if ((fresh.length || sky) && this.skillFor(text)) return this.ahead.over();
    if (sky) this.weather?.prepare(sky); // the forecast is here by the time the question is over
    // Nothing that will need a yes may start before the sentence is over.
    if (this.settings.get('approval') === 'always') {
      const first = fresh.findIndex((s) => !['open', 'screenshot', 'focus'].includes(s.kind));
      if (first >= 0) fresh = fresh.slice(0, first);
    }
    for (const step of fresh) {
      this.early.push(step);
      step.done = this.run([step], { early: true }).then((r) => !r.error);
    }
    this.ahead.words(text, all);
  }

  /** @param turn this utterance; its `outcome` tells a later correction what became of it */
  onFinal(text, turn = {}) {
    return this.onOne(() => this.allSaid(text, turn));
  }

  allSaid(text, turn) {
    this.notes.open(!!this.held);
    if (this.muted || this.waitForSpeech) {
      turn.outcome = this.halfStopped ? 'stopped' : 'dropped';
      return;
    }
    const heard = this.spoken.shift() || {}, named = !!this.gate;
    const raw = turn.original ?? text;
    let direct = !turn.settled && raw === text;
    if (!this.active) return;
    if (heard.epoch !== undefined && heard.epoch !== this.epoch) {
      turn.outcome = this.halfStopped ? 'stopped' : 'dropped';
      this.halfStopped = false;
      this.emit('transcript', { text: '', final: true });
      return;
    }
    // A final can arrive after the key was released or capture cancelled.
    // Never let it become an instruction, a live-chat message or a correction.
    if (heard.compose || this.compose?.on) {
      turn.compose = true;
      turn.outcome = 'dropped';
      this.early = [];
      this.live?.passOver?.();
      this.emit('transcript', { text: '', final: true });
      if (this.compose?.on) {
        // A valid utterance can finish with no words on either STT path.
        // An earlier fragment might mean the opposite without that ending.
        if (!raw?.trim()) {
          this.discardTurn();
          this.emit('local-caption', { kind: 'error', text: 'I missed part of that dictation. Please say it again.' });
        } else this.compose.takes(raw);
      }
      return;
    }
    const nobody = text && !this.scribe?.on && this.madeUp(text, turn.voiced); // before his name is looked for: what is made up is no call either
    if (nobody) {
      console.error('Nobody said that:', nobody);
      this.emit('transcript', { text: this.held?.text || '', final: !this.held });
      text = '';
    } else text = bare(text) || text;
    if (this.gate && !(text = this.gate(text, true))) return;
    direct = direct && text === (named ? directAfterName(raw) : raw);
    const stopped = this.halfStopped;
    this.halfStopped = false;
    turn.epoch = this.epoch;
    turn.outcome = 'dropped';
    if (heard.overBob && text) {
      if (this.agent.approval) text = this.answerOverBob(text);
      else if (this.voice?.isEcho(text)) {
        // Nearly always his own voice. If he had just asked something, it might have been the answer.
        if (this.voice.asked()) this.emit('caption', { kind: 'ask', text: `I heard “${text}” while I was talking. Say it again if that was you.`, voice: '' });
        text = '';
      }
    }
    if (!text) {
      this.early = [];
      if (!nobody && !this.held && turn.voiced > UNHEARD_MS && Date.now() - this.lastTalk < TALKING_MS && !this.live?.line && !this.agent.running && !this.scribe?.on && !heard.overBob) {
        this.emit('caption', { kind: 'ask', text: 'I heard you, but could not make out the words. Say it once more, a little closer to the microphone, or type it.', voice: 'I heard you, but not the words. Once more, please.' });
      }
    }
    const route = this.protectedSpeech(heard);
    if (route) {
      this.held = this.sent = null;
      clearTimeout(this.holdTimer);
      this.live?.passOver?.();
      this.listens(false);
      this.emit('transcript', { text: '', final: true });
      turn.assistAccess = true;
      // Leave the literal out of ordinary submit wrappers, including the
      // option to collect several spoken requests into one.
      if (text && !stopped) return this.dispatch(text, { spoken: true, turn }, route);
      return;
    }
    // Checked before joining it to an unfinished sentence: "Send it to the... never mind."
    if (text && isStop(text) && !this.agent.approval && (this.held || stopped || !this.ofJobs?.(text, { stopping: true, look: true, spoken: true, named }))) {
      turn.outcome = 'stopped';
      this.emit('transcript', { text, final: true });
      if (!stopped && !this.answers.letGo(text)) this.stopEverything(text);
      return;
    }
    const breath = this.lastWord && heard.how ? heard.began - this.lastWord : Infinity; // since the last thing they said
    if (text) this.lastWord = heard.ended;
    if (text && this.scribe?.takes(text, breath)) return;
    const other = !named && ((raw !== text && this.otherVoice(raw, heard)) || this.otherVoice(text, heard));
    if (text) this.otherUntil = other === 'wake' ? Date.now() + OTHER_MS : 0;
    if (other) {
      turn.overheard = true;
      return this.passOver();
    }
    // An answer dictated along with a request for a form must never become
    // a transcript, part of a held sentence, or the next conversation topic.
    const compose = text && (this.compose?.match(text, { direct: direct ? 'spoken' : null }) ||
      (raw !== text && this.compose?.match(raw, { direct: null })));
    const form = text && !compose && (this.paperwork?.match(text) || (raw !== text && this.paperwork?.match(raw)));
    const daily = text && !compose && this.daily && (require('./daily/common').direct(this,text,direct ? 'spoken' : null) || (raw !== text && require('./daily/common').direct(this,raw)));
    if (compose || form || daily) {
      this.held = this.sent = null;
      this.live?.passOver?.();
      this.listens(false);
      this.emit('transcript', { text: '', final: true });
      return this.privateRequest(compose || form || daily, compose ? 'compose' : form ? 'paperwork' : 'daily', turn).then((over) => (over === PASSED ? this.submit(text, { spoken: true, turn }) : over));
    }
    // "Um, let me think" is for nobody. What they had begun waits, and he says nothing.
    if (text && !this.agent.approval && !this.live?.line && hums(text, this.agent.running)) {
      this.lastTalk = Date.now();
      this.emit('transcript', { text: this.held?.text || '', final: !this.held });
      if (this.held) this.waitForMore(this.held, THINK_MS);
      return;
    }
    const { held } = this, original = text, paused = held ? Math.max(held.paused || 0, heard.began ? heard.began - held.ended : 0) : 0;
    if (held && !text) return this.waitForMore(held);
    // What they said was whole, and somebody else talks: the one has nothing to do with the other.
    if (held && held.how && !held.must && !named && chatter(text)) {
      this.noMore(held);
      this.emit('overheard');
      return;
    } else if (held) {
      const gap = heard.began ? heard.began - held.ended : 0;
      const first = held.said || held.text; // as it was heard: with the rest of it, something else may make sense
      const joined = held.how || heard.how ? join(first, text, gap) : `${first.replace(/[\s,.…]+$/, '')} ${text}`;
      text = held.how || heard.how ? meant(joined, this.stt.spelling) : joined;
      direct = direct && !!held.direct && text === joined;
      this.held = null;
      heard.approval = held.during && heard.approval;
    } else if (text) {
      text = this.answersOpen(text);
      direct = direct && text === original;
    }
    const personal = text && this.personal(text);
    const said = text, read = text && !personal && !this.live?.line ? this.heardAs(text) : { text };
    text = read.text;
    this.emit('transcript', { text, final: true });
    if (!text || !(clean(text) || smallTalk(text))) return;
    const whose = named ? 'do' : this.whose(text, heard, held?.found);
    if (whose === 'over') return this.setState(this.state === 'thinking' && !this.agent.running && !this.busy ? 'ready' : this.state);
    if (whose !== 'do' && this.answering) this.answering.hushed = false; // his answer to something else goes on
    if (whose === 'leave') {
      turn.overheard = true;
      this.early = [];
      this.listens(false);
      this.emit('transcript', { text: '', final: true });
      this.emit('overheard');
      return;
    }
    const what = { found: this.ears.found, maybe: whose === 'show', named, text, said, ask: read.ask, during: heard.approval, turn, ended: heard.ended, began: heard.began, how: heard.how, resumed: !!held, paused, direct: direct && text === said ? 'spoken' : null };
    if (personal) return this.begin(what, true);
    if (heard.how && !this.live?.line) {
      if (!held && this.wentOn(what)) return;
      const says = this.done(what), now = Date.now(), about = this.stirred > heard.ended && !this.speaking ? this.stirred + STIRS_MS - now : 0;
      const left = Math.max(heard.ended + says.wait - now, about);
      // They may have gone on by now.
      if (says.wait && (left > 15 || (this.speaking && this.heard.began - heard.ended < Math.max(says.wait, 1500)))) {
        turn.outcome = 'held';
        this.listens(true);
        if (whose === 'do' && !says.must && !read.ask) {
          const sure = SURELY.has(says.why) && says.wait < MAYBE_MS;
          this.head.come(text, { sure });
          if (sure) this.wordsAhead?.(text);
        }
        return this.waitForMore({ ...what, must: says.must }, Math.max(left, 15));
      }
      if (says.must) return this.noMore({ ...what, must: true });
    } else if (!this.agent.approval && !this.early.length && isUnfinished(text) && !(what.direct && menuRoute(text))) {
      // "Open the..." and a breath: wait for the rest instead of guessing.
      turn.outcome = 'held';
      return this.waitForMore(what);
    }
    return this.begin(what);
  }

  /** They are done, and somebody gets it. */
  begin(what, personal = false) {
    const { text, during, turn, ended } = what;
    this.mulls = null; // from here on something happens
    this.listens(false);
    this.head.meant(what.maybe || what.ask || personal ? '' : text);
    if (what.maybe) return this.inDoubt(what, personal);
    if (what.ask) return this.askWhich(text, what.ask);
    if (personal) this.live?.passOver?.();
    else if (this.live?.takes(text, { during, turn })) return;
    if (turn) turn.outcome = 'sent';
    if (ended) this.stops.over();
    const going = this.submit(text, { spoken: true, during, turn, direct: what.direct, named: what.named });
    this.ears.began();
    this.sent = ended && !personal ? { text, ended, epoch: this.epoch, request: this.request } : null;
    return going;
  }

  /** Was it said to him? See addressed.js. @returns 'do', 'show', 'leave', or 'over' when there is nothing left to do about it */
  whose(text, heard, begun) {
    if (this.live?.line || (isStop(text) && (this.agent.running || this.agent.approval || this.busy > 0 || heard.overBob))) return 'do'; // a stop from anybody, however far away
    if (this.agent.approval && MURMUR.test(text)) return 'show'; // too little for a yes, and too much to say nothing to
    const whose = this.ears.hear(text, heard, begun);
    if (whose === 'show' && this.scribe?.begins?.(text)) return 'do'; // what follows "take this down" is a letter, and sounds like talk to somebody else
    // An answer gives nothing away and is no yes, so a question about what he waits for needs less certainty than the yes itself.
    return whose === 'show' && this.agent.approval && asksAbout(text, this.agent.approval.question) ? 'do' : whose;
  }

  /** It may have been for him. He says nothing and shows that he has heard it; one word or a click, and he does it. */
  inDoubt(what, personal) {
    const { text, turn } = what;
    if (turn) turn.outcome = 'dropped';
    this.early = [];
    this.emit('transcript', { text: '', final: true });
    if (this.agent.approval) return void this.emit('caption', { kind: 'ask', maybe: true, text: 'Was that an answer? Say yes or no.', voice: '' });
    this.ears.show(text, () => this.begin({ ...what, maybe: false, named: true, turn: null, ended: 0, direct: null }, personal));
  }

  /** Whether they are done, from all that is known: over.js. */
  done({ text, how, resumed, paused, known }) {
    const { agent } = this;
    if (!agent.approval && known === undefined) known = this.knownAs(text);
    return judge({ text, sound: how, stops: this.stops.usual, about: { asked: this.asked, approval: !!agent.approval, resumed, paused, known: agent.approval ? null : known } });
  }

  /** Is all of it understood on this PC, and what would it take to undo it? @returns 'now' | 'soon' | 'certain', or null */
  knownAs(text) {
    return this.weigh(() => this.careOf(text));
  }

  careOf(text) {
    if (!this.agent.running && !this.asked && menuRoute(text)) return 'certain';
    const one = (t) => {
      const skill = this.skillFor(t);
      if (skill) return skill.weak ? null : skill.care || 'soon';
      if (smallTalk(t) || sums(t) || facts(t)) return 'now';
      const p = this.agent.running ? {} : this.understand(t);
      return p.complete ? careFor(p) : null;
    };
    const read = this.reading(text), all = (read.parts || [read.text]).map(one);
    return all.includes(null) ? null : CARES[Math.max(...all.map((c) => CARES.indexOf(c)))];
  }

  /**
   * He had taken them to be done, and they go on: "Turn it up", "to fifty". Both together are one request. What was
   * done of it stays, and nothing is done twice.
   * @returns true when that is all there is to it
   */
  wentOn(what) {
    const { sent, agent } = this, { text } = what;
    if (!sent || sent.epoch !== this.epoch || sent.request !== this.request || agent.approval || this.asked || what.began - sent.ended > WENT_ON_MS || chatter(text)) return false;
    // Joining these would manufacture a fresh "open" even after a change
    // of tab, and would lose the window and browser of the real first step.
    if ((this.last?.page || this.pendingPage) && searching(text)) return false;
    // "Next song." is a request of its own, "to Anna" and "and the blue one" are not.
    if (!(GOES_ON.test(text) || /^\p{Ll}/u.test(text))) {
      if (ORDER.test(text) || isQuestion(text)) return false;
      what.known = this.knownAs(text); // also needed by done(), in this very turn
      if (what.known) return false;
    }
    const gap = what.began - sent.ended, whole = meant(join(sent.text, text, gap), this.stt.spelling);
    const again = () => {
      Object.assign(sent, { text: whole, ended: what.ended, request: this.request });
      this.sent = sent;
      this.stops.stopped(gap, true);
      if (what.turn) what.turn.outcome = 'sent';
      this.listens(false);
      this.emit('transcript', { text: whole, final: true });
      return true;
    };
    if (agent.running) {
      agent.note(`They had not finished speaking when you began. In full they said: “${whole}”. What is done of it already stays done; do nothing twice`);
      agent.send(whole, { how: 'swap' });
      return again();
    }
    if (this.answering) {
      this.answering.abort();
      this.answering = null;
      this.submit(whole, { spoken: true, during: what.during, turn: what.turn });
      return again();
    }
    // It was done here, at once. The steps that are done are left out of the whole.
    if (this.last?.steps && this.last.at >= sent.ended && this.understand(whole).complete) {
      this.early = this.last.steps.map((s) => ({ ...s, ahead: ['key', 'scroll'].includes(s.kind), done: Promise.resolve(true) }));
      this.submit(whole, { spoken: true, during: what.during, turn: what.turn });
      return again();
    }
    this.stops.stopped(gap, true);
    return false;
  }

  /** "Send it to whom?" "Anna." @returns the whole of it, what they said when that is something new, or '' when it is off */
  answersOpen(text) {
    const { open } = this;
    this.open = null;
    if (open && Date.now() - open.at <= REST_MS && waves(text)) return this.wrong.say(text, 'Okay, I’ll leave it.', 'done') && '';
    if (!open || Date.now() - open.at > REST_MS || ORDER.test(text) || isQuestion(text) || chatter(text) || this.knownAs(text)) return text;
    const last = /(\S+)$/.exec(open.text)?.[1].toLowerCase(), more = text.split(' ')[0].toLowerCase() === last ? text.split(' ').slice(1).join(' ') : text;
    return meant(join(open.text, more || text), this.stt.spelling);
  }

  /** Nothing came, and something is missing. One short question is better than half a sentence for the model. */
  askRest(held) {
    // "Show me" lacks nothing when he has just said that there is something to be shown.
    const ask = !this.agent.running && !this.agent.approval && !this.asked && !this.live?.line && !this.knownAs(held.text) && missing(held.text, { must: !!held.must });
    if (!ask) return false;
    this.open = { text: held.text.replace(/[\s,.…]+$/, ''), at: Date.now() };
    this.lastTalk = Date.now();
    this.early = [];
    this.emit('caption', { kind: 'ask', text: ask, stock: true });
    return true;
  }

  /** It sounds like something that he had better not do by mistake, or like two things as much: one short question. */
  askWhich(text, among) {
    this.emit('transcript', { text, final: true });
    this.lastTalk = Date.now();
    const order = (t) => t.replace(/[.!?\s]+$/, ''), [a, b] = among, question = b ? `Did you mean ${a.to} or ${b.to}?` : `I heard “${order(text)}”. Did you mean “${order(a.text)}”?`;
    this.agent.offered = { question, request: a.text, at: Date.now(), ...(b ? { among } : {}) };
    this.emit('caption', { kind: 'ask', text: question, voice: b ? question : `Did you mean “${order(a.text)}”?` });
    this.setState('ready');
  }

  /** Why nobody can have said this, or ''. See heard.js. Another alphabet counts from the second time on, as nobody goes on making that up. */
  madeUp(text, voiced) {
    const why = madeUp(text, { voiced, languages: this.languages?.() || [], hint: this.hint, known: (t) => this.knows(t) });
    if (why !== 'script') return why;
    const kind = script(text), now = Date.now(), before = this.foreign;
    this.foreign = { kind, text, at: now };
    if (this.tongues.has(kind) || (before?.kind === kind && before.text !== text && now - before.at < AGAIN_MS)) return this.tongues.add(kind) && '';
    return why;
  }

  /** Leave an unfinished request and any pending approval exactly as they were. */
  passOver() {
    this.ahead.over();
    if (!this.held) this.early = [];
    this.live?.passOver?.();
    if (this.held) this.waitForMore(this.held, Math.max(0, this.holdTill - Date.now()));
    else this.listens(false);
    this.emit('transcript', { text: this.held?.text || '', final: !this.held });
    this.emit('overheard');
  }

  /**
   * An answer that started while Bob was still asking. His own "send it?" must
   * never count as a yes, so only words he did not use himself decide.
   * @returns the answer, or '' when it isn't clear
   */
  answerOverBob(text) {
    const answer = classifyAnswer(text);
    if (answer === 'other') return this.voice.isEcho(text) ? '' : text;
    const own = this.voice.unsaid(text);
    // "Should I..." is easily misheard as "Sure...".
    const doubtful = /^sure$/i.test(own) && clean(text).split(/\s+/).length > 1;
    if (!doubtful && classifyAnswer(own) === answer) return own;
    this.emit('caption', { kind: 'ask', text: 'Was that an answer? Say yes or no.', voice: '' });
    return '';
  }

  waitForMore(held, ms = waitsFor(held.text) || HOLD_MS) {
    this.held = held;
    this.holdTill = Date.now() + ms;
    clearTimeout(this.holdTimer);
    if (this.speaking || this.spoken.length) return; // the rest is on its way
    if (held.how) this.listens(true);
    this.holdTimer = setTimeout(() => this.noMore(held), ms);
  }

  /** Nothing more came. */
  noMore(held) {
    this.held = null;
    clearTimeout(this.holdTimer);
    this.listens(false);
    if (!held.maybe && (held.must || waitsFor(held.text)) && this.askRest(held)) return;
    this.begin(held);
  }

  /** The sentence is over, and nothing is done about it yet: they see that he has heard it. It decides nothing. */
  onCaught(text) {
    if (this.compose?.on || (this.spoken[0] || this.heard)?.compose) return;
    if (this.protectedSpeech()) return;
    if (this.muted || this.waitForSpeech) return;
    if (!this.active || this.state !== 'ready' || this.agent.running || this.agent.approval || this.held || this.spoken[0]?.overBob || this.live?.line) return;
    if ((this.gate && !(text = this.gate(text, false))) || isStop(text) || isUnfinished(text) || !clean(text)) return;
    if (this.otherVoice(text) || this.personal(text)) return;
    if (!this.gate && this.ears.weigh(text, this.spoken[0]).act !== 'do') return;
    this.setState('thinking', 'One moment');
    this.signed = true;
    if (/\?\W*$/.test(text)) this.head.come(this.heardAs(text).text, { lanes: ['ask'] }); // of those that end like a question hardly one goes on
  }

  /** The finished transcript differs from what Bob already acted on. Rare. */
  onRevised(text, turn = {}) {
    if (turn.compose || this.compose?.on) return;
    if (turn.assistAccess) {
      if (turn.assistJob && turn.assistJob === this.jobs.current?.id && this.agent.running) this.agent.halt();
      return;
    }
    if (this.agent.assistPrivate?.()) return;
    if (!this.active || this.muted || this.waitForSpeech || !text || this.madeUp(text, turn.voiced)) return;
    if (turn.overheard || turn.sidekick || turn.play || turn.translation || turn.paperwork || turn.daily || turn.lens || this.otherVoice(text) || this.personal(text)) return;
    const said = text, read = this.heardAs(text);
    text = read.text;
    if (text !== said && this.personal(text)) return;
    if (isStop(text)) return turn.outcome === 'stopped' ? undefined : this.stopEverything(text);
    if (turn.outcome === 'held' && this.held?.turn === turn) return void Object.assign(this.held, { text, said, ask: read.ask, direct: null });
    if (turn.epoch === this.epoch && this.review?.revise?.(turn, text)) return;
    if (this.live?.revised(text, turn)) return;
    // What was ignored stays ignored, and a stop since then settled the matter.
    if (['dropped', 'stopped'].includes(turn.outcome) || turn.epoch !== this.epoch) return;
    if (this.jobs.revise(turn, text)) return; // it is still waiting in line
    if (this.answers.revise(turn, text)) return;
    if (turn.taken && turn.job && turn.job !== this.agent.goal) return; // the job that it was said to is over, and the next one never heard it
    if (turn.beside && !turn.taken) return void this.submit(text, { spoken: true, turn }); // the job never heard of it, so it is not the job that was misheard
    this.answering?.abort(); // it is answering the wrong question
    this.clearing?.abort();
    this.nextRequest();
    this.last = null;
    this.agent.browsers?.heard?.(text);
    this.agent.note('The previous request was misheard. What follows is what they really said; undo anything that no longer fits');
    this.agent.running ? this.agent.send(text, { how: turn.taken ? 'fix' : 'swap', strong: true }) : this.work(text, { fresh: false });
  }

  // --- requests -----------------------------------------------------------
  /** One more thing that they want. "Undo that" has to know of each what belongs to it, also of those that "asked" does not tell of,
   * as their words stay with whoever does them. So only the number goes round. */
  nextRequest() {
    this.request = (this.request || 0) + 1;
    this.emit('request', this.request);
    return this.request;
  }

  /** These handlers own the whole request. No retry through work(), and no
   * copy in the conversation, even if opening the local page failed. */
  async privateRequest(skill, kind, turn) {
    if (turn) turn[kind] = true;
    if (kind === 'lens' && this.agent.approval) {
      this.emit('local-caption', { kind: 'ask', text: 'Please answer the open question before using Pointer lens.' });
      return interrupted('Answer the open question before using Pointer lens.');
    }
    this.early = [];
    if (kind === 'translation' && skill.care !== 'now' && this.agent.approval) {
      this.emit('caption', { kind: 'ask', text: 'Please answer the open question first, then ask me to translate.', voice: '' });
      return interrupted('Answer the open question first.');
    }
    const { epoch } = this;
    const request = this.nextRequest();
    if (this.last?.page) this.last.page.invalid = true;
    let outcome;
    try {
      const result = await skill.run();
      if (epoch !== this.epoch || request !== this.request || !this.active) return interrupted();
      if (result === null && skill.passes) return PASSED;
      if (unsuccessful(result)) outcome = interrupted('I couldn’t confirm the result of that local request.');
      if (kind === 'lens' && result?.answer) this.emit('local-caption', { kind: 'done', text: result.answer, read: skill.read });
      else if (result?.answer) this.emit('caption', { kind: 'done', text: result.answer, voice: result.voice, ...(result.acts?.length && { acts: result.acts }) });
    } catch {
      if (epoch !== this.epoch || request !== this.request || !this.active) return interrupted();
      outcome = interrupted('I couldn’t complete that local request.');
      this.emit('caption', { kind: 'error', text: kind === 'lens' ? 'I couldn’t check that control.' : kind === 'daily' ? 'Check the Everyday page in my window.' : kind === 'paperwork' ? 'I couldn’t open “Fill in a form”.' : 'I couldn’t open the translation.', voice: '' });
    }
    this.lastTalk = Date.now();
    if (!this.agent.running && !this.agent.approval && !this.busy) this.setState('ready');
    return outcome;
  }

  /**
   * Who gets a sentence. The first in this order that understands it:
   *   1. an open question about permission, and "stop"
   *   2. the skills, by their order: what is ringing and the tasks, the jobs in hand
   *      ("how far are you?"), what it all cost
   *   while a job runs:                      otherwise:
   *   3. what needs no hands (quick)         3. small talk, sums, the weather, questions (quick)
   *   4. what is plainly another job         4. "again" and "carry on", about a job of his
   *   5. the running job itself              5. what can be done here, on the spot
   *                                          6. the agent, with what was done of it already
   * test/together.test.js has a table of sentences and who gets them.
   */
  submit(text, options = {}) {
    return this.dispatch(text, options, this.agent.assistRoute?.());
  }

  async dispatch(text, options, route) {
    if (this.fromPreviousAccount()) return interrupted();
    if (this.agent.retiring) {
      const epoch = this.epoch;
      await this.agent.retiring;
      if (epoch !== this.epoch) return interrupted();
    }
    // The job was stopped, but what it was at has not let go yet, such as a look at a window that does not answer. What they
    // say now is a new wish and not said into that job.
    if (this.agent.running && this.agent.halted && !this.agent.approval && !isStop(text)) {
      const { epoch } = this;
      await this.agent.over?.(LET_GO_MS);
      if (epoch !== this.epoch) return interrupted();
    }
    const localOnly = !!(options.localOnly || options.by?.localOnly || this.localTask());
    this.notes.open(!!options.turn);
    const going = this.requests.run({ account: this.account, localOnly }, () => this.accept(text, options, route)), close = () => this.notes.close();
    going.then(close, close);
    return going;
  }

  async accept(text, { spoken = false, during = null, turn = null, by = null, whole = false, reviewed = false, direct = null, heard = (direct && !whole) || (spoken && !!turn), anchor = null, onDrawing, localOnly = false, named = false } = {}, route) {
    const submission = this.jobs.submitting(), guarded = !!submission || whole;
    const accepted = this.epoch;
    const lost = () => accepted !== this.epoch || this.fromPreviousAccount() || (submission && this.jobs.starting !== submission);
    if (lost()) return interrupted();
    if (!this.active) await this.start({ voice: false });
    if (lost() || !this.active) return interrupted();
    // This boundary precedes even local skills, scheduled shortcuts, quick
    // chat, routine matching and the ordinary 'asked' subscribers.
    route ||= this.agent.assistRoute?.();
    if (route) {
      if (guarded || reviewed || by || localOnly || this.localTask()) return interrupted('Administrator access needs a fresh request.');
      if (isStop(text)) return this.stopEverything(text);
      if (this.agent.running || this.agent.approval) {
        this.agent.halt();
        return interrupted();
      }
      this.ahead.over();
      this.answering?.abort();
      this.clearing?.abort();
      this.early = [];
      this.asked = this.chatted = false;
      this.last = this.by = null;
      this.nextRequest();
      route(text);
      if (turn) Object.assign(turn, { assistAccess: true, assistJob: this.jobs.current?.id });
      return;
    }
    // A scheduled shortcut may have skipped cost consent precisely because
    // the whole plan was local. Re-plan against today's desktop, then use
    // only the ordinary vetted shortcut executor. No chat, macro or fallback.
    if (localOnly || by?.localOnly || this.localTask()) {
      if (!by || this.agent.approval || this.agent.running || this.early.length || this.asked || this.answering || this.busy > 0) {
        return interrupted('I couldn’t start this shortcut while another request was active.');
      }
      const localPlan = plan(text, this.env);
      if (!localPlan.complete || !localPlan.steps.length || this.corrected?.(text)) {
        return interrupted('This task no longer has a complete local shortcut. Review it in Tasks.');
      }
      this.by = by;
      this.nextRequest();
      this.emit('asked', text, { spoken: false });
      if (lost()) return interrupted();
      return this.shortcuts(text, { localPlan, guarded: true, early: [], submission, lost });
    }
    // Only a fresh user response can answer an approval. A queued command
    // (even the word "no") has no relationship to that question.
    if (guarded && this.agent.approval) return interrupted('Answer the open question before continuing.');
    if (spoken && !turn && !by && !whole && this.otherVoice(text, null)) return this.passOver();
    // A part of a sentence that was said to him is said to him as well: only together() gives `whole` a source.
    const original = text, source = !by && !submission && !reviewed ? direct : null;
    const compose = this.compose?.match(text, { direct: source });
    if (compose) return this.privateRequest(compose, 'compose', turn);
    const form = this.paperwork && allOf(text, (t) => this.paperwork.match(t));
    if (form) return this.privateRequest(form, 'paperwork', turn);
    const daily = this.daily && allOf(text, (t) => require('./daily/common').direct(this,t,source));
    if (daily) {
      const over = await this.privateRequest(daily, 'daily', turn);
      if (over !== PASSED) return over;
      if (lost() || !this.active) return interrupted();
    }
    // A point or a label is only meaningful at the moment it was asked
    // about. Never replay the lookup through the model or save the result.
    const lens = this.lens?.match(text, { direct: source, anchor });
    if (lens && guarded) return interrupted('Pointer commands need a direct request with the window in front.');
    if (lens) return this.privateRequest(lens, 'lens', turn);
    const translate = this.translation?.match(text, { running: this.agent.running, wasAsked: this.asked, spoken, direct: source, turn });
    if (translate) return this.privateRequest(translate, 'translation', turn);
    const play = this.play?.match(text);
    if (play) {
      if (turn) turn.play = true;
      return play.run(whole ? null : source, { heard: heard && !by && !submission && !reviewed }); // one of two wishes in a sentence, or a name misheard, is still theirs
    }
    const game = this.sidekick?.match(text, { direct: whole ? null : source, turn }); // what covers the screen wants the whole sentence
    if (game) return game.run();
    if (this.agent.approval) {
      const plainly = classifyAnswer(text), a = plainly === 'other' && echoes(text, this.agent.approval.question) ? 'yes' : plainly;
      if (reviewed || (!by && a === 'other' && this.review?.match(text))) {
        this.emit('caption', { kind: 'ask', text: 'Please answer the open question first. Then ask me to preview the request again.', voice: '' });
        return;
      }
      // "Yes?" and "send it?" may ask back, or be a yes in a rising voice, which is written down with a question mark. He asks once,
      // and the yes that comes next counts with or without one. Aloud without a "yes" of his own, which would drown out theirs.
      const open = this.agent.approval, sure = open.unsure && a === 'yes';
      open.unsure = a === 'yes' && !sure && /\?\s*$/.test(text);
      if (open.unsure) return void this.emit('caption', { kind: 'ask', text: 'Is that a yes?', voice: 'Do you want me to?' });
      // A "yeah" that began before the question appeared was meant for something else, spoken or typed.
      // What is typed as an answer comes with the number of its question instead (island:answer).
      const card = (!spoken || during === this.agent.approval) && this.agent.approval.each?.(text); // several on one card, see crew/asking.js
      if (card?.rest) return void (await Promise.all(card.rest.map((part) => this.submit(part, { spoken, during, turn, direct: source }))));
      if (card) return;
      if (a === 'yes' && during !== this.agent.approval) return;
      const but = open === this.agent.approval && during === open && spared(text); // "yes, but keep the train ticket"
      if (but && !open.local && !open.budget) return this.agent.remember('user', text), this.agent.answer(false, text, null, null, but);
      if (!sure && (a === 'yes' || THANKS.test(text.trim())) && this.doubt(text, spoken && this.heard?.began)) return;
      // Called out again and again it is no answer to what something costs: he names the sum and asks once more, see calm-yes.js.
      if (a === 'yes' && calmYes.paying(open.question) && calmYes.excited(text)) return void this.emit('caption', { kind: 'ask', ...calmYes.onceMore(open.question) });
      if (a === 'yes') return this.agent.answer(true);
      // "No, to Anna" is more than a no.
      if (a === 'no') return /^\W*(?:no+|nope|nah|wait|not|don['’]?t)\b\W+(?:\S+\s+)*\S/i.test(text) && ['fix', 'add', 'swap'].includes(this.during.sort(text).kind) && this.agent.running ? void this.agent.send(text, { how: 'fix', strong: true }) : this.agent.answer(false);
      const each = !guarded && !by && this.answers.several(text, { spoken, during, turn, direct: source });
      if (each) return each;
      const timed = !guarded && !by && this.jobs.timed?.(text); // how long, how far: known here, and no answer to the question
      if (timed) return this.say(text, timed, { aside: true });
      const aside = await this.meanwhile(text, { spoken, turn });
      if (lost() || !this.active) return interrupted();
      return aside || (this.agent.running ? this.during.hear(text, { spoken, turn }) : this.agent.send(text));
    }
    const stopping = isStop(text);
    // "Stop it, they're burnt already": the same with a reason behind it.
    const why = !stopping && !guarded && !by && !reviewed && !this.agent.approval && reasoned(text), idle = !this.agent.running && !this.busy && !this.agent.studio?.job && !this.jobs.queue.length && !this.jobs.asides.some((j) => !j.ended);
    const order = why && why.order.replace(/^(?:(?:oh|ah|no|well|ok(?:ay)?|actually|sorry|hm+|so)[\s,]+)+(?=\S)/i, ''), halt = why && isStop(order) ? order : '';
    this.lettingGo = stopping || !!halt; // a deed of its own, though it has no number of its own: see undo/last.js
    const gone = (stopping || (halt && (idle || TAKES_BACK.test(halt)))) && this.letGo?.(halt || text); // it was only about the timer they have just set
    this.lettingGo = false;
    if (gone) return this.say(text, gone);
    // "Drop the lighthouse, and the other one can wait": what is said of jobs beside the one in front, see crew/remarks.js.
    let ofJobs = !guarded && !by && !reviewed && this.ofJobs?.(text, { stopping, spoken, named: named || /\bbob\b/i.test(text) });
    if (ofJobs) ofJobs = await ofJobs;
    if (lost() || !this.active) return interrupted();
    if (ofJobs?.stop) return this.stopEverything();
    if (ofJobs) {
      if (ofJobs.told) this.say(text, ofJobs.told, { aside: this.agent.running });
      return ofJobs.rest ? this.submit(ofJobs.rest, { spoken, direct: source }) : undefined;
    }
    if (stopping) return this.answers.letGo(text) ? undefined : this.stopEverything(text);
    const pending = this.pendingPage;
    if (!by && pending && pending.request === this.request && searching(text)) {
      // A second utterance can be ready before the first launch resolves.
      // Only this dependent request waits, and only for that exact launch.
      await pending.done;
      if (lost() || !this.active || pending.epoch !== this.epoch || pending.request !== this.request || !this.last?.page || this.agent.approval || this.agent.running) return interrupted();
    }
    if (!reviewed && !by && !this.review?.current()?.review) {
      const preview = this.review?.match(text);
      if (preview) return this.review.begin(preview, { spoken, turn });
    }
    if (this.workspace && !by) {
      const cleanup = require('./workspace/phrases').parseCleanup(text);
      if (cleanup) {
        if (cleanup.text && this.agent.running) return this.enqueue(text);
        const { epoch } = this;
        const told = await this.workspace.request(cleanup.text);
        if (lost() || epoch !== this.epoch || !this.active) return interrupted();
        if (told) return this.say(text, told, { aside: this.agent.running });
        if (!cleanup.text) return;
        text = cleanup.text;
      }
    }
    // "Should I add it to your calendar?" A yes to that is the request itself.
    const offer = !guarded && !by && !this.agent.running && !(this.unread && GO_ON.test(text)) && openOffer(this.agent);
    if (!guarded) this.agent.offered = null;
    this.wasOffered = offer || null; // "how long would that take?" is about it, see parts/times.js
    let agreed = null; // they have said yes to it: what is done now is their own wish, as if they had said it
    if (offer) {
      const a = this.aimed?.(text) ? '' : offer.next ? toOffer(text) : classifyAnswer(text); // "no, skip the poem" is no answer to it, see parts/crew.js
      if (offer.next) this.agent.offers?.heard(offer, a);
      if (a === 'later') return this.say(text, { answer: 'Okay, another time.' });
      if (a === 'no') {
        if (/^(?:I heard|Did you mean)/.test(offer.question)) return this.say(text, { answer: 'Okay. What was it, then?' });
        this.agent.declined = (this.agent.declined || 0) + 1;
        offer.no?.(); // a question that is asked only once keeps the answer, see parts/programs.js
        this.agent.note(`They did not want what you offered: “${offer.question}”`);
        return this.say(text, { answer: 'Okay.' });
      }
      // It is all there and needs no words: a date, a list, an address. See parts/forward.js.
      if (a === 'yes' && offer.run) {
        this.agent.declined = 0;
        this.nextRequest();
        const { epoch } = this, told = await offer.run().catch((e) => ({ answer: `That didn’t work: ${String(e.message).replace(/[.\s]+$/, '')}.` }));
        return epoch === this.epoch && this.active ? this.say(text, told) : interrupted();
      }
      const one = offer.among && which(text, offer.among, alike); // "Word or WordPad?" "Word."
      if (one) text = one.text;
      else if (a === 'yes') (text = offer.request), (agreed = offer), (this.agent.declined = 0);
    }
    text = rightAtTheStart(text);
    this.seen = null; // look again
    if (!guarded && !by && !whole && !this.early.length) {
      // "Don't do anything until I say go", see talk/collect.js.
      const held = this.collects?.(text);
      if (held?.answer) return this.emit('asked', text, { spoken }), this.say(text, held, { aside: this.agent.running });
      if (held?.go) return this.together(held.go, { spoken, during, turn, direct: source });
      // "Put Sunday on it. No wait, Saturday was right. Leave it."
      const back = takenBack(text);
      if (back?.text) text = back.text;
      else if (back) return this.emit('asked', text, { spoken }), this.say(text, { answer: back.stays ? `Okay, ${back.stays} stays.` : 'Okay, I’ll leave it.' }, { aside: this.agent.running });
    }
    // "No, the timer", after "make it 20" went to the volume, see parts/hand.js.
    const other = !guarded && !by && !whole && !this.early.length && !this.agent.running && this.otherOne?.(text);
    if (other && other.every((p) => this.understand(p).complete || this.knows(p))) return this.together(other, { spoken, during, turn, direct: source });
    // "Wrong one": about what he has just done, see talk/wrong.js.
    const wrong = !guarded && !by && !this.early.length && this.wrong.hear(text, { spoken });
    if (wrong?.over) return;
    if (wrong?.answer) return this.emit('asked', text), this.nextRequest(), this.answer(text);
    const theirs = wrong?.teaches && text; // what parts/learned.js hears of it
    if (wrong) text = wrong.text;
    // "Take a note.": what should be in it, see talk/missing.js.
    const missing = !guarded && !by && !wrong && !this.early.length && this.missing.hear(text, { spoken });
    if (missing?.over) return;
    if (missing) text = missing.text;
    // Keep the levels of an explicit menu path together. A previous job,
    // correction, suggestion or queued instruction cannot name a live menu.
    const menu = this.uia && !whole && !this.early.length && !this.agent.running && !this.asked && text === original &&
      (source === 'typed' || source === 'spoken') && menuRoute(text, this.input);
    const each = !guarded && !by && !this.early.length && this.answers.beside() && this.answers.several(text, { spoken, during, turn, direct: source });
    if (each) return each;
    const amid = !guarded && !by && !whole && !this.early.length && this.agent.running && this.amid(text);
    if (amid) return this.sideBySide(amid, { spoken, during, turn, direct: source });
    let deep = false, full = '', also = ''; // full: all they said, when the reading has left something out; deep: it takes the model, whatever a part of it sounds like; also: what may be a second wish
    if (!menu && !whole && !this.early.length) {
      const read = this.reading(text);
      deep = !!read.deep;
      if (read.parts) return this.together(read.parts, { spoken, during, turn, by, heard, onDrawing, direct: source, also: read.ask });
      if (read.ask) also = read.ask;
      if (read.text !== text && isStop(read.text) && !(halt && idle)) return this.submit(read.text, { spoken, by, whole: true });
      if (halt && idle) deep = true; // nothing of his goes on, so they mean something else, and silence would say that it was done
      else {
        if (read.text !== text) full = text;
        text = read.text;
      }
    }
    this.emit('asked', theirs || text, { spoken, by });
    const following = this.last?.page && !this.last.page.invalid && !by && searching(text);
    if (this.last?.page && !following) this.last.page.invalid = true;
    this.said = { text, at: Date.now() };
    // They have corrected just this before, see parts/learned.js. The quick ways would do it wrong again.
    let taught = this.asked ? null : this.corrected?.(text);
    if (taught?.redo) [text, taught] = [taught.redo, null];
    this.agent.routines.hear(text);
    this.agent.browsers?.heard?.(text, { goingOn: !!(this.agent.running || this.asked || following) });
    const wasAsked = !guarded && this.asked, wasChat = !guarded && this.chatted;
    this.asked = this.chatted = false;
    this.nextRequest();
    // One question beside a job doesn't take the place of the one before it: both get their answer.
    const beside = !guarded && this.answers.beside() && this.answers.asks(text);
    if (turn && this.agent.running) turn.beside = true;
    this.by = by; // the task that asks for it, or nobody but the user
    const early = this.early;
    this.early = [];
    const due = !this.agent.running && !wasAsked && !early.length && sort(text);
    if (due?.kind === 'later') text = due.text; // "after that, open Spotify": there is nothing left to wait for
    if (!early.length) {
      const { request } = this;
      for (const skill of taught || deep || agreed?.leans ? [] : this.skillsFor(text, { wasAsked, spoken, heard: heard && !by && !submission && !reviewed, direct: agreed || theirWords(text, original) ? source : null, agreed: !!agreed, onDrawing })) {
        const over = this.answers.looking(text), told = await (async () => skill.run())().finally(() => setImmediate(over)).catch((e) => {
          if (submission) throw e;
          console.error('That did not work:', e);
          if (lost() || (request !== this.request && !beside) || !this.active) return true;
          if (whole) {
            const failed = interrupted('I couldn’t confirm that step. I stopped before the next one.');
            this.emit('caption', { kind: 'error', text: failed.reason });
            return failed;
          }
          // His own quick way failed. There is a longer one, so they need not ask twice.
          if (!this.agent.running && !wasAsked) {
            this.emit('caption', { kind: 'say', text: 'My quick way of doing that failed, so I’m doing it step by step.', stock: true });
            this.agent.note(`Bob's own quick way of doing this failed (${String(e.message).slice(0, 120)}). It may have done a part of it: look at what is there before you do anything twice`);
            return null;
          }
          this.emit('caption', { kind: 'error', text: `I couldn’t do “${titleOf(text)}”: something went wrong on my side. Say “try again”, or ask in other words.` });
          if (!this.agent.running) this.setState('ready'); // or he would seem to be at it for ever
          return true;
        });
        if (!this.active || lost()) return interrupted();
        if (request !== this.request && !beside) {
          // A separate request now owns the conversation. For a single
          // scheduled picture, Runner already follows Studio's 'made' event
          // and bill through completion, failure or replacement. Don't speak
          // over the user or mark that work interrupted just for losing focus.
          if (by && !guarded && told?.spent?.picture && told.spent.by === by) return;
          return interrupted();
        }
        if (told?.past) return this.answer(text, told); // about what he has just said or found, see parts/just-now.js
        if (told?.given) return beside ? void this.answers.ask(text, { given: told.given, sources: told.sources, turn }) : this.answer(text, told);
        if (told?.local || unsuccessful(told)) {
          if (!told.local && told.answer) this.say(text, told, { aside: this.agent.running });
          else if (!this.agent.running) this.setState('ready');
          return told;
        }
        if (told !== null && told !== undefined && !skill.weak && !this.agent.running) this.wrong.after({ how: 'said', text, spoken });
        if (told && also) this.offerNext(also, told);
        if (told) return told === true ? undefined : this.say(text, skill.own ? { ...told, other: true } : told, { aside: this.agent.running }); // true: it has said what there was to say
      }
    }
    // "Where did my toolbar go, it was there a minute ago, bring it back": the reading was for something that is done here. As nobody
    // here has done it, whoever answers now hears the sentence as it was said, and not what was left of it.
    if (full && due?.kind === 'later') full = '';
    if (this.agent.running) {
      const handled = !early.length && this.quick(text, { spoken, aside: true, turn });
      if (handled && (await handled)) return;
      if (lost() || !this.active) return interrupted();
      if (full) text = full;
      const heard = !this.during.unsure(text) && this.jobs.hear(text, { turn });
      if (heard && (await heard)) return;
      if (lost() || !this.active) return interrupted();
      if (!this.agent.running) return beside && this.chat ? void this.answer(text) : void this.work(text); // it has ended meanwhile
      await this.during.hear(text, { turn, spoken });
      return;
    }
    const unanswered = this.answering && !this.answering.began ? this.answering.question : '';
    this.answering?.abort();
    const handled = !early.length && !deep && !agreed?.leans && this.quick(text, { spoken, wasAsked, wasChat, wait: guarded, full });
    if (handled) {
      const result = await handled;
      if (result) return unsuccessful(result) ? result : undefined;
    }
    if (lost() || !this.active) return interrupted();
    const again = !early.length && !wasAsked && this.jobs.again(text);
    if (again && (await again)) return;
    if (lost() || !this.active) return interrupted();

    return this.shortcuts(text, { early, spoken, wasAsked, unanswered, taught, guarded, submission, lost, menu: !taught && text === original && menu, leans: agreed?.leans, full });
  }

  async shortcuts(text, { early, spoken, wasAsked, unanswered, taught, guarded, submission, lost, localPlan, menu, leans, full = '' }) {
    if (unanswered) this.agent.note(`Just before this they asked “${unanswered}” and have not had an answer. Answer it as well, even if what follows was not meant for you, unless it replaces the question`);
    this.screen.followCursor();
    if (!early.length) this.emit('caption', { kind: 'clear' });
    const { steps, complete, hint } = localPlan || (menu || leans ? { steps: [] } : this.understand(text)), previous = localPlan ? null : this.last;
    this.last = null;
    // Leave out what was already started mid-sentence.
    const begun = [...early];
    const todo = steps.map((s) => {
      const i = begun.findIndex((b) => b.id === s.id);
      const [b] = i < 0 ? [] : begun.splice(i, 1);
      return b ? b.ahead && rest(s, b) : s;
    }).filter(Boolean);
    const { epoch, request } = this;
    const job = todo.length ? this.run(todo, { more: !complete, previous }) : { done: [] };
    const opening = complete && siteOf(steps.at(-1));
    const finished = early.length ? Promise.all([job, ...early.map((s) => s.done)]) : job;
    if (opening) this.pendingPage = { epoch, request, done: finished };
    const [ran, ...started] = early.length ? await finished : [todo.length ? await job : job];
    if (this.pendingPage?.request === request) this.pendingPage = null;
    if (epoch !== this.epoch || !this.active || lost()) return interrupted();
    if (ran.changed) {
      if (guarded) {
        this.setState('ready');
        return interrupted('The active tab changed before I could finish.');
      }
      return request === this.request ? this.missing.where(text, ran.changed) : undefined;
    }
    if (ran.refused || ran.pushedBack) {
      // They said no. The model must not try it another way.
      if (ran.pushedBack) this.emit('local-caption', { kind: 'error', text: ran.error, read: spoken });
      else if (!ran.why) this.emit('caption', { kind: 'done', text: 'Okay, I won’t.' });
      if (!this.agent.running) this.setState('ready');
      return interrupted(ran.refused ? 'Canceled.' : 'The target could not be verified.');
    }

    const done = [...early.filter((s, i) => started[i] && !s.part), ...ran.done];
    const failed = ran.error || (started.includes(false) && 'one of the first steps did not work');
    if (failed && guarded) {
      const result = interrupted('I couldn’t confirm the shortcut. Check what changed before trying again.');
      if (!submission) this.emit('caption', { kind: 'error', text: result.reason });
      if (!this.agent.running) this.setState('ready');
      return result;
    }
    if ((complete || done.at(-1)?.leftOpen || done.at(-1)?.kind === 'nothing') && !failed) {
      const page = done.at(-1), target = page?.opened || (page?.kind === 'open' && page.target);
      if (request === this.request) {
        this.last = { steps: done, text, at: Date.now() };
        if (opening) this.last.page = landing(page, this.input.listWindows().find((w) => w.front), this.agent.openedIn);
      }
      this.names = [...new Set([...done.map((s) => s.title || s.app?.name || s.name).filter((n) => typeof n === 'string').reverse(), ...this.names])].slice(0, 12);
      this.agent.note(`Bob already did this instantly: ${done.map((s) => s.note).join('; ')}`);
      this.agent.remember('user', text);
      this.agent.remember('bob', done.map((s) => s.note).join('; '));
      this.jobs.instant();
      this.wrong.after({ how: 'instant', text, spoken, notes: done.map((s) => s.note), step: done.at(-1) });
      this.emit('instant', { text, steps: done });
      const success = done.length > 0 && done.every((s) => s.kind !== 'nothing' && !s.leftOpen);
      this.emit('caption', { kind: 'done', ...(success && { success }), text: [done.at(-1)?.answer || `${phrase(done.map((s) => s.note))}${whereShot(done)}`, this.learnt?.()].filter(Boolean).join(' '), voice: done.at(-1)?.answer || '' });
      this.lastTalk = Date.now();
      this.setState('ready');
      if (!success) return interrupted(page?.leftOpen ? 'The app is waiting for your answer.' : 'No action was taken.');
      if (!localPlan && request === this.request && target && target.startsWith('http')) this.clearTheWay({ target, browser: page.browser }, text);
      return;
    }
    if (localPlan) return interrupted('I couldn’t finish this local shortcut.');
    if (full) text = full; // what is left is for the model
    // Nothing tells that it is for him, and it has been quiet between them: asking that costs a fiftieth of a picture and an answer.
    if (spoken && !done.length && !early.length && !ran.error && !wasAsked && !unanswered && !taught && doubtful(text, Date.now() - Math.max(this.lastTalk || 0, this.agent.repliedAt || 0), TALKING_MS)) {
      const { request } = this, his = await this.forHim.ask(this.agent, text);
      if (epoch !== this.epoch || request !== this.request || !this.active || lost()) return interrupted();
      if (!his) {
        this.emit('caption', { kind: 'clear' });
        this.emit('overheard');
        if (!this.agent.running) this.setState('ready');
        return interrupted('I wasn’t sure that request was for me.');
      }
    }
    // The same wish in words that are known here costs a twentieth of a picture and an answer, see parts/plainly.js.
    if (this.inPlainWords && !done.length && !early.length && !ran.error && !guarded && !wasAsked && !unanswered && !taught && !menu && !this.agent.running && !this.agent.approval && !this.by && !this.jobs.carriesOn(text) && !this.agent.routines.ready(text, { place: placeOf(this.agent.front()), title: this.input.foregroundTitle() })) {
      this.setState('thinking', 'Thinking');
      this.head.come(text, { sure: false }); // the picture is taken meanwhile, for when the words are of no use
      this.head.meant(text);
      const { request } = this, lines = await this.inPlainWords(text);
      if (epoch !== this.epoch || request !== this.request || !this.active || lost()) return interrupted();
      if (lines) return this.together(lines, { spoken });
    }
    if (done.length) this.agent.note(`Bob has already done the first part of this request: ${done.map((s) => s.note).join('; ')}. Do not repeat it, carry on from there; a new window may still be loading${done.some((s) => s.kind === 'screenshot') ? `. The screenshot is on the clipboard, ready to paste with ctrl+v.${shown.note(done.findLast((s) => s.kind === 'screenshot').shows || { all: [] })}` : ''}`);
    else if (hint) this.agent.note(`Bob’s own first guess, which may be wrong: ${hint}`);
    if (ran.error) this.agent.note(`A shortcut for the next part did not work: ${ran.error}. Do it the normal way`);
    this.work(text, { fresh: !done.length && !ran.error, reply: wasAsked, menu, begun: (!ran.error && openings(done)) || undefined, had: done.map((s) => s.note).join('\n') });
  }

  /** What the model is told with a request about what went before: a way that has worked, a job they have shown him. */
  notesFor(text, last = this.goodJob()) {
    const { agent } = this;
    return [this.jobs.pauseNote(text) || agent.routines.hint(text, last), agent.taught?.(text)].filter(Boolean);
  }

  /** The last job, when it went well and is not long ago. */
  goodJob() {
    const { last } = this.jobs;
    return last?.good && !last.stale && Date.now() - last.at < 30 * 60e3 ? last.text : '';
  }

  /**
   * Where a sentence will go once they are certainly done, by the same questions as in accept(), of which none changes anything.
   * @param leans also what only means something after what was said before
   * @returns 'ask' for the model's knowledge, 'desk' for the model with the screen, or '' for all that is done here or needs a closer look
   */
  foresee(text, { leans = false } = {}) {
    return this.weigh(() => {
      const { agent, jobs } = this;
      if (agent.running || agent.approval || agent.offered || this.asked || this.early.length || this.busy > 0 || this.scribe?.on || this.live?.line || this.pendingPage || this.wrong.open || this.missing.open) return '';
      if (isStop(text) || rightAtTheStart(text) !== text || this.answers.beside() || this.corrected?.(text) || jobs.carriesOn(text)) return '';
      const read = this.reading(text);
      if (read.parts || read.deep || read.text !== text || this.skillFor(text) || this.understand(text).steps.length) return '';
      if (smallTalk(text) || sums(text) || facts(text) || pardon(text) || (this.weather && weatherQuestion(text)) || refused(text)) return '';
      if (this.chat && (!hasDeeds(text) || isTold(text)) && isQuestion(text, { after: this.chatted }) && !this.asksFront(text)) return 'ask';
      if ((!leans && LEANS.test(text)) || clicksOf(text).length || agent.routines.list.length && this.knownRoute(text) || doubtful(text, Date.now() - Math.max(this.lastTalk || 0, agent.repliedAt || 0), TALKING_MS)) return '';
      return 'desk';
    });
  }

  /** Whether a way that has proven itself does it, without the model. Looking changes nothing. */
  knownRoute(text) {
    const { routines } = this.agent, { recent } = routines;
    const way = routines.ready(text, { place: placeOf(this.agent.front()), title: this.input.foregroundTitle(), last: this.goodJob() });
    routines.recent = recent;
    return !!way;
  }

  /**
   * Hands a request to the agent: along a route that has proven itself, or else through the model.
   * @param fresh false when part of it is done already
   * @param begun what was opened for it already, as lines, when that was all  @param had what was done for it already, in words
   * @param reply true when it answers a question of Bob's, so that it means nothing by itself
   */
  work(text, { fresh = true, reply = false, menu = null, begun, had = '', cleared = false } = {}) {
    const { agent } = this;
    if (!cleared && !reply && this.jobs.asksFirst?.(text, () => this.work(text, { fresh, menu, begun, had, cleared: true }))) return; // over the limit they have set, see parts/times.js
    const taught = this.corrected?.(text);
    const last = this.goodJob();
    const way = () => agent.routines.ready(text, { place: placeOf(agent.front()), title: this.input.foregroundTitle(), last, begun });
    const known = !reply && (fresh ? (taught ? this.wayFor(text) : menu || way()) : begun && !taught && way());
    // "Click Save" takes no thinking: he presses it by name. If there is no such thing, or two, the model looks.
    const clicks = !known && fresh && !reply && this.uia ? clicksOf(text) : [];
    this.jobs.begin(known?.whole || text, { known: !!(known || clicks.length), reply, begun });
    if (known) return agent.follow(had ? { ...known, before: had } : known);
    if (clicks.length) return agent.follow({ text, lines: clicks.map((n) => `press ${n}`), done: clicks.length > 1 ? 'All clicked.' : `Clicked ${clicks[0]}.`, how: 'by the names they gave' });
    if (!reply) this.notesFor(text, last).forEach((n) => agent.note(n));
    agent.send(text, { goingOn: reply || this.jobs.carriesOn(text), before: had });
  }

  // --- quick answers ------------------------------------------------------
  /**
   * Answers what needs no hands: greetings, sums, the weather, general questions.
   * @param aside true while a job is running, which such an answer must not disturb
   * @returns true when it has been dealt with (or a promise of that, for the weather)
   */
  quick(text, { spoken, aside = false, wasAsked = false, wasChat = false, wait = false, turn = null, full = '' }) {
    const now = Date.now();
    if (pardon(text) && !wasAsked) {
      if (this.lastLine) this.say(text, { answer: this.lastLine, voice: this.lastVoice, thread: null }, { aside }); // the same words, so that they have been made already
      else if (aside) return false;
      else this.say(text, { answer: 'I hadn’t said anything yet.' });
      return true;
    }
    // A greeting nobody addressed to Bob may be for someone in the room, so the model decides.
    const forBob = !spoken || /\b(?:bob|skydive)\b/i.test(text) || now - this.lastTalk < TALKING_MS;
    const chat = smallTalk(text, { recent: now - this.lastTalk < TALKING_MS, busy: aside });
    const sum = !wasAsked && sums(text);
    const ready = !wasAsked && ((chat && forBob && chat) || sum || facts(text, { spoken }));
    if (ready) {
      if (ready !== chat) this.answered = { text, answer: ready.answer, kind: sum && ready === sum ? 'sum' : 'fact', at: now, request: this.request };
      this.say(text, ready, { stock: !!chat, aside });
      if (ready !== chat && !aside) this.wrong.after({ how: 'chat', text, spoken, exact: ready.answer, sum: ready === sum });
      return true;
    }
    const sky = this.weather && weatherQuestion(text, { forBob });
    if (sky) {
      this.answered = { text, kind: 'sky', place: sky.place, when: sky.when, at: now, request: this.request };
      return this.sky(text, sky, aside, wait);
    }
    if (aside || wasAsked || !this.chat) return false;
    if (full) text = full;
    // "Don't open Chrome", with nothing going on: there is nothing to do, and that takes no model.
    const not = refused(text);
    if (not && !this.last && this.knows(not, true)) {
      this.say(text, { answer: 'Okay, I won’t.' });
      return wait ? interrupted('No action was requested.') : true;
    }
    if ((hasDeeds(text) && !isTold(text)) || !(chat || isQuestion(text, { after: wasChat })) || plan(text, this.env).steps.length || this.asksFront(text)) return false;
    const pending = !wait && this.answers.beside() ? this.answers.ask(text, { turn }) : this.answer(text); // work behind the windows is something larger, too
    return wait ? Promise.resolve(pending).then((r) => r || true) : true;
  }

  /** A question whose answer stands in the window in front goes to the model that sees it. */
  asksFront(text) {
    if (/^(?:(?:so|and|ok|okay),? )?(?:what|how (?:many|much))\b.{0,40}\bleft\b/i.test(text) && this.jobs.cleared?.()) return true; // it has to be looked at
    const front = this.env?.front?.();
    return !!front?.title && !isPrivate(front.title) && aboutFront(text, pageTitle(front.title) || front.title);
  }

  async sky(text, question, aside, wait) {
    const { epoch, request } = this, over = this.answers.looking(text);
    if (!aside) this.setState('thinking', 'Checking the weather');
    const report = await this.weather.answer(question).catch((e) => void console.error('Weather:', e.message)).finally(() => setImmediate(over));
    if (epoch !== this.epoch || (request !== this.request && !aside) || !this.active) return wait ? interrupted() : true;
    if (report) this.say(text, report, { aside });
    else if (aside) return false;
    else if (wait) return (await this.answer(text)) || true;
    else this.answer(text); // the model can search the web for it
    return true;
  }

  /** Shows and speaks an answer that is already complete. `common`: what is spoken says nothing about anyone, and will be said again. */
  say(question, { answer, card, acts, mood, voice, spent, by, known, common = false, other = false, thread }, { stock = false, aside = false } = {}) {
    this.lastTalk = Date.now();
    if (!(stock || common)) [answer, voice] = this.opener.next(answer, voice);
    this.told(question, known || answer, { other }); // `other`: it was about another job, which the one in front need not hear of; `known`: what the model is told instead of words that came from outside, such as a mail
    const its = stock ? thread : this.answers.here(question, { answer, thread, spent, card });
    if (answer) this.emit('caption', { kind: 'done', text: answer, card, mood, stock: stock || common, voice, ...(its ? { thread: its.id } : {}), ...(acts ? { acts } : {}), ...(spent ? { spent } : {}), ...(by === undefined ? {} : { by }), ...(aside ? { aside: true } : {}) });
    if (!aside && !this.agent.running) this.setState('ready');
  }

  /** Lets the model know later what was said without it. */
  told(question, answer, { other = false } = {}) {
    this.unread = null;
    this.jobs.talked();
    this.agent.remember('user', question);
    this.agent.remember('bob', answer);
    if (this.agent.running) return other || this.agent.toldBeside(question, answer);
    if (this.agent.previousId) this.agent.completedAnswer(question, answer);
  }

  /**
   * A question for the model's knowledge. It is spoken sentence by sentence as it is written.
   * @param given passages from the user's documents that it is about
   * @param past what was said or made before, when that is known better than by the last lines of the talk; `on` is that thing
   */
  async answer(text, { given = '', past, on = null } = {}) {
    this.answering?.abort();
    const ctl = (this.answering = Object.assign(new AbortController(), { hushed: false, began: false, question: text }));
    const { signal } = ctl, by = this.by || null, submission = this.jobs.submitting();
    const session = this.agent.thrift?.session;
    if (submission) submission.answering = ctl;
    const stale = () => signal.aborted || (submission && submission !== this.jobs.starting);
    this.busy = (this.busy || 0) + 1;
    this.emit('caption', { kind: 'clear' });
    this.setState('thinking', 'Thinking');
    let next = null, heard = 0;
    const whole = this.settings.get('readAll') || ALL_OF_IT.test(text) || ['crisis', 'danger'].includes(serious(text)), more = [], most = weighs(text) ? ADVICE : ALOUD;
    // A step may be offered after advice, as after a job. Not while something else goes on, and not where nobody is there to answer.
    const free = () => !by && !given && !this.agent.running && !this.agent.approval && !this.agent.offered && !this.asked && !this.answers.beside() && !!this.agent.offers?.may('');
    if (!this.agent.running) this.agent.halted = false; // an earlier stop is over
    try {
      if (!(await this.agent.withinBudget())) return interrupted('The spending limit prevented an answer.');
      if (stale()) return interrupted();
      const { outcome, text: reply, next: step, sources } = await this.chat.ask(text, {
        signal, offers: free(),
        authorize: () => !stale() && (this.agent.spent < this.agent.limit || this.agent.withinBudget()),
        beforeSend: () => this.agent.checkBudget(),
        onText: (t) => {
          if (stale()) return;
          ctl.began = true;
          this.emit('caption', { kind: 'stream', text: t });
        },
        onSentence: (t, first) => {
          if (stale()) return;
          // He begins, and the rest is there to be read. "Go on" has him read it.
          if (!whole && !first && (more.length || heard + t.length > most)) return void more.push(t);
          heard += t.length;
          if (!ctl.hushed) this.emit('speak', { text: t, more: !first });
        },
        onCost: (usd, kind) => this.addCost(usd, true, by, kind, session),
        given, past,
      });
      if (stale()) return interrupted();
      if (outcome === 'screen' && given) this.agent.note('The first passages found in their documents did not answer this. Try `docs` with other words, or look where else it may be');
      if (outcome === 'answered') {
        if (!reply?.trim()) {
          const failure = interrupted('I didn’t receive an answer. Please try again.');
          this.emit('caption', { kind: 'error', text: failure.reason, by });
          return failure;
        }
        const offer = step && free() && this.agent.offers.may(step) ? { ...asQuestion(step), next: true, at: Date.now() } : (free() && this.larger?.(text)) || null;
        if (offer) (this.agent.offered = offer), this.agent.offers.made();
        this.told(text, offer ? `${reply} ${offer.question}` : reply);
        this.lastTalk = Date.now();
        this.chatted = true;
        if (!by && !given) this.emit('answered', { text, answer: reply, sources, on });
        this.wrong.after({ how: 'chat', text });
        const rest = more.join(' '), left = rest.length > LITTLE && !ctl.hushed && this.voice?.mode?.() !== 'off';
        if (left) {
          this.emit('speak', { text: 'The rest is on your screen.', more: true, stock: true });
          this.unread = { text: rest, at: Date.now() };
        } else if (rest && !ctl.hushed) this.emit('speak', { text: rest, more: true });
        if (offer && !ctl.hushed) this.emit('speak', { text: offer.question, more: true });
        this.emit('caption', { kind: 'done', text: offer ? `${reply} ${offer.question}` : reply, voice: '', by, ...(left ? { acts: [{ label: 'Read me the rest', send: 'island:readon' }] } : {}) });
      } else if (outcome === 'screen') next = text;
      else {
        this.emit('caption', { kind: 'clear' });
        this.emit('overheard');
        return interrupted('I couldn’t confirm an answer.');
      }
    } catch (e) {
      if (stale()) return interrupted();
      if (e.code === 'budget' && e.declined) return interrupted('The spending limit prevented an answer.');
      // A service failure says nothing about screen intent. Only an
      // explicit SCREEN response can send a question to the desktop agent.
      this.fail(e, by, { title: titleOf(text), question: true });
      return interrupted('I couldn’t get an answer.');
    } finally {
      this.busy--;
      if (submission?.answering === ctl) delete submission.answering;
      if (this.answering === ctl) {
        this.answering = null;
        if (!next && ['thinking', 'asking'].includes(this.state) && !this.agent.running) this.setState('ready');
      }
    }
    if (next) this.agent.running ? this.agent.send(next) : this.work(next);
  }

  /** The part of the last long answer that was only shown. @returns whether there is one */
  readOn({ look = false } = {}) {
    const { unread } = this;
    if (!unread || Date.now() - unread.at > READ_ON_MS) return false;
    if (look) return true;
    this.unread = null;
    this.lastTalk = Date.now();
    let rest = unread.text, first = true;
    for (let m; (m = SENTENCE.exec(rest)); rest = rest.slice(m[0].length), first = false) this.emit('speak', { text: m[0].trim(), more: !first });
    if (rest.trim()) this.emit('speak', { text: rest.trim(), more: !first });
    return true;
  }

  /**
   * After opening a page: if a sign-in, profile or consent screen turned up
   * instead, step past it, and call in the model when that isn't enough.
   */
  async clearTheWay(step, text) {
    const { epoch, request } = this;
    const current = () => this.active && epoch === this.epoch && request === this.request && !this.agent.running;
    const { signal } = (this.clearing = new AbortController());
    // The word that tells the page has come up: "youtube", "bbc", and for Google's own pages "docs" or "gmail".
    const host = new URL(step.target).hostname.replace(/^www\./, '').split('.');
    const site = host.at(-2) === 'google' && host.length > 2 ? host[0].replace(/^mail$/, 'gmail') : host.reduce((a, b) => (b.length > a.length ? b : a));
    const front = () => this.input.listWindows().find((w) => w.front);
    const pressed = {}; // by name: a welcome may have several pages, each with a way out of its own
    let blocked = 0, presses = 0, misses = 0, stuck = false; // such a screen can take seconds to be ready: Chrome's has its buttons late, and lets a press go by until then
    for (let end = Date.now() + 9000; Date.now() < end; ) {
      await sleep(200);
      if (!current()) return;
      const w = front();
      if (!w || !isBrowser(w)) continue;
      const title = w.title.trim().replace(SUFFIX, '');
      const wall = IN_THE_WAY.test(title);
      if (this.last?.page && onSite(w, this.last.page.site)) this.last.page.ready = true;
      if (!wall && title.toLowerCase().includes(site)) return;
      if (!wall && !WELCOME.test(title)) {
        blocked = 0;
        continue;
      }
      if (++blocked < 4) continue;
      if (!stuck && presses < 6 && misses < 4) {
        try {
          const hit = await this.agent.findNamed(WAY_OUT, signal, { tries: 2, exact: true }); // whole names only: "Skip", never "Skip trial and subscribe"
          if (!current()) return;
          if ((pressed[hit.name] = (pressed[hit.name] || 0) + 1) > 2) {
            stuck = true;
            continue;
          }
          if (pressed[hit.name] === 1 && presses) end += 3000;
          await this.agent.vet(`Pressing “${hit.name}”`);
          if (!current()) return;
          if (!presses++) this.emit('caption', { kind: 'say', text: 'Skipping the sign-in screen.', stock: true });
          blocked = 0;
          await this.input.click(hit.x, hit.y, { signal, sure: () => aim.stillThere(this.agent, hit, hit) }); // or else it is pressed on the page that has come up
          continue;
        } catch (e) {
          if (e.refused || e.name === 'Aborted') return; // a no, a stop, or the user took the mouse
          misses++;
        }
        if (!current()) return;
        if (misses < 4) continue;
      }
      this.agent.note(`Bob opened ${step.target}${step.browser ? ` in ${step.browser}` : ''}, but a screen titled “${w.title.slice(0, 80)}” is in the way. Get past it so that the user ends up on the page they asked for, then finish with done`);
      return this.work(text, { fresh: false });
    }
  }

  /** Runs shortcuts one after another. Stops at the first that fails. */
  run(steps, { early = false, more = false, previous = null } = {}) {
    const epoch = this.epoch;
    this.busy = (this.busy || 0) + 1;
    const job = this.chain.then(async () => {
      const done = [];
      this.input.hurry?.(true);
      try {
        // One short line for the whole chain, said as the work begins.
        const spoken = steps.filter((s) => s.doing);
        if (spoken.length && epoch === this.epoch && this.active) {
          const line = `${phrase(spoken.map((s) => s.doing))}.`;
          this.emit('caption', { kind: 'say', along: true, text: line, stock: spoken.every((s) => s.app || s.kind === 'screenshot' || (s.kind === 'paste' && !s.into)) });
        }
        for (const [i, step] of steps.entries()) {
          if (epoch !== this.epoch || !this.active) return { done, error: 'stopped' };
          this.setState('acting', step.doing || step.note || 'On it');
          if (steps[i + 1]) this.screen.mark?.();
          if (step.followSearch && previous?.page && !stillThere(previous, this.input.listWindows().find((w) => w.front))) return { done, changed: step.query };
          await this.perform(step);
          done.push(step);
          if (step.leftOpen || step.kind === 'nothing') break;
          const next = steps[i + 1];
          // A window that just opened has to arrive before the next step can use it.
          if (next && next.kind !== 'open' && ['open', 'focus'].includes(step.kind)) await this.screen.settle({ quiet: 150, max: 3000, expectChange: step.kind === 'open' });
        }
        return { done };
      } catch (e) {
        return { done, error: e.message, refused: e.refused, why: e.why, pushedBack: e.pushedBack };
      } finally {
        this.busy--;
        this.input.hurry?.(false);
        if (early && this.active && !this.agent.running && !more) this.setState('ready');
      }
    });
    this.chain = job.catch(() => {});
    return job;
  }

  bring(id) {
    return this.agent.bring(id);
  }

  /** The browser a tab command is about, brought to the front if it isn't already. */
  async browser({ browser: named, files, combo } = {}) {
    const list = this.input.listWindows();
    const front = list.find((w) => w.front);
    if (named && named !== 'browser') {
      const wanted = findWindow(list, named, true);
      if (!wanted) throw new Error(`${named} is not open`);
      if (!wanted.front) await this.bring(wanted.id);
      return wanted;
    }
    if (front && (isBrowser(front) || (files && !named && /^(explorer|notepad)$/.test(front.exe)))) return front;
    // Which tab "the tab" is, from inside another app, takes eyes.
    if (combo === 'ctrl+w' && !named && front) throw new Error('the window in front has no tabs that a shortcut could close');
    const exe = this.agent.browsers?.wantedExe?.();
    const w = (exe && list.find((x) => x.exe === exe)) || list.find(isBrowser);
    if (!w) throw new Error('no browser is open');
    await this.bring(w.id);
    return w;
  }

  /** Waits for the window of a program that was just started, and makes sure that it is in front. */
  async arrived(name, still) {
    for (const end = Date.now() + 5000; Date.now() < end; await sleep(100)) {
      still();
      const w = findWindow(this.input.listWindows(), name, true);
      if (w) return w.front ? undefined : this.bring(w.id);
    }
    throw new Error(`${name} is taking long to open`);
  }

  /** @param asks what its question says, and `id` the window: whether to save goes on to them as a question of his own, see parts/unsaved.js */
  leftOpen(step, name, asks = '', id = 0) {
    step.leftOpen = true;
    step.note = step.answer = this.asksToSave?.(name, asks, id) || `${name || 'It'} is still open, because it wants to know something first. Have a look.`;
  }

  /** How loud it is before he changes it, so that it can go back to that. Undefined when Windows does not say so at once. */
  async loudness() {
    const got = await Promise.race([Promise.resolve(this.uia?.sound?.()).catch(() => null), sleep(400)]);
    return Number.isFinite(got?.level) ? Math.round(got.level) : undefined;
  }

  async perform(step) {
    const { input } = this;
    const checkAccess = () => {
      if (this.agent.assistPrivate?.()) throw Object.assign(new Error('Administrator access stopped. Check the window.'), { pushedBack: true });
    };
    checkAccess();
    this.review?.checkTarget?.();
    this.hearsBefore?.(step); // how loud it was before, see parts/around.js
    this.seen = null;
    // A stop counts from here on, whatever this is waiting for.
    const { epoch, stopped: { signal } } = this;
    const still = () => {
      if (epoch !== this.epoch) throw new Error('stopped');
      checkAccess();
    };
    const press = async (combo, times = 1) => {
      const keys = combo.split('+');
      // Each Enter lands on something else, so each is looked at; the rest is one question, with the number in it.
      const each = /^(?:enter|return|space)$/.test(keys.at(-1));
      for (let i = 0; i < times; i++) {
        if (!i || each) await this.agent.vet({ op: 'key', combos: Array(each ? 1 : times).fill(keys) }, signal);
        still();
        await input.combo(keys, signal);
        keyed(this.agent, keys);
        if (/^(enter|return)$/.test(keys.at(-1))) this.agent.typed = '';
      }
    };
    // Letters that are a command to a video are text to a search box, and the other way round.
    if (step.field || step.unfield) {
      const editable = await this.uia?.focusedIsEditable();
      if (step.unfield && editable === true) throw new Error('a text box has the cursor, so the keys of the video player would be typed into it');
      if (step.field && editable === false) throw new Error('the cursor is not in the text');
    }
    if (step.of) await this.arrived(step.of, still);
    still();
    if (step.kind === 'desk') {
      await this.agent.vet(step.doing);
      still();
      return this.desk.perform(step); // see parts/desk.js
    }
    if (['tab', 'close', 'dismiss', 'window', 'scroll', 'volume', 'brightness', 'keys', 'zoom', 'media', 'lock'].includes(step.kind)) {
      await this.agent.vet(step.doing || step.note);
      still();
    }
    // The player's own button says what it does; a media key only turns things over. See parts/music.js.
    if (step.media && (step.kind === 'media' || this.settings.get('approval') !== 'always') && (await this.music?.perform(step))) return;
    if (step.kind === 'media') throw new Error('Windows does not say what is playing');
    if (step.kind === 'keys' || step.kind === 'zoom') {
      const w = (step.tab || step.kind === 'zoom') && (await this.browser(step));
      const zoom = step.kind === 'zoom' && zoomTo(step.level, w.exe);
      for (const combo of zoom ? zoom.combos : step.combos) {
        still();
        // They have said yes to the whole of it already when everything has to be asked.
        if (this.settings.get('approval') === 'always') {
          const keys = combo.split('+');
          if (this.agent.runEnter(keys)) await this.agent.guardRunSubmit(signal, { combo: keys });
          still();
          await input.combo(keys, signal);
        } else await press(combo);
        if (combo === 'alt+d') await sleep(80); // the address bar takes a moment to take the cursor
      }
      if (zoom) step.note = `Zoomed to about ${zoom.level}%`;
    } else if (step.kind === 'volume') {
      step.was = await this.loudness();
      still();
      // "Turn it up to eleven" is a saying, and eleven percent would be quieter. Otherwise the figure counts, and he says that it went the other way.
      if (step.way && Number.isFinite(step.was) && step.was >= 0 && (step.way === 'up' ? step.level < step.was : step.level > step.was)) {
        if (step.way === 'up' && step.level === 11) {
          step.level = Math.max(step.was, Math.min(80, step.was + 30));
          step.note = `Volume at ${step.level}%. Eleven percent would have been quieter`;
        } else step.note = `Volume at ${step.level}%. It was ${step.was}% before`;
      }
      // Without Windows' own control: all the way down, then up. One press is two percent.
      if (!this.system.setVolume(step.level)) {
        for (let i = 0; i < 50 + Math.round(step.level / 2); i++) {
          still();
          await input.combo([i < 50 ? 'volumedown' : 'volumeup'], signal);
        }
      }
    } else if (step.kind === 'lock') {
      if (!this.system.lock?.()) throw new Error('Windows would not lock itself');
    } else if (step.kind === 'battery') {
      const b = this.system.battery?.();
      if (!b) throw new Error('Windows does not say how full the battery is');
      step.note = step.answer = b.none ? 'This PC has no battery, it runs on mains power.' : `${b.level}%${b.charging ? ', and charging' : b.minutes ? `, about ${b.minutes >= 90 ? `${Math.round(b.minutes / 60)} hours` : `${b.minutes} minutes`} left` : ''}.`;
    } else if (step.kind === 'brightness') {
      const level = await this.system.setBrightness(step);
      if (level === false) throw new Error('this screen does not let Windows change its brightness; the display settings or the buttons on the monitor might');
      step.note = `Brightness at ${level}%`;
    } else if (step.kind === 'key') {
      if (step.launcher) {
        const keys = step.combo.split('+');
        // Reusing a focused field needs no click or key. If an approval
        // opens on the way, check again before sending a toggle shortcut.
        if (!launcherInFront(input, step.launcher)) {
          await this.agent.vet({ op: 'key', combos: [keys] }, signal);
          still();
          if (!launcherInFront(input, step.launcher)) return input.combo(keys, signal);
        }
        const field = await activeLauncher(this.agent, step.launcher, signal);
        still();
        if (!field) throw Object.assign(new Error('The window changed before I could verify it.'), { pushedBack: true });
        step.note = step.answer = field.run ? 'Run is open. The Open field has the keyboard.' : 'Windows Search is open and ready for typing.';
        return;
      }
      // The key only turns it over, so muting twice would bring the sound back.
      if (step.mute !== undefined && this.settings.get('approval') !== 'always' && this.system.setMuted(step.mute)) return;
      if (/^volume(?:up|down)$/.test(step.combo)) step.was = await this.loudness(), still();
      if (step.tab) {
        const w = await this.browser(step);
        if (step.combo === 'ctrl+shift+n' && w.exe === 'firefox') return press('ctrl+shift+p');
        if (await tabStep(this, step, w, signal, still)) return;
      }
      const front = step.page && input.listWindows().find((w) => w.front);
      if (front && !isBrowser(front) && front.exe !== 'explorer') throw new Error('that shortcut means something else in this app');
      // Alt+F4 on the bare desktop opens the shutdown dialog.
      if (step.combo === 'alt+f4' && /^(Program Manager)?$/.test(input.foregroundTitle())) throw new Error('no window is in front');
      still();
      const w = step.combo === 'alt+f4' && input.listWindows().find((x) => x.front);
      if (w) {
        // The keys go to whatever has the keyboard, which need not be this window, and nothing tells whether it went.
        await this.agent.vet({ op: 'key', combos: [['alt', 'f4']] });
        const r = await this.agent.shut(w, signal);
        if (r.asks) this.leftOpen(step, r.name, r.asks, w.id);
        else step.shut = r.name;
        return;
      }
      await press(step.combo, step.repeat);
    } else if (step.kind === 'tab') {
      const closing = step.act === 'close';
      if (closing && (await tabStep(this, step, null, signal, still))) return;
      try {
        await this.agent.goToTab(step.name, { closing, site: !!step.orOpen, whole: closing || step.guess, signal });
      } catch (e) {
        still();
        if (e.many && (await whichTab(this, step))) return;
        if (!step.orOpen || e.name === 'Aborted' || e.refused) throw e;
        await this.agent.open(step.orOpen, null, signal);
        step.opened = step.orOpen;
        step.note = `Opened ${step.title}`;
      }
    } else if (step.kind === 'folder') {
      await this.agent.openFolder(step.name);
    } else if (step.kind === 'find') {
      await this.agent.vet(step.doing);
      still();
      const was = await this.uia?.focused?.({ where: true });
      await this.agent.openBox(['ctrl', 'f'], signal).catch((e) => {
        if (zoneOf(was, input.listWindows().find((w) => w.front)) !== 'find') throw e; // it was open already, with the cursor in it
      });
      if ((await this.uia?.focusedIsEditable()) !== true) throw new Error('no search box opened');
      still();
      await typeInto(this.agent, step.text, { signal, expect: { kind: 'find', keys: 'ctrl+f', once: true, was } });
      still();
      if (this.agent.runEnter(['enter'])) await this.agent.guardRunSubmit(signal);
      still();
      await input.combo(['enter'], signal);
    } else if (step.kind === 'paste') {
      if (step.editorId) {
        const field = await editorField(this.agent, step, signal);
        await this.agent.vet({ op: 'key', combos: [['ctrl', 'v']] }, signal);
        still();
        await editorField(this.agent, step, signal, field);
        still();
        await input.combo(['ctrl', 'v'], signal);
        this.agent.typed += '(what was pasted)';
        return;
      }
      if (step.into) {
        await this.bring(step.into);
      }
      const editable = await this.uia?.focusedIsEditable();
      if (editable === false || (step.needsField && editable !== true)) throw new Error('no text box is selected yet, so click the right one and press ctrl+v');
      await press('ctrl+v');
      this.agent.typed += '(what was pasted)';
    } else if (step.kind === 'window') {
      if (!step.window && /^(Program Manager)?$/.test(input.foregroundTitle())) throw new Error('no window is in front');
      // "Minimise it", and then "bring it back": that takes knowing which one it was.
      const w = !step.window && input.listWindows().find((x) => x.front);
      if (w) Object.assign(step, { window: w.id, name: labelOf(w) });
      input.showForeground(step.how, step.window);
    } else if (step.kind === 'focus') await this.bring(step.window);
    else if (step.kind === 'close') {
      const list = input.listWindows();
      const ids = step.windows || [step.window];
      let windows = ids.map((id) => list.find((w) => String(w.id) === String(id)) || { id, title: step.name || '' });
      if (ids.length > 1 && this.review) {
        const picked = await this.review.windows(windows, signal);
        still();
        if (picked) {
          if (!picked.valid()) {
            this.emit('caption', { kind: 'error', text: 'The windows changed during review. Ask again to check the new list.' });
            throw Object.assign(new Error('Windows changed during review'), { refused: true, why: 'changed' });
          }
          windows = picked.targets;
          if (windows.length < ids.length) step.note = step.answer = `Closed ${windows.length} selected. Left ${ids.length - windows.length} out.`;
        }
      }
      const all = await Promise.all(windows.map((w) => this.agent.shut(w, signal)));
      still();
      const asks = all.find((r) => r.asks);
      if (asks) this.leftOpen(step, asks.name || step.name, asks.asks, windows[all.indexOf(asks)]?.id);
    } else if (step.kind === 'dismiss') {
      this.agent.granted = this.settings.get('approval') === 'always'; // they have just said yes to it
      const r = await this.agent.dismiss(signal, step.own).finally(() => (this.agent.granted = false));
      if (r?.asks) this.leftOpen(step, r.what, r.asks, r.id);
      else if (r?.what && r.what !== 'it') step.note = `Closed ${r.what}`;
    }
    else if (step.kind === 'scroll') await input.scroll(null, null, step.amount, false, signal);
    else if (step.kind === 'open') await this.agent.open(step.browser ? `${step.target} in ${step.browser}` : step.target, step.app, signal);
    else if (step.kind === 'clear') this.wipe();
    else if (step.kind === 'style') {
      this.emit('style', { ...step.style, which: step.which });
      if (step.keep) {
        const { color, size, scale = 1 } = step.style;
        const patch = { inkSize: Math.min(76, clampSize(size || this.settings.get('inkSize') * scale)) };
        if (color) patch.inkColour = color;
        this.emit('prefer', patch);
      }
    } else if (step.kind === 'ink') {
      this.inked = Date.now(); // since when something of his is on the screen
      this.emit('draw', { op: 'text', x: 0.5, y: 0.42, size: 64, ...step.style, label: step.label, shot: { w: 1, h: 1 } });
    } else if (step.kind === 'town') {
      const place = await this.weather.find(step.name);
      if (place.name.toLowerCase() !== step.name.split(',')[0].trim().toLowerCase()) throw new Error(`there is no town called ${step.name}`);
      this.emit('prefer', { town: step.name });
      step.note = step.answer = `Got it, I’ll use ${step.name} for the weather.`;
    }
    else if (step.kind === 'screenshot') {
      step.shows = shown.pictured(this.input.listWindows()); // as it was when the picture was taken
      step.file = await this.saveScreenshot();
      step.note = `Took a screenshot${shown.said(step.shows)}`;
    }
    else if (step.kind === 'file') await this.agent.files.open(step.file);
    else if (step.kind === 'time') step.note = step.answer = `It’s ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`;
    else if (step.kind === 'date') step.note = step.answer = `It’s ${new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}.`;
  }

  /** @param by the task that it happened to, if any  @param where 'listening' when it was his ears */
  fail(e, by = this.by, asked = null, where = '') {
    if (!e?.spoken) this.emit('failed', { error: e, where }); // the true reason goes to the log, see parts/trouble.js
    if (!this.active) return;
    // Several things of theirs may be under way, so he says which one it was.
    const { current } = this.jobs, job = e.spoken || by ? null : this.agent.running && current ? { title: current.title, begun: !!this.agent.underWay } : asked;
    if (job) console.error('It broke off:', e.message);
    this.emit('caption', { kind: 'error', text: e.spoken ? e.message : trouble(e, job), code: e.code, by: by || null });
    this.setState('error');
  }
}

/** A picture of the screen that went nowhere else: in which folder it is. Pasted or sent on, nobody looks for it. */
function whereShot(done) {
  const one = done.find((s) => s.kind === 'screenshot' && s.file), dir = one && path.dirname(one.file);
  if (!dir || dir === '.' || done.some((s) => s.answer || /\bpast/i.test(s.note || ''))) return '';
  const [up, last] = dir.split(/[\\/]/).slice(-2);
  return last ? `${/[.!?]$/.test(done.at(-1).note || '') ? '' : '.'} The picture is in ${/^pictures$/i.test(up) ? `Pictures, in the folder ${last}` : `the folder ${last}`}.` : '';
}

const CHROME_ZOOMS = [25, 33, 50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300, 400, 500], FIREFOX_ZOOMS = [30, 50, 67, 80, 90, 100, 110, 120, 133, 150, 170, 200, 240, 300, 400, 500];
/** The keys to the nearest of the steps that a browser zooms in. "About", as its own normal size can be set to something else. */
function zoomTo(level, exe) {
  const all = exe === 'firefox' ? FIREFOX_ZOOMS : CHROME_ZOOMS;
  const nearest = all.reduce((a, b) => (Math.abs(b - level) < Math.abs(a - level) ? b : a)), away = all.indexOf(nearest) - all.indexOf(100);
  return { level: nearest, combos: ['ctrl+0', ...Array(Math.abs(away)).fill(away > 0 ? 'ctrl+=' : 'ctrl+-')] };
}

/** "Took a screenshot", "Pasted it" to "Took a screenshot and pasted it" */
// Names come out of a transcript in small letters.
const NAMES = { youtube: 'YouTube', ebay: 'eBay', powerpoint: 'PowerPoint', 'google maps': 'Google Maps', 'google images': 'Google Images', onenote: 'OneNote', whatsapp: 'WhatsApp', linkedin: 'LinkedIn', tiktok: 'TikTok', 'vs code': 'VS Code' };
const NAMED = /^((?:Switch|Search|Clos)(?:ed|ing) (?:to )?(?:the )?)(youtube|google maps|google images|google|amazon|ebay|reddit|wikipedia|netflix|gmail|facebook|instagram|twitter|whatsapp|linkedin|tiktok|chrome|edge|firefox|brave|word|excel|powerpoint|outlook|onenote|teams|slack|spotify|discord|steam|notepad|zoom|vs code)\b/;
function phrase(parts) {
  const all = [];
  for (const s of parts.map((p) => String(p).replace(NAMED, (_, verb, name) => `${verb}${NAMES[name] || name.charAt(0).toUpperCase() + name.slice(1)}`))) {
    // "Opened Discord and Spotify", not "Opened Discord and opened Spotify"
    const verb = /^(?:Open|Clos)(?:ed|ing) (?!a\b|the\b|your\b)(?=[^,“]+$)/.exec(s)?.[0], last = all.at(-1);
    if (verb && last?.verb === verb) last.of.push(s.slice(verb.length));
    else all.push({ verb, of: [s.slice(verb?.length || 0)] });
  }
  const list = (of) => (of.length < 3 ? of.join(' and ') : `${of.slice(0, -1).join(', ')} and ${of.at(-1)}`);
  const text = all.map((x) => (x.verb || '') + list(x.of)).map((s, i) => (i ? s.charAt(0).toLowerCase() + s.slice(1) : s));
  return text.length < 3 ? text.join(' and ') : `${text.slice(0, -1).join(', ')} and ${text.at(-1)}`;
}

module.exports = { Session, pickTab, phrase };
