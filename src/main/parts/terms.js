'use strict';
// What a word means for them: "when I say the board pack I mean the Q3 slides". It is one of the facts of his memory, so it is
// listed, changed and forgotten there, and it goes along with a request that has the word in it. Here it is also put in for the
// word where that makes a sentence he can do on this PC, and the transcriber is told to expect it. Also: which hour "half
// seven" is, for somebody whose other language means half past six by it; that is asked once.
const { twoTimes, termed } = require('../dialect');
const { tame } = require('../outside');
const { expects } = require('../dialect/trades');
const { command } = require('../calendar/voice');
const { twoDays } = require('../crew/day');
const crafts = require('../hearing-terms');

const MOST = 40;
const FACT = /^(?:when(?:ever)?|if) I say (?:the |my |our )?["“]?(.{2,40}?)["”]?,? (?:I|we) (?:always )?mean (.{2,120})$/i;
const START = '^(?:(?:hey |ok |okay )?bob[, ]+)?(?:please )?(?:remember (?:that )?)?';
const TEACH = [
  new RegExp(`${START}(?:by|with) (?:the |my |our )?["“]?(.{2,40}?)["”]?,? (?:i|we) (?:always )?mean (.{2,120})$`, 'i'),
  new RegExp(`${START}(?:(?:here|around here|round here|at work|in (?:this|our|my) (?:office|house|team|company|trade|line of work)|from now on|for (?:me|us)),? )["“]?(.{2,40}?)["”]? (?:means?|stands for|is short for) (.{2,120})$`, 'i'),
  new RegExp(`${START}["“]?(.{2,40}?)["”]? (?:is|are) (?:what|how) (?:i|we) call (.{2,120})$`, 'i'),
];
const LIST = /^(?:(?:what|which) (?:words|terms|expressions|abbreviations) (?:have i|did i) (?:taught|teach|told|tell) you|(?:show|tell) me (?:the|my) (?:words|terms) (?:that )?i(?:['’]ve| have)? taught you|what (?:are )?my (?:own )?(?:words|terms) (?:for things|mean)|what words of mine do you know)$/i;
const FORGET = /^(?:please )?(?:forget|unlearn|delete) (?:what (?:i mean by |the word |the term )?|the (?:word|term|meaning of) )(?:the |my |our )?["“]?(.{2,40}?)["”]?(?: means?(?: (?:to|for) (?:me|us))?)?$/i;
const HOUR = /^(?:by |when i say )?half (?:\w+)(?: means| i mean| is),? (?:to me |for me )?(.+)$/i;

/** What reads like something else to somebody from elsewhere. Only the one that is in the request goes along with it. */
const TRAPS = [
  [/\bprepon(?:e|ed|ing)\b/i, '“prepone” means to move to an earlier time'], [/\bdo the needful\b/i, '“do the needful” means: do what is needed here'],
  [/\bfortnight\b/i, 'a fortnight is 14 days'], [/\bhalf (?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/i, null],
  [/\btabl(?:e|ed|ing) (?:the|this|that|it|a|an)\b/i, '“to table” something is to put it off in American English and to bring it up in British English: if it matters which, ask'],
  [/\b(?:kindly |please )?revert (?:back )?(?:to (?:him|her|them|me|the \w+)|by)\b/i, '“revert to somebody” can mean to answer them, as in Indian English'], [/\b(?:just now|now now)\b/i, '“just now” can mean in a little while, as in South Africa'],
  [/\bthe (?:morn|morra)\b/i, '“the morn” means tomorrow'], [/\b(?:\w+day|tomorrow) week\b/i, '“Tuesday week” means the Tuesday a week after the next one'], [/\bi(?:['’]m| am) after \w+ing\b/i, '“I’m after doing” something means they have just done it'],
  [/\bout of pocket\b/i, '“out of pocket” can mean not to be reached, or paid by oneself'], [/\bbiweekly\b|\bbi-weekly\b/i, '“biweekly” can be twice a week or every two weeks: if it matters which, ask'], [/\b(?:lakhs?|crores?)\b/i, 'a lakh is 100,000 and a crore is 10,000,000'],
];

const HOURS = 'one two three four five six seven eight nine ten eleven twelve'.split(' ');
const key = (s) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/^(?:the|my|our) /, '').replace(/[.!?"“”]/g, '').trim();
const plain = (s) => String(s).trim().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '');

module.exports = (ctx) => {
  const { talk, agent, settings, home } = ctx, memory = () => ctx.parts?.memory?.memory;
  /** @returns [{ id, says, means }], the latest for each word */
  function all() {
    if (settings.get('memory') === false) return [];
    const out = new Map();
    for (const f of memory()?.items || []) {
      const m = FACT.exec(plain(f.text));
      if (m) out.set(key(m[1]), { id: f.id, says: m[1].trim(), means: m[2].trim() });
    }
    return [...out.values()].slice(-MOST);
  }
  talk.terms = all;
  talk.expected = (title) => ({ terms: all().map((t) => t.says), trade: [...new Set([...crafts.expects(title), ...expects(title)])] });

  let two = null; // the hour that he has just asked about: { late, early }
  talk.on?.('asked', (text) => {
    if (!two) return;
    const pick = chosen(plain(text));
    if (pick) settings.set({ halfHour: pick });
    two = null;
  });
  /** Their answer: "7:30", "half past seven", "seven thirty", or a yes, which is the first of the two. */
  function chosen(said) {
    const hour = (h) => new RegExp(`^(?:at |the |no,? |i mean |half past )*(?:${h.says}|(?:${h.says.split(':')[0]}|${HOURS[h.says.split(':')[0] - 1]})(?: thirty)?)(?: one)?$`, 'i').test(said);
    if (said === plain(two.late.text)) return 'late'; // the question has put it in already
    if (said === plain(two.early.text)) return 'early';
    return hour(two.late) || /^(?:yes|yeah|yep|the (?:first|later) one)$/i.test(said) ? 'late' : hour(two.early) || /^the (?:second|earlier) one$/i.test(said) ? 'early' : '';
  }
  const speaks = () => { try { return talk.languages?.() || []; } catch { return []; } };

  /** “Dentist tomorrow at two” is as much for the calendar as if it were named. */
  const inDiary = (t) => command(t, {}), forDiary = (t) => { const c = inDiary(t); return !!c?.words || ['cancel', 'move'].includes(c?.kind); };
  const tonight = {
    heeds: 'all', order: 0.543, // "tomorrow", said at twenty past midnight, before the task list takes it for itself
    match(text, { running, wasAsked } = {}) {
      let both = !running && !wasAsked && twoDays(text, new Date(), forDiary);
      // What was only told is put down when they have said it themselves; behind this question it has to be asked for.
      if (both && inDiary(text)?.told) both = both.map((x) => ({ ...x, text: `add ${x.text.replace(/[.!\s]+$/, '')} to my calendar` }));
      return both ? { care: 'certain', run: async () => (talk.askWhich(text, both), true) } : null;
    },
  };
  talk.use?.(tonight);

  talk.use?.({
    heeds: 'words', order: 0.6, // before the task list takes the hour for itself
    match(text, { running, wasAsked } = {}) {
      const pick = !running && two && chosen(plain(text));
      if (pick) { const { text: whole } = two[pick]; return { care: 'soon', run: async () => (settings.set({ halfHour: pick }), (two = null), await talk.submit(whole), true) }; }
      if (running || wasAsked || settings.get('halfHour') === 'late' || !/\bhalf\b/i.test(text)) return null;
      const t = plain(text), rule = HOUR.exec(t);
      if (rule) return null;
      const hours = /\b(?:remind|alarm|wake|timer|meet(?:ing)?|calendar|appointment|at|by|until|till|for)\b/i.test(t) && twoTimes(t, settings.get('halfHour') === 'early' ? ['de'] : speaks());
      if (!hours) return null;
      if (settings.get('halfHour') === 'early') return { care: 'soon', run: async () => (await talk.submit(hours.early.text), true) };
      return {
        care: 'certain',
        run: async () => {
          two = hours;
          talk.askWhich(t, [{ to: hours.late.says, text: hours.late.text }, { to: hours.early.says, text: hours.early.text }]);
          return true;
        },
      };
    },
  });

  agent?.lore?.push(({ texts }) => {
    const text = texts.at(-1) || '', hour = twoTimes(text, ['de']), early = settings.get('halfHour') === 'early';
    const notes = TRAPS.filter(([re]) => re.test(text)).map(([, is]) => is || (hour ? settings.get('halfHour') ? `“half …” is ${(early ? hour.early : hour.late).says} here` : `“half …” is ${hour.late.says} to some and ${hour.early.says} to others: take the first, and say in figures what you took and that it is not the other` : '')).filter(Boolean);
    // The memory brings a fact along when it is close enough; a word of theirs always counts.
    const low = ` ${text.toLowerCase().replace(/[‘’]/g, "'")} `;
    for (const x of all()) if (new RegExp(`(?<![\\p{L}\\p{N}])${key(x.says).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u').test(low)) notes.push(`“${tame(x.says)}” means ${tame(x.means)}`);
    return notes.length ? `Words of theirs: ${notes.join('; ')}. Never remark on how they speak.` : '';
  });

  talk.use?.({
    heeds: 'words', order: 13.5, // before the memory, which would take the sentence as it stands
    match(text, { running, wasAsked } = {}) {
      if (running || wasAsked) return null;
      const t = plain(text), does = (fn) => ({ care: 'soon', run: async () => ({ answer: await fn() }) });
      if (LIST.test(t)) {
        return does(() => {
          const known = all();
          if (settings.get('memory') === false) return 'My memory is off, so I keep no words of yours.';
          return known.length ? `${known.slice(-4).map((x) => `“${x.says}” means ${x.means}`).join('. ')}.${known.length > 4 ? ` And ${known.length - 4} more, on my Memory page.` : ''}` : 'None yet. Say “when I say the board pack, I mean the slides for the board”.';
        });
      }
      const gone = FORGET.exec(t), hit = gone && all().find((x) => key(x.says) === key(gone[1]));
      if (hit) return does(() => (memory().remove([hit.id]), ctx.parts.memory.skill?.changed?.(), `Okay, “${hit.says}” is just a word again.`));
      const m = TEACH.map((re) => re.exec(t)).find(Boolean);
      if (!m || /^(?:it|that|this|he|she|they|what|which|who)$/i.test(m[1].trim()) || !memory()) return null;
      return does(() => {
        if (settings.get('memory') === false) return 'My memory is off, so I can’t keep that. Say “turn on your memory” first.';
        const was = all().find((x) => key(x.says) === key(m[1]));
        const kept = memory().add(`When I say ${m[1].trim()}, I mean ${m[2].trim()}`);
        if (was && kept) memory().remove([was.id]);
        return kept ? `Got it. When you say ${m[1].trim()}, you mean ${m[2].trim()}.` : 'That is something I don’t keep.';
      });
    },
  });
  return { all, applied: (text) => termed(text, all()), tonight, home };
};
