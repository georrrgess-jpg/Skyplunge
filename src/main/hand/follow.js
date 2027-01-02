'use strict';
// How people go on about something that is there: "the pasta needs three more minutes", "take the basil off again",
// "is there a charger on it", "two more for Ana", "not Peter, Petra". Each rule looks whether what the sentence names
// is on hand. Without it a sentence is nobody's here, so that a new wish is never taken for a word about an old one.
const { plain, telling, near, place, ordered } = require('./words');
const { lengthOf } = require('../sense/kind');
const { answers, TO_WORK_OUT } = require('../widgets/phrases');
const { cap } = require('../tasks/when');
const { named } = require('../talk/call-it');

const IT = /^(?:it|that|this|that one|this one|that thing|them|those|that again|it again)$/i;
const CLOCKED = ['timer', 'alarm', 'reminder'], SET = ['alarm', 'reminder'];
const NO = /^(?:(?:no|nope|wait|oh|actually|sorry|hang on|hold on|hmm)[\s,.]+)+/i;
const EXCEPT = /\b(?:timers|alarms|reminders|all|everything|every one|them)\b.*\b(?:except|but not|but|apart from|other than|excluding)\b/i;
const ALSO = /[\s,]+(?:too|as well|also|while you're at it)$/i;
const WANT = '(?:cancel|delete|remove|drop|scrap|stop|kill|end|forget(?: about)?|lose|get rid of|turn off|switch off|ditch|clear|bin|call off|take off|take back)';

/** "Three more", "another 2 minutes", "half a minute extra". @returns milliseconds or 0; a bare number is minutes */
function more(said) {
  const s = said.toLowerCase().replace(/^(?:for |by |an? extra |just |about )/, '').replace(/\b(?:more|extra|additional|longer|further)\b/g, ' ').replace(/^ *another (?=\d|two|three|four|five|six|seven|eight|nine|ten|couple|few|half)/, '').replace(/^ *another /, 'a ')
    .replace(/\ba couple(?: of)?\b/, 'two').replace(/\s+/g, ' ').trim();
  return s ? lengthOf(s) : 0;
}
const small = (s) => (/^(?:\p{Lu}{2}|I\b)/u.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));

/**
 * @param c { hand, now, running, asked: a question of his own is open,
 * justNow(e): whether nothing else was said since, so that "delete that" can only be about it }
 * @returns null or { first: whether it goes before the other skills, run: () => what he says or null, many: { question, options, then } }
 */
function follow(text, c) {
  const t = plain(text), { hand } = c;
  if (!t || t.length > 140 || /[\n?].*\S/.test(t)) return null;
  if (EXCEPT.test(t)) return null; // what stays is named there, and not what goes
  const s = t.replace(NO, '').replace(/(?!^)[\s,]+(?:sorry|actually|i mean|rather)$/i, ''), low = s.toLowerCase();

  /** Which things these words mean. @returns { all: [hits], named } all of them equally likely */
  function which(said, kinds, { items = false, lately = false } = {}) {
    let words = String(said).trim().replace(/^(?:about|for|of|on) /i, '');
    if (/^(?:an?|another|some|new|one more|every|each|no|any)\b/i.test(words)) return null; // that is a new one
    if (IT.test(words)) {
      const e = hand.latest(kinds);
      return e ? { all: [{ entry: e, item: '' }], named: false } : null;
    }
    if (!/^(?:the|my|our|that|this|those|both|all)\b|\b(?:timer|alarm|reminder|list|note)s?\b/i.test(words) && !items && telling(words).length > 3) return null;
    words = words.replace(/^the one (?:about|for|called|with|to|at|on) /i, '');
    const nth = place(words);
    if (nth !== null) {
      const last = c.told?.();
      if (last?.length > 1 && last.at(nth)) return { all: [{ entry: last.at(nth), item: '' }], named: true };
      // Of several timers the first is the one set first and the one that rings first. When these are two, he asks.
      const all = hand.all('timer').filter(() => [].concat(kinds).includes('timer')), by = (k) => [...all].sort((a, b) => a[k] - b[k]).at(nth), two = [...new Set([by('set'), by('time')])].filter(Boolean);
      return all.length > 1 && two.length ? { all: two.map((entry) => ({ entry, item: '' })), named: true } : null;
    }
    const hits = hand.find(words, { kinds }).filter((h) => (items || !h.item) && (!lately || h.entry.at));
    if (!hits.length) return null;
    const best = hits[0].sure, all = hits.filter((h) => h.sure > best - 0.12 || (best < 0.95 && h.sure > 0.6 && !h.item === !hits[0].item));
    const bare = best <= 0.5 && !hits[0].item;
    // "The timer", with several: the one just spoken of.
    if (bare && all.length > 1 && all[0].entry.at && c.now() - all[0].entry.at < 2 * 60e3 && c.now() - (all[1].entry.at || 0) > 2 * 60e3) return { all: [all[0]], named: true };
    return { all, named: true, bare };
  }
  /** Does it to the one that is meant, or asks which. */
  function on(found, does, { first = found.named, verbs = '' } = {}) {
    const can = found.all.filter((h) => does(h, true));
    if (!can.length) return null;
    if (can.length === 1) return { first, run: () => does(can[0]), entry: can[0].entry };
    return { first, ask: { verbs, options: can.slice(0, 6).map((h) => ({ label: h.item || h.entry.name, words: `${h.entry.words || ''} ${h.entry.kind} ${h.entry.rhythm || ''}`, time: h.entry.time, h })), then: (h) => does(h) } };
  }
  const does = (name, ...args) => (h, test) => (typeof h.entry.can[name] === 'function' ? test || h.entry.can[name](...args) : null);

  // "Cancel the timer, the pasta one, not the glue": what stays as it is, is said behind the order. Only when both are there and the order hits the other one.
  const spared = !c.spared && /^(.+?),? (?:and |but )?not (?:the |my |that )?(.{2,30}?)(?: one)?$/i.exec(s);
  if (spared && ordered(spared[1])) {
    const stays = which(spared[2], CLOCKED), r = stays && !stays.bare && follow(spared[1], { ...c, spared: true });
    if (r?.entry && !stays.all.some((h) => h.entry.id === r.entry.id)) return { ...r, first: true };
  }

  // --- a timer or a reminder, by what it is for ------------------------------------------------
  const clocked = () => {
    let m, ms, f;
    // "Give the pasta five more minutes", "add 2 minutes to the pasta timer", "the pasta needs three more"
    m = /^(?:give|allow|grant) (.+)$/i.exec(s);
    if (m && /\b(?:more|extra|another|longer)\b/i.test(m[1])) for (const [who, what] of splits(m[1])) if ((ms = more(what)) && (f = which(who, CLOCKED))) return on(f, does('add', ms));
    // "Give them both five more minutes", with two or more that run
    m = /^(?:give|allow) (?:them(?: both| all)?|both(?: of them| timers)?|all(?: of them| the timers)?|all my timers) (.+)$/i.exec(s);
    const these = m && /\b(?:more|extra|another|longer)\b/i.test(m[1]) && (ms = more(m[1])) ? hand.all('timer') : [];
    if (these.length > 1 && (these.length === 2 || !/\bboth\b/i.test(s))) return { first: true, run: async () => { for (const e of these) await e.can.add(ms); return `${these.map((e) => `${cap(e.name)}: ${e.state()}`).join('. ')}.`; } };
    m = /^(?:add|put|tack(?: on)?|stick) (.+?) (?:more |extra )?(?:to|on|onto) (.+?)$/i.exec(s);
    if (m && (ms = more(m[1])) && (f = which(m[2], CLOCKED))) return on(f, does('add', ms), { first: true });
    m = /^(?:take|knock|cut|shave|subtract|remove) (.+?) (?:off|from|off of) (.+?)$/i.exec(s);
    if (m && (ms = more(m[1])) && (f = which(m[2], CLOCKED))) return on(f, does('add', -ms));
    m = /^(extend|lengthen|prolong|shorten|reduce|cut|increase|decrease) (.+?) by (.+)$/i.exec(s);
    if (m && (ms = more(m[3])) && (f = which(m[2], CLOCKED))) return on(f, does('add', /^[selpi]\w*(?<!shorten)$/i.test(m[1]) ? ms : -ms));
    m = /^(.+?) (?:still )?(?:needs?|wants?|(?:can|could|may|should) (?:have|get|take|use|do with|stay in)|gets?|takes?|has to have) (?:(.+?(?: more| longer| extra)?.*))$/i.exec(s);
    if (m && /\b(?:more|longer|extra|another)\b/i.test(m[2]) && (ms = more(m[2])) && (f = which(m[1], ['timer']))) return on(f, does('add', ms));
    m = /^(.+?(?: more| extra| longer).*?|another .+?) (?:for|on|to) (.+)$/i.exec(s);
    if (m && (ms = more(m[1])) && (f = which(m[2], ['timer']))) return on(f, does('add', ms));
    // "Set the alarm half an hour earlier", "push the reminder for Peter back an hour"
    m = /^(?:set|make|move|put|push|bring|shift) (.+?) (?:(?:back|forward|up|on|out) )?(?:by )?((?:an? |half |\d|two|three|four|five|ten|fifteen|twenty|thirty|forty).*?(?:minutes?|mins?|hours?))(?: (earlier|later|sooner|back|forward|out|longer|shorter))?$/i.exec(s);
    if (m && (m[3] || /\b(?:back|forward|up|out)\b/i.test(s)) && (ms = more(m[2])) && (f = which(m[1], CLOCKED))) {
      const earlier = /earlier|sooner|shorter/i.test(m[3] || '') || (/^bring/i.test(s) && /forward|up/i.test(s));
      return on(f, does('add', earlier ? -ms : ms));
    }
    // "Make the pasta timer 15 minutes", "change the alarm to 7:30", "the reminder for Peter should be at 11"
    m = /^(?:make|set|change|switch|turn|move|put|reset|adjust|update) (.+)$/i.exec(s) || /^(?!remind(?:ing|ed|er)? (?:me|us)\b)(.+? (?:should be|ought to be|to) .+)$/i.exec(s); // “remind me to pay the rent on Tuesday” is one more, and the one on Friday stays
    if (m && !/\b(?:louder|quieter|bigger|smaller|blue|red|green)\b/i.test(m[1])) {
      for (const [front, back] of splits(m[1])) {
        const who = front.replace(/ (?:to|for|at|into|be|as|should be|ought to be)$/i, '').replace(/ (?:should|ought to)$/i, ''), value = back.replace(/^(?:to|for|at|into|be|as) /i, '').replace(/ (?:instead|now|rather)$/i, '');
        if (!who || IT.test(who)) continue;
        const f1 = which(who, CLOCKED);
        if (!f1) continue;
        ms = lengthOf(value);
        const timers = f1.all.filter((h) => h.entry.kind === 'timer'), rest = f1.all.filter((h) => h.entry.kind !== 'timer');
        const long = ms && (/\b(?:minutes?|mins?|seconds?|secs?|hours?|hrs?)\b/i.test(value) || (!rest.length && /^\d+$|^[a-z]+$/i.test(value)));
        if (long && timers.length) return on({ ...f1, all: timers }, does('set', ms));
        if (!long && rest.length && !/^(?:on|off|louder|again)$/i.test(value)) {
          const fits = rest.filter((h) => h.entry.can.reads ? h.entry.can.reads(value) : true);
          if (fits.length) return on({ ...f1, all: fits }, does('set', value));
        }
      }
    }
    // "The lasagna is going to need a bit longer, another 5 minutes": an amount of more, a timer by its name, and only small words around
    m = /(?:^|[\s,])((?:about |another |an extra |an? additional )*(?:\d+(?:\.\d+)?|half an|an?|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty|a couple(?: of)?|a few)(?: more| extra)? ?(?:minutes?|mins?|seconds?|secs?|hours?)(?: more| extra| longer)?)(?=$|[\s,])/i.exec(s);
    if (m && /\b(?:more|longer|extra|another|additional)\b/i.test(s) && !/\b(?:less|earlier|sooner|shorter|don't|every|new|set|start)\b/i.test(s) && (ms = more(m[1].replace(/^(?:about )?(?:another |an extra |an? additional )/i, '')))) {
      const rest = telling(`${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`).filter((w) => !LONGER.has(w));
      if (rest.length && (f = which(rest.join(' '), ['timer'])) && !f.bare) return on(f, does('add', ms));
    }
    // "Which one is first", "which timer goes off next"
    if (!c.running && /^(?:which|what)(?: one| timer)?(?: of (?:them|those|these))? (?:is|goes off|rings?|will (?:be|ring|go off)|comes|finishes|ends|needs to come out)(?: (?:done|ready|up|finished|over))? (?:first|next|soonest)$/i.test(s) && hand.latest()?.kind === 'timer') {
      const all = hand.all('timer').filter((e) => e.time).sort((a, b) => a.time - b.time);
      if (all.length > 1) return { first: true, run: () => all[0].can.ask() };
    }
    m = /^i(?:'ve| have)? (?:already )?(?:took|taken|got|pulled) (?:the |my )?(.+?) (?:off|out)(?: of the (?:oven|water|pan|dryer|fridge))?(?: already| now| earlier)?$/i.exec(s);
    if (m && !IT.test(m[1]) && (f = which(m[1], ['timer'])) && !f.bare) return on(f, does('remove'));
    // "Water the ferns every three days", of the reminder with just that name
    m = /^(.{4,60}?) ((?:every|each|on|at|tomorrow|next|daily|weekly)\b.{0,40})$/i.exec(s);
    const newest = m && hand.latest(SET);
    if (newest && newest.made && c.now() - newest.at < 2 * 60e3 && hand.latest().id === newest.id && plain(newest.name).toLowerCase() === m[1].toLowerCase() && newest.can.reads?.(m[2])) return { run: () => newest.can.set(m[2]) };
    // "How long left", with a timer going and nothing newer that it could be about
    if (!c.running && /^(?:(?:show|tell) me )?how (?:long|much (?:longer|time|more time))(?: (?:is|have i|do i have|is there|is it|it has|it's got|has it|does it have))?(?: (?:left|to go|remaining|got left|got))?(?: (?:on|for) (?:it|that))?$/i.test(s) && hand.latest()?.kind === 'timer' && (hand.all('timer').length < 2 || / (?:it|that)$/i.test(s))) return { first: true, run: () => hand.latest('timer').can.ask() };
    // "How long on the eggs", "when is the pasta done", "how long does the bread still need"
    m = /^how (?:long|much (?:longer|time|more time))(?: (?:is|has|have|have i|do i have|is there|does|do|did|until|till|before|'?s))?(?: (?:left|remaining|to go))?(?: (?:is|on|for|until|till|before|does|do|has|with|of|in))* (.+?)(?: (?:is|are|will be|be|still|yet|got|have|has|to go))*(?: (?:left|need|needs|take|takes|have|has|got|going|remaining|to go|done|ready|finished|up|over|yet|still|out|for))*$/i.exec(s)
      || /^(?:when|at what time) (?:is|are|will|'?s|does|do) (.+?) (?:be )?(?:done|ready|finished|up|over|out|finish|end|ring|go off|due)$/i.exec(s) || /^(?:is|are) (.+?) (?:done|ready|finished|up|over)(?: yet| now)?$/i.exec(s) || /^how(?:'s| is| are) (.+?)(?: doing| coming along| coming on| getting on| going)$/i.exec(s) || /^(?:what about|how about) (.+)$/i.exec(s);
    if (m && !IT.test(m[1]) && !/^(?:left|to go|remaining|it|the (?:drive|flight|trip|film|movie))$/i.test(m[1])) {
      f = which(m[1], ['timer']);
      if (f) return f.all.length > 1 && f.bare ? { first: true, run: async () => f.all.slice(0, 4).map((h) => `${cap(h.entry.name)}: ${h.entry.state()}`).join('. ') + '.' } : on(f, does('ask'));
      if (/^(?:when|at what time)/i.test(s) && (f = which(m[1], SET))) return on(f, does('ask'));
    }
    // "Pause the eggs", "restart the pasta timer"
    m = /^(pause|hold|freeze|resume|continue|unpause|restart|start over|reset) (.+?)(?: again)?$/i.exec(s) || ((m = /^start (.+?) (?:over|again|from (?:the start|the beginning|scratch))(?: again)?$/i.exec(s)) && ['', 'restart', m[1]]);
    if (m && (!IT.test(m[2]) || (/^restart$/i.test(m[1]) && hand.latest()?.kind === 'timer')) && (f = which(m[2], ['timer']))) return on(f, does(/^(?:pause|hold|freeze)/i.test(m[1]) ? 'pause' : /^(?:restart|start|reset)/i.test(m[1]) ? 'again' : 'go'));
    // "The bread is out, you can stop that", "I don't need the pasta timer any more", "forget about calling Peter"
    m = /^(.+?)(?: is| are|'s) (?:out|done|ready|finished|cooked|off the (?:stove|heat))(?: already| now)?(?:[,;.]? (?:so |and )?(?:you can |please |just )?(?:stop|cancel|end|turn off|forget|drop) (?:that|it|the timer))?$/i.exec(s);
    if (m && !/^(?:it|that|this|is|are|what|who|when|how|everything|all)\b/i.test(m[1]) && (f = which(m[1], ['timer']))) return on(f, does('remove'));
    m = new RegExp(`^(?:you can )?${WANT} (.+?)(?: again| then| for me| now)?$`, 'i').exec(s) || /^i (?:don't|do not|no longer) (?:need|want) (.+?)(?: any ?more| any longer| after all| now)?$/i.exec(s) || /^(?:there's )?no need for (.+?)(?: any ?more)?$/i.exec(s);
    if (m && !IT.test(m[1]) && !/^(?:the|my) (?:timer|alarm|reminder)s$/i.test(m[1]) && !/\b(?:everything|all)\b/i.test(m[1]) && (f = which(m[1], CLOCKED)) && !(f.bare && f.all.length > 3)) {
      if (/^(?:turn|switch) off/i.test(s) && f.all.some((h) => h.entry.kind !== 'timer')) return f.bare && f.all.length === 1 ? null : on(f, (h, test) => does(h.entry.kind === 'timer' ? 'remove' : 'pause')(h, test));
      return on(f, does('remove'));
    }
    return null;
  };

  // --- what is on a list, a note, a scoreboard -------------------------------------------------
  const score = () => {
    const board = hand.all('counter').find((e) => (e.rows.length > 1 || /score/i.test(e.name)) && e.open);
    if (board && /^(?:what(?:'s| is) (?:the|our) (?:score|count)|who(?:'s| is) (?:winning|ahead|leading|in the lead)|how(?:'s| is) (?:the|our) (?:score|game)|what(?:'s| is) it at)(?: now| right now)?$/i.test(s)) return { first: true, run: () => board.can.ask() };
    let m = /^(?:(?:give |add |that's |and )?(?:an?other )?(\w+)(?: more)?(?: points?| goals?| wins?)? (?:for|to)|(?:(?:a |another |one more )?(?:point|goal|win)) (?:for|to)) (.+)$/i.exec(s), n = m && (m[1] ? amount(m[1]) : 1);
    if (m && n) for (const e of hand.all('counter').filter((x) => x.open)) {
      const row = e.rows.findIndex((r) => r.name && r.name.toLowerCase() === m[2].toLowerCase().replace(/^the /, ''));
      if (row >= 0) return { run: () => e.can.count(row, /^(?:take|minus)/i.test(s) ? -n : n) };
    }
    m = /^(?:i|we)(?:'ve| have)?(?: already| just)? (?:did (?:my |some |the )?)?([a-z]+(?: [a-z]+){0,3}?)(?: (?:today|just now|this morning|already|tonight|earlier))*$/i.exec(s);
    if (m) for (const e of hand.all('habits').filter((x) => x.open)) {
      const hit = e.items.find((i) => sameDeed(m[1], i));
      if (hit) return { run: () => e.can.done(hit) };
    }
    return null;
  };
  const until = () => {
    const m = /^(?:how (?:many (?:more )?(?:days|weeks|nights|sleeps)|long|much longer)(?: (?:is it|are there|is there|do we have|do i have|left|to go))*(?: until| till| to| before)|when(?:'s| is)) (.+?)(?: starts| begins)?$/i.exec(s), f = m && which(m[1], ['countdown']);
    return f && on(f, does('ask'));
  };
  const lists = () => {
    let m, f;
    if (/^how many(?: (?:things|items))?(?: (?:is|are|was|were) (?:that|there|those|it|left)(?: (?:on (?:it|there|the list)|now|altogether|in all|in total|left))*| (?:do i have|have i got|are on (?:it|the list|there)))$/i.test(s) && hand.latest()?.kind === 'list') {
      const e = hand.latest(), open = e.items.filter((i) => !e.ticked?.(i)).length;
      return { first: true, run: () => (e.items.length === open ? `${open === 1 ? 'One thing' : `${open} things`}.` : `${e.items.length}, and ${open} of them still to do.`) };
    }
    const all = hand.all('list'), now = hand.latest('list');
    // "What's on the packing list", "read the whole thing". What there is to buy: see ../widgets/shopping.js.
    m = /^(?:what(?: else)?(?:'s| is| do i have| have i got| did i put)|read(?: me| out)?|tell me what(?:'s| is)) (?:left |still |written )?(?:on )?(.+?)(?: (?:again|now|so far|out|out loud|to me|back))*$/i.exec(s);
    if (m && /\blist\b/i.test(m[1]) && !/\b(?:to[- ]?dos?|tasks?|today)\b/i.test(m[1]) && (f = which(m[1], ['list']))) return on(f, does('ask'));
    if (now && c.now() - now.at < 3 * 60e3 && hand.latest()?.id === now.id && /^what(?: else)?(?:'s| is) (?:on (?:it|there)|there)(?: (?:now|so far|already|again))*$/i.test(s)) return { run: () => now.can.ask() };
    if (now && /^read (?:me )?(?:(?:it|that|them|the (?:whole )?(?:list|thing|lot))(?: all)?|all of (?:it|them))(?: (?:out|out loud|to me|back|again))*$/i.test(s)) return { run: () => now.can.ask() };
    // "Did I put basil on it", "is there a charger on the packing list"
    m = /^(?:did (?:i|we|you) (?:already )?(?:put|add|have|get|write)(?: down)?|is there|are there|is|are|do (?:i|we) (?:already )?have|have (?:i|we) got|was) (?:already )?(?:any )?(.+?)(?: already)? (?:on|to|in) (it|there|that|this|(?:the|my|our) .+?|.+? list)(?: already| yet| now)?$/i.exec(s);
    if (m && (f = /^(?:there|the list)$/i.test(m[2]) ? now && { all: [{ entry: now }] } : which(m[2], ['list']))) {
      const e = f.all[0].entry, there = e.items.find((i) => hits(m[1], i));
      if (f.all.length === 1 && (IT.test(m[2]) || /list|there/i.test(m[2]) || there) && telling(m[1]).length) return { first: /list/i.test(m[2]), run: async () => (hand.seen(e.id), there ? `Yes, ${small(there)} ${/s$/i.test(there) && !/ss$/i.test(there) ? 'are' : 'is'} on ${whose(e)}${e.ticked?.(there) ? ', and ticked off' : ''}.` : `No, ${m[1].replace(/^(?:the|a|an|some|any) /i, '')} ${/s$/i.test(m[1]) ? 'are' : 'is'} not on ${whose(e)}. Say “add it” if you want it there.`), then: there ? null : { add: m[1].replace(/^(?:the|a|an|some|any) /i, ''), entry: e } };
    }
    // From here on it is about the list just spoken of.
    if (!now) return null;
    // "Undo that. No, only the last one", of several that were put there in one breath
    if (c.now() - now.at < 3 * 60e3 && hand.latest()?.id === now.id) {
      if (/^(?:(?:undo|take back|reverse) (?:that|it|this)|take (?:it|that) back)[\s.,;!-]+(?:(?:no|wait|actually|sorry|i mean|well|or rather)[\s,.]+)*(?:only|just) the last (?:one|thing|item)$/i.test(t) && now.items.length) return { first: true, whole: true, run: () => now.can.drop(now.items.at(-1)) };
      const gone = /^(?:only|just) the last (?:one|thing|item)$/i.test(s) && !c.running && (c.dropped?.(now.id, true) || []).filter((i) => !now.items.includes(i));
      if (gone?.length > 1) return { first: true, run: () => now.can.more(gone.slice(1).reverse()) };
    }
    if (c.missing && /^(?:(?:yes|yeah|ok(?:ay)?|sure|please|then)[, ]+)*(?:add|put) (?:it|that|them)(?: (?:on|there|on there|on it|then))*$/i.test(s)) return { run: () => c.missing.entry.can.more([cap(c.missing.add)]) };
    // "Put the rice back": what was taken off a moment ago, by its own words
    m = /^(?:put|bring|add|have|get) (.+?) back(?: (?:on|in|to|onto)(?: (?:it|there|that|the list|my list))?)?(?: again| please| too| then)*$/i.exec(s) || /^(?:we|i) (?:do|did) (?:still )?(?:need|want) (.+?)(?: after all)?$/i.exec(s);
    if (m && !IT.test(m[1])) {
      const was = (c.dropped?.(now.id) || []).filter((i) => !now.items.includes(i)), back = (said) => was.find((i) => hits(said, i)), said = m[1].split(/,? and |, /).map(back);
      const all = back(m[1]) ? [back(m[1])] : said.every(Boolean) ? said : [];
      if (all.length) return { first: true, run: () => now.can.more([...new Set(all)]) };
      // It stands there with a tick: then it is wanted once more, and the tick goes.
      const got = / back\b/i.test(s) && now.items.filter((i) => now.ticked?.(i) && hits(m[1], i));
      if (got?.length === 1) return { first: true, run: async () => { await now.can.more(got); return `${got[0]} ${/s$/i.test(got[0]) && !/ss$/i.test(got[0]) ? 'are' : 'is'} to get again.`; } };
      if (/ back\b/i.test(s) && /^(?:the|my) /i.test(m[1]) && now.items.some((i) => hits(m[1], i))) return { first: true, run: () => `${cap(m[1].replace(/^(?:the|my) /i, ''))} is on ${whose(now)} already.` };
    }
    // "Take the basil off again", "we don't need the milk", "no basil"
    m = /^(?:(?:please |and )?(?:take|get|remove|cross|strike|scratch|delete|drop|leave)) (.+?) (?:back )?(?:off|out|from)(?: (?:it|there|that|the list|my list|of (?:it|there)|this))?(?: again| please| then)*$/i.exec(s) || /^(?:remove|delete|scratch|drop|cross off|take off|leave out|lose|skip) (.+?)(?: again)?$/i.exec(s) || /^(?:(?:actually )?(?:we|i) (?:don't|do not) (?:need|want)) (.+?)(?: any ?more| after all| now)?$/i.exec(t);
    if (m && !IT.test(m[1])) {
      const all2 = itemsOf(m[1], now);
      if (all2) return { run: () => one(all2, (i) => now.can.drop(i)) };
    }
    // "I have the tomatoes", "got the milk": done, not gone.
    m = /^(?:(?:i|we)(?:'ve| have)?(?: already| just)? ?(?:got|have|bought|found|picked up|grabbed|packed|put in|took|did)|got|bought|found|packed)(?: already)? (.+?)(?: already| now| in the (?:cart|basket|bag|trolley))?$/i.exec(s) || /^(.+?) (?:is|are) (?:done|in the (?:cart|basket|bag|trolley)|packed|sorted)(?: already| now)?$/i.exec(s);
    if (m) {
      const all2 = itemsOf(m[1], now);
      if (all2) return { run: () => one(all2, (i) => now.can.done(i)) };
    }
    // "Two of them", "make it three", of what was put there last
    m = /^(?:and |i need |we need |make (?:it|that) )?(two|three|four|five|six|\d{1,2}) (?:of (?:them|those|it)|packs?|bottles?|bags?|boxes|cans?|tins?|jars?)$/i.exec(s) || /^make (?:it|that) (two|three|four|five|six|\d{1,2})$/i.exec(s);
    if (m && c.now() - now.at < 60e3 && hand.latest()?.id === now.id && now.items.length) return { run: () => now.can.rename(now.items.at(-1), `${now.items.at(-1).replace(/ \(\d+.*\)$/, '')} (${/^(?:.* )?of |^make \S+ \S+$/i.test(s) ? amount(m[1]) : s.replace(/^(?:and |i need |we need |make (?:it|that) )/i, '')})`) };
    // "The seeded kind", straight after the bread
    m = /^(?:the |just the )([\p{L}-]{3,20}(?: [\p{L}-]{3,20})?) (?:kind|sort|type|ones?|version)$/iu.exec(s);
    if (m && c.now() - now.at < 60e3 && hand.latest()?.id === now.id && now.items.length && !NTH.test(m[1])) return { run: () => now.can.rename(now.items.at(-1), `${m[1]} ${small(now.items.at(-1))}`) };
    // "No ham, turkey"
    m = /^no (.{2,30}?)(?:,| but| -) ?(?:but |just )?(.{2,40})$/i.exec(t);
    const gone = m && now.items.filter((i) => hits(m[1], i));
    if (gone?.length === 1) return { run: () => now.can.rename(gone[0], m[2]) };
    // "Make it cherry tomatoes", "not milk, oat milk", "change the eggs to six eggs"
    // "… on the list" at the end says where, and is no part of its new name. Another list than this one is not for here.
    const where = / (?:on|in) (?:the|my|our|that) ((?:[\w'-]+ ){0,3})list$/i.exec(s), other = where?.[1].trim() && !telling(where[1]).some((w) => telling(`${now.name} ${now.words || ''}`).some((h) => near(w, h)));
    const swap = !other && change((where ? s.slice(0, where.index) : s).replace(/^(?:buy|get|take|have|we need|i need) (?=.+,? (?:not|instead of) )/i, ''));
    if (swap) {
      const from = swap.from ? now.items.find((i) => hits(swap.from, i)) : now.items.filter((i) => telling(swap.to).some((w) => telling(i).some((h) => near(w, h)))).at(-1) || (/^(?:make (?:it|that)|i meant?|i mean)/i.test(s) && THING.test(swap.to) && c.fresh?.(now) && now.items.length === 1 ? now.items[0] : null);
      if (from && from.toLowerCase() !== swap.to.toLowerCase()) return { run: () => now.can.rename(from, whole(from, swap)) };
    }
    // "And mozzarella too", "put coffee on there as well", "oh and eggs", "don't forget the bin bags"
    const soon = c.now() - now.at < 2 * 60e3;
    m = /^(?:add|put|stick|write|throw|pop|get) (.+?) (?:on|to|onto|in|down)(?: (there|it|that|this|the list))?(?: as well| too| also)*$/i.exec(s);
    if (m && !m[2] && (ON_AT_HOME.test(m[1]) || !/ on(?: as well| too| also)*$/i.test(s))) m = null;
    const added = m || (soon && (/^(?:(?:oh|ah|and|also),? )*don't forget (?:the |some )?(.+)$/i.exec(s) || /^(?:(?:oh|ah),? )?(?:and|plus|also)(?: also)? (?:some |the )?(.+)$/i.exec(t) || /^(?:we|i) (?:also|still) need (?:some )?(.+)$/i.exec(s) || (ALSO.test(s) && /^(?:add )?(.+)$/i.exec(s)) || (c.now() - now.at < 60e3 && hand.latest()?.id === now.id && !PROGRAM.test(s) && !/ (?:to|into|onto|in|on|from|at|under|after|before|over|of) /i.test(s) && /^add (?!(?:it|that|this|them|these|those|me|my|your|an?|the|another|one|two|up|in|on|to)\b)((?:[\p{L}'-]+,? ?){1,5})$/iu.exec(s))));
    if (added) {
      const what = added[1].replace(/^(?:the )?other (?:thing|one)[ ,:]+(?:is )?/i, '').replace(ALSO, '').replace(ALSO, '').trim(), texts = thing(what, c, now) && answers(what);
      if (texts?.length) return { run: () => now.can.more(texts) };
    }
    return null;
  };
  const notes = () => {
    const near1 = hand.latest();
    let m = /^(?:change|make|edit|update|correct) (?:the |my |that )(?:sticky )?note(?: (?:to|say|so it says|to say|read))+ (.+)$/i.exec(s) || /^(?:the |my )?note should (?:say|read|be) (.+)$/i.exec(s), f;
    const note = hand.all('note')[0], look = m && !/\b(?:say|says|read)\b/i.test(s) && /^(?:blue|red|yellow|green|pink|orange|purple|white|black|gr[ae]y|bigger|smaller|larger)\W*$/i.test(m[1]); // that is how it looks, and not what it says
    if (m && note && !look) {
      const all = hand.all('note').filter((e) => e.open);
      if (all.length < 2 || note.at) return { first: true, run: () => note.can.set(m[1].replace(/^["“'](.*)["”']$/, '$1')) };
    }
    // "Add his number 555 to it", "also write bring cash"
    m = near1?.kind === 'note' && (/^(?:add|put|write|jot down|stick) (.{2,120}?) (?:to|on|onto|in) (?:it|that|there|the note|my note|that note)(?: too| as well)?$/i.exec(s) || /^(?:and )?(?:also |then )+(?:write|add|put|note)(?: down| on it| there)? (.{2,120})$/i.exec(s));
    if (m && !/^(?:an?|some|any|all|more|the|this|that|these|those|it)\b/i.test(m[1])) return { run: () => near1.can.more([m[1]]) }; // "a signature" is nothing they dictate
    m = /^(?:what does (?:the|my|that) note say|read (?:me )?(?:the|my|that) note|what(?:'s| is) on (?:the|my) note)$/i.exec(s);
    if (m && note) return { first: !!note.open, run: () => note.can.ask() };
    const near2 = hand.latest(), at = near2?.kind === 'note' && c.now() - near2.at < 3 * 60e3 && level(s), there = at && (near2.text() || '').match(new RegExp(`\\b${at.from} [\\p{L}\\d-]+`, 'giu'));
    if (there?.length === 1) return { run: () => near2.can.change(there[0], at.to) }; // "hall C", of a note with a hall in it
    const swap = near2?.kind === 'note' && change(s);
    // "It's 4417 actually": the one number in it that is made of nearly the same digits
    const digits = (w) => [...w.replace(/\D/g, '')].sort().join(''), nums = swap && !swap.from && /\d/.test(swap.to) && c.now() - near2.at < 3 * 60e3 ? (near2.text() || '').match(/\S*\d\S*/g) || [] : [];
    if (nums.length === 1 && digits(nums[0]).length === digits(swap.to).length) return { run: () => near2.can.change(nums[0], swap.to) };
    return swap?.from ? { run: () => near2.can.change(swap.from, swap.to) } : null;
  };

  // --- a word of what he has just written down -------------------------------------------------
  const renamed = () => {
    const e = hand.latest(), swap = change(s);
    // "I meant minutes, not hours", of the timer just set
    const unit = e?.kind === 'timer' && c.now() - e.at < 2 * 60e3 && /^(?:i (?:meant?|said) )?(second|minute|hour)s?,? not (second|minute|hour)s?$/i.exec(s);
    if (unit) return { first: true, run: () => e.can.unit(unit[2].toLowerCase(), unit[1].toLowerCase()) };
    if (!e || c.now() - e.at > 3 * 60e3 || !e.can.rename || !['reminder', 'todo', 'job', 'timer', 'event', 'file'].includes(e.kind)) return null;
    const call = named(s);
    if (call?.off) return e.can.remove && !(call.loose && !c.justNow?.(e)) ? { first: true, run: () => e.can.remove() } : null;
    if (call) return call.loose && c.justNow && !c.justNow(e) ? null : { run: () => e.can.rename(call.title) };
    // "It's Emma I have to pick up", "I meant Emma": one name in the place of the only one that is there
    const who = /^(?:it's|it is|it was|that's|i meant?|i mean|make (?:it|that)) (\p{Lu}[\p{L}'-]+)(?: (?:that )?(?:[Ii]|we) (?:have|need|want|wanted) to .+)?$/u.exec(s), names = who && e.name.split(' ').filter((w, k) => k && /^\p{Lu}\p{Ll}/u.test(w) && !/^(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day/.test(w));
    if (names?.length === 1 && names[0] !== who[1]) return { run: () => e.can.rename(e.name.replace(names[0], who[1])) };
    if (!swap || !swap.from) {
      // "And also to call Paul"
      const m = e.can.also && /^(?:and |oh and |also )+(?:also )?to ([a-z]+ .{2,60})$/i.exec(t);
      return m ? { run: () => e.can.also(m[1]) } : null;
    }
    // "Not the glue, the pasta": both are there, so one of them is meant and none is called anew.
    if (which(swap.to, CLOCKED)?.all.some((h) => h.entry.id !== e.id)) return null;
    const words = e.name.split(' '), from = swap.from.split(' '), i = words.findIndex((_, k) => from.every((w, j) => words[k + j] && near(w.toLowerCase().replace(/[^\p{L}\d]/gu, ''), words[k + j].toLowerCase().replace(/[^\p{L}\d]/gu, ''))));
    return i < 0 ? null : { run: () => e.can.rename([...words.slice(0, i), swap.to, ...words.slice(i + from.length)].join(' ')) };
  };

  /** "I got the milk already", of a thing on their own list */
  const did = () => {
    const m = /^(?:i|we)(?:'ve| have)? (?:already |just )?(?:got|bought|did|paid|done|finished|called|sent|fixed|picked up) (.+?)(?: already| now| today)?$/i.exec(s);
    const hit = m && hand.find(m[1], { kinds: 'todo' }).find((h) => h.sure > 0.95);
    return hit ? { run: () => hit.entry.can.done() } : null;
  };

  // --- "it", of the newest thing ------------------------------------------------------------------
  const it = () => {
    const e = hand.latest();
    if (!e) return null;
    const fresh = c.now() - e.at < 3 * 60e3;
    if (/^what time is it(?: again| now)*$/i.test(s)) return null; // the clock, always
    if (/^(?:when|what time) (?:was|is|were) (?:that|it)(?: again| for| set for)*$|^(?:when|what time) (?:did i say|did you say|again|did (?:you|i) (?:put|set|make|have) (?:that|it) (?:for|at|to)|(?:is|was) (?:that|it) (?:set|down) for)$|^how long (?:until|till|before) (?:that|it|then)(?: goes off| rings)?$/i.test(s) && e.can.ask && [...CLOCKED, 'event', 'countdown'].includes(e.kind)) return { run: () => e.can.ask() };
    if (/^(?:i (?:don't|do not) (?:need|want) (?:that|it|this)(?: (?:any ?more|after all|now|one))?|(?:you can )?(?:forget|drop|scrap|cancel|delete|remove|lose) (?:about )?(?:that|it|this)(?: (?:again|one|then))*|don't(?: do (?:that|it))?|please don't|(?:no,? )?on second thought,? (?:no|don't|leave it))$/i.test(s) && fresh && (!c.justNow || c.justNow(e)) && e.can.remove && e.made) return { run: () => e.can.remove() };
    // "Hmm, better 6:15", "let's say Monday", "quarter past would be nicer"
    if (fresh && e.can.set && (CLOCKED.includes(e.kind))) {
      const early = t.replace(/^(?:no[, ]+)?(?:(?:that's|it's|that is) )?(?:(?:a bit|way|much|far|still) )?too (?:early|late|soon|long|short)[,;. ]+(?:make (?:it|that) )?(?=\S)/i, 'better ');
      const m = /^(?:(?:hmm+|or|well|no|maybe)[, ]+)*(?:better|rather|(?:can|could|shall) (?:we|you|i) (?:do|make (?:it|that)|say|have (?:it|that))(?: at)?|let's (?:say|do|make it)|i'd (?:rather|prefer)|make (?:it|that)|more like|say)(?: (?:at|to|have it at|do))? (.{1,30}?)(?: (?:instead|then|please))?$/i.exec(early) || /^(.{1,30}?) (?:would be|is|sounds?) (?:better|nicer|best)$/i.exec(t);
      const value = m && m[1].replace(/^(?:at|for) /i, ''), long = value && e.kind === 'timer' && /\d|minute|hour|second/i.test(value) && lengthOf(value);
      if (long || (value && e.kind !== 'timer' && e.can.reads?.(value))) return { run: () => e.can.set(long || value) };
    }
    if (e.can.change && fresh && e.kind !== 'note') { const swap = change(s) || level(s); const run = swap && e.can.change(swap, true); if (run) return { run: () => e.can.change(swap) }; }
    if (e.kind === 'file' && /^(?:open|show me) (?:it|that)$/i.test(s) && e.can.open) return { run: () => e.can.open() };
    if (e.can.answer) { const said = e.can.answer(s); if (said) return { first: c.now() - e.at < 90e3, run: async () => said }; }
    return null;
  };

  return (c.running ? clocked() : clocked() || score() || until() || lists() || did() || notes() || renamed() || it()) || null;

  /** Those things on the list that were named, every one of them, or null. */
  function itemsOf(said, e) {
    const parts = said.split(/\s*(?:,|\band\b)\s*/i).filter(Boolean), each = parts.map((p) => e.items.filter((i) => hits(p, i)));
    const whole2 = e.items.filter((i) => hits(said, i));
    if (whole2.length === 1) return whole2;
    if (!each.length || each.some((x) => !x.length)) return null;
    // Of "milk" and "oat milk", "the milk" is the one that is called just that.
    return each.map((x, k) => (x.length === 1 ? x[0] : x.find((i) => telling(i).join(' ') === telling(parts[k]).join(' ')) || x[0]));
  }
  async function one(all, fn) { let said = null; for (const i of all) said = await fn(i); return said; }
  function whole(from, { from: was, to }) {
    if (!was) return to;
    const at = from.toLowerCase().indexOf(was.toLowerCase());
    return at < 0 ? to : cap(from.slice(0, at) + to + from.slice(at + was.length));
  }
}

/** Every way to cut it in two, the longest first part first. */
const splits = (s) => { const w = s.split(' '); return w.slice(1).map((_, i) => [w.slice(0, w.length - 1 - i).join(' '), w.slice(w.length - 1 - i).join(' ')]); };
// What people say around "five more minutes", which names nothing.
const NTH = /\b(?:first|second|third|fourth|last|other|next|same|right|wrong|new|old|top|bottom|left|blue|red|green|big|small)\b/i;
const LONGER = new Set(telling('need needs needed want wants think longer bit little going gonna cook cooking bake baking still quite there done ready enough time timer take takes extra additional will ll about so but because looks look seems like okay give let leave oven stove yet isn\'t aren\'t not'));
const NUMS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const amount = (w) => NUMS[w.toLowerCase()] || (/^\d{1,3}$/.test(w) ? Number(w) : 0);
/** Whether these words name this thing on a list. */
function hits(said, item) {
  const want = telling(said), has = telling(item);
  return want.length > 0 && want.every((w) => has.some((h) => near(w, h)));
}
/** "I meditated", of a habit called "Meditating" */
const sameDeed = (said, habit) => { const a = telling(said), b = telling(habit), short = (w) => w.slice(0, Math.max(4, w.length - 3)); return a.length > 0 && b.length > 0 && a.every((w) => b.some((h) => near(w, h) || (w.length > 3 && h.length > 3 && short(w) === short(h)))); };
const whose = (e) => (/\blist$/i.test(e.name) ? `your ${small(e.name)}` : `“${e.name}”`);

/** "Not Peter, Petra", "Petra, not Peter", "change milk to oat milk", "I meant basil", "make it six eggs" @returns { from, to } or null */
function change(s) {
  // "Cancel the timer, the pasta one, not the glue" says what is to be done and to which, and gives nothing another name.
  const name = (from, to, said) => (!said && ordered(to) ? null : { from, to });
  let m = /^not (?:the |a )?(.{2,40}?)(?:,| but| -) ?(?:but )?(?:the |a )?(.{2,40})$/i.exec(s);
  if (m) return name(m[1], m[2]);
  m = /^(i (?:meant?|said) |it's |it should be |make (?:it|that) )?(?:the |a )?(.{2,40}?),? (?:and )?not (?:the |a )?(.{2,40})$/i.exec(s);
  if (m) return name(m[3], m[2], m[1]);
  m = /^(?:change|swap|replace|switch|correct|turn) (?:the |my )?(.{2,40}?) (?:to|for|with|into|by) (?:the |a )?(.{2,60})$/i.exec(s);
  if (m && !IT.test(m[1])) return { from: m[1], to: m[2] };
  m = /^(?:the )?(.{2,40}?) instead of (?:the )?(.{2,40})$/i.exec(s);
  if (m) return name(m[2], m[1].replace(/^(?:make (?:it|that)|put|take|use) /i, '').replace(/^(.+) (?:on|in)(?: there| it)?$/i, (all, to) => (/^put /i.test(m[1]) ? to : all)), /^make (?:it|that) /i.test(m[1]));
  m = /^(?:make (?:it|that)|i meant?|i mean|it should be|that should be) (?:the )?(.{2,60}?)(?: instead)?$/i.exec(s) || /^(?:it's|it is|that's) (?:actually )?((?=\S*\d)\S{2,20})(?: actually| not \S+)?$/i.exec(s);
  // "Wait, get it back" is said of something, and never what the last thing is called from now on.
  return m && !/^[\p{L}']+ (?:it|that|this|them|those)(?: \p{L}+)?$/iu.test(m[1].replace(NO, '')) ? { from: '', to: m[1].replace(NO, '') } : null;
}
/** "Level 4", of something that has a level in it. */
const level = (s) => { const m = /^(?:it's |on |in |at |the )*([a-z]{3,12}) (\d{1,4}|[a-z])$/i.exec(s); return m ? { from: m[1], to: `${m[1]} ${m[2]}`, after: true } : null; };

// What begins like this is a wish of its own and no thing for a list.
// "Add borders", "add a row": what is added to a document or a picture, and not to a list.
/** “Put the kettle on”, “put some music on”: with no list named, that is done in the house or on the PC, and is no thing to buy. */
const ON_AT_HOME = /^(?:the|my|your|our|his|her|their|this|that|these|those)\b|\b(?:music|radio|tv|telly|television|lights?|lamp|heating|heater|kettle|oven|stove|washing|dishwasher|film|movie|netflix|spotify|songs?|album|playlist|podcast|video|show|game|news|jazz|rock|coat|jacket|shoes|make-?up|headphones|speakers?|fan|air con\w*|alarm|timer|brakes?|weight|pressure)\b/i;
const PROGRAM = /\b(?:rows?|columns?|cells?|tables?|borders?|comments?|pages?|numbers?|numbering|headings?|headers?|footers?|footnotes?|titles?|captions?|bullets?|bullet points|lines?|paragraphs?|sections?|slides?|charts?|graphs?|shapes?|pictures?|images?|photos?|links?|hyperlinks?|text|words?|spac(?:es?|ing)|margins?|emphasis|colou?rs?|shadows?|effects?|filters?|layers?|animations?|transitions?|formulas?|people|friends?|contacts?|attendees|guests|guides?|music|songs?|tracks?|events?|tasks?|notes?|widgets?|columns|breaks?|references|citations?|sources?|dates?|times?|tags?|labels?|emojis?|punctuation|commas?|quotes?|details?|more|tests?|files?|folders?|attachments?|signatures?|subtitles?|everything|all)\b/i;
// What may take the place of the one thing on a list: "shampoo", and not "idea, ask Ana".
const THING = /^(?!(?:idea|problem|way|thanks|worries|need|chance|clue|matter|it|that|this|fun|good|bad|wrong|right|bigger|smaller|louder|\w+er)\b)[^,;]+$/i;
const DEED = /^(?:(?:the )?one (?:before|more|after)|again|open|close|play|pause|stop|start|set|turn|show|tell|find|search|google|send|write|make|create|remind|call me|go|switch|mute|read|what|when|where|who|why|how|is|are|do|does|did|can|could|would|will|the same|then|now|to|in|on|at|for|with|not|no|yes|that|this|it|if|also|please|delete|remove|take|move|copy|save|check|click|scroll|press|type|print|download|change|summari[sz]e|translate|minimi[sz]e|maximi[sz]e|remember|forget|undo)\b/i;
const thing = (what, c, e) => !DEED.test(what) && !TO_WORK_OUT.test(what) && what.split(' ').length < 7 && !/\b(?:timer|alarm|reminder|minutes?|hours?|o'clock|tomorrow|volume|window|tab|email)\b/i.test(what) && !c.named?.(what) && !!e;

module.exports = { follow, change, more };
