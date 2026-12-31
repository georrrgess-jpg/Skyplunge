'use strict';
// What he has just told them of and does not keep: the last mail, an event, a file, the time somewhere, how loud it
// is. A short question after it ("who wrote that", "how long does it take", "how old is it") is answered from there.
const { plain } = require('./words');
const { spanText, cap } = require('../tasks/when');
const { swap } = require('./swap');

const HOUR = 3600e3;
const nameOf = (from) => from?.name || from?.address || 'somebody I can’t name';
const title = (s) => String(s || '').replace(/\s+/g, ' ').trim();

/** A fact that was just remembered: "no, level 4", "you can forget that again". */
function fact(f, memory, at) {
  return { kind: 'fact', id: `fact${f.id}`, name: f.text, at, made: true, can: {
    remove: () => (memory.undo() ? 'Forgotten.' : null),
    change: (to, only) => {
      const text = swap(f.text, to);
      if (!text || text === f.text) return null;
      if (only) return true;
      try { return `Okay: ${title(memory.edit(f.id, text).text).replace(/\bmy\b/gi, (w) => (w === 'My' ? 'Your' : 'your')).replace(/\bI\b/g, 'you')}.`; } catch (e) { return e.message; }
    },
  } };
}

/** The mails he has just told of. With one, "it" is clear. */
function mails(skill) {
  const last = skill?.told;
  if (!last?.mails?.length) return [];
  const [m] = last.mails, n = last.mails.length;
  return [{ kind: 'mail', id: `mail${m.n ?? m.id ?? m.date}`, name: title(m.subject) || 'mail', words: nameOf(m.from), at: last.at, can: { answer: (s) => {
    const which = n > 1 ? 'The newest' : '';
    if (/^who (?:wrote|sent|is|was) (?:that|it|this)(?: (?:from|by|one|mail))*$|^who(?:'s| is| was) (?:it|that) (?:from|by)$|^from who(?:m)?$|^who from$/i.test(s)) return n > 1 ? `They are from ${[...new Set(last.mails.slice(0, 4).map((x) => nameOf(x.from)))].join(', ')}.` : `${nameOf(m.from)}.`;
    if (/^what(?:'s| is| was) (?:it|that|this|the mail|the subject)(?: about)?$|^what(?:'s| is) the subject$|^about what$/i.test(s) && /about|subject/i.test(s)) return `${which ? `${which} is about` : 'It’s about'} “${title(m.subject)}”.`;
    if (/^(?:is|are|was|were) there (?:an? |any )?(?:attachments?|files?|anything attached)(?: (?:to|with|on|in) (?:it|that))?$|^(?:does|did) (?:it|that) have (?:an? |any )?(?:attachments?|files?)$|^(?:is )?anything attached$/i.test(s) && Array.isArray(m.files)) {
      return m.files.length ? `Yes, ${m.files.length === 1 ? 'one' : m.files.length}: ${m.files.slice(0, 3).map((f) => `“${f.name || f}”`).join(', ')}.` : 'No, there is nothing attached.';
    }
    if (/^(?:when|what time|how long ago) (?:did (?:it|that) (?:come|arrive|get here)(?: in)?|(?:was|is) (?:it|that|this) (?:sent|written|from)|did (?:he|she|they|\p{L}+) (?:send|write|mail) (?:it|that|this)(?: to me)?)$/iu.test(s) && m.date) return `${new Date(m.date).toLocaleString('en-US', { weekday: 'long', hour: 'numeric', minute: '2-digit' }).replace(/\u202f/g, ' ')}.`;
    return '';
  } } }];
}

/** The event he has just told of, when it was one: of three, "where is that" says nothing. */
const events = (skill) => (skill?.toldOf?.events.length === 1 ? [{ ...event(skill.toldOf.events[0]), at: skill.toldOf.at }] : []);

/** What can be said of an event he has just told of. */
function event(e, now = Date.now()) {
  return { kind: 'event', name: title(e.title), id: e.id || `event${e.n ?? e.start}`, can: { answer: (s) => {
    if (/^(?:how long (?:is|will|does|do) (?:it|that|this)(?: (?:be|take|go(?: on)?|last|run))?|how long(?: for)?|until when|when (?:does|will) (?:it|that) (?:end|finish|be over)|when(?:'s| is) (?:it|that) over)$/i.test(s) && e.end > e.start) {
      const ends = new Date(e.end).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/:00/, '').replace(/\u202f/g, ' ');
      return e.allDay ? 'All day.' : `${cap(spanText(e.end - e.start))}, until ${ends}.`;
    }
    if (/^(?:where(?:'s| is| was) (?:it|that|this)|where do i (?:have to |need to )?(?:go|be)|where)$/i.test(s)) return (e.where || e.place || e.location) ? `${title(e.where || e.place || e.location)}.` : `“${title(e.title)}” has no place in your calendar.`;
    if (/^(?:when|what time)(?: (?:is|was) (?:it|that)(?: again)?)?$|^when does (?:it|that) start$/i.test(s)) return `${new Date(e.start).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/:00/, '').replace(/\u202f/g, ' ')}${new Date(e.start).toDateString() === new Date(now).toDateString() ? '' : `, ${new Date(e.start).toLocaleDateString('en-US', { weekday: 'long' })}`}.`;
    return '';
  } } };
}

/** A document he has just named. */
const file = (f) => ({ kind: 'file', name: title(f.title || f.name), id: f.path, can: { answer: (s) => {
  if (/^(?:how old is (?:it|that)|when (?:was|is) (?:it|that) (?:from|made|written|saved|(?:last )?(?:changed|edited|updated))|when did i (?:last )?(?:write|save|change|edit|make|open) (?:it|that)|what date is (?:it|that))$/i.test(s) && Number.isFinite(f.mtime)) return `It was last changed ${days(f.mtime)}.`;
  if (/^(?:how (?:big|large) is (?:it|that)|what size is (?:it|that))$/i.test(s) && f.size) return `${f.size >= 1e6 ? `${(f.size / 1e6).toFixed(1).replace(/\.0$/, '')} MB` : `${Math.max(1, Math.round(f.size / 1000))} KB`}.`;
  return '';
} } });
function days(at, now = Date.now()) {
  const n = Math.round((new Date(now).setHours(12, 0, 0, 0) - new Date(at).setHours(12, 0, 0, 0)) / 864e5), on = new Date(at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  return n < 1 ? 'today' : n === 1 ? 'yesterday' : n < 14 ? `${n} days ago, on ${on.replace(/, \d{4}$/, '')}` : `on ${on}`;
}

/** How far the clock of a zone is from the one here, in minutes. */
function ahead(zone, now = Date.now()) {
  const at = (z) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { ...(z && { timeZone: z }), hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(now).map((x) => [x.type, Number(x.value)])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute); };
  return Math.round((at(zone) - at('')) / 60e3);
}

/**
 * Questions about what he has just said, and two that he can always answer himself.
 * @param c { before: what the last sentence left on hand, answered: the question he answered last, zoneOf(place), sound() → { level, muted } }
 * @returns { run } or null
 */
function answer(text, { before = null, answered = null, zoneOf = () => null, sound = () => null }) {
  const s = plain(text).replace(/^(?:and|so)\s+/i, '');
  if (!s || s.length > 80) return null;
  if (/^(?:how loud is (?:it|the (?:sound|volume|pc|computer))|what(?:'s| is) the volume(?: (?:at|on|set to))?|how (?:high|low) is the volume|what volume (?:is it|am i|are we) (?:at|on)|is the sound (?:on|off))(?: (?:now|right now|at the moment))?$/i.test(s)) return { run: async () => {
    const got = await Promise.resolve(sound()).catch(() => null), level = got && Number.isFinite(got.level) ? Math.round(got.level) : before?.kind === 'volume' && Number.isFinite(before.level) ? before.level : null;
    return level === null ? null : `${got?.muted ? 'The sound is off, and set to' : 'The volume is at'} ${level}%.`;
  } };
  if (before?.kind === 'volume' && !(before.before >= 0) && /^(?:like|as|back to (?:what|how)|the way) (?:it was )?(?:before|it was)$|^put it back(?: (?:to )?(?:how|where|what) it was)?$/i.test(s)) return { run: async () => 'I don’t know what the volume was before. Give me a number, such as 40.' };
  let m = /^(?:what(?:'s| is) the time difference (?:with|to|between here and|from here to)|how (?:far|many hours) (?:ahead|behind)(?: of (?:us|me))? (?:is|are)) (?!(?:that|it|this|they|there)$)(.{2,40})$/i.exec(s), place = m?.[1].replace(/^(?:the|they in|people in) /i, '');
  if (!m && /^(?:how (?:many hours|far) (?:ahead|behind|away)|how many hours) (?:is|are) (?:that|it|they|there)$|^(?:is that|are they) (?:ahead|behind)(?: of (?:us|me))?$|^what(?:'s| is) the (?:time )?difference$/i.test(s)) place = /\btime (?:is it )?in (.+?)[.?!\s]*$/i.exec(answered?.text || '')?.[1];
  const zone = place && zoneOf(place);
  if (zone) return { run: async () => {
    const min = ahead(zone), h = Math.abs(min) / 60, name = place.replace(/\b\p{L}/gu, (l) => l.toUpperCase());
    if (!min && /^how many hours/i.test(s)) return `No hours at all: ${name} has the same time as you.`;
    return min ? `${name} is ${spanText(h * HOUR)} ${min > 0 ? 'ahead of' : 'behind'} you.` : `${name} has the same time as you.`;
  } };
  return null;
}

module.exports = { told: { fact, mails, events, event, file, answer }, ahead };
