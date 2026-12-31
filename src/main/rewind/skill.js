'use strict';
// "What was that site I had open yesterday?", "find that article about heat pumps I was reading", "open it",
// "forget the last hour": which sentences are about what was on the screen, answered on this PC.
const { past } = require('./times');
const { seek, asking, wordsOf, fit } = require('./find');
const { hostOf, lasted, lastSeen, dayOf } = require('./store');

const VERB = '(?:looked (?:at|up|into)|read|saw|visited|watched|used|opened|found|viewed|came across|stumbled (?:upon|on|across)|closed|checked(?: out)?|edited|worked on|browsed|clicked on|listened to|searched(?: for)?|googled|was (?:on|in))';
const DOING_IT = '(?:on|in|reading|looking (?:at|for|into|up|through)|watching|using|working (?:on|in)|browsing|viewing|editing|writing|checking(?: out)?|listening to|comparing|studying|playing|filling (?:in|out)|scrolling(?: through)?|reviewing|going through)';
const HAD = `(?:had (?:it |that |them |this )?(?:open|up|on)|had been ${DOING_IT}|(?:was|were) (?:just |last |busy )?${DOING_IT}|(?:just |last |recently |already )?${VERB}|did (?:i|we) (?:just |last )?(?:have (?:open|up|on)|look (?:at|up|into)|read|see|visit|watch|use|open|find|check(?: out)?|edit|work on|close|browse))`;
const THING = '(?:(?:web ?)?sites?|websites?|pages?|web ?pages?|articles?|videos?|documentar(?:y|ies)|tabs?|links?|blog(?: post)?|shop|store|recipe|post|threads?|documents?|docs?|files?|spreadsheets?|sheets?|pdfs?|presentation|power ?points?|slides|apps?|programs?|windows?|things?|one)';
const I = '(?:i|we)', THE = '(?:the |that |those |this |my |some )', WHO = '(?:what|which)(?:\'s|s| was| is| were|\'re)?';
const WHAT = new RegExp(`^(?:so )?(?:do you (?:remember|know) )?${WHO} ${THE}?(?:name of ${THE}|url (?:of|for) ${THE})?(?:[\\w'-]+ ){0,5}?${THING}\\b.{0,80}\\b(?:${I} (?:${HAD})|did ${I} (?:just |last )?(?:have (?:it )?(?:open|up)|visit|look at|read|watch|use|work on|close|go to))`, 'i');
const LISTS = new RegExp(`^(?:what|which) (?:all |other |else )?(?:sites?|websites?|pages?|web ?pages?|tabs?|articles?|videos?|documents?|files?|apps?|programs?|things?)? ?(?:did|have|had|was|were) ${I} (?:been )?(?:have (?:open|up)|visit(?:ed)?|on|open(?:ed)?|read(?:ing)?|look(?:ed|ing)? at|use(?:d)?|using|working on|worked on|watch(?:ed|ing)?|had open)\\b|^(?:list|show(?: me)?|tell me) (?:everything|all(?: the (?:pages|sites|tabs|documents))?|what|the (?:pages|sites|tabs|documents|articles|videos)) ${I} (?:${HAD})`, 'i');
const CHANGED = /^(?:what|which|show(?: me)?|list)(?: are)? (?:the |my )?(?:documents?|docs?|files?|spreadsheets?|presentations?) (?:that )?(?:(?:did|have) )?i (?:last |just )?(?:changed?|edit(?:ed)?|saved?|updated?|touch(?:ed)?|work(?:ed)? on)\b/i;
const DOING = new RegExp(`^what (?:was i|were we|have i been|have we been) (?:just |last |busy )?(?:doing|up to|on|busy with|in the middle of|${DOING_IT})\\b|^what (?:did|had|have) ${I} (?:just |last |all )?(?:have (?:open|up|on (?:my|the) screen)|had open|look(?:ed)? at|read|do on (?:my|the|this) (?:pc|computer|laptop)|work(?:ed)? on)\\b|^what was (?:on|up on) (?:my|the) screen\\b`, 'i');
const FIND = new RegExp(`^(?:find|show(?: me)?|open|reopen|bring(?: me)?(?: back| up)?|pull up|get(?: me)?(?: back)?(?: to)?|go(?: back)? to|take me(?: back)? to|look for|search for|dig (?:up|out)|remind me (?:of|about)|give me(?: back)?|i (?:need|want|can't find|cannot find|lost)|where(?:'s| is| was|'d)) (?:me )?(?:back )?(?:up )?(?:again )?(?:the |that |those |this |my |an? )(.{0,80}?)\\b(?:that |which )?${I} (?:${HAD})\\b`, 'i');
// "Where did I read about whales?", "I was reading something about whales yesterday, what was it?", "did I look at any flats in Lisbon?"
const WHERE = new RegExp(`^where (?:did|was|have) ${I} (?:just )?(?:see|seen|read|reading|watch|watching|find|found|looking at|come across|look at)\\b(?: (?:it|that|this))?(?: (?:something |anything |the (?:thing|bit|part|article|page) )?(?:about|on|that|with|where|how|for|of))? .{3,}`, 'i');
const TOLD = new RegExp(`^(?:(?:yesterday|earlier|today|last (?:week|night|month)|this morning|the other day|recently),? )?${I} (?:had an?|had some|saw|read|found|watched|was (?:just )?(?:reading|looking at|watching|on|browsing)|came across|visited|opened) (?:an? |some |this |the |something ).{3,90}?[,.;]? (?:(?:and |but )?(?:what|where|which)(?:'s| was| is| did).{0,40}|(?:and |but |now )?i (?:can't|cannot|don't|closed|lost).{0,60}|(?:can|could) you (?:find|open|bring|get|show|pull).{0,40}|(?:find|open|bring|get|show|pull)(?: me)? (?:it|that|up|back).{0,20})$`, 'i');
const DID = new RegExp(`^(?:did|have|had) ${I} (?:ever |already |recently )?(?:look(?:ed)? (?:at|up|into)|read|visit(?:ed)?|watch(?:ed)?|open(?:ed)?|been on|come across) (?:any(?:thing)?|an?|the|that|some(?:thing)?|on)\\b.{2,80}`, 'i');
// "The page from yesterday about whales", "yesterday's article about whales"
const FROM = new RegExp(`^(?:find|show(?: me)?|open|reopen|bring(?: me)?(?: back| up)?|pull up|get(?: me)?(?: back)?(?: to)?|go back to|take me back to|where(?:'s| is| was)) (?:me )?(?:the |that |those |my )?(?:.{0,40} )?(?:sites?|websites?|pages?|articles?|videos?|tabs?|recipes?)\\b.{0,60}`, 'i');
const FREE = new RegExp(`^${WHO} (?:${THE})?(?!(?:score|weather|time|capital|name|answer|reason|point|word)\\b).{2,70}? (?:that |which )?(?:${I} (?:${HAD})|(?<=\\s)did ${I} (?:just |last )?(?:look at|read|see|visit|watch|open|find|check(?: out)?|have open|work on|have (?:it |that )?on)|(?<=\\s)(?:was|were) ${I} (?:just |last )?${DOING_IT})(?: .{1,60})?$`, 'i');
const LEFT = /^where (?:did i (?:leave|stop|get to)|was i)(?: off)?(?: (?:with|on|in|at) (.{2,60}))?$|^take me back to what (?:i|we) (?:was|were) (?:doing|working on|reading|looking at)$/i;
const LAST = new RegExp(`^when (?:did|was the last time|have) (?:that )?${I} (?:last )?(?:have|had|look(?:ed)? at|read|see|saw|visit(?:ed)?|watch(?:ed)?|use[d]?|open(?:ed)?|work(?:ed)? (?:on|in)|edit(?:ed)?|was on|on|go to|went to|been on) (.{2,80}?)(?: (?:open|last))?$`, 'i');
// "When did I last see my mother", "have a haircut", "use the car": about a page or a program only when something fits.
const LOOSE = new RegExp(`^when (?:did|was the last time|have) (?:that )?${I} (?:last )?(?:have|had|see|saw|used?|was on|on|go to|went to|been on) `, 'i');
const REWIND = /^(?:rewind|go back in time)(?: to| and (?:find|show me))? (.{2,120})$/i;
const PAGE = /^(?:(?:show|open)(?: me)?|let me see|bring up|go to) (?:my |the |your )?(?:rewind(?: page| timeline| history)?|timeline|screen history)$/i;
// Somebody else's: what was said, eaten, planned or sent, and what is on a list, in the calendar or in the mail.
const OTHERS = /\b(?:e-?mails?|mails?|inbox|calendar|meetings?|appointments?|reminders?|tasks?|to-?dos?|notes? to self|orders?|passwords?|dreams?|conversation|chat)\b|\bi (?:said|asked|told|ate|sent|bought|paid|spent|parked|promised)\b|\bsupposed to\b/i;

const ON = /^(?:turn|switch) (?:on )?(?:the )?rewind(?: feature)?(?: back)?(?: on)?$|^(?:start|enable|activate|use) (?:the )?rewind(?: feature)?$/i;
const OFF = /^(?:turn|switch) (?:off (?:the )?rewind(?: feature)?|(?:the )?rewind(?: feature)? off)$|^(?:stop|disable|deactivate) (?:the )?rewind(?: feature)?$/i;
const PAUSE = /^(?:pause|suspend) (?:the )?rewind(?: for (?:(an?|\d+|two|three|half an) (minute|hour)s?))?$/i;
const RESUME = /^(?:resume|unpause|continue) (?:the )?rewind$/i;
const FORGET = /^(?:forget|delete|erase|wipe|remove)(?: what (?:was|i had) on (?:my|the) screen(?: in)?)? (?:(?:the )?(?:last|past) (?:(\d+|two|three|four|five|ten|fifteen|thirty) )?(minute|hour|day)s?|(today|yesterday|everything|all(?: of it)?))(?: (?:from|in|of) (?:my |the )?(?:rewind|timeline|screen history))?$/i;
const FORGET_IT = /^(?:forget|delete|remove) (?:that|this|the) (?:page|site|one|website)(?: (?:from|in) (?:my |the )?(?:rewind|timeline))?$/i;

const OPEN = /^(?:(?:yes|yeah|yep|great|ok(?:ay)?|perfect|exactly|right)[,. ]+)*(?:(?:open|show(?: me)?|go to|bring up|bring|pull up|reopen|take me to|let me see|get)(?: me)? (?:it|that|this|(?:that|the|this) (?:one|page|site|website|article|document|file|video|recipe))(?: up| back)?|that(?:'s| is| was|s)? (?:it|the one|the right one|right)|open(?: up)?|the first one,? open it)(?: again| for me)?$/i;
const NTH = /^(?:(?:yes|no|nah|and|or|then|maybe|try|i think)[, ]+)*(?:(?:open|show(?: me)?|go to|bring up|pull up|take|i mean(?:t)?|it(?:'s| was)|try) )?(?:the |number )?(first|second|third|fourth|last|1st|2nd|3rd|other|next|one|two|three|four|1|2|3|4)(?: (?:one|page|site|result|document|video|article))?(?: (?:then|instead|please))?$/i;
const NOT = /^(?:no|nope|nah|no[, ]+(?:that(?:'s| is|s)? )?(?:wrong|not right)|(?:no[, ]*|hmm[, ]*)?(?:(?:that(?:'s| is|s)?|it(?:'s| is|s)?|this is) )?not (?:that|it|that one|the one|what i mean(?:t)?|the right one)|(?:no[, ]*)?(?:(?:the |an? )?(?:other|next|different|another) one|another|something else|try again|wrong one|what else|any others?|anything else|the wrong one))$/i;
// What was there before it, and after it.
const ROUND = /^(?:and |what about |how about |open |show me )*(?:the (?:one|page|site|thing) |what (?:was|did i have open|came|was i on|was i looking at|did i look at|did i open) )?(?:right |just )?(before|after)(?: (?:that|it|this|that one|this one))?$|^(?:and )?(?:the )?(previous|following)(?: one)?$|^(?:go )?(?:one|a bit|a little) (?:further )?(back|earlier|later)$|^and (then)$/i;
const WHEN_IT = /^(?:and )?(?:when (?:was (?:that|it)|did i (?:have it open|open (?:it|that)|see (?:it|that)|look at (?:it|that)|read (?:it|that)))(?: exactly)?|what (?:day|time) was (?:that|it))$/i;
const LONG_IT = /^(?:and )?(?:(?:for )?how long (?:was (?:i on (?:it|that|there)|it open|that open)|did i (?:have (?:it|that) open|look at (?:it|that)|read (?:it|that)|spend (?:on|with) (?:it|that)))|how much time did i spend (?:on|there|with) ?(?:it|that)?)$/i;
const NARROW = /^(?:no[, ]*|and |i mean(?:t)? |not that[, ]*|maybe |it was |what about |how about |or |show me |open )*(?:the |that )?(?:one|page|site|website|article|video|document|file|recipe|shop)s? (.{2,80})$|^(?:no[, ]*|and |it was |i mean(?:t)? |maybe |what about |how about )+(?:(?:it was |something )?(?:about|from|on|with|in) )?(.{3,80})$/i;
const ORDER = { first: 0, '1st': 0, one: 0, 1: 0, second: 1, '2nd': 1, two: 1, 2: 1, third: 2, '3rd': 2, three: 2, 3: 2, fourth: 3, four: 3, 4: 3 };
const COUNT = { a: 1, an: 1, two: 2, three: 3, four: 4, five: 5, ten: 10, fifteen: 15, thirty: 30, 'half an': 0.5 };
const UNIT = { minute: 60e3, hour: 3600e3, day: 86400e3 };
const FRESH_MS = 4 * 60e3;

// Only an immediate browser command. A title, date or other qualifier
// still needs a search through the history of what was on screen.
const TAB_BACK = /^(?:reopen|restore|recover|bring back|get back|open|open again|undo closing) (?:the|that|this|my|a) (?:last )?(?:(?:browser )?tab|window) (?:(?:that|which) )?i(?:'ve| have)? (?:just |only just )?(?:accidentally )?closed(?: just now| by (?:accident|mistake))?$/i;
const BRING_BACK = /^(?:bring|get) (?:the|that|my) (?:browser )?tab (?:that )?i (?:just )?(?:accidentally )?closed back(?: up)?$/i;
const PAGE_BACK = /^(?:go|take me|bring me) back to the (?:page|site|website) (?:that )?(?:i was|we were) just on$/i;

const tidy = (text) => text.trim().replace(/[‘’]/g, "'").replace(/[ ,]+(?:um+|uh+|er+|you know|i think|i guess|i believe|or (?:something|so|whatever)(?: like that)?)\b,?(?= |[.!?]|$)/gi, '').replace(/[.!?\s]+$/, '').replace(/^(?:(?:hey|hi|ok|okay|so|um+|uh+|and|bob|please|can you|could you|would you|will you|help me(?: to)?|hmm+|wait|tell me|do you (?:know|remember)|any idea)[ ,]+)+(?=\w)/i, '').replace(/[ ,]+(?:please|bob|thanks|thank you|again|for me)$/i, '');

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
  if ((m = LAST.exec(t)) && !OTHERS.test(m[1])) return { act: 'last', ...asking(m[1]), weak: LOOSE.test(t) && !new RegExp(`\\b${THING}\\b`, 'i').test(m[1]) };
  if (TAB_BACK.test(t) || BRING_BACK.test(t) || PAGE_BACK.test(t)) return null;
  const time = past(t, now);
  const strong = WHAT.test(t) || CHANGED.test(t) || DOING.test(t) || LISTS.test(t) || (FIND.test(t) && !OTHERS.test(t)) || (REWIND.test(t) && time);
  // These may be about something else as well, so they count only when something fits.
  const left = LEFT.exec(t), weak = !strong && !OTHERS.test(t) && !!(left || WHERE.test(t) || TOLD.test(t) || (DID.test(t) && !/\b(?:message|mail|say|tell|eat|answer)\b/i.test(t)) || (FROM.test(t) && time) || FREE.test(t));
  if (!strong && !weak) return null;
  const rest = (time?.rest || t).replace(ABOUT_IT, ' ').replace(CHANGED.test(t) ? /\b(?:chang|edit|sav|updat|touch)\w*/gi : /$^/, ' '), what = { ...asking(rest), ...(time && { from: time.from, to: time.to, at: time.at ?? null, label: time.label }) };
  if (left) return { act: 'find', weak: true, ...what, words: wordsOf(left[1] || ''), opens: /^take/i.test(t), latest: true };
  if (!time && !what.words.length && !what.kind && !(DOING.test(t) || LISTS.test(t))) return null;
  if (/\b(?:you|he|she|they|bob)\b/i.test(rest) && !/\b(?:i|we)\b/i.test(rest)) return null;
  // Without a time, "what was I just looking at" is about the last few minutes.
  const latest = !time && !what.words.length && /\bjust\b|\blast\b/i.test(t);
  return { act: 'find', weak, ...what, ...(latest && { latest }), opens: /^(?:open|reopen|go(?: back)? to|take me|get(?: me)? back|bring(?: me)? back)/i.test(t) };
}
// What is said around it, and is no word that was on the page.
const ABOUT_IT = /\b(?:do you (?:remember|know)|(?:can|could) you (?:find|open|bring|get|show|pull)|i (?:can't|cannot) (?:find|remember)(?: it)?|i (?:closed|lost) it|doing|up to|using|busy with|in the middle of|browsing|looking (?:up|for|into|through)|came across|stumbled (?:upon|on|across)|going through|scrolling through|closed|lost|on|out|up|just|already|ever|where|what|which|url|link|its|need|want|give|pull|dig|find|bring|back|get)\b/gi;

const clock = (at) => new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
/** "Yesterday at 3:12 PM" @param loose without the hour */
function whenSaid(at, now, loose = false) {
  const day = dayOf(at), back = Math.round((new Date(`${dayOf(now)}T12:00`) - new Date(`${day}T12:00`)) / 86400e3);
  const said = back === 0 ? 'today' : back === 1 ? 'yesterday' : back < 7 ? `on ${new Date(at).toLocaleDateString('en-US', { weekday: 'long' })}` : `on ${new Date(at).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}`;
  return loose ? said : `${said} at ${clock(at)}`;
}
/** "About 40 minutes" */
const longSaid = (ms) => (ms < 90e3 ? 'About a minute' : ms < 55 * 60e3 ? `About ${Math.round(ms / 60e3)} minutes` : ms < 75 * 60e3 ? 'About an hour' : `About ${String(Math.round(ms / 1800e3) / 2).replace('.5', ' and a half')} hours`);
const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const named = (e) => `“${cut(e.title || hostOf(e.url) || e.app, 90)}”`;
const whereFrom = (e) => (e.url ? ` on ${hostOf(e.url)}` : e.app ? ` in ${e.app}` : '');
/** When it was seen in the span that was asked about. */
const seenAt = (e, from = 0, to = Infinity) => Math.max(from, (e.spans.findLast(([a, b]) => a <= to && b >= from) || e.spans.at(-1))[0]);

/**
 * @param deps { store, watcher, on(), able(), prefer(patch), page(), open(entry), agent, own(), now, files(what): what the dates of their files say, or null }
 * @returns something for session.use()
 */
function rewindSkill({ store, watcher, on, able = () => true, prefer, page, open, own = () => true, now = Date.now, files = async () => null }) {
  let shown = null; // { list, at: which one was named, time }
  const does = (run, care = 'soon') => ({ care, run });
  const fresh = () => shown && now() - shown.time < FRESH_MS;
  const say = (i, first = '') => {
    shown = { ...shown, at: i, time: now(), over: false };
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

  const openedBy = (list, w) => w.opens && w.words.length && (list.length === 1 || list[0].score - list[1].score > 0.12);
  const maybe = (x) => (x.fit < 0.5 ? 'It may have been ' : 'That was ');

  async function look(w) {
    await watcher.prove({ now: true }).catch(() => {});
    const time = { from: w.from ?? 0, to: w.to ?? Infinity }, when = w.label ? ` ${w.label}` : '';
    const newest = w.latest && !w.words.length;
    let list = await seek(store, { ...w, ...time }, newest ? Infinity : 12, now());
    // The day is remembered less well than the thing: what fits much better on another day is told, with its day.
    const lacks = !(list[0]?.fit >= 0.55) || (w.sort >= 0 && !list.some((x) => x.like));
    const any = (w.words.length || w.sort >= 0) && w.label && lacks ? await seek(store, { ...w, from: 0, to: Infinity, at: null }, 12, now()) : [];
    if (w.weak && Math.max(list[0]?.fit || 0, any[0]?.fit || 0) < (w.words.length ? 0.5 : 0.1)) return null; // it was about something else
    if (any.length && (!list.length || any[0].fit > list[0].fit + 0.25 || (any[0].like && any[0].fit >= list[0].fit && !list[0].like))) {
      shown = { list: any, at: 0, time: now() };
      return { answer: `Not${when}, but there was ${say(0)} Shall I open it?`, voice: `Not${when}, but there was ${named(any[0].e)}${whereFrom(any[0].e)}, ${whenSaid(seenAt(any[0].e), now(), true)}. Shall I open it?` };
    }
    if (!list.length) return { answer: w.words.length ? `I found nothing like that${when}. I only know what I’ve seen since Rewind was on, without private windows. Another word that was on it may help.` : `I have nothing from${when || ' then'}.` };
    // What is in front this very moment they can see themselves.
    if (newest) list = list.sort((a, b) => (lastSeen(a.e) >= now() - 8e3) - (lastSeen(b.e) >= now() - 8e3) || lastSeen(b.e) - lastSeen(a.e)).slice(0, 12);
    shown = { list, at: 0, time: now(), ...time };
    if (w.act === 'last') {
      const e = list.reduce((a, b) => (lastSeen(b.e) > lastSeen(a.e) && b.fit >= a.fit - 0.05 && !(a.like && !b.like) ? b : a)).e;
      shown.at = list.findIndex((x) => x.e === e);
      return { answer: `The last time was ${whenSaid(lastSeen(e), now())}: ${named(e)}${whereFrom(e)}.` };
    }
    if (openedBy(list, w) || (w.latest && w.opens)) return openIt(0);
    // Words that point at one of them, or a moment: then what it was. Only a day: then the few that were open longest.
    const pointed = w.words.length || w.latest || (w.sort >= 0 && list[0].like) || (w.at != null && list[0].e.spans.some(([a, b]) => a - 60e3 <= w.at && b + 60e3 >= w.at));
    if (pointed || list.length === 1) {
      const others = list.slice(1, 3).filter((x) => list[0].score - x.score < 0.12 && !w.latest);
      return { answer: `${say(0, maybe(list[0]))}${others.length ? ` It could also be ${others.map((x) => named(x.e)).join(' or ')}.` : ''} Shall I open it?`, voice: `${maybe(list[0])}${named(list[0].e)}${whereFrom(list[0].e)}. Shall I open it?` };
    }
    const three = [...list].sort((a, b) => lasted(b.e) - lasted(a.e)).slice(0, 3);
    shown.list = [...three, ...list.filter((x) => !three.includes(x))];
    const start = w.label ? `${w.label[0].toUpperCase()}${w.label.slice(1)}` : 'Lately', more = list.length - three.length;
    return {
      answer: `${start} you had these open longest:\n${three.map((x, i) => `${i + 1}. ${cut(x.e.title, 80)}${whereFrom(x.e)}, ${whenSaid(seenAt(x.e, time.from, time.to), now()).replace(time.to - time.from > 30 * 3600e3 ? /^$/ : /^.* at /, '')}`).join('\n')}\nSay “open the first one”, or tell me what it was about.${more > 3 ? ' The whole day is on the page Rewind.'.replace('The whole day', time.to - time.from > 30 * 3600e3 ? 'All of it' : 'The whole day') : ''}`,
      voice: `${start} you had ${three.map((x) => named(x.e)).join(', and ')}. Which one do you mean?`,
    };
  }

  /** What was in front right before or after the one that was named. */
  async function beside(way) {
    const { e } = shown.list[shown.at], [a, b] = e.spans.findLast(([x, y]) => x <= (shown.to ?? Infinity) && y >= (shown.from ?? 0)) || e.spans.at(-1), later = /after|follow|later|then/i.test(way);
    const spans = store.within(later ? b : a - 12 * 3600e3, later ? b + 12 * 3600e3 : a).filter((x) => x.id !== e.id && !(x.url && x.url === e.url)).flatMap((x) => x.spans.map((s) => ({ e: x, s })));
    const [next] = spans.filter(({ s }) => (later ? s[0] >= b - 5e3 : s[1] <= a + 5e3)).sort((x, y) => (later ? x.s[0] - y.s[0] : y.s[1] - x.s[1]));
    if (!next) return { answer: `I have nothing from ${later ? 'after' : 'before'} that.` };
    const i = shown.list.findIndex((x) => x.e.id === next.e.id);
    if (i < 0) shown.list.splice(shown.at + 1, 0, { e: next.e, score: 0, fit: 1 });
    Object.assign(shown, { at: i < 0 ? shown.at + 1 : i, time: now(), from: next.s[0], to: next.s[1] });
    return { answer: `${later ? 'After' : 'Before'} that you had ${named(next.e)}${whereFrom(next.e)}, ${whenSaid(next.s[0], now())}. Shall I open it?`, voice: `${later ? 'After' : 'Before'} that you had ${named(next.e)}${whereFrom(next.e)}. Shall I open it?` };
  }

  /** "The one about boots", "no, the one from Monday": among those that fit, else among all. @returns what to do, or null when it says nothing */
  function narrower(said) {
    const time = past(said, now()), what = asking(said, time);
    if (!what.words.length && !time && what.sort < 0) return null;
    return async () => {
      const span = { from: time?.from ?? shown.from ?? 0, to: time?.to ?? shown.to ?? Infinity }, before = shown.words || [];
      const tries = [{ ...what, words: what.words.length ? what.words : before, ...span }, { ...what, words: [...before, ...what.words], from: 0, to: Infinity }, { ...what, from: time?.from ?? 0, to: time?.to ?? Infinity }];
      for (const ask of tries) {
        const list = (await seek(store, ask, 12, now())).filter((x) => x.fit >= 0.45 && fit(x.e, what.words) >= 0.5);
        if (!list.length) continue;
        const words = [...new Set([...before, ...what.words])];
        shown = { list, at: 0, time: now(), from: ask.from, to: ask.to, words };
        return { answer: `${say(0, 'Then it was ')} Shall I open it?`, voice: `Then it was ${named(list[0].e)}${whereFrom(list[0].e)}. Shall I open it?` };
      }
      shown.time = now();
      return { answer: 'I found nothing like that either. Tell me another word that was on it, or the day.' };
    };
  }

  return {
    order: 41,
    heardList: (list) => void (shown = { list: list.map((e) => ({ e })), at: 0, time: now() }),
    match(text, { running = false, wasAsked = false, beside: other } = {}) {
      if (!own()) return null;
      const t = tidy(text);
      if (fresh() && !running) {
        const n = NTH.exec(t), i = n && (n[1].toLowerCase() === 'last' ? shown.list.length - 1 : ORDER[n[1].toLowerCase()] ?? shown.at + 1);
        if ((!shown.over && /^(?:(?:yes|yeah|yep|yup|sure|ok|please|please do|go ahead|do it|go on)[, ]*)+$/i.test(t)) || OPEN.test(t)) return does(() => openIt(shown.at), 'certain');
        const round = ROUND.exec(t), one = shown.list[shown.at]?.e;
        if (round && one) return does(() => beside(round.slice(1).find(Boolean)), 'certain');
        if (WHEN_IT.test(t) && one) return does(async () => ({ answer: `${named(one)}${whereFrom(one)}, ${whenSaid(seenAt(one, shown.from, shown.to), now())}.` }), 'certain');
        if (LONG_IT.test(t) && one) return does(async () => ({ answer: `${longSaid(lasted(one))} in all, first ${whenSaid(one.spans[0][0], now())}.` }), 'certain');
        if (n && (shown.list.length > 1 || /first|1|one/i.test(n[1]))) return does(() => openIt(/other|next/i.test(n[1]) && shown.at + 1 >= shown.list.length ? 0 : i), 'certain');
        if (NOT.test(t)) return does(async () => {
          const rest = shown.list.length - shown.at - 1, near = rest && shown.list[shown.at].score - shown.list[shown.at + 1].score < 0.35;
          // A plain no may only mean that it need not be opened.
          if (rest && (near || !/^(?:no|nope|nah)$/i.test(t))) return { answer: `${say(shown.at + 1, 'Then maybe ')} Shall I open it?` };
          if (/^(?:no|nope|nah)$/i.test(t)) return (shown = null), { answer: 'Okay.' };
          Object.assign(shown, { over: true, time: now() });
          return { answer: 'Then I don’t know. Tell me a word that was on it, or the day.' };
        }, 'certain');
        if (FORGET_IT.test(t)) return does(async () => {
          const { e } = shown.list[shown.at];
          await store.forget({ id: e.id });
          shown = null;
          return { answer: `${named(e)} is gone from Rewind.` };
        });
        const less = !wasAsked && NARROW.exec(t), fits = less && !understand(text, now()) && narrower(less[1] || less[2]);
        if (fits) return does(fits);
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
        if ((running && !other?.()) || w.weak) return null;
        // The dates of their own files tell a good deal of it without anything having been noted.
        const { act, ...what } = w;
        return does(async () => (await files({ ...what, last: act === 'last' }).catch(() => null)) || ({ answer: 'I can’t say, because Rewind is off and I kept nothing. Say “turn on Rewind” and from then on I’ll remember which pages and documents you had open, on this PC only.', voice: 'I can’t say, because Rewind is off. Say turn on Rewind, and I’ll remember from then on.' }));
      }
      if (w.act === 'pause') return does(async () => (watcher.pause(w.ms), { answer: `I’ll look away until ${clock(now() + w.ms)}.` }));
      if (w.act === 'resume') return does(async () => (watcher.pause(0), { answer: 'Rewind goes on.' }));
      if (w.act === 'clear') return does(async () => (page(), { answer: 'You can wipe all of it here, with one press.' }));
      if (w.act === 'forget') return does(async () => {
        watcher.forget({ from: w.from }); // first, or it would note some of it again meanwhile
        await store.forget({ from: w.from, to: w.to });
        shown = null;
        return { answer: 'Done. Nothing of that time is left in Rewind.' };
      });
      if (running && (w.opens || !other?.())) return null;
      return does(async () => {
        const told = await look(w);
        // Opening it would take the screen from the job, so he only says what it was. They can ask for it afterwards.
        if (running && told) for (const k of ['answer', 'voice']) told[k] &&= told[k].replace(/ Shall I open it\?$/, '');
        if (shown && told) shown.words = w.words;
        return told;
      });
    },
  };
}

module.exports = { rewindSkill, understand, whenSaid, named, whereFrom, cut };
