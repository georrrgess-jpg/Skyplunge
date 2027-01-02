'use strict';
// What somebody wants to know about a game. The names in the sentence are taken out first,
// "what's the score of the Leafs game" becomes "what is the score of the T game", and what is
// left has to be one of the forms below from its first word to its last. Whatever says more
// than that, or something else, is for the model.
const { remembered, understood } = require('../later');
const { Opened } = require('../opening');
const { called, LONGEST } = require('./teams');
const { rx } = require('../patterns');

const DAYS = 'sunday|monday|tuesday|wednesday|thursday|friday|saturday';
const POLITE = /^(?:(?:hey|hi|ok|okay|so|and|um|uh|well|oh|please|bob|also|yo|quickly|just)[ ,]+)+|^(?:(?:can|could|would|will) you )(?:please )?(?:quickly )?|^(?:do you know|any idea|i(?: would|'d) like to know|i want to know|i wonder) /;
const TAIL = /[ ,]+(?:please|bob|thanks|thank you|for me|again|exactly|by the way|btw)$/;

const LEAGUE = [
  [/\bwnba\b|\bwomen's nba\b/g, 'wnba'], [/\bnba\b/g, 'nba'], [/\bnfl\b/g, 'nfl'], [/\bmlb\b|\bmajor league baseball\b/g, 'mlb'], [/\bnhl\b/g, 'nhl'], [/\bmls\b|\bmajor league soccer\b/g, 'mls'],
  [/\bcollege football\b/g, 'cfb'], [/\bwomen's (?:college|ncaa) basketball\b/g, 'wcbb'], [/\b(?:men's )?(?:college|ncaa) basketball\b|\bmarch madness\b/g, 'cbb'],
  [/\b(?:english )?premier league\b|\bepl\b/g, 'epl'], [/\bla ?liga\b/g, 'laliga'], [/\bchampions league\b|\bucl\b/g, 'ucl'], [/\beuropa league\b/g, 'uel'], [/\bbundesliga\b/g, 'bundesliga'], [/\bserie a\b/g, 'seriea'], [/\bligue (?:1|one|un)\b/g, 'ligue1'],
];
const SPORT = /\b(women's )?(basketball|football|hockey|baseball|soccer|college)\b/g;
const WHEN = new RegExp(`\\b(?:(?:for|from|on|of|during|in) )?(?:right now|now|at the moment|currently|tonight|today|this (?:morning|afternoon|evening|weekend|week|season|year)|(?:last|yesterday) (?:night|evening)|last weekend|tomorrow(?: (?:night|evening|afternoon))?|yesterday(?: afternoon)?|so far(?: this (?:season|year))?|lately|recently|(?:(?:this|last|next) )?(?:${DAYS})(?: (?:night|evening|afternoon))?)\\b(?:'s)?`, 'g');

// T a team, L a league, S a sport, W a time
const N = '(?:the )?T(?:(?: (?:and|or|vs|versus|v|against|at|playing) (?:the )?| )T)?';
const MY = '(?:my|our) (?:own )?(?:favou?rite )?(?:(?:S|L) )?teams?';
const WHO = `(?:${N}|${MY}|they|we)`;
const G = '(?:(?:S|L) )?(?:game|match|matchup|fixture)';
const ABOUT = `(?:(?:the |that |this )?(?:W )?(?:${N}|${MY}|their) (?:last |latest |current )?${G}|${WHO}|(?:the |that )?(?:W )?${G}(?: (?:between|with|against|for|of|from) ${N})?)`;
const W = '(?: W)*';
const LATEST = '(?:current |latest |live |final |last )?';
const re = (s) => new Opened(`^${s}$`);

/** About a game, and not about the people alone: "is Boston done" may be anything. */
const playing = (m) => /\b(?:game|match|matchup|fixture)\b/.test(m[0]);

const FORMS = [
  ['score', re(`(?:(?:what is|what was|tell me|give me|get(?: me)?|check|show me) )?(?:the )?${LATEST}score(?: (?:of|in|for|from|on|at|with|between) ${ABOUT})?${W}`)],
  ['score', re(`(?:(?:what is|what was|what are|tell me|give me|get(?: me)?|check|show me) )?(?:W )?(?:${N}|${MY}|(?:the )?S)(?: G)? scores?${W}`)],
  ['score', re(`(?:who is|which team is) (?:winning|ahead|leading|up)(?: (?:in |at )?${ABOUT})?${W}`)],
  ['score', re(`(?:is|are) ${WHO} (?:winning|losing|ahead|behind|leading|trailing|still playing|on)${W}`)],
  ['score', re(`(?:how is|what is happening(?: in| with)?|what is going on (?:in|with)|how does) ${ABOUT}(?: (?:going|looking|look))?${W}`), (m) => /\b(?:game|match|matchup|fixture)\b/.test(m[0])],
  ['score', re(`(?:the )?T (?:vs|versus|v|against) (?:the )?T${W}`)],
  ['score', re(`(?:(?:give|get) me |is there |are there |do you have )?(?:an? |any |the )?(?:latest|quick |new )?(?:updates?|word|news|score) (?:on|from|in|about) ${ABOUT}${W}`), playing],
  ['score', re(`(?:what is the latest|update me|catch me up|fill me in)(?: (?:on|from|in|with))? ${ABOUT}${W}`), playing],
  ['score', re(`how (?:much (?:time|longer)|long|many minutes)(?: is| are)? (?:left|remaining|to go)(?: (?:in|of|on))? ${ABOUT}${W}`), playing],
  ['over', re(`(?:is|has|did) ${ABOUT} (?:already |still )?(?:over|done|finished|ended|end|finish|on|going|going on|started|start|begun|begin)(?: yet| already| now)?${W}`), playing],
  ['won', re(`(?:by )?how (?:much|many(?: points| goals| runs)?) did ${N} (?:win|lose|score|get|have|put up)(?: by)?(?: (?:in|against|at) ${ABOUT})?${W}`)],
  ['won', re(`(?:did|have|has|had) ${WHO} (?:just )?(?:win|won|lose|lost|beat|tie|draw|played|play)(?: (?:the|their|its|that|a) (?:last |latest )?${G}| (?:against |to |with )?(?:the )?T)*${W}`)],
  ['won', re(`who (?:won|lost)(?: (?:in |at )?${ABOUT})${W}`)],
  ['won', re(`(?:how|what) did ${WHO} (?:do|play|get on|get|fare)(?: in (?:the|their|that) (?:last |latest )?${G})?(?: against (?:the )?T)?${W}`)],
  ['won', re(`how did ${ABOUT} (?:go|end|end up|turn out|finish)${W}`)],
  ['won', re(`(?:(?:what is|what was|what were|give me|tell me) )?(?:the )?(?:final )?(?:result|results|outcome) (?:of|for|from) ${ABOUT}${W}`)],
  ['won', re(`(?:the )?T(?: ${G})? results?${W}`)],
  ['next', re(`(?:when|what time|what day|where) (?:is|are|do|does|will) ${WHO} (?:next )?(?:play|playing|on)(?: next| again| (?:against |at )?(?:the )?T| (?:a|their) (?:next )?${G})*${W}`)],
  ['next', re(`(?:when|what time|what day) (?:is|are|does|do) (?:(?:${N}|${MY}|the|their) )?(?:W )?(?:next )?(?:T )?${G}(?: (?:for|of|with|against|between) ${WHO})?(?: (?:start|starting|on|begin|being played))?${W}`)],
  ['next', re(`who (?:is|are|do|does|did|will) ${WHO} (?:next )?(?:play|playing|played|face|facing|up against|against)(?: next| in (?:the|their) next ${G})?${W}`)],
  ['next', re(`(?:do|does|is|are|will) ${WHO} (?:play|playing|have a ${G}|got a ${G})(?: (?:against )?(?:the )?T)?${W}`)],
  ['next', re(`is there an? (?:T )?${G}(?: on)?${W}`)],
  ['next', re(`(?:the )?next (?:T )${G}`)],
  ['record', re(`(?:(?:what is|tell me|show me|give me) )?(?:${N}|${MY}|their) (?:record|standing|standings)${W}`)],
  ['record', re(`(?:(?:what is|tell me) )?the (?:record|standing) (?:of|for) ${WHO}${W}`)],
  ['record', re(`(?:where|what place|what position|which place|how high) (?:is|are) ${WHO}(?: in(?: the (?:standings|table|league|L))?)?${W}`), (m) => /^wh.*(?:place|position)|standings|table/.test(m[0])],
  ['record', re(`how many games (?:have|has|did) ${WHO} (?:won|win|lost|lose)${W}`)],
  ['doing', re(`how (?:is|are|have|has) ${WHO} (?:doing|been doing|been|looking|playing|done)${W}`)],
  ['list', re(`(?:(?:what are|what were|tell me|give me|show me|check|get) )?(?:the |any |all the )?(?:W )?(?:latest |live )?(?:S|L) scores?${W}`)],
  ['list', re(`(?:(?:what|which) (?:is|are) the score|what are the scores) (?:in|for) the (?:S|L)${W}`)],
  ['list', re(`(?:are there |is there |what |which |any )+(?:the )?(?:S|L) (?:games?|matche?s?)(?: (?:are|is))?(?: (?:on|there|playing|being played|going on))*${W}`)],
  ['list', re(`who (?:is|are) playing in the (?:S|L)${W}`)],
  ['list', re(`how did the (?:S|L) (?:games|matches) (?:go|end)${W}`)],
];
const ALSO = re(`(?:what|how) about ${WHO}${W}`);

const FAN = [
  re(`(?:my|our) (?:favou?rite )?(?:(S|L) )?teams? (?:is|are|would be|has always been|have always been) (?:the )?T(?:(?: and)? (?:the )?T)*`),
  re('i am (?:a |an )?(?:really |very )?(?:big |huge |lifelong |massive |diehard |die-hard )?(?:the )?T(?: S)? fan'),
  re('i am (?:a |an )?(?:big |huge |lifelong |massive )?fan of (?:the )?T'),
  re('i (?:support|root for|cheer for|cheer on) (?:the )?T'),
  re('(?:the )?T (?:is|are) (?:my|our) (?:favou?rite )?(?:S )?teams?'),
];
const UNFAN = [re('(?:forget|remove|delete) (?:about )?(?:my|our) (?:favou?rite )?(?:(?:S|L) )?teams?'), re('(?:the )?T (?:is|are) (?:not|no longer) (?:my|our) (?:favou?rite )?(?:S )?team(?: any ?more)?'), re('i am (?:not|no longer) a T fan(?: any ?more)?')];
const WHOSE = re('(?:who|what|which) (?:is|are) (?:my|our) (?:favou?rite )?(?:(?:S|L) )?teams?|which team (?:is mine|do i (?:support|follow|like))');

const SCOREOF = `(?:the |that |this )?(?:${N} )?(?:${G} )?score(?:board|card)?(?: (?:of|for|from) ${ABOUT})?`;
const PIN = [
  re(`(?:keep|put|pin|leave|have|stick) (?:${SCOREOF}|it) (?:up )?(?:on (?:the |my )?(?:screen|desktop)|up|visible|in view|pinned|open|in (?:the|a) corner)`),
  re(`pin ${SCOREOF}`), re(`keep (?:showing|updating)(?: me)? ${SCOREOF}`),
  re(`keep (?:me (?:updated|posted) (?:on|about)|an eye on|track of) (?:${ABOUT}|${SCOREOF})`),
  re(`(?:follow|track|monitor) (?:${ABOUT}|${SCOREOF})`),
];
const WATCH = re(`watch ${ABOUT}`), FOR_ME = /\bfor me\b/i; // without "for me" they want to see it themselves
const TOLD = '(?:tell me|let me know|notify me|alert me|give me a shout|ping me|say something|remind me)';
const END = [re(`${TOLD} (?:when|once|as soon as|if) (?:${ABOUT}|it|that) (?:is |has )?(?:over|done|finished|ended|ends|finishes)`), re(`${TOLD} (?:who (?:wins|won)|how it (?:ends|goes)|the final score|when ${WHO} (?:win|wins|lose|loses|won|lost))(?: ${ABOUT})?`)];
const GOALS = re(`${TOLD} (?:when|whenever|every time|each time|if|as soon as|once) (?:${WHO}|someone|somebody|anyone|anybody|either team|there is) (?:score|scores|scored|a goal|a touchdown|a run)`);
const UNPIN = [re(`(?:stop|quit) (?:watching|following|tracking|monitoring|showing(?: me)?) (?:${ABOUT}|${SCOREOF}|it)`), re(`(?:take|get|remove|hide|close|put away|drop|unpin) ${SCOREOF}(?: (?:off|away|down)(?: (?:from )?(?:the |my )?screen)?)?`)];

const apos = (s) => s.replace(/[‘’`]/g, "'");
/** Small letters, short forms written out, nothing polite around it. */
const plain = remembered((text) => {
  let t = apos(text).toLowerCase().normalize('NFC').replace(/[?!…]+/g, ' ').replace(/\.(?=\s|$)(?<!\b(?:st|d\.c)\.)/g, ' ').replace(/[,;:"“”]+/g, ' ').replace(/ ?[-–—] /g, ' ').replace(/\s+/g, ' ').trim();
  for (let was = ''; was !== t; ) t = (was = t).replace(POLITE, '').replace(TAIL, '').trim();
  return t.replace(/\b(what|who|how|when|where|that|there|it|score|game)'s\b(?! (?:score|game|match|record|next))/g, '$1 is').replace(/\bwhat's\b/g, 'what is').replace(/\b(what|who|how|when)s (?=the|my|winning)/g, '$1 is ').replace(/\bhow'd\b/g, 'how did').replace(/\b(they|we)'re\b/g, '$1 are').replace(/\bi'm\b/g, 'i am').replace(/\bi've\b/g, 'i have').replace(/\b(they|we)'ve\b/g, '$1 have')
    .replace(/\b(is|are|did)n't\b/g, '$1 not').replace(/\bteam's\b|\bteams'/g, 'team');
});

/** Takes the names out. @returns { form, teams: [{ said, list }], leagues, sports, whens } */
const strip = understood((t) => {
  const leagues = [], sports = [], whens = [], teams = [];
  for (const [r, key] of LEAGUE) t = t.replace(r, () => (leagues.push(key), ' L '));
  t = t.replace(WHEN, (w) => (whens.push(w), /'s$/.test(w) ? ` ${/^(?:for|from|on|of|in) /.exec(w)?.[0] || ''}W ` : ' W ')); // "of tonight's Suns game" is of the game
  const words = t.split(/\s+/).filter(Boolean), out = [];
  for (let i = 0; i < words.length; ) {
    let took = 0;
    for (let n = Math.min(LONGEST, words.length - i); n > 0 && !took; n--) {
      const part = words.slice(i, i + n);
      if (part.some((w) => /^[LW]$/.test(w)) || part[0] === 'the' || (n === 1 && /^(?:as|in|la|no|college)$/.test(part[0]))) continue;
      const list = called(part.join(' '));
      if (!list) continue;
      teams.push({ said: part.join(' ').replace(/'s?$/, ''), list });
      took = n;
    }
    out.push(took ? 'T' : words[i]);
    i += took || 1;
  }
  const form = out.join(' ').replace(SPORT, (_, w, s) => (sports.push(s), w && sports.push('women'), 'S')).replace(/\b(women's|men's)\b ?/g, (_, w) => (w === "women's" && sports.push('women'), ''));
  return { form: form.trim(), teams, leagues, sports, whens };
});

/**
 * The time that is meant: { word, from, to } with days counted from today, { season } or null.
 * @param past whether the question looks back, for "on Sunday"
 */
function span(whens, past, now) {
  const w = whens.map((x) => x.replace(/^(?:for|from|on|of|during|in) /, '').replace(/'s$/, '')).filter((x) => !/^(?:right now|now|at the moment|currently)$/.test(x))[0];
  if (!w) return null;
  if (/season|year|so far|lately|recently/.test(w)) return { season: true };
  if (/^this week$/.test(w)) return { word: 'this week', from: 0, to: 6 };
  const today = new Date(now).getDay();
  if (/weekend/.test(w)) {
    const sat = (6 - today) % 7, from = today === 0 ? -1 : sat;
    return /^last/.test(w) || (past && today > 0 && today < 6) ? { word: 'last weekend', from: from - (today === 0 && !/^last/.test(w) ? 0 : 7), to: from - (today === 0 && !/^last/.test(w) ? 0 : 7) + 1 } : { word: 'this weekend', from, to: from + 1 };
  }
  if (/^tomorrow/.test(w)) return { word: 'tomorrow', from: 1, to: 1 };
  if (/night|evening/.test(w) && /^(?:last|yesterday) /.test(w)) return { word: 'last night', from: -1, to: -1, night: true };
  if (/^yesterday/.test(w)) return { word: 'yesterday', from: -1, to: -1 };
  const day = new RegExp(DAYS).exec(w);
  if (day) {
    const k = DAYS.split('|').indexOf(day[0]), ahead = (k - today + 7) % 7;
    const n = past || /^last/.test(w) ? (ahead ? ahead - 7 : /^last/.test(w) ? -7 : 0) : /^next/.test(w) && !ahead ? 7 : ahead;
    return { word: `on ${day[0].charAt(0).toUpperCase()}${day[0].slice(1)}`, from: n, to: n, night: /night|evening/.test(w) };
  }
  return { word: w === 'tonight' || w === 'this evening' ? 'tonight' : 'today', from: 0, to: 0, night: w === 'tonight' };
}

/**
 * @returns null, or { act, ... }:
 *   'score' | 'over' | 'won' | 'next' | 'record' | 'doing' | 'list', with
 *     teams [{ said, list: [{ team, weak }] }], who: 'team' | 'mine' | 'they' | '' (nobody named), leagues, sports, women, when, now, lose
 *   'also' the same question about another team
 *   'fan' | 'unfan' | 'whose' about the user's own teams
 *   'pin' | 'unpin' | 'watch' with tell: 'end' | 'goals'
 */
function understand(text, { now = Date.now() } = {}) {
  if (!text || text.length > 140) return null;
  const t = plain(text), { form, teams, leagues, sports, whens } = strip(t);
  if (!form || /[TLSW]{2}/.test(form)) return null;
  const women = sports.includes('women'), about = { teams, leagues, sports: sports.filter((s) => s !== 'women'), women };
  // A town alone, "how is Boston doing", may be about the weather there. It takes a word of sports besides.
  const town = teams.length > 0 && teams.every((x) => x.list.every((o) => o.weak));
  const who = teams.length ? 'team' : rx`\\b${MY}\\b`.test(form) ? 'mine' : /\b(?:they|their|we)\b/.test(form) ? 'they' : '';
  const hit = (list) => list.some((r) => r.test(form));

  if (hit(FAN) && !(town && /^i /.test(form) && !/ fan/.test(form))) return { act: 'fan', ...about };
  if (hit(UNFAN)) return { act: 'unfan', ...about };
  if (WHOSE.test(form)) return { act: 'whose', ...about };
  // "Remind me when the match is over" is one of these too, as nobody can put a time to it.
  if (FOR_ME.test(text) && WATCH.test(form)) return { act: 'watch', tell: 'end', who, ...about };
  if (hit(END)) return { act: 'watch', tell: 'end', who, it: !teams.length && !/\b(?:game|match|matchup|fixture|team|they)\b|who w|score/.test(form), ...about };
  if (GOALS.test(form)) return { act: 'watch', tell: 'goals', who, it: who !== 'team' && who !== 'mine', ...about };
  if (hit(PIN)) return { act: 'pin', who, it: /^\w+ it\b/.test(form), ...about };
  if (hit(UNPIN)) return { act: 'unpin', who, it: !/score|game|match|T/.test(form), ...about };
  if (ALSO.test(form)) return { act: 'also', who, when: span(whens, true, now), ...about };

  for (const [act, r, sure] of FORMS) {
    const m = r.exec(form);
    if (!m || (sure && !sure(m))) continue;
    if (town && !leagues.length && !sports.length && /^(?:the )?T (?:vs|versus|v|against) /.test(form)) return null; // two towns
    if (act === 'doing' && town && !whens.length && !leagues.length && !sports.length) return null;
    if (who === 'they' && /\bwe\b/.test(form) && !whens.length && !/\b(?:game|match)\b/.test(form)) return null; // "did we win?" may be about a contract
    const past = act === 'won' || (act === 'score' && /\bwas\b/.test(form)) || /\bdid\b|\bplayed\b/.test(form);
    return {
      act: act === 'next' && /^who did|\bplayed\b/.test(form) ? 'won' : act, who, ...about, when: span(whens, past, now),
      now: whens.some((w) => /now|moment|currently/.test(w)), lose: /\b(?:lose|lost|losing)\b/.test(form), yes: /^(?:did|have|has|had|do|does|is|are|will)\b/.test(form) && !/^is there/.test(form), started: /\b(?:started|start|begun|begin)\b/.test(form), still: /\b(?:on|going|still)\b/.test(form), time: /^what time|^when/.test(form),
      plainly: /\bscore\b|\bnext\b/.test(form), bare: !teams.length && !leagues.length && !sports.length && who === '',
    };
  }
  return null;
}

const NOBODY = /^(?:none|nobody|no one|no|nope|i do not (?:have (?:one|any|a team)|follow (?:any|sports?)|know|care)|i don't (?:have (?:one|any|a team)|follow (?:any|sports?)|know|care)|neither|not really|no team)$/;
/**
 * The answer to "Which team is yours?" or "Which Giants do you mean?"
 * @returns { teams, sports, leagues, words } or { none: true } or null
 */
function reply(text) {
  const t = plain(text);
  if (NOBODY.test(t)) return { none: true };
  const { form, teams, leagues, sports } = strip(t);
  const only = /^(?:(?:it is|that is|that would be|probably|my team is|i like|i support|i follow|i mean|always|definitely|of course) )?(?:the )?(?:T|S|L)(?: (?:S|L|one|ones|team|fan))?(?:(?: and| or)? (?:the )?(?:T|S|L)(?: (?:S|L|one|ones|team))?)*(?: of course| obviously)?$/;
  const nth = /^(?:the )?(first|second|third|last)(?: one)?$/.exec(form);
  if (nth) return { nth: { first: 0, second: 1, third: 2, last: -1 }[nth[1]], teams: [], sports: [], leagues: [] };
  if (!only.test(form)) return null;
  return { teams, sports: sports.filter((s) => s !== 'women'), leagues, women: sports.includes('women') };
}

module.exports = { understand, reply, plain, strip };
