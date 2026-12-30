'use strict';
// What Bob is busy with, for his face: "maths", "write", "mail". The faces are in renderer/bob-acts.js.
//
// What he really does counts for more than what was asked, and the program he does it in for more than the words:
//   the command that runs > what a skill says it is doing > the program in front > the words of the request
// It never flickers: a face stays for a while, a weaker reason has to last before it replaces a stronger one, and a face
// that was on just now comes back at once.
const EventEmitter = require('node:events');
const { sums } = require('./quick');

const HOLD_MS = 1500; // the least that a face is up
const SETTLE_MS = 700; // so long must a weaker reason last
const GLIMPSE_MS = 2800; // what was done at once is still seen for a moment
const FEEL_MS = 2600;
const LONG_MS = 45e3; // from here on he ties the band round his head
const BIG_MS = 30e3; // a job of this length is worth a cheer
const SLOW_MS = 1200; // a wait that is worth showing

/** Each line: the activity, and words for it. The first that fits wins, so what is said more precisely stands higher. */
const WORDS = [
  ['undo', /^(?:please )?(?:undo|redo|revert|take (?:that|it|this) back)\b/],
  ['photo', /\b(?:take|grab|make|snap) (?:me )?(?:a |another )?(?:quick )?(?:screen ?shot|screen ?grab)\b|^screen ?shot\b/],
  ['translate', /\btranslat(?:e|ion|ing)\b|\b(?:in|into|to) (?:spanish|french|german|italian|portuguese|japanese|chinese|korean|dutch|russian|arabic|polish|turkish|swedish|hindi|latin)\b/],
  ['timer', /\b(?:timer|stop ?watch|count ?down|pomodoro)\b|\bwake me (?:up )?in\b|\bset (?:an? |the )?alarm\b|\b(?:tell me|let me know) (?:when|in|after) .{0,14}\b(?:minutes?|seconds?|hours?|mins?)\b/],
  ['remind', /\bremind(?:er|ers)?\b|\bdon'?t let me forget\b|\b(?:ping|nudge) me (?:at|in|to|when|tomorrow|before)\b/],
  ['remember', /^(?:please |can you |could you |bob,? )*(?:remember|memori[sz]e|keep in mind|note that|forget)\b|\b(?:remember|save|add|put) (?:that|this|it) (?:to|in|into) your memory\b|\badd .{2,60} to your memory\b|\bkeep (?:that |this |it )?in mind\b|^(?:from now on|always|never) (?!mind)/],
  ['music', /\b(?:play|pause|shuffle|skip|queue)\b.{0,40}\b(?:song|music|track|album|playlist|radio|spotify)\b|^(?:play|shuffle) (?!the video|a video|it|this|that|video|chess|a game)|\b(?:next|previous) (?:song|track)\b|^(?:put|throw) on (?:some |a little )?(?!the (?:screen|left|right)|my |a )\w+/],
  ['sound', /\b(?:volume|louder|quieter|unmute|mute|too (?:loud|quiet))\b/],
  ['mail', /\b(?:e-?mails?|inbox|gmail|outlook|mails|(?:any|my|new) mail)\b|\b(?:text|message) (?:my |to )?\w+ (?:that|saying|and)\b|\breply to\b/],
  ['calendar', /\b(?:calendar|appointments?|schedule|agenda|meetings?)\b|\bam i (?:free|busy)\b|\bbook (?:a |the )?(?:room|slot)\b/],
  ['weather', /\b(?:weather|forecast|temperature outside|umbrella)\b|\b(?:will|is) it (?:going to |gonna )?(?:rain|snow|cold|hot|sunny|windy)|\bdo i need (?:a |an |my )?(?:jacket|coat|sunscreen)\b|\bhow (?:hot|cold|warm) (?:is|will|does)\b/],
  ['shop', /\b(?:shop(?:ping)? for|buy|order me|cheap(?:est|er)?|prices?|deals?|order (?:more|some|another)|discount|coupon|add .{2,40} to (?:my |the )?(?:cart|basket))\b/],
  ['score', /\b(?:the score|scores|who won|standings|box score)\b|\bdid the \w+ (?:win|lose)\b/],
  ['build', /\b(?:hologram|3d (?:model|explanation|tour)|in 3d)\b/],
  ['chart', /\b(?:bar |pie |line )?(?:charts?|graphs?|flow ?charts?|diagrams?)\b/],
  ['draw', /\b(?:draw|sketch|paint|doodle|illustrate|colou?r (?:it|this|the) in)\b/],
  ['list', /\b(?:check ?list|to-?do(?: list)?|shopping list|packing list|grocery list|make (?:me )?a list)\b/],
  ['code', /\b(?:code|coding|debug|python|javascript|java|html|css|arduino|script|function that|program that|compile|github|repo|(?:the|this|that|a) (?:bug|syntax error)|in line \d+)\b/],
  ['maths', /\b(?:calculat(?:e|or|ion)|math(?:s|ematics)?|algebra|geometry|calculus|equations?|solve|fractions?|percent(?:age)?|multipl(?:y|ied)|divided by|square root|derivative|integral|\d+ ?[-+×x*/÷] ?\d+|\d+ (?:plus|minus|times|over) \d+|add (?:up|these)|average of|convert \d.{1,30} (?:to|into)|khan academy|split .{0,14}\d.{0,20}\bways)\b/],
  ['windows', /\b(?:side by side|split (?:screen|view|the screen|my screen)|snap|tile|(?:swap|switch) (?:the|these|my|those) (?:two )?windows)\b|\b(?:move|put|drag|send|throw|get|make|bring) .{1,40}\b(?:monitor|screen|left half|right half|(?:left|right) side|to the (?:left|right|top|bottom))\b|\b(?:minimi[sz]e|maximi[sz]e|arrange|resize)\b/],
  ['write', /\b(?:write|rewrite|essay|assignment|homework|worksheet|paragraph|report|letter|draft|fill (?:in|out)|type|finish my|introduction|conclusion|proofread|grammar|spelling|sound more|google docs?)\b/],
  ['files', /\b(?:files?|folders?|pdfs?|downloads|documents|desktop|rename|zip|unzip|recycle bin|where (?:did|do) i (?:save|put|keep))\b/],
  ['teach', /\b(?:explain|teach me|show me how|how (?:do|does|can|would) (?:i|you|a|the|an) .{3,}|walk me through|help me understand|tutor)\b/],
  ['look', /\b(?:on my screen|on the screen|look at (?:this|my|the)|what(?:'s| is| am i) (?:this|looking at)|see (?:this|my screen)|this (?:error|message|thing|button))\b/],
  ['read', /\b(?:read|summari[sz]e|sum up|article|chapter|the news|headlines)\b/],
  ['search', /\b(?:search|google (?!chrome|docs?|sheets|slides|drive|calendar)\w+|look up|look .{1,30} up|find (?:me )?(?:a|an|the|some|out)|research|compare|browse|on the (?:web|internet))\b/],
  ['open', /^(?:please |can you |could you |bob,? )*(?:open|launch|start|go to|pull up|bring up|fire up)\b/],
];
const tidy = (text) => String(text || '').toLowerCase().replace(/[‘’]/g, "'").replace(/^(?:(?:hey|ok|okay|hi|so|um|uh|yo)[ ,]+)*(?:bob[ ,.!]+)?/, '').trim();
const fromWords = (text) => {
  const t = tidy(text);
  return !t ? '' : sums(t) ? 'maths' : WORDS.find(([, re]) => re.test(t))?.[0] || '';
};

/** Commands that are what they are, wherever they happen */
const OPS = {
  open: 'open', browse: 'search', gather: 'search', aside: 'search', write: 'write', live: 'write', paste: 'write', insert: 'write', reword: 'write', fill: 'maths', cell: '',
  read: 'read', docs: 'files', disk: 'files', list: 'look', screen: 'look', wait: 'wait', until: 'wait', expect: 'wait', undo: 'undo', stroke: 'draw', picture: 'draw', canvas: 'draw', repaint: 'draw', drawing: 'chart', board: 'chart',
  rule: 'files', hologram: 'build', mail: 'mail', calendar: 'calendar', remember: 'remember', forget: 'remember', recall: 'remember', explain: 'teach', highlight: 'teach', bubble: 'teach', arrow: 'teach', circle: 'teach', box: 'teach', pen: 'teach', text: 'teach', watch: 'teach',
  screenshot: 'photo', focus: 'windows', window: 'windows', windows: 'windows', split: 'windows', arrange: 'windows', place: 'windows', tabs: 'windows',
};
/** These are not work, so they change nothing. */
const ASIDE = new Set(['say', 'done', 'ask', 'confirm', 'note', 'plan', 'step', 'style', 'clear', 'ignore', 'else', 'later', 'end']);
function fromOp(cmd) {
  if (!cmd) return '';
  if (cmd.op === 'widget') return { timer: 'timer', stopwatch: 'timer', countdown: 'timer', note: 'write' }[cmd.how] || (cmd.how === 'close' ? '' : 'list');
  if (cmd.op === 'task') return cmd.kind === 'timer' || /timer/i.test(cmd.when || '') ? 'timer' : 'remind';
  if (cmd.op === 'type' || cmd.op === 'set') return String(cmd.text || '').trim().length > 24 ? 'write' : ''; // a word in a search box is not writing
  if (cmd.op === 'open' && /^https?:\/\/\S*(?:[?&](?:q|query|search_query|k)=)/i.test(cmd.target || '')) return 'search';
  return OPS[cmd.op] || '';
}

/** What the skills and shortcuts say of themselves, as it stands in the bar */
const LABELS = [
  ['photo', /screen ?shot/i], ['undo', /^(?:taking (?:it|that) back|doing it again|undo)/i], ['music', /^(?:playing|shuffling|pausing|looking for .+ on spotify)/i], ['weather', /weather/i], ['score', /score/i],
  ['wait', /^waiting/i], ['translate', /^translating/i], ['read', /^(?:reading|summing it up)/i], ['write', /^(?:writing|rewriting|checking it|filling in|typing|preparing the cells)/i], ['calendar', /calendar|event|free time/i], ['mail', /\bmail\b|draft/i],
  ['draw', /^(?:drawing|sketching|painting|changing the picture)/i], ['chart', /diagram|drawing it out/i], ['build', /in 3d$/i], ['timer', /timer|stopwatch/i], ['list', /\blist\b|^updating your screen/i], ['remind', /\btasks?\b|remind/i],
  ['files', /^(?:looking in your files|opening the document|checking the files|moving|renaming|copying|zipping|sorting)|folder|files\b/i], ['windows', /side by side|minimi[sz]|maximi[sz]|^(?:switching to|moving .*(?:window|monitor|screen)|closing|snapping|arranging)/i],
  ['sound', /volume|mute/i], ['search', /^(?:searching|looking (?:it|that) up|looking for|checking|asking)/i], ['teach', /how to show/i], ['look', /^looking/i], ['open', /^(?:opening|starting|launching|going to)/i],
];
const fromLabel = (label) => (label && LABELS.find(([, re]) => re.test(label))?.[0]) || '';

/** Where he is working. A browser is known by the page. */
const PLACES = [
  ['mail', /\b(?:gmail|outlook|inbox|proton mail|yahoo mail)\b/i], ['calendar', /\bcalendar\b/i], ['write', /google docs|\bword\b|notepad(?!\+\+)|google forms|\bnotion\b|onenote|pages\b/i],
  ['maths', /google sheets|\bexcel\b|calculator|desmos|khan academy.*math|wolfram|libreoffice calc/i], ['code', /visual studio|\bvs ?code\b|\bcursor\b|notepad\+\+|github|arduino|tinkercad|pycharm|intellij|replit|codepen|powershell|command prompt|terminal/i],
  ['shop', /\b(?:amazon|ebay|etsy|walmart|target|best buy|cart|checkout|aliexpress)\b/i], ['music', /\b(?:spotify|apple music|youtube music|soundcloud)\b/i], ['draw', /\bpaint\b|photoshop|krita|gimp|canva\b|figma/i],
  ['chart', /google slides|powerpoint/i], ['files', /file explorer/i], ['read', /wikipedia|\.pdf\b|acrobat|kindle/i], ['score', /\bespn\b|\bnba\b|\bnfl\b/i],
];
const EXES = { winword: 'write', notepad: 'write', wordpad: 'write', onenote: 'write', excel: 'maths', calculatorapp: 'maths', code: 'code', devenv: 'code', cursor: 'code', windowsterminal: 'code', explorer: 'files', mspaint: 'draw', spotify: 'music', olk: 'mail', outlook: 'mail', powerpnt: 'chart', acrobat: 'read', acrord32: 'read' };
const BROWSER = /^(?:chrome|msedge|firefox|brave|opera|vivaldi|arc)$/;
function fromPlace(w) {
  if (!w) return '';
  const exe = String(w.exe || '').toLowerCase().replace(/\.exe$/, '');
  if (EXES[exe]) return EXES[exe];
  // The page names itself first; what a search was for comes before the name of the engine, and says nothing about the place.
  const title = String(w.title || '');
  if (BROWSER.test(exe) && /\b(?:google search|- bing|at duckduckgo|- search)\b/i.test(title)) return 'search';
  return PLACES.find(([, re]) => re.test(title))?.[0] || '';
}

const LOST = /\b(?:didn'?t (?:quite )?(?:catch|get|hear|understand) (?:that|you|it)|not sure what you mean|say that again|what do you mean|come again)\b/i;
const REGRET = /\b(?:sorry|my mistake|i got that wrong|my fault|apologi[sz]e|couldn'?t|could not|did(?:n'?t| not) work|wasn'?t able)\b/i;
const FUNNY = /\b(?:joke|make me laugh|something funny|pun|riddle)\b/i;
const PRAISE = /\b(?:good (?:job|work|boy)|great (?:job|work)|well done|nice (?:one|work|job)|you(?:'re| are) (?:the best|amazing|awesome|great|so smart|a genius|incredible)|love you|perfect|amazing|awesome)\b/i;
const STARTLE = /\b(?:guess what|i won|i got (?:the|a) job|surprise|holy (?:cow|moly)|no way|oh my god|omg)\b/i;
const ODD = /^(?:did you know|what if|do you ever|have you ever|what do you think|i wonder|are you (?:alive|human|real)|do you (?:dream|like|love|have))\b/i;

/** Over as soon as they are done; what comes after them is something else. */
const BRIEF = new Set(['open', 'windows', 'photo', 'undo', 'sound', 'wait', 'stuck']);

class Doing extends EventEmitter {
  /**
   * @param front() the window in front: { title, exe }
   * @param stuck() how often in a row it has not worked
   * Emits 'show' with null, or { name, answer, kind, night, day, at, of, long }.
   */
  constructor({ front = () => null, stuck = () => 0, now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
    super();
    Object.assign(this, { front, stuck, now, setTimer, clearTimer });
    this.shown = null;
    this.told = 'null';
    this.reset();
  }

  reset() {
    Object.assign(this, { text: '', words: '', job: 0, plan: null, hard: '', want: null, wantAt: 0, busy: false, touched: false });
  }

  // --- what is heard of him ---------------------------------------------------------
  /** Somebody asked for something. */
  asked(text) {
    const words = fromWords(text), sum = sums(tidy(text));
    // "And make it bold", in the middle of a job, changes nothing.
    Object.assign(this, { text: String(text || ''), words: words || (this.busy ? this.words : ''), sum: sum ? String(sum.answer).replace(/\.$/, '') : '' });
    if (!this.busy) Object.assign(this, { hard: '', touched: false });
  }

  /** A job of many steps begins. */
  begin({ text } = {}) {
    if (text && text !== this.text) this.asked(text);
    Object.assign(this, { job: this.now(), plan: null, hard: '', touched: false });
  }

  /** The next command */
  op(cmd) {
    if (ASIDE.has(cmd.op)) return;
    const name = fromOp(cmd);
    this.touched = true;
    this.hard = name;
    this.wish(name === 'wait' ? '' : name, 3);
    this.clearTimer(this.slow);
    if (name === 'wait') this.slow = this.later(SLOW_MS, () => this.busy && this.wish('wait', 3));
  }

  stages(plan) {
    this.plan = plan && plan.steps?.length > 1 ? { at: plan.at, of: plan.steps.length } : null;
    this.tell();
  }

  /** What the session says of itself */
  state({ state, detail = '' } = {}) {
    const works = ['thinking', 'acting', 'drawing'].includes(state);
    if (state === 'off') return this.rest();
    if (!works) {
      this.clearTimer(this.slow);
      this.busy = false;
      this.hard = '';
      if (state === 'ready' && !this.glimpse) this.end();
      return;
    }
    this.busy = true;
    this.clearTimer(this.over);
    this.glimpse = null;
    if (state === 'drawing') return this.wish('draw', 3);
    if (state === 'thinking' && this.stuck() >= 2) return this.wish('stuck', 3);
    const label = fromLabel(detail);
    if (label === 'wait') return this.wish('wait', 2);
    // While he thinks about the next step the command before is over; so is what it said.
    if (state === 'thinking' && !label) this.hard = '';
    if (this.hard) return;
    if (label && !(label === 'look' && this.shown)) return this.wish(label, 2);
    this.wish('', 1);
  }

  /** What he says at the end tells how it went. */
  caption({ kind, text = '', card, mood } = {}) {
    if (kind === 'clear' || kind === 'stream' || !text) return;
    const took = this.job ? this.now() - this.job : 0, big = took >= BIG_MS || (this.plan?.of || 0) >= 5;
    if (kind === 'say') return card?.type === 'weather' ? this.flash('weather', sky(card)) : undefined;
    if (kind === 'error') return this.flash('sorry');
    const said = text.replace(/[‘’]/g, "'");
    if (LOST.test(said)) return this.flash('confused');
    if (kind !== 'done') return;
    const asked = tidy(this.text);
    if (REGRET.test(said)) return this.finish('sorry');
    if (big) return this.finish('cheer');
    if (mood === 'wave' || /^stopped/i.test(text)) return this.finish('');
    if (card?.type === 'weather') return this.finish('weather', sky(card));
    if (this.sum && text.startsWith(this.sum)) return this.finish('maths', { answer: this.sum });
    if (PRAISE.test(asked) && asked.length < 60) return this.finish('proud');
    if (FUNNY.test(asked)) return this.finish('laugh');
    if (STARTLE.test(asked)) return this.finish('surprise');
    if (ODD.test(asked)) return this.finish('curious');
    if (took > 9000 && ['write', 'code', 'maths', 'draw'].includes(this.shown?.name || this.words)) return this.finish('proud');
    // It was over before anybody could see what it was.
    const quick = this.shown?.name && !this.shown.feeling ? this.shown.name : this.words;
    const seen = this.shown?.name === quick ? this.now() - this.shownAt : 0;
    if (quick && seen < HOLD_MS) return this.finish(quick, {}, GLIMPSE_MS - Math.min(seen, 1000));
    this.finish('');
  }

  // --- what shows of it ---------------------------------------------------------------
  /** @param rank how good the reason is; with no name the place and the words decide */
  wish(name, rank) {
    if (!name) {
      // Among windows of all kinds the words say more than a page of search results.
      // And as long as he has not done anything, what is in front is only what they were at before.
      const place = this.touched ? fromPlace(this.front()) : '';
      name = place && !(place === 'search' && this.words) && !(place === 'files' && this.words) ? place : this.words;
      const on = this.shown && !this.shown.feeling && !BRIEF.has(this.shown.name) ? this.shown.name : '';
      if (on && (!name || BRIEF.has(name))) name = on; // nothing new is no reason to stop
      rank = 1;
    }
    if (this.want?.name !== name) this.wantAt = this.now();
    this.want = { name, rank };
    this.settle();
  }

  /** Puts up what is wanted, once it may. */
  settle() {
    this.clearTimer(this.next);
    const { want, shown } = this;
    if (!want || !this.busy) return;
    if ((shown?.name || '') === want.name) return this.tell();
    const at = this.now(), hold = shown?.name ? this.shownAt + HOLD_MS - at : 0, last = shown?.name && want.rank < 2 ? this.wantAt + SETTLE_MS - at : 0;
    const wait = Math.max(hold, last);
    if (wait > 0) return void (this.next = this.later(wait, () => this.settle()));
    this.put({ name: want.name, ...this.facts(want.name) });
  }

  facts(name) {
    return name === 'calendar' ? { day: new Date(this.now()).getDate() } : {};
  }

  /** The end of it: a last look at what it was, or how he feels about it, and then he is himself. */
  finish(name, facts = {}, ms = FEEL_MS) {
    this.flash(name, facts, name === 'cheer' ? 3400 : ms);
    Object.assign(this, { job: 0, plan: null, want: null });
    this.tell();
  }

  flash(name, facts = {}, ms = FEEL_MS) {
    this.clearTimer(this.next);
    this.clearTimer(this.slow);
    this.clearTimer(this.over);
    if (!name) {
      this.glimpse = null;
      return this.put(null);
    }
    this.glimpse = name;
    this.put({ name, ...this.facts(name), ...facts }, true);
    this.over = this.later(ms, () => {
      this.glimpse = null;
      if (!this.busy) return this.end();
      this.put(null);
      this.wish('', 1);
    });
  }

  end() {
    this.clearTimer(this.next);
    this.clearTimer(this.over);
    Object.assign(this, { glimpse: null, want: null, job: 0, plan: null });
    this.put(null);
  }

  rest() {
    this.end();
    this.clearTimer(this.slow);
    this.reset();
  }

  put(shown, feeling = false) {
    if (shown?.name !== this.shown?.name) this.shownAt = this.now();
    this.shown = shown?.name ? { ...shown, feeling } : null;
    this.tell();
  }

  /** Tells it, if it is anything new. */
  tell() {
    const { shown, plan, job } = this, long = !!job && this.now() - job > LONG_MS;
    let what = null;
    if (shown || (plan && this.busy)) {
      const { feeling, ...rest } = shown || {};
      what = { name: long && !feeling && !rest.name ? 'long' : rest.name || '', ...rest, ...(plan && !feeling ? plan : {}), ...(long && !feeling ? { long: true } : {}) };
      if (!what.name && long) what.name = 'long';
    } else if (long && this.busy) what = { name: 'long', long: true };
    if (this.told === (this.told = JSON.stringify(what))) return;
    this.emit('show', what);
  }

  later(ms, fn) {
    const t = this.setTimer(fn, ms);
    t?.unref?.();
    return t;
  }
}

const sky = ({ icon = 'partly' }) => ({ kind: icon.split('-')[0], night: /-night$/.test(icon) });

module.exports = { Doing, fromWords, fromOp, fromLabel, fromPlace, HOLD_MS, GLIMPSE_MS };
