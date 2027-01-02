'use strict';
// Makes what they asked for when ./kind.js is sure what it is: the timer family, and the things for
// the screen that nobody else makes. Also what comes right after: "ten" when he asked how long, "make
// it 15", "another one for the rice", and "no, I meant a timer", which takes the wrong thing away, makes
// the right one and is remembered for that wording.
const { sense, begins, vague, plainly, lengthOf, correction, wording, names, countdownTo, SURE } = require('./kind');
const { cap, spanText, toNumber, NUMBER } = require('../tasks/when');
const { small, say } = require('../widgets/skill');
const { rxi } = require('../patterns');

const ASK_MS = 90e3; // how long an answer to his question is an answer
const FRESH_MS = 120e3; // for this long "it" may be the timer they just made
const WRONG_MS = 180e3; // ...and "that's wrong" about what he did last
const MOST_LEARNT = 200;
const MINUTE = 60e3;
const LONG = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' };

const HERE = new Set(['timer', 'interval', 'pomodoro', 'stopwatch', 'countdown', 'clock', 'pick', 'score', 'progress', 'timetable', 'cards', 'weather', 'table']); // what is made in here
const LATER = /\b(?:when|while|after|before|once|if|then|and (?:open|play|close|text|email|send|start (?!it)|search|go))\b/i;
const DRAWN = /^(?:draw|paint|sketch|make|create|show)(?: me)? (?:an? )?(?:(?:nice|big|little|cute) )?(?:picture|drawing|image|painting|sketch) of |^(?:draw|paint|sketch)(?: me)? /i;
const N = `(?:${NUMBER}|an?|another|half an?)`;
const SPAN = `(${N}(?: and a half)?(?: more| extra| additional)?(?: (?:seconds?|secs?|minutes?|mins?|hours?|hrs?)(?: and a half)?)?)`;

class SenseSkill {
  /**
   * @param deps {
   *   cards()                  { store, skill, setups } of ../widgets, or undefined
   *   tasks()                  { list, skill } of ../tasks, or undefined
   *   zoneOf(place), h24, monthFirst, now
   *   others(text)             lets the other skills have a sentence, gives what they say to it
   *   board { id(), close() }, holo { id(), close() }, painting() a picture is being made, stopPainting(), job() what the model works on, stopJob()
   *   note(text) for the model, tell(text, voice), wipe() takes marks off the screen, own() false when the words are not the user's
   *   learnt { wording: thing }, learn(wording, thing) keeps it
   * }
   */
  constructor(deps) {
    Object.assign(this, { now: Date.now, own: () => true, others: async () => null, painting: () => false, stopPainting() {}, job: () => '', stopJob() {}, note() {}, tell() {}, wipe() {}, learnt: {}, learn() {}, tasks: () => undefined }, deps);
    this.order = 8.51; this.brief = true; // before the widgets and the tasks, who would each take their half of it
    this.reset();
  }

  get store() {
    return this.cards().store;
  }
  get widgets() {
    return this.cards().skill;
  }
  get setups() {
    return this.cards().setups;
  }

  reset() {
    this.asked = null; // { thing, at, id, s }: a question of his that waits for its answer
    this.did = null; // what was there before the last request: see before()
    this.was = 0; // when the request before this one came
    this.last = 0;
  }

  // ------------------------------------------------------------------ what is there ---
  /** What a sentence finds before it is dealt with, so that the wrong thing can be told from what was there. */
  before(text) {
    const { store } = this, tasks = this.tasks()?.list.items || [];
    return { at: this.now(), text, widgets: store.items.map((w) => w.id), open: store.shown().map((w) => w.id), tasks: tasks.map((t) => t.id), board: this.board?.id() || 0, holo: this.holo?.id() || 0 };
  }

  /** The timer, stopwatch or other card of the last request, or null: what a bare "pause it" can only be about. */
  current({ any = false } = {}) {
    const last = this.widgets.recent, recent = last && this.store.get(last.id) ? last : null, touched = this.tasks()?.skill.touched, now = this.now();
    const id = touched && touched.at > (recent?.at || 0) + 50 ? this.store.items.find((w) => w.data.task && touched.ids.includes(w.data.task))?.id : recent?.id;
    const at = Math.max(recent?.at || 0, touched?.at || 0), w = id && this.store.get(id);
    if (!w || now - at > FRESH_MS || (!any && at < this.was - 50)) return null; // something else has come in between
    return w;
  }

  // ------------------------------------------------------------------ what was said ---
  match(text, about = {}) {
    if (MORE_TIME.test(text) && this.tasks()?.skill.ticking?.()) return null; // the timer that runs, not another one
    const real = 'spoken' in about;
    if (!this.cards() || (real && !this.own())) return null;
    const found = this.find(text, about);
    if (!real) return found && { care: found.care || 'certain', run: found.run, means: found.means }; // what it means tells ./covers.js that a limit was read
    const { asked, did } = this;
    this.asked = null; // whatever they say, it was the answer
    const wrong = correction(text);
    // "Milk and eggs" is said to the list that has just come up: what can have gone wrong is the list.
    if (!wrong && !found?.more && (!this.did || this.now() - this.did.at > WRONG_MS || begins(text))) this.did = this.before(text);
    [this.was, this.last] = [this.last, this.now()];
    if (asked?.id && !found?.answers) this.drop(asked.id); // they went on with something else
    return found && { care: found.care || 'certain', run: () => found.run({ did, asked }) };
  }

  find(text, { wasAsked = false, running = false } = {}) {
    const { asked } = this;
    if (asked && this.now() - asked.at < ASK_MS) {
      const run = this.answer(text, asked);
      if (run) return { run, answers: true, more: true };
    }
    if (wasAsked && !/\b(?:timer|stop ?watch|pomodoro)\b/i.test(text)) return null; // it may be the answer to a question of the model
    const fix = this.corrected(text);
    if (fix) return { run: fix };
    const more = this.follow(text, running);
    if (more) return { run: more, care: 'soon', more: true };
    const s = this.read(text);
    if (!s || !this.can(s) || (running && LATER.test(text))) return null;
    return { run: () => this.make(s, text), means: s };
  }

  words(text) {
    return sense(text, { now: this.now(), h24: this.h24, monthFirst: this.monthFirst });
  }
  /** The sense of it, by what was learnt about this wording if anything was. */
  read(text) {
    const s = this.words(text), thing = Object.keys(this.learnt).length && this.learnt[wording(text)];
    if (!thing || thing === s?.thing || s?.where === 'program') return s;
    return this.turned(text, thing) || s;
  }
  can(s) {
    return (HERE.has(s.thing) || s.todo) && s.where === 'screen' && s.sure >= SURE && !s.make && (s.thing !== 'clock' || s.zones.every((z) => this.zoneOf(z))) && (s.thing !== 'table' || s.cols);
  }

  /** The same wish for another sort of thing: "draw a 5 minute timer for tea" as a timer keeps the 5 minutes and the tea. */
  turned(text, thing) {
    const t = plainly(text), as = { pomodoro: 'pomodoro', interval: 'interval timer', pick: 'random picker', score: 'scoreboard', progress: 'progress bar', cards: 'flashcards', weather: 'weather widget' }[thing] || thing;
    const own = this.words(t.replace(DRAWN, 'make '));
    if (own?.thing === thing) return own;
    const s = this.words(`make a ${as}`), from = this.words(t.replace(/\b(?:timer|clock|countdown|stop ?watch|chart|picture|drawing|widget|diagram|table)\b/gi, 'timer').replace(DRAWN, 'make '));
    if (s?.thing !== thing) return null;
    if (thing === 'timer' && from?.ms) return { ...s, ...from, thing, make: false, sure: 0.9 };
    return s;
  }

  // ------------------------------------------------------------------ his questions ---
  ask(question, about) {
    this.asked = { ...about, at: this.now() };
    if (about.id) (this.waits = setTimeout(() => this.drop(about.id), 2 * ASK_MS)).unref?.();
    return { answer: question };
  }
  /** A question that nobody has answered leaves nothing standing about. */
  drop(id) {
    const w = this.store.get(id), d = w?.data;
    if (d && (d.choose || (w.kind === 'pick' && !d.options.length && !d.result.length) || (w.kind === 'cards' && !d.cards.length))) this.store.remove(id);
  }

  answer(text, q) {
    const t = plainly(text);
    if (/^(?:never ?mind|nothing|no(?: thanks)?|forget it|cancel|not now|none|skip it)$/i.test(t)) return async () => (q.id && this.store.remove(q.id), { answer: 'Okay.' });
    if (q.thing === 'timer') {
      const ms = lengthOf(text), s = !ms && (this.words(/\btimer\b/i.test(t) ? t : `timer ${t}`) || null);
      if (!ms && !(s?.thing === 'timer' && s.ms && s.sure >= SURE)) return null;
      return async () => this.started({ ...q.s, ...(ms ? { ms } : s), name: s?.name || q.s.name, all: null, later: q.s.later || s?.later }, q.id);
    }
    if (q.thing === 'countdown') {
      const to = countdownTo(t.replace(/^(?:it(?:'s| is)|on|the) /i, ''), { now: this.now(), h24: this.h24, monthFirst: this.monthFirst });
      return to?.at ? async () => this.make({ ...q.s, ...to, title: q.s.title || to.title, short: '' }) : null;
    }
    if (q.thing === 'pick') {
      const all = names(t.replace(/^(?:it'?s|with|use|add|between|from) /i, ''));
      return all.length > 1 ? async () => {
        const w = this.store.edit(q.id, { open: true, data: { options: all } }) || this.card('pick', { title: 'Who is it', data: { mode: 'choice', options: all, stay: true } });
        return { answer: `${this.widgets.reroll(w.id).replace(/!$/, '')}. Say “again” for another.` };
      } : null;
    }
    if (q.thing === 'cards') {
      if (!t || t.length > 80 || ['question', 'command'].includes(this.words(t)?.thing)) return null;
      return async () => (this.note(`They want flashcards about ${t}. An empty card "${this.store.get(q.id)?.title || 'Flashcards'}" is up on their screen: fill it, 8 to 20 right and short ones, with \`widget cards ${this.store.get(q.id)?.title || 'Flashcards'} | question = answer | ...\``), null);
    }
    return null;
  }

  // ---------------------------------------------------------------------- making it ---
  /** Puts up a card, where and as large as they said. */
  card(kind, { title = '', data = {}, s = {}, key = '' }) {
    const w = this.store.add({ kind, title, key, data, look: s.big ? { size: 'l' } : s.small ? { size: 's' } : {}, place: s.corner ? { corner: s.corner } : null });
    this.widgets.touch(w.id);
    return w;
  }
  dress(id, s) {
    if (!id || !this.store.get(id)) return;
    if (s.big || s.small || s.corner) this.store.edit(id, { ...(s.big || s.small ? { look: { size: s.big ? 'l' : 's' } } : {}), ...(s.corner ? { place: { corner: s.corner } } : {}) });
    this.widgets.touch(id);
  }

  async make(s, text = '') {
    const { store, widgets, setups } = this;
    switch (s.thing) {
      case 'timer': {
        if (s.short !== 'length') return this.started(s);
        const w = this.card('timer', { title: s.name ? this.title(s.name) : 'Timer', data: { choose: true }, s });
        return this.ask('How long?', { thing: 'timer', id: w.id, s });
      }
      case 'pomodoro': {
        const work = s.work ? s.work / MINUTE : s.total && s.total < 60 * MINUTE ? 20 : 25, rest = s.rest ? s.rest / MINUTE : work >= 45 ? 10 : 5;
        const told = setups.focus({ goal: s.goal, work, rest, rounds: s.rounds, total: s.total, long: s.rounds > 4 && rest === 5 ? 15 : 0, name: 'Focus' });
        this.dress(widgets.recent?.id, s);
        return told;
      }
      case 'interval': {
        const bare = !s.work, tabata = s.name === 'Tabata', work = (s.work || 30e3) / MINUTE, rest = (bare ? 15e3 : s.rest) / MINUTE;
        const told = setups.focus({ mode: 'interval', name: s.name, work, rest, rounds: s.rounds || 8, wait: bare || tabata });
        this.dress(widgets.recent?.id, s);
        return bare ? { answer: `${told.answer} Or say “45 on, 20 off”.`, voice: '30 seconds on, 15 off, 8 rounds. Say start when you’re ready.' } : told;
      }
      case 'stopwatch': {
        const told = widgets.do_watch({ how: s.show ? 'show' : 'start' });
        this.dress(widgets.recent?.id, s);
        return typeof told === 'string' ? { answer: told } : told;
      }
      case 'countdown': {
        if (s.short) return this.ask(s.title ? `What day is ${/^(?:the|my|our)\b/i.test(s.title) ? small(s.title) : `your ${small(s.title)}`}?` : 'Down to what day?', { thing: 'countdown', s });
        const told = widgets.do_countdown({ at: s.at, whole: s.whole, title: s.title });
        this.dress(widgets.recent?.id, s);
        return { answer: told };
      }
      case 'clock': {
        const zones = [...(s.world || !s.zones.length ? [{ name: '', zone: '' }] : []), ...s.zones.map((n) => ({ name: n.replace(/\b\p{L}/gu, (l) => l.toUpperCase()), zone: this.zoneOf(n) }))];
        if (s.world && !s.zones.length) zones.push(...[['New York', 'America/New_York'], ['London', 'Europe/London'], ['Tokyo', 'Asia/Tokyo']].map(([name, zone]) => ({ name, zone })));
        widgets.do_clock({ zones: zones.slice(0, 6) });
        this.dress(widgets.recent?.id, s);
        return { answer: 'It’s on your screen.' };
      }
      case 'pick': return this.picker(s);
      case 'list': return { answer: widgets.do_list({ title: 'To do', texts: [] }) };
      case 'score': {
        const rows = s.rows.length ? s.rows : ['Us', 'Them'];
        const told = widgets.do_counter({ title: 'Score', rows, goal: 0, unit: '' });
        this.dress(widgets.recent?.id, s);
        return { answer: told };
      }
      case 'progress': {
        const title = s.name || 'Progress', there = s.name && store.items.find((w) => w.kind === 'progress' && w.title.toLowerCase() === title.toLowerCase());
        const w = there ? store.edit(there.id, { open: true, data: s.value ? { value: s.value } : {} }) : this.card('progress', { title, data: { value: s.value, goal: s.goal, unit: s.unit }, s });
        this.dress(w.id, s);
        return { answer: `${s.name ? cap(s.name) : 'It'} ${/s$/i.test(s.name) && !/ss$/i.test(s.name) ? 'are' : 'is'} ${s.value ? `at ${this.far(w)}` : 'at the start'}. Say “${s.unit && s.unit !== '%' ? `ten more ${s.unit}` : `set it to ${s.value >= 80 ? 100 : Math.floor(s.value / 10) * 10 + 20} percent`}”.` };
      }
      case 'timetable': {
        const there = store.items.find((w) => w.key === 'week');
        if (there && (s.own || there.title === s.name)) return store.edit(there.id, { open: true, folded: false }), widgets.touch(there.id), { answer: 'Here’s your week.' };
        const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].slice(0, s.days), hours = [9, 10, 11, 13, 14, 15].map((h) => [this.hour(h * 60)]);
        this.card('table', { title: s.name, key: there ? '' : 'week', data: { week: true, cols: ['', ...days], rows: hours }, s });
        return { answer: 'Here’s your week. Tell me what goes in, such as “math on Monday at 9”, or type it.', voice: 'Here’s your week. Tell me what goes in.' };
      }
      case 'table': {
        this.card('table', { title: 'Table', data: { cols: s.cols, rows: Array.from({ length: s.rows }, () => []) }, s });
        return { answer: 'Here’s your table. Click a cell and type.' };
      }
      case 'cards': {
        const w = this.card('cards', { title: s.name || 'Flashcards', data: { cards: [] }, s });
        return this.ask('What should they be about? You can also type your own.', { thing: 'cards', id: w.id });
      }
      case 'weather': {
        const there = store.items.find((w) => w.kind === 'weather' && (w.data.place || '') === s.place);
        if (there) store.edit(there.id, { open: true });
        else this.card('weather', { title: s.place ? cap(s.place) : 'Weather', data: { place: s.place }, s });
        return { answer: 'It’s on your screen.' };
      }
      default: return null;
    }
  }

  hour(minutes) {
    const h = Math.floor(minutes / 60), m = String(minutes % 60).padStart(2, '0');
    return this.h24 ? `${h}:${m}` : `${h % 12 || 12}:${m}`;
  }
  title(name) {
    return /\btimer$/i.test(name) ? cap(name) : `${cap(name)} timer`;
  }

  /** One timer or several, running or only put up. @param card one that asked how long */
  started(s, card = '') {
    const { list, skill } = this.tasks() || {};
    if (!list) return { answer: 'My timers are not there just now.' };
    const was = card && this.store.get(card), look = was ? { place: was.place, size: was.look.size } : null;
    if (was) this.store.remove(card);
    const all = s.all?.length ? s.all : [{ ms: s.ms, name: s.name }], now = this.now(), ids = [];
    try {
      skill.track(() => all.forEach(({ ms, name }) => ids.push(list.add({ title: name ? this.title(name) : 'Timer', on: !s.later, when: { type: 'timer', ms, ends: s.later ? null : now + ms, left: s.later ? ms : null } }).id)));
    } catch (e) {
      return { answer: `I couldn’t start that: ${e.message}.` };
    }
    skill.touch(ids, { made: ids });
    for (const id of ids) {
      const w = this.store.items.find((x) => x.data.task === id);
      if (w && look && ids.length === 1) this.store.edit(w.id, { place: look.place, look: { size: look.size } });
      if (w) this.dress(w.id, s);
    }
    const said = (x) => `${cap(spanText(x.ms))}${x.name ? ` for ${/ing$/i.test(x.name) ? '' : 'the '}${small(x.name)}` : ''}`;
    if (all.length > 1) return { answer: `${say(all.map((x, i) => (i ? said(x).toLowerCase() : said(x))), 6)}. ${all.length === 2 ? 'Both' : 'All'} ${s.later ? 'ready' : 'running'}.` };
    if (s.later) return { answer: `${spanText(all[0].ms)}, ready. Say “start it” when you are.`.replace(/^\w/, (c) => c.toUpperCase()) };
    return { answer: `${cap(spanText(all[0].ms))}, starting now.` };
  }

  /** From the card: a length pressed or typed. */
  length(id, text) {
    const ms = lengthOf(text), w = this.store.get(id);
    if (!w?.data.choose || !ms) return;
    const s = this.asked?.id === id ? this.asked.s : { name: w.title === 'Timer' ? '' : w.title };
    this.asked = null;
    this.started({ ...s, ms, all: null }, id);
  }

  picker(s) {
    const { widgets } = this;
    if (s.mode === 'choice' && s.options.length < 2) {
      const w = this.card('pick', { title: 'Who is it', data: { mode: 'choice', options: [], result: [], stay: true }, s });
      return this.ask('Who’s in? Give me the names.', { thing: 'pick', id: w.id });
    }
    const w = this.card('pick', { title: { coin: 'Coin', dice: s.n > 1 ? 'Dice' : 'Die', choice: 'Who is it' }[s.mode], data: { mode: s.mode, options: s.options || [], result: [], sides: 6, n: s.n || 1, stay: true }, s });
    return { answer: `${widgets.reroll(w.id).replace(/!$/, '')}. Say “again” for another.` };
  }

  // --------------------------------------------------------------- what comes after ---
  /** Only about what was just made, or about a card by its name. */
  follow(text, running) {
    const t = plainly(text), low = t.toLowerCase();
    if (!t || t.length > 120) return null;
    return this.told(t) || this.later(low, running);
  }

  later(t, running) {
    const w = this.current();
    if (!w) return null;
    const { store, setups, widgets } = this, tasks = this.tasks(), task = w.data.task && tasks?.list.get(w.data.task);
    const ran = (fn) => async () => ({ answer: fn() || 'Okay.' });
    let m;
    // --- how long ---
    if (task?.when?.type === 'timer' || w.kind === 'focus') {
      const plus = rxi`^(?:add|plus|give (?:it|me)|and|make it|extend it by|put)? ?${SPAN}(?: (more|longer|extra))?(?: (?:to|on) (?:it|that|the (?:timer|clock)))?$`.exec(t);
      const wants = plus && (/^(?:add|plus|extend)\b/.test(t) || /\b(?:more|extra|another|longer)\b/.test(t)) && lengthOf(plus[1].replace(/ (?:more|extra|additional)\b/, '').replace(/^another/, 'a').replace(/^an? (\d|two|three|four|five|six|seven|eight|nine|ten|fif|twen|thir)/, '$1'));
      const less = rxi`^(?:take|remove|subtract|minus|knock) (?:off )?${SPAN}(?: (?:off|away|less|from it))*$|^${SPAN} (?:less|shorter)$`.exec(t), off = less && lengthOf(less[1] || less[2]);
      const by = wants || (off ? -off : 0);
      if (by && task) return async () => tasks.skill.act({ act: 'shift', ids: [task.id], ms: by });
      if (by && w.kind === 'focus') return ran(() => setups.reshape(w.id, w.data.phase === 'rest' ? { rest: Math.max(1, w.data.rest + by / MINUTE) } : { work: Math.max(1 / 60, w.data.work + by / MINUTE) }));
      if (w.kind === 'focus') {
        const pair = /^(?:make it |do |change it to )?(\d+)(?: ?(?:seconds?|minutes?|s|min))?(?: on)?,? ?(?:and |\/)?(\d+)(?: ?(?:seconds?|minutes?|s|min))? off$/.exec(t), unit = w.data.mode && !/min/.test(t) ? 1 / 60 : 1;
        if (pair) return ran(() => (setups.reshape(w.id, { work: pair[1] * unit, rest: pair[2] * unit }), `${pair[1]} on, ${pair[2]} off.`));
        m = rxi`^(?:make (?:it )?|do |set (?:it )?(?:to )?|give me |let's do )?(${NUMBER}) (?:rounds?|sessions?|sets?)$`.exec(t);
        if (m) return ran(() => setups.reshape(w.id, { rounds: toNumber(m[1]) }));
        m = rxi`^(?:make |set )?(?:the )?(?:breaks?|rests?) (?:to |be )?${SPAN}(?: long)?$|^${SPAN} (?:breaks?|rests?)$|^(?:make|with|take) ${SPAN} (?:breaks?|rests?)$`.exec(t.replace(/(\w)-(?=minute|second)/g, '$1 '));
        const rest = m && lengthOf(m[1] || m[2] || m[3]);
        if (rest) return ran(() => setups.reshape(w.id, { rest: rest / MINUTE }));
      }
      m = /^(?:(?:make|set|change|switch|turn) (?:it|that|the (?:timer|time|length))(?: (?:to|for|into))? |(?:actually|no|wait|rather),? (?:make it )?|do |try )(.+?)(?: instead| rather)?$/.exec(t) || /^(.+?) (?:instead|rather)$/.exec(t);
      const ms = m && lengthOf(m[1]);
      // A bare number goes to whatever took one last, and that may have been the volume.
      if (ms && !/[a-z]{3}/i.test(m[1].replace(/^[a-z]+(?:[ -][a-z]+)?$/i, '')) && ['volume', 'brightness', 'list', 'event', 'reminder', 'alarm'].includes(this.newest?.())) return null;
      if (ms) return ran(() => this.resize(w, ms));
    }
    // --- going on and stopping ---
    // With a job under way "pause", "go on" and "start over" may just as well be about that.
    if (running && t.split(' ').length < 4 && !/\b(?:it|that|one|timers?|stop ?watch|clock|rounds?|break|rest|pomodoro)\b/.test(t)) return null;
    const pause = /^(?:pause|hold|stop|freeze|halt)(?: (?:it|that|there|the (?:timer|clock|stopwatch)))?(?: for (?:now|a (?:moment|minute|second|bit)))?$|^hold on a (?:sec|second|minute|moment)$/.test(t), go = /^(?:(?:continue|resume|unpause|go on|go|keep going|carry on)(?: (?:it|that|with it|the timer))?|(?:start|begin|run)(?: (?:it|that|them|both|now|the timer|the timers|the clock))?(?: now| again| back up)?|i'?m ready|ready)$/.test(t);
    const afresh = /^(?:start (?:it )?(?:over|again from the (?:start|beginning|top)|from the (?:start|beginning))|restart(?: it| that)?|reset(?: it| that)?|from the (?:start|beginning|top)|begin again|do it again|run it again|again|once more|one more time)$/.test(t);
    if (w.kind === 'stopwatch') {
      if (pause) return ran(() => widgets.do_watch({ how: 'stop' }));
      if (go) return async () => widgets.do_watch({ how: 'start' });
      if (/^(?:reset|clear|zero)(?: it| that)?$|^back to zero$/.test(t)) return ran(() => widgets.do_watch({ how: 'zero' }));
      if (afresh) return ran(() => widgets.do_watch({ how: 'again' }));
      return null;
    }
    if (w.kind === 'focus') {
      if (pause) return ran(() => setups.focused('pause', w.id));
      if (go) return ran(() => (w.data.ends ? 'It’s running.' : w.data.left ? setups.focused('resume', w.id) : setups.focused('again', w.id)));
      if (afresh) return ran(() => setups.focused('again', w.id));
      if (/^skip the (?:break|rest)$/.test(t) && w.data.phase !== 'rest') return ran(() => 'The break hasn’t started yet.');
      if (/^(?:skip(?: it| this| this part| ahead)?|next(?: round| part)?|skip the (?:break|rest))$/.test(t)) return ran(() => setups.focused('skip', w.id));
      return null;
    }
    if (task) {
      if (pause && task.on) return async () => tasks.skill.act({ act: 'turn', ids: [task.id], on: false });
      if (go && !task.on) return async () => {
        const off = tasks.skill.touched?.ids.filter((id) => tasks.list.get(id) && !tasks.list.get(id).on) || [];
        const fresh = task.when.left >= task.when.ms, told = tasks.skill.act({ act: 'turn', ids: off.length ? off : [task.id], on: true });
        return fresh ? { answer: 'Go.', voice: 'Go!' } : told;
      };
      if (afresh) return async () => tasks.skill.act({ act: 'again', ids: [task.id] });
      if (/^(?:hide|close|put away|tuck away)(?: it| that)?(?: away| for now)?$/.test(t)) return ran(() => (store.edit(w.id, { open: false }), 'Out of the way. It still rings.'));
      if (/^(?:show|bring back|open)(?: it| that)?(?: back| again)?$/.test(t)) return ran(() => (store.edit(w.id, { open: true }), 'Here it is.'));
      // "Another one for 5 minutes", "and one for the rice, 12 minutes"
      m = /^(?:and |also |plus )*(?:(?:start|set|make|add|give me|i need) )?(?:another|a second|one more|an?other one|one)(?: (?:one|timer))?(?: (.+))?$/.exec(t);
      if (m && (m[1] || /another|second|one more/.test(t))) {
        const s = this.words(m[1] ? `make a timer ${/^(?:for|of|called|with)\b/.test(m[1]) ? m[1] : `for ${m[1]}`}` : 'make a timer');
        if (s?.thing === 'timer' && this.can(s)) return () => this.make(s);
      }
      return null;
    }
    if (w.kind === 'pick' && !running && (/^(?:(?:roll|flip|spin|toss|throw|pick|draw|choose|go|try)(?: (?:it|them|one|another|the (?:dice|die|coin|wheel)))?(?: again)?|again|once more|one more(?: time)?|another(?: one)?|next(?: one)?|do it again)$/.test(t))) {
      return ran(() => (w.data.stay ? widgets.reroll(w.id) : widgets.do_pick({ ...w.data, n: w.data.result.length })));
    }
    if (w.kind === 'cards' && w.data.cards.length) {
      const how = /^(?:flip(?: it)?|turn(?: it)?(?: over| around)?|show(?: me)?(?: the)? answer|answer|what(?:'s| is) the answer|i don'?t know|no idea)$/.test(t) ? 'turn' : /^(?:i (?:knew|know) (?:it|that)|got it|i got it|right|correct|yes|knew it|easy)$/.test(t) ? 'knew' : /^(?:not yet|wrong|i (?:didn'?t|did not) know(?: it| that)?|no|again|missed it|i got it wrong)$/.test(t) ? 'again' : /^(?:next(?: one| card)?|skip(?: it)?)$/.test(t) ? 'next' : /^(?:back|previous|go back|the one before)$/.test(t) ? 'back' : /^(?:start over|from the (?:start|beginning)|reset)$/.test(t) ? 'afresh' : '';
      if (how) return async () => {
        store.card(w.id, how);
        widgets.touch(w.id);
        const c = store.get(w.id).data, now = c.cards[c.at];
        return { answer: how === 'turn' && c.turned ? now.back : now.front, voice: '' };
      };
    }
    return null;
  }

  /** What is told a card by name or by what is in it: "set my essay progress to 60 percent", "math on Monday at 9". */
  told(t) {
    const { store, widgets } = this, now = this.current({ any: true });
    const bars = store.shown().filter((w) => w.kind === 'progress');
    if (bars.length) {
      const amount = '(\\d{1,6})(?: ?(%|percent)| (?:out )?of \\d+)?(?: [a-z]+)?', last = now?.kind === 'progress' ? now : null;
      const named = (said) => {
        const n = (said || '').toLowerCase().replace(/^(?:the|my) /, '').replace(/ ?(?:progress ?)?(?:bar|ring|meter|tracker)?$/, '').trim();
        return n && n !== 'it' && n !== 'that' ? bars.find((w) => w.title.toLowerCase() === n) || bars.find((w) => w.title.toLowerCase().split(' ').includes(n)) : last || (/progress|bar|ring/.test(said) && bars.length === 1 ? bars[0] : null);
      };
      let m = new RegExp(`^(?:set|put|move|update|change|make|bring) (.+?) (?:to|at|as) ${amount}$`, 'i').exec(t), w = m && named(m[1]);
      if (w) return async () => this.reach(w, Number(m[2]), !!m[3]);
      m = new RegExp(`^(?:(?:i'?m|we'?re|it'?s|now) (?:at |on )?(?:page )?|that'?s )?${amount}(?: (?:done|finished|now|there))?$`, 'i').exec(t);
      if (m && last && this.current()) return async () => this.reach(last, Number(m[1]), !!m[2]);
      m = rxi`^(?:i )?(?:add|plus|did|read|finished|wrote|solved|done|another|and)? ?(${NUMBER})(?: ?(?:%|percent))?(?: more)?(?: [a-z]+)?(?: (?:to|on|of|for) (?:it|(?:my |the )?(.+)))?$`.exec(t);
      w = m && /^(?:i |add|plus|did|read|finished|wrote|solved|done|another)|\bmore\b/i.test(t) && !/\b(?:minutes?|seconds?|hours?|glass(?:es)?|cups?)\b/i.test(t) && (m[2] ? named(m[2]) : this.current()?.kind === 'progress' && last);
      if (w) return async () => this.reach(w, w.data.value + toNumber(m[1]), false);
      m = /^(.+?) (?:is |are )?(?:all )?(?:done|finished|complete)$/i.exec(t);
      w = m && named(m[1]);
      if (w) return async () => this.reach(w, w.data.goal, false);
    }
    const week = now?.kind === 'table' && now.data.week ? now : store.shown().find((w) => w.kind === 'table' && w.data.week);
    if (week) {
      const m = /^(?:(?:put|add|write|enter|i have|there(?:'s| is)|schedule) )?(?!what|when|where|do i|is )(.{2,40}?),? (?:on|every) ((?:mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?s?(?:(?:,| and|, and) (?:mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?s?)*),? (?:at|from) (\d{1,2})(?::(\d\d))? ?(am|pm)?(?: (?:to|on|in) (?:the|my) (?:time ?table|week|schedule|planner))?$/i.exec(t);
      const near = m && (now === week || /(?:time ?table|week|schedule|planner)$/i.test(t));
      if (near && !/\b(?:remind|meeting with|call|email|timer|alarm|open|play|calendar)\b/i.test(m[1])) return async () => this.lesson(week, m);
      if (now === week && /^add (?:the )?weekend$/i.test(t) && week.data.cols.length === 6) return async () => (store.edit(week.id, { data: { cols: [...week.data.cols, 'Sat', 'Sun'] } }), { answer: 'Seven days now.' });
    }
    if (now?.kind === 'table' && !now.data.week && this.current()) {
      const row = rxi`^add (?:an?|another|(${NUMBER})(?: more)?|one more)(?: new| more)? rows?$`.exec(t), col = /^add (?:an?|another|one more)(?: new)? column(?: (?:called|named|for) (.+))?$/i.exec(t);
      if (row) return async () => (store.edit(now.id, { data: { rows: [...now.data.rows, ...Array.from({ length: Math.min(20, toNumber(row[1] || '1') || 1) }, () => [])] } }), widgets.touch(now.id), { answer: 'Added.' });
      if (col) return async () => (store.edit(now.id, { data: { cols: [...now.data.cols, col[1] ? cap(col[1]) : ''] } }), widgets.touch(now.id), { answer: 'Added.' });
    }
    return null;
  }

  far(w) {
    const { value, goal, unit } = w.data;
    return unit && unit !== '%' ? `${value} of ${goal} ${unit}` : goal === 100 ? `${value} percent` : `${value} of ${goal}`;
  }
  reach(w, value, percent) {
    const was = w.data.value >= w.data.goal, to = percent && w.data.goal !== 100 ? Math.round((value / 100) * w.data.goal) : value;
    this.store.edit(w.id, { open: true, data: { value: to } });
    this.widgets.touch(w.id);
    return { answer: w.data.value >= w.data.goal && !was ? 'That’s all of it. Well done.' : `${cap(this.far(w))}.` };
  }
  /** Into the week: a new row when that hour has none. */
  lesson(w, [, what, days, hour, minute = '00', half]) {
    let h = Number(hour) % 24;
    if (/pm/i.test(half || '') && h < 12) h += 12;
    else if (!half && h < 7) h += 12; // nobody has math at three in the morning
    const { cols, rows } = w.data, at = h * 60 + Number(minute), told = this.hour(at), read = (s) => {
      const [a, b] = String(s).split(':').map(Number);
      return (a < 7 && !this.h24 ? a + 12 : a) * 60 + (b || 0);
    };
    const on = days.toLowerCase().split(/,? and |, ?/).map((d) => cols.findIndex((c) => c && d.startsWith(c.toLowerCase().slice(0, 3)))).filter((i) => i > 0);
    if (!on.length) return { answer: 'That day is not on it. Say “add the weekend”.' };
    let row = rows.findIndex((r) => r[0] === told), next = rows;
    if (row < 0) {
      row = rows.findIndex((r) => r[0] && read(r[0]) > at);
      if (row < 0) row = rows.length;
      next = [...rows.slice(0, row), [told], ...rows.slice(row)];
    }
    const text = cap(what.replace(/^(?:my|the|a) /i, ''));
    this.store.edit(w.id, { open: true, data: { rows: next.map((r, i) => (i === row ? cols.map((_, j) => (on.includes(j) ? text : r[j] || '')) : r)) } });
    this.widgets.touch(w.id);
    return { answer: `${text}, ${say(on.map((i) => LONG[cols[i]] || cols[i]))} at ${told}.` };
  }

  resize(w, ms) {
    if (w.kind === 'focus') return this.setups.reshape(w.id, { work: ms / MINUTE });
    const { list, skill } = this.tasks(), t = list.get(w.data.task), { when } = t, now = this.now();
    // Set just now: the new length counts from the same start. Later on they mean from here.
    const gone = when.ms - (when.ends ? when.ends - now : when.left), keep = gone < MINUTE ? Math.max(0, gone) : 0;
    skill.track(() => list.edit(t.id, { when: when.ends ? { type: 'timer', ms, ends: now + ms - keep, left: null } : { type: 'timer', ms, ends: null, left: ms } }));
    if (!when.ends) list.turn(t.id, false);
    skill.touch([t.id]);
    this.widgets.touch(w.id);
    return `${cap(spanText(ms))} it is.`;
  }

  // -------------------------------------------------------------- stopping what runs ---
  /** "Stop it", "cancel that" right after a timer was set, with nothing else going on: it is the timer. @returns what to say, or null */
  letGo(text) {
    const gone = /^(?:(?:no|wait|please|oh|actually)[ ,]+)*(?:cancel|scrap|never ?mind|forget it|forget)(?: (?:it|that|this))?[.!\s]*$/i.test(text) && this.tasks()?.skill.letGo?.();
    if (gone) return gone;
    if (!this.cards()) return null;
    const t = plainly(text).toLowerCase().replace(/^(?:no|wait|please|oh)[ ,]+/, ''), { asked } = this;
    if (asked?.id && this.now() - asked.at < ASK_MS) return this.store.remove(asked.id), (this.asked = null), { answer: 'Okay.' };
    if (!/^(?:stop|cancel|never ?mind|forget it)(?: (?:it|that|this))?$/.test(t)) return null;
    // This sentence never came by match(), so "the last request" is the last one that did.
    const was = this.was;
    this.was = this.last;
    const w = this.current(), touched = this.tasks()?.skill.touched, last = this.last;
    this.was = was;
    // A timer is theirs to stop also when it has no card: closed, switched off or not drawn yet.
    const bare = !w && touched?.ids?.length === 1 && this.now() - touched.at < FRESH_MS && touched.at >= last - 50 && touched.ids[0];
    if (!w && !bare) return null;
    const task = (bare || w.data.task) && this.tasks()?.list.get(bare || w.data.task), stop = /^stop/.test(t);
    if (task?.when?.type === 'timer') return stop ? (task.on ? this.tasks().skill.act({ act: 'turn', ids: [task.id], on: false }) : null) : this.tasks().skill.act({ act: 'remove', ids: [task.id] });
    if (!w) return null;
    if (w.kind === 'stopwatch' && w.data.from) return { answer: this.widgets.do_watch({ how: 'stop' }) };
    if (w.kind === 'focus' && (w.data.ends || w.data.left)) return { answer: this.setups.focused(stop ? 'pause' : 'end', w.id) };
    return null;
  }

  // ----------------------------------------------------------- "no, I meant a timer" ---
  corrected(text) {
    const fix = correction(text), { did } = this;
    if (!fix) return null;
    fix.to = fix.to.replace(/\b(?:real|actual|proper|working|normal|regular|visible) (?=\w)/gi, (w) => (fix.widget ? w : ''));
    const w = this.current(), about = w && (w.data.task || w.kind === 'focus');
    // "No, 15 minutes": only the length was wrong.
    const ms = about && lengthOf(fix.to);
    if (ms) return async () => ({ answer: this.resize(w, ms) });
    const recent = did && this.now() - did.at < WRONG_MS, first = recent ? this.words(did.text) : null;
    // "No, a picture of one": of what they had asked for.
    if (first && !['command', 'question'].includes(first.thing)) fix.to = fix.to.replace(/\b(of|with) (?:one|it|that|this)$/i, `$1 a ${{ cards: 'flashcard', pick: 'dice', score: 'scoreboard' }[first.thing] || first.thing}`);
    let s = null;
    if (fix.widget) {
      // Only the sort was wrong: the same once more, as a card.
      if (!recent) return null;
      const again = this.words(did.text.replace(DRAWN, 'make ')) || this.words(`make ${did.text.replace(/^\S+ /, '')}`);
      s = again && HERE.has(again.thing) ? { ...again, where: 'screen', sure: Math.max(again.sure, SURE) } : again;
    } else {
      s = this.words(/^(?:an?|the|my|some|\d|one|two|three)\b/i.test(fix.to) ? `make ${fix.to}` : fix.to) || this.words(`make a ${fix.to}`);
      if (s && recent) s = this.kept(s, did.text);
    }
    if (!s || s.thing === 'question' || s.thing === 'command' || (!recent && !fix.firm)) return null;
    // Something must have been asked for that could have gone wrong, or it is about something else.
    if (recent && !first && !this.anything(did) && !fix.widget) return null;
    return async ({ did: was = did } = {}) => {
      const gone = recent && this.takeAway(was, s);
      this.did = { ...this.before(recent ? was.text : text), text: recent ? was.text : text };
      if (recent && s.thing !== first?.thing && s.where !== 'program' && vague(was.text)) this.learn(wording(was.text), s.thing);
      if (this.can(s)) return this.make(s, text);
      const plain = fix.widget ? was.text.replace(DRAWN, 'make ') : /^(?:an?|the|my|some)\b/i.test(fix.to) ? `make ${fix.to}` : fix.to;
      const told = await this.others(plain);
      if (told) return told;
      if (recent) this.note(`Before this they asked “${was.text.slice(0, 200)}” and got the wrong thing${gone ? ', which has been taken away' : ''}. Now they have said what it should be: do that, with what the first sentence said about it`);
      return null;
    };
  }

  /** What the first sentence said about it still holds: "a ten minute timer for tea", "no, a pomodoro". */
  kept(s, first) {
    const f = this.words(first.replace(DRAWN, 'make '));
    if (!f || s.make) return s;
    if (s.thing === 'timer' && s.short === 'length') {
      const ms = f.ms || f.work || lengthOf(/\b(\S+ (?:minutes?|hours?|seconds?))\b/i.exec(first)?.[1] || '');
      return ms ? { ...s, ms, short: '', name: s.name || f.name || f.goal || '', all: null } : { ...s, name: s.name || f.name || '' };
    }
    if (s.thing === 'pomodoro' && f.thing === 'timer') return { ...s, work: s.work || f.ms || 0, goal: s.goal || (/^(?:study|timer|work)$/i.test(f.name) ? '' : f.name) || '' };
    if (s.thing === 'countdown' && s.short && f.at) return { ...s, short: '', at: f.at, whole: f.whole, title: f.title };
    return s;
  }

  /** Whether the last request brought anything that is still there. */
  anything(did) {
    const now = this.before('');
    return this.painting() || !!this.job() || now.board !== did.board || now.holo !== did.holo || now.widgets.some((id) => !did.widgets.includes(id)) || now.tasks.some((id) => !did.tasks.includes(id));
  }

  /** The wrong one goes, and only what came with that request. @returns whether there was anything */
  takeAway(did, s) {
    const { store } = this, { list, runner } = this.tasks() || {};
    const wrong = this.anything(did);
    if (this.painting()) this.stopPainting();
    if (this.job() && this.job() === did.text) this.stopJob();
    const now = this.before('');
    if (now.board && now.board !== did.board && s.where !== 'board') this.board.close();
    if (now.holo && now.holo !== did.holo) this.holo.close();
    const tasks = now.tasks.filter((id) => !did.tasks.includes(id));
    runner?.quiet?.(tasks);
    if (tasks.length) list.remove(...tasks);
    const cards = store.items.filter((w) => !did.widgets.includes(w.id)).map((w) => w.id);
    if (cards.length) store.remove(...cards);
    // One that was put away and came up again for it.
    store.shown().filter((w) => did.widgets.includes(w.id) && !did.open.includes(w.id)).forEach((w) => store.edit(w.id, { open: false }));
    if (wrong) this.wipe();
    return wrong;
  }
}

/** Keeps what was learnt small: the newest wordings. */
function learnt(all, words, thing) {
  if (!words || words.length > 120) return all;
  const next = { ...all };
  delete next[words];
  next[words] = thing;
  return Object.fromEntries(Object.entries(next).slice(-MOST_LEARNT));
}

/** "Another two minutes", "five more minutes" */
const MORE_TIME = /^(?:(?:and|give (?:me|it)|just|add|oh|make (?:it|that)) )*(?:another \S+(?: \S+)?|\S+(?: \S+)? more|\S+ extra) (?:seconds?|minutes?|mins?|hours?)(?: more| please)*[.!?\s]*$/i;

module.exports = { SenseSkill, learnt, HERE };
