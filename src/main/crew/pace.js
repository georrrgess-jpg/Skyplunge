'use strict';
// How long jobs take on this PC, by their kind: only that, in seconds, and never what a job was about. From it comes how
// far one is and how long it may still take. As long as he has not seen enough of a kind he says nothing about it, and one
// that takes longer than usual is never shown as nearly done for ever: it stands still and has no time any more.
// With the seconds go the cents, the program and the size, where those are known: numbers and the name of a program, so that
// a big job in Excel is measured by other big jobs in Excel. What is made of them when somebody asks is in ./times.js.

const KINDS = ['web', 'research', 'writing', 'files', 'office', 'windows', 'hands', 'made']; // nothing else is ever kept
const KEEP = 60; // of each kind so many, the latest
const LOOK = 40; // so many of them a range is made from
const LATELY = 12; // and so many of them say what is usual
const RECENT = 24; // for changes in speed shared by different kinds during this session
const ENOUGH = 3;
const LEAST = 800, MOST = 60 * 60e3; // what is over at once, or took an hour, tells nothing about the others
const TOP = 0.95; // the rest of the way is only there when it is over
const FILES = /\b(?:downloads|desktop|folders?|files?|zip|photos|pictures|screenshots|rename|sort|tidy|clean up|back ?up)\b/i, OFFICE = /\b(?:word|excel|(?:spread)?sheet|workbook|power ?point|slides?|outlook|document|budget)\b/i;
const LOOKS = /^(?:please )?(?:research|find|look|compare|check|investigate|search|what|who|when|where|which|how|why)\b/i;

const PROGRAMS = [['word', /\b(?:word|docx?)\b/i], ['excel', /\b(?:excel|(?:spread)?sheets?|workbook|xlsx)\b/i], ['powerpoint', /\b(?:power ?point|slides?|deck|pptx)\b/i], ['outlook', /\b(?:outlook|mails?|inbox)\b/i]];
/** The program a job is in, as far as its name or its words tell, or ''. A name is kept, and never what stands in it. */
function programOf(job, exe = '') {
  if (job.kind === 'craft') return String(job.tool || '').toLowerCase().slice(0, 24);
  const said = PROGRAMS.find(([, re]) => re.test(job.text || ''))?.[0], name = String(job.program || exe || '').toLowerCase().replace(/\.exe$/, '');
  return said || (/^[\w][\w .+-]{0,23}$/.test(name) && !['web', 'think'].includes(job.kind) ? name : '');
}
const COUNTED = { two: 2, both: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, fifty: 50, hundred: 100, 'a dozen': 12 };
const THINGS = '(?:[a-z-]+ ){0,2}?(?:pages?|files?|rows?|hotels?|flights?|sites?|shops?|products?|phones?|laptops?|options?|offers?|reviews?|articles?|sources?|examples?|mails?|emails?|letters?|photos?|pictures?|slides?|questions?|names?|addresses|companies|restaurants?|recipes?|books?|ideas?|words|paragraphs?|sections?|chapters?|documents?|folders?|invoices?|models?|places|cities|jobs|people|contacts|items|things|results|tabs)';
const MANY = new RegExp(`\\b(\\d{1,5}|${Object.keys(COUNTED).join('|')}) (?:${THINGS})\\b`, 'i');
/** How many things a job is about, as far as it says so: "ten hotels" 10, "compare A, B and C" 3, else 0. */
function countOf(job) {
  if (job.many > 0) return job.many;
  const text = String(job.text || ''), m = MANY.exec(text);
  if (m) return Number(m[1]) || COUNTED[m[1].toLowerCase()] || 0;
  const row = /\b(?:compare|for|between|of) ((?:[^,.;]{2,40}, )+[^,.;]{2,40}? (?:and|or) [^,.;]{2,40})/i.exec(text);
  return row ? row[1].split(/, | and | or /).length : 0;
}
/** 's' up to three things, 'm' up to twelve, 'l' above, and '' when a job doesn't say. Words are counted by the page. */
function sizeOf(job) {
  let n = countOf(job);
  if (/\b\d{2,5} words\b/i.test(job.text || '')) n /= 150;
  return !n ? '' : n <= 3 ? 's' : n <= 12 ? 'm' : 'l';
}

/** The kind of a job, or '' when nothing is to be learned from it. */
function kindOf(job) {
  if (job.data?.files?.length && !job.spent?.usd) return ''; // written down here without anybody's help: that is over at once
  if (job.kind === 'craft') return job.project ? '' : 'made'; // a change to a thing says little about how long a new one takes
  if (job.kind === 'web') return 'web';
  if (job.kind === 'think') return job.spent?.searches || LOOKS.test(job.text || '') ? 'research' : 'writing';
  if (job.kind === 'pc') return FILES.test(job.text || '') && !OFFICE.test(job.text) ? 'files' : OFFICE.test(job.text || '') ? 'office' : 'windows';
  return job.kind === 'hands' || !job.kind ? 'hands' : '';
}

const seconds = (x) => (Array.isArray(x) ? x[0] : x);
const plausible = (x) => {
  const s = seconds(x);
  return Number.isFinite(s) && s > 0 && s * 1000 <= MOST && (!Array.isArray(x) || (Number.isFinite(x[1]) && x[1] >= 0 && typeof x[2] === 'string' && x[2].length <= 24 && ['', 's', 'm', 'l'].includes(x[3])));
};

class Pace {
  /** @param kept { web: [12, [9.5, 1.2, 'excel', 'm']], … } seconds, or those with cents, program and size  @param save told when something was learned */
  constructor(kept = {}, save = () => {}) {
    this.save = save;
    this.kept = {};
    this.recent = [];
    for (const k of KINDS) {
      const list = (Array.isArray(kept?.[k]) ? kept[k] : []).filter((x) => plausible(x)).slice(-KEEP);
      if (list.length) this.kept[k] = list;
    }
  }

  /** @param more { usd, program, size } what else is known of it */
  learn(kind, ms, { usd = 0, program = '', size = '' } = {}) {
    if (!KINDS.includes(kind) || !(ms >= LEAST && ms <= MOST)) return;
    this.recent = [...this.recent, kind].slice(-RECENT);
    this.kept[kind] = [...(this.kept[kind] || []), usd > 0 || program || size ? [Math.round(ms / 100) / 10, Math.round(Math.max(0, usd || 0) * 1e4) / 100, String(program).slice(0, 24), size] : Math.round(ms / 100) / 10].slice(-KEEP);
    this.save();
  }

  forget() {
    this.kept = {};
    this.recent = [];
    this.save();
  }

  /** @returns ms that one of this kind usually takes, or null as long as that is not known. A beat tells nothing about a render: of what is made, only the same tool counts. */
  usual(kind, program = '') {
    const list = kind === 'made' ? this.kept.made?.filter((x) => Array.isArray(x) && x[2] === program) : this.kept[kind];
    if (!list || list.length < ENOUGH) return null;
    const sorted = list.slice(-LATELY).map(seconds).sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length * 0.6)] * 1000; // rather a little too long than too short
  }

  /** Oldest first within its kind. The order across kinds is never written to disk. */
  all() {
    return Object.entries(this.kept).flatMap(([kind, list]) => {
      const n = this.recent.filter((k) => k === kind).length;
      return list.slice(-LOOK).map((x, i, rows) => {
        const [s, cents, program, size] = Array.isArray(x) ? x : [x, null, '', ''];
        return { kind, s, cents, program, size, recent: i >= rows.length - n };
      });
    });
  }

  /** @returns 0 to 0.95, or null */
  far(kind, ms, program = '') {
    const usual = this.usual(kind, program);
    return usual ? Math.min(TOP, (ms / usual) * 0.9) : null;
  }

  /** @returns ms still to go, or null when nobody can say */
  left(kind, ms, program = '') {
    const usual = this.usual(kind, program);
    return usual && ms < usual ? usual - ms : null;
  }
}

/** "about 20 seconds", for a voice: nobody wants it to the second. */
function about(ms) {
  const s = ms / 1000;
  if (s < 8) return 'a few seconds';
  if (s < 55) return `about ${Math.ceil(s / 10) * 10} seconds`;
  const m = Math.round(s / 60);
  return m <= 1 ? 'about a minute' : `about ${m} minutes`;
}

module.exports = { Pace, kindOf, programOf, sizeOf, countOf, about, KINDS, ENOUGH };
