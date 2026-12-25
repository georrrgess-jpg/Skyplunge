'use strict';
// "What was that site I had open yesterday?", "find that article about heat pumps I was reading", "open it",
// "forget the last hour": which sentences are about what was on the screen, answered on this PC.
const { past } = require('./times');
const { find, kindIn, wordsOf } = require('./find');
const { hostOf, lasted, lastSeen, dayOf } = require('./store');

const HAD = "(?:had (?:it |that |them )?(?:open|up)|had been (?:on|reading|looking at|watching)|was (?:on|in|reading|looking at|watching|using|working (?:on|in)|looking up|browsing|viewing)|(?:just )?(?:looked at|read|saw|visited|watched|used|opened|found|viewed|came across|closed)|did (?:i|we) (?:have open|look at|read|see|visit|watch|use|open|find))";
const THING = '(?:(?:web ?)?sites?|websites?|pages?|web ?pages?|articles?|videos?|tabs?|links?|blog(?: post)?|shop|store|recipe|post|documents?|docs?|files?|spreadsheets?|sheets?|pdfs?|presentation|slides|apps?|programs?|windows?|things?|one)';
const I = '(?:i|we)';
const WHAT = new RegExp(`^(?:so )?(?:do you (?:remember|know) )?(?:what|which)(?:'s|s| was| is| were)? (?:the |that |those )?(?:name of (?:the |that ))?(?:[\\w'-]+ ){0,4}?${THING}\\b.{0,80}\\b(?:${I} (?:${HAD})|did ${I} have (?:it )?(?:open|up))`, 'i');
const DOING = new RegExp(`^what (?:was i|were we) (?:doing|looking at|working on|reading|watching|browsing|up to|on)\\b|^what (?:did|had) ${I} (?:have (?:open|up|on (?:my|the) screen)|look at|read|do on (?:my|the|this) (?:pc|computer|laptop))\\b`, 'i');
const FIND = new RegExp(`^(?:find|show(?: me)?|open|reopen|bring(?: me)? back|pull up|get(?: me)? back(?: to)?|go back to|take me back to|look for|search for|where(?:'s| is| was)) (?:me )?(?:again )?(?:the |that |those )(.{0,80}?)\\b(?:that |which )?${I} (?:${HAD})\\b`, 'i');
const LAST = new RegExp(`^when (?:did|was the last time) ${I} (?:last )?(?:have|had|look(?:ed)? at|read|see|saw|visit(?:ed)?|watch(?:ed)?|use[d]?|open(?:ed)?|work(?:ed)? (?:on|in)) (.{2,80}?)(?: (?:open|last))?$`, 'i');
const REWIND = /^(?:rewind|go back in time)(?: to| and (?:find|show me))? (.{2,120})$/i;
const PAGE = /^(?:(?:show|open)(?: me)?|let me see|bring up) (?:my |the |your )?(?:rewind(?: page| timeline)?|timeline|screen history)$/i;

const ON = /^(?:turn|switch) (?:on )?(?:the )?rewind(?: feature)?(?: back)?(?: on)?$|^(?:start|enable|activate|use) (?:the )?rewind(?: feature)?$/i;
const OFF = /^(?:turn|switch) (?:off (?:the )?rewind(?: feature)?|(?:the )?rewind(?: feature)? off)$|^(?:stop|disable|deactivate) (?:the )?rewind(?: feature)?$/i;
const PAUSE = /^(?:pause|suspend) (?:the )?rewind(?: for (?:(an?|\d+|two|three|half an) (minute|hour)s?))?$/i;
const RESUME = /^(?:resume|unpause|continue) (?:the )?rewind$/i;
const FORGET = /^(?:forget|delete|erase|wipe|remove)(?: what (?:was|i had) on (?:my|the) screen(?: in)?)? (?:(?:the )?(?:last|past) (?:(\d+|two|three|four|five|ten|fifteen|thirty) )?(minute|hour|day)s?|(today|yesterday|everything|all(?: of it)?))(?: (?:from|in|of) (?:my |the )?(?:rewind|timeline|screen history))?$/i;
const FORGET_IT = /^(?:forget|delete|remove) (?:that|this|the) (?:page|site|one|website)(?: (?:from|in) (?:my |the )?(?:rewind|timeline))?$/i;

const OPEN = /^(?:(?:yes|yeah|yep|great|ok(?:ay)?|perfect)[, ]+)?(?:(?:open|show(?: me)?|go to|bring up|pull up|reopen) (?:it|that|this|(?:that|the) (?:one|page|site|website|article|document|file|video))|that(?:'s| is)? (?:it|the one)|open)(?: again)?$/i;
const NTH = /^(?:(?:open|show(?: me)?|go to|bring up|no,?|i mean(?:t)?) )?(?:the )?(first|second|third|fourth|last|1st|2nd|3rd|other|next)(?: (?:one|page|site|result|document))?$/i;
const NOT = /^(?:no[, ]*)?(?:(?:that(?:'s| is|'s)? )?not (?:that|it|that one|the one)|(?:the |an? )?(?:other|next|different) one|something else|try again|wrong one)$/i;
const ORDER = { first: 0, '1st': 0, second: 1, '2nd': 1, third: 2, '3rd': 2, fourth: 3 };
const COUNT = { a: 1, an: 1, two: 2, three: 3, four: 4, five: 5, ten: 10, fifteen: 15, thirty: 30, 'half an': 0.5 };
const UNIT = { minute: 60e3, hour: 3600e3, day: 86400e3 };
const FRESH_MS = 4 * 60e3;

const TAB_BACK = /\b(?:the|that|this|my|a) (?:last )?(?:tab|window) (?:that )?i(?:'ve)?(?: have)? (?:just |only just |accidentally )?closed(?: just now| by (?:accident|mistake))?$/i; // the browser opens that one again by itself

const tidy = (text) => text.trim().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '').replace(/^(?:(?:hey|hi|ok|okay|so|um|and|bob|please|can you|could you|help me)[ ,]+)+/i, '').replace(/[ ,]+(?:please|bob|thanks|again)$/i, '');

/** What a sentence asks of it: { act, ... } or null. @param strong is said when only this can be meant, also with rewind switched off */
function understand(text, now = Date.now()) {
  const t = tidy(text);
  if (t.length > 220) return null;
  if (ON.test(t)) return { act: 'on' };
  if (OFF.test(t)) return { act: 'off' };
  if (RESUME.test(t)) return { act: 'resume' };
  if (PAGE.test(t)) return { act: 'page' };
  let m;
  if ((m = PAUSE.exec(t))) return { act: 'pause', ms: m[2] ? (Number(m[1]) || COUNT[m[1].toLowerCase()] || 1) * UNIT[m[2].toLowerCase()] : UNIT.hour };
  // "Forget everything" may be about a lot of things, so it has to say where from.
  if ((m = FORGET.exec(t)) && (m[2] || /rewind|timeline|screen/i.test(t))) {
    if (m[2]) return { act: 'forget', from: now - (Number(m[1]) || COUNT[m[1]?.toLowerCase()] || 1) * UNIT[m[2].toLowerCase()], to: now, sure: true };
    const when = m[3].toLowerCase();
    if (/^(?:all|every)/.test(when)) return { act: 'clear' };
    const p = past(when, now);
    return { act: 'forget', from: p.from, to: p.to, sure: false };
  }
  if ((m = LAST.exec(t))) return { act: 'last', words: wordsOf(m[1]), kind: kindIn(m[1]) };
  if (TAB_BACK.test(t)) return null;
  const asks = WHAT.test(t) || DOING.test(t) || FIND.test(t) || (REWIND.test(t) && past(t, now));
  if (!asks) return null;
  const time = past(t, now), rest = (time?.rest || t).replace(/\brewind\b/gi, ' '), words = wordsOf(rest.replace(/\b(?:doing|up to|using|browsing|looking up|came across|closed|on)\b/gi, ' '));
  if (!time && !words.length && !kindIn(rest)) return null;
  if (/\b(?:you|he|she|they|bob)\b/i.test(rest.replace(/\bdo you (?:remember|know)\b/i, '')) && !/\b(?:i|we)\b/i.test(rest)) return null;
  return { act: 'find', words, kind: kindIn(rest.replace(/\bscreen\b/gi, ' ')), ...(time && { from: time.from, to: time.to, label: time.label }), opens: /^(?:open|reopen|go back to|take me back|get(?: me)? back)/i.test(t) };
}

const clock = (at) => new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
/** "Yesterday at 3:12 PM" */
function whenSaid(at, now) {
  const day = dayOf(at), back = Math.round((new Date(`${dayOf(now)}T12:00`) - new Date(`${day}T12:00`)) / 86400e3);
  const said = back === 0 ? 'today' : back === 1 ? 'yesterday' : back < 7 ? `on ${new Date(at).toLocaleDateString('en-US', { weekday: 'long' })}` : `on ${new Date(at).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}`;
  return `${said} at ${clock(at)}`;
}
const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const named = (e) => `“${cut(e.title || hostOf(e.url) || e.app, 90)}”`;
const whereFrom = (e) => (e.url ? ` on ${hostOf(e.url)}` : e.app ? ` in ${e.app}` : '');
/** When it was seen in the span that was asked about. */
const seenAt = (e, from = 0, to = Infinity) => Math.max(from, (e.spans.findLast(([a, b]) => a <= to && b >= from) || e.spans.at(-1))[0]);

/**
 * @param deps { store, watcher, on(), able(), prefer(patch), page(), open(entry), agent, own(), now }
 * @returns something for session.use()
 */
function rewindSkill({ store, watcher, on, able = () => true, prefer, page, open, own = () => true, now = Date.now }) {
  let shown = null; // { list, at: which one was named, time }
  const does = (run, care = 'soon') => ({ care, run });
  const fresh = () => shown && now() - shown.time < FRESH_MS;
  const say = (i, first = '') => {
    shown = { ...shown, at: i, time: now() };
    const { e } = shown.list[i];
    return `${first}${named(e)}${whereFrom(e)}, ${whenSaid(seenAt(e, shown.from, shown.to), now())}.`;
  };
  const openIt = async (i) => {
    const e = shown.list[i]?.e;
    if (!e) return { answer: 'There are no more that fit.' };
    shown = { ...shown, at: i, time: now() };
    if (!e.url && !e.file) return { answer: `That was the program ${e.app}, and I don’t know what file it had open.` };
    try {
      await open(e);
    } catch {
      return { answer: `I couldn’t open ${named(e)}. It may have been moved.` };
    }
    return { answer: `Here is ${named(e)}.`, voice: 'Here you go.' };
  };

  async function look(w) {
    await watcher.prove({ now: true }).catch(() => {});
    const time = { from: w.from ?? 0, to: w.to ?? Infinity }, list = find(store, { ...w, ...time });
    const when = w.label ? ` ${w.label}` : '';
    if (!list.length) {
      const any = w.words.length && w.label ? find(store, { ...w, from: 0, to: Infinity }) : [];
      if (!any.length) return { answer: w.words.length ? `I found nothing like that${when}. I only know what I’ve seen since Rewind was on, without private windows.` : `I have nothing from${when || ' then'}.` };
      shown = { list: any, at: 0, time: now() };
      return { answer: `Not${when}, but there was ${say(0)} Shall I open it?`, voice: `Not${when}, but there was ${named(any[0].e)}${whereFrom(any[0].e)}. Shall I open it?` };
    }
    shown = { list, at: 0, time: now(), ...time };
    if (w.act === 'last') {
      const e = list.reduce((a, b) => (lastSeen(b.e) > lastSeen(a.e) && b.fit >= a.fit - 0.05 ? b : a)).e;
      shown.at = list.findIndex((x) => x.e === e);
      return { answer: `The last time was ${whenSaid(lastSeen(e), now())}: ${named(e)}${whereFrom(e)}.` };
    }
    if (w.opens && w.words.length && (list.length === 1 || list[0].score - list[1].score > 0.12)) return openIt(0);
    // Words that point at one of them, or only a time: then the few that were open longest.
    if (w.words.length || list.length === 1) {
      const others = list.slice(1, 3).filter((x) => list[0].score - x.score < 0.12);
      return { answer: `${say(0, 'That was ')}${others.length ? ` It could also be ${others.map((x) => named(x.e)).join(' or ')}.` : ''} Shall I open it?`, voice: `That was ${named(list[0].e)}${whereFrom(list[0].e)}. Shall I open it?` };
    }
    const three = [...list].sort((a, b) => lasted(b.e) - lasted(a.e)).slice(0, 3);
    shown.list = [...three, ...list.filter((x) => !three.includes(x))];
    const start = w.label ? `${w.label[0].toUpperCase()}${w.label.slice(1)}` : 'Lately';
    return {
      answer: `${start} you had these open longest:\n${three.map((x, i) => `${i + 1}. ${cut(x.e.title, 80)}${whereFrom(x.e)}, ${whenSaid(seenAt(x.e, time.from, time.to), now()).replace(/^.* at /, '')}`).join('\n')}\nSay “open the first one”, or tell me what it was about.`,
      voice: `${start} you had ${three.map((x) => named(x.e)).join(', and ')}. Which one do you mean?`,
    };
  }

  return {
    order: 41,
    heardList: (list) => void (shown = { list: list.map((e) => ({ e })), at: 0, time: now() }),
    match(text, { running = false, wasAsked = false } = {}) {
      if (!own()) return null;
      const t = tidy(text);
      if (fresh() && !running) {
        const n = NTH.exec(t), i = n && (n[1].toLowerCase() === 'last' ? shown.list.length - 1 : ORDER[n[1].toLowerCase()] ?? shown.at + 1);
        if (/^(?:yes|yeah|yep|sure|yes please|please do|go ahead)$/i.test(t) || OPEN.test(t)) return does(() => openIt(shown.at), 'certain');
        if (n) return does(() => openIt(i), 'certain');
        if (NOT.test(t)) return does(async () => (shown.at + 1 < shown.list.length ? { answer: `${say(shown.at + 1, 'Then maybe ')} Shall I open it?` } : ((shown = null), { answer: 'Then I don’t know. Tell me a word that was on it.' })), 'certain');
        if (FORGET_IT.test(t)) return does(async () => {
          const { e } = shown.list[shown.at];
          store.forget({ id: e.id });
          shown = null;
          return { answer: `${named(e)} is gone from Rewind.` };
        });
      }
      if (wasAsked) return null;
      const w = understand(text, now());
      if (!w) return null;
      switch (w.act) {
        case 'on': return does(async () => {
          if (on()) return (watcher.pause(0), { answer: 'Rewind is on.' });
          if (!able()) return { answer: 'This PC can’t encrypt what I would keep, so Rewind stays off.' };
          prefer({ rewind: true });
          return { answer: 'Rewind is on. From now on I note which pages and documents you have open, in words, encrypted on this PC. Private windows, password managers and banks are left out. Ask me later what you had open.', voice: 'Rewind is on. From now on you can ask me what you had open.' };
        });
        case 'off': return does(async () => (prefer({ rewind: false }), { answer: 'Rewind is off. What I kept is still there until you wipe it on its page.', voice: 'Rewind is off.' }));
        case 'page': return does(async () => (page(), { answer: on() ? 'Here is what you had open.' : 'Rewind is off. You can switch it on here.' }));
        default:
      }
      if (!on() && !store.list().length) {
        if (!['find', 'last'].includes(w.act)) return /rewind/i.test(t) ? does(async () => ({ answer: 'Rewind is off, and nothing is kept.' })) : null;
        if (running) return null;
        return does(async () => ({ answer: 'I can’t say, because Rewind is off and I kept nothing. Say “turn on Rewind” and from then on I’ll remember which pages and documents you had open, on this PC only.', voice: 'I can’t say, because Rewind is off. Say turn on Rewind, and I’ll remember from then on.' }));
      }
      if (w.act === 'pause') return does(async () => (watcher.pause(w.ms), { answer: `I’ll look away until ${clock(now() + w.ms)}.` }));
      if (w.act === 'resume') return does(async () => (watcher.pause(0), { answer: 'Rewind goes on.' }));
      if (w.act === 'clear') return does(async () => (page(), { answer: 'You can wipe all of it here, with one press.' }));
      if (w.act === 'forget') return does(async () => {
        store.forget({ from: w.from, to: w.to });
        watcher.forget({ from: w.from });
        shown = null;
        return { answer: 'Done. Nothing of that time is left in Rewind.' };
      });
      if (running) return null;
      return does(() => look(w));
    },
  };
}

module.exports = { rewindSkill, understand, whenSaid, named, whereFrom, cut };
