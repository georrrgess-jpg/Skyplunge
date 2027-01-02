'use strict';
// What would be lost if the PC went off now: papers that are not saved, jobs of his own that are still under way, and what
// stands in the calendar within the hour. "Shut down?" is asked with that, and "should I restart now?" answered from it.
const { straight } = require('../language');

const SOON_MS = 60 * 60e3, LOOK_MS = 1500;
const OFFICE = { winword: 'word', excel: 'excel', powerpnt: 'powerpoint' }, NAMES = { winword: 'Word', excel: 'Excel', powerpnt: 'PowerPoint' };
const MARKED = /^\s*[*●•]\s*|\s*[*●](?=\s*(?:[-–—|]|$))/; // how editors show that something has changed since it was saved
const within = (ms, p) => Promise.race([Promise.resolve(p).catch(() => null), new Promise((r) => setTimeout(r, ms, null).unref?.())]);
const short = (s, n = 44) => { const t = String(s).replace(/[“”"]/g, '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1).trim()}…` : t; };
const exeOf = (w) => String(w.exe || '').toLowerCase().replace(/\.exe$/, '');
const paper = (title) => String(title || '').replace(MARKED, '').split(/\s[-–—]\s/)[0].trim();

/** Papers that are not saved. `sure: false` where a program is open that does not say. */
async function unsaved(ctx) {
  const all = (ctx.input?.listWindows?.() || []).filter((w) => w.title), office = ctx.parts?.office?.inside?.office, out = [];
  for (const w of all) {
    const exe = exeOf(w), key = OFFICE[exe], name = short(paper(w.title));
    if (MARKED.test(w.title)) { if (!/^\(?\d+\)?$/.test(name)) out.push({ name, sure: true }); continue; }
    if (!key || /^(?:word|excel|powerpoint)$/i.test(name)) continue;
    const s = office?.can?.(key) ? await within(LOOK_MS, office.ask(key, 'state', {}, { hwnd: w.id })) : null;
    if (!s) out.push({ name, app: NAMES[exe], sure: false });
    else if (s.saved === false) out.push({ name: short(s.name || name), app: NAMES[exe], sure: true });
  }
  return out.filter((x, i) => out.findIndex((y) => y.name === x.name) === i);
}

/** His own jobs that are under way, with the minutes that are left where he can tell. */
function under(ctx) {
  const { jobs } = ctx.talk || {}, guess = ctx.parts?.times?.inside?.guess;
  return [jobs?.current, ...(jobs?.asides || [])].filter((j) => j && !j.own && !j.goal && !j.ended && !j.paused).map((j) => {
    const gone = Date.now() - (j.at || j.since || Date.now()), t = j.tally, known = (() => { try { return guess?.(j)?.ms?.mid; } catch { return 0; } })();
    const left = t?.of > t?.n && t?.n > 0 ? (gone / t.n) * (t.of - t.n) : known > gone ? known - gone : 0;
    return { title: short(j.title || j.text || 'a job'), minutes: left ? Math.max(1, Math.round(left / 60e3)) : 0 };
  });
}

/** What begins within the hour. */
async function next(ctx, now = Date.now()) {
  const c = ctx.parts?.calendar, list = await within(LOOK_MS, c?.events ? c.events(now, now + SOON_MS) : c?.between?.(now, now + SOON_MS));
  const e = (Array.isArray(list) ? list : []).filter((x) => !x.allDay && x.time !== '' && +new Date(x.start) > now).sort((a, b) => new Date(a.start) - new Date(b.start))[0];
  return e ? { title: short(e.title), at: +new Date(e.start), minutes: Math.round((new Date(e.start) - now) / 60e3) } : null;
}

const atStake = async (ctx) => { const [papers, event] = await Promise.all([unsaved(ctx), next(ctx)]); return { papers, jobs: under(ctx), event }; };

const and = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : a[0] || ''), few = (a) => (a.length > 3 ? [...a.slice(0, 3), `${a.length - 3} more`] : a);
const Cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
/** As sentences. @param kind 'off' | 'restart' | 'sleep' | 'leave' */
function told({ papers, jobs, event }, kind, { clock = (t) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) } = {}) {
  const out = [], sure = papers.filter((p) => p.sure), maybe = papers.filter((p) => !p.sure), q = (x) => `“${x.name || x.title}”`;
  if (kind !== 'sleep' && sure.length) out.push(`${and(few(sure.map(q)))} ${sure.length > 1 ? 'aren’t' : 'isn’t'} saved yet.`);
  if (kind !== 'sleep' && maybe.length) out.push(`${and(few(maybe.map((p) => `${q(p)} in ${p.app}`)))} ${maybe.length > 1 ? 'are' : 'is'} still open, and I can’t see whether ${maybe.length > 1 ? 'they are' : 'it is'} saved.`);
  if (jobs.length) {
    const left = Math.max(0, ...jobs.map((j) => j.minutes));
    out.push(`I’m still working on ${and(few(jobs.map(q)))}${left ? `, about ${left} more minute${left > 1 ? 's' : ''}` : ''}: ${jobs.length > 1 ? 'they' : 'it'} would ${kind === 'sleep' ? 'stand still' : 'be cut off'}.`);
  }
  if (event && kind !== 'sleep') out.push(`${Cap(q(event))} begins at ${clock(event.at)}${kind === 'restart' ? ', and an update can take longer than that' : ''}.`);
  return out.join(' ');
}

const THE_PC = "(?:(?:the|my|this) )?(?:computer|pc|laptop|machine|windows|system)";
const DEED = `(?:(restart|re-?boot)(?: ${THE_PC}| it)?|(shut ?down|power (?:off|down))(?: ${THE_PC}| it)?|((?:turn|switch|shut) (?:off ${THE_PC}|${THE_PC} (?:off|down)))|(log (?:off|out)|sign out(?: of windows)?)|(install (?:the |these |those |that )?(?:windows )?updates?|update (?:${THE_PC})))`;
const WHEN = "(?:,? (?:now|right now|already|yet|then|first|really|quickly|for (?:the|an?|this) updates?|to (?:finish|install) (?:the|these|this) updates?|or (?:not|later|wait|should i wait)))*";
const ASKS = new RegExp(`^(?:(?:so|ok(?:ay)?|hey|bob|well|hmm|windows (?:wants|asks)[^,.?]*|it (?:wants|says|asks)[^,.?]*)[,. ]+)*(?:(?:should|can|could|may|shall|do|must) (?:i|we)(?: have to| need to)?|is it (?:ok(?:ay)?|safe|fine|all right|alright|a good (?:time|idea|moment))(?: for me)? (?:to|if i)|is (?:now|this) a (?:good|bad) (?:time|moment) to|(?:would|will) it (?:hurt|matter) (?:to|if i))(?: (?:just|safely|simply|really|maybe|better|go ahead and|quickly))* ${DEED}${WHEN}$`, 'i');
// "Windows wants to restart, should I let it?"
const BIDS = /^(?:(?:so|hey|bob|ok(?:ay)?)[, ]+)*(?:it|windows|my (?:pc|computer|laptop)|the (?:pc|computer|laptop)) (?:wants|needs|says it (?:wants|needs|has)|is asking|asks|has)(?: me)? to (?:restart|re-?boot|update|install (?:an |the |some )?updates?)[^,.;?]{0,40}[,.;?]+ ?(?:so )?(?:should|can|shall|may|do) i(?: (?:just|really|better))? (?:let it|do (?:it|that|so)|allow (?:it|that)|say yes|go ahead|click (?:yes|restart)|restart)(?: now)?$/i;
/** "Should I just restart now?" @returns 'restart' | 'off' | 'leave' or '' */
function wonders(text) {
  const bid = BIDS.exec(straight(String(text)).replace(/[\s.!?]+$/, ''));
  if (bid) return 'restart';
  const m = ASKS.exec(straight(String(text)).replace(/[\s.!?]+$/, ''));
  return !m ? '' : m[1] || m[5] ? 'restart' : m[4] ? 'leave' : 'off';
}

/** The advice itself, out of what is so on this PC. */
function advice(stake, kind, more) {
  const { papers, jobs, event } = stake, text = told(stake, kind, more), deed = { restart: 'restart', off: 'shut it down', leave: 'sign out' }[kind];
  if (!text) return `Yes, go ahead. Nothing that I can see is unsaved, and I’m not in the middle of anything.`;
  if (!papers.some((p) => p.sure) && !jobs.length && !event) return `Once you’ve saved it. ${text} Apart from that, nothing speaks against it.`.replace('saved it', papers.length > 1 ? 'saved them' : 'saved it');
  const first = [papers.length && 'save', jobs.length && 'let me finish', event && kind === 'restart' && `have “${event.title}” behind you`].filter(Boolean);
  return `Not yet. ${text} Better ${and(first.length ? first : ['wait a moment'])}, and then ${deed}.`;
}

// "…, I'm off", "… and that's it for today": a goodbye behind a wish changes nothing about it.
const BYE = /(?:[,.;!]+ *|\s+)(?:(?:and|because|as|so|then|ok(?:ay)?)[, ]+)*(?:i(?:'m| am) (?:off|out|done|leaving|finished|going(?: (?:to bed|home|out|to sleep|now))?|heading (?:out|home|off)|tired)|(?:i )?(?:have to|need to|must|gotta) (?:go|leave|run)|that(?:'s| is| was) (?:it|all|enough)|good ?night|(?:good)?bye(?: bye)?|see you(?: (?:tomorrow|later|then|soon))?|i(?:'ll)? go(?:ing)? to bed|enough)(?: (?:for (?:today|tonight|now|the day)|now|then|bob|already))*[\s.!]*$/i;
const unsaid = (text) => straight(String(text)).replace(BYE, '');

module.exports = { atStake, told, wonders, advice, unsaid };
