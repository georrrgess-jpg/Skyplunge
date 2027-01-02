'use strict';
// What people say about a video: a question, the main points, a place to go to, being told when something comes, and
// "do what this video does". Without the word "video" only while one has just been talked about.
const { opened } = require('../opening');
const { onceOver } = require('../language');

/** An address of a page that may have a video, as it was typed or read out, or ''. */
function linkIn(text) {
  const m = /\b(?:https?:\/\/|www\.)[^\s<>"“”]+|\b(?:youtu\.be|(?:m\.)?youtube\.com|vimeo\.com)\/[^\s<>"“”]+/i.exec(text || '');
  if (!m) return '';
  try {
    const u = new URL(/^https?:/i.test(m[0]) ? m[0] : `https://${m[0]}`.replace(/[).,;!?]+$/, ''));
    return u.hostname.includes('.') && !u.username ? u.href.replace(/[).,;!?]+$/, '') : '';
  } catch { return ''; }
}

const HEY = /^(?:(?:hey|hi|ok(?:ay)?|so|and|well|now|then|please|bob|uh|um)[\s,.!]+)+/i;
const NICE = /^(?:(?:can|could|would|will) you (?:please |maybe |just |quickly )?|please |i(?:'d| would) like (?:you )?to (?=(?:do|follow|learn|see|know|hear|go|jump|skip)\b)|i want (?:you )?to (?=(?:do|follow|learn|go|jump|skip|see)\b)|let'?s |go ahead and )/i;
const VIDEO = '(?:video|clip|film|movie|tutorial|lecture(?! (?:\\d+ )?(?:notes?|slides?|script|handouts?)\\b)|talk|lesson|webinar|episode|recording|screencast|how-?to|stream|presentation|vlog|interview|documentary|podcast|course|speech)';
const THIS = `(?:(?:this|that|the|my|current|open|whole|entire|youtube|vimeo|training|video|online|cooking|photoshop|gimp|excel)\\s+){1,4}${VIDEO}`;
const WHO = '(?:he|she|they|it|the (?:speaker|guy|man|woman|lady|author|presenter|teacher|lecturer|professor|instructor|host|narrator|youtuber|creator|person))';
const NUMBER = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, last: -1 };
const count = (s) => (/^\d+$/.test(s || '') ? Number(s) : NUMBER[String(s || '').toLowerCase()] || 0);
const re = opened;

const ABOUT = re(`\\b(?:in|from|of|on|during|by) (?:${THIS})\\b|\\b${THIS}\\b`);
/** Theirs, still to come or in a room: "what should I ask at my interview tomorrow" is about no recording. */
const OWN = /\bmy (?:own |next |first |big |job |driving |phone |\w+day(?:'s)? )?(?:interview|speech|talk|presentation|course|lesson|lecture|podcast)\b/gi;
const FOLLOW = [
  re(`^(?:do|make|repeat|copy|replicate|recreate|perform|carry out) (?:exactly |all |everything |just )?(?:of )?(?:what|whatever|the things?|the same(?: thing)?(?: as)?|the steps?|all the steps?|it|this|that|everything)(?: that)?(?: (?:is )?(?:shown|done|happening|happens|you see))?(?: (?:${WHO})(?: (?:is|was))?(?: (?:does|do|did|doing|shows?|showing|explains?|teaches|says?))?)?(?: like| as| just like)?(?: (?:in|from|of|on))? (?:${THIS}|LINK)(?: (?:does|do|did|is doing|shows?|showed|is showing|teaches|explains|says|tells(?: (?:me|you))?(?: to do)?|demonstrates|describes))?(?: (?:to|with|on|for|in|using) (?<file>.+))?$`),
  re(`^(?:follow|work through|go through|complete|apply|execute|run)(?: along)?(?: (?:with|to))?(?: the (?:steps|instructions)(?: (?:in|from|of))?)? (?:${THIS}|LINK)(?: (?:step by step|for me|to the end))*(?: (?:to|with|on|using) (?<file>.+))?$`),
  re(`^(?:learn|study|teach yourself|figure out|pick up)(?: (?:it|this|that|how|how to do (?:it|this|that)|how (?:it|this|that) (?:works|is done)|what to do))?(?: (?:from|with|by watching|by))? (?:${THIS}|LINK)(?: (?:and|then) (?:do|repeat|try|follow) (?:it|that|the steps|the same))?$`),
  re(`^(?:watch|look at) (?:${THIS}|LINK),? (?:and|then)(?: then)? (?:do|repeat|copy|follow|try) (?:it|that|this|the same(?: thing)?|what (?:it|${WHO}) (?:does|shows?)|the steps?|along)(?: (?:to|with|on|in|for) (?<file>.+))?$`),
  re(`^(?:turn|make|break|write)(?: down)? (?:${THIS}|LINK)(?: down)? (?:in)?to (?:a |an )?(?:list of |numbered |written |clear )*(?:steps|instructions|step[- ]by[- ]step(?: (?:guide|list|instructions))?|to-?do list)$|^(?:make|write|give me|list)(?: down| out| up)? (?:a list of |the |all the )?steps (?:out of|from|in|of) (?:${THIS}|LINK)$`),
  /^(?:do|make) (?:this|it|that)(?: (?:to|with|on) (?<file>(?:my|the) .+?))? (?:like|the way|as|just like) (?:in |it'?s done in |they do in |he does in |she does in |shown in )(?:this|that|the) (?:video|clip|tutorial|LINK)$/i,
];
const FOLLOW_OPEN = re(`^(?:do|copy|repeat) (?:exactly )?what ${WHO}(?:'s| is)? (?:does|do|doing|shows?|did|showing)(?: (?:there|here|with (?:the|this|that) .+))?$`);
const POINTS = [
  re(`^(?:what(?:'s| are| were| is)|give me|tell me|list|show me|name)(?: (?:me|us))?(?: the| a list of(?: the)?)?(?: (?<n>\\d+|\\w+))?(?: most)? (?:main|key|important|central|big|major|core)(?: \\w+)? ?(?:points?|takeaways?|ideas?|things|messages?|topics|lessons|facts|arguments|takes?)(?: (?:in|of|from|that ${WHO} makes?)(?: ${THIS})?)?(?<about>.*)$`),
  re(`^(?:summari[sz]e|sum up|recap|give me (?:a |the )?(?:short |quick |brief )?(?:summary|recap|overview|gist|tl;?dr) (?:of|for)) (?:${THIS}|LINK)(?: (?:for me|in|into|with|as) ?(?:(?<n>\\d+|\\w+) (?:points?|bullets?|sentences?|bullet points))?)?$`),
  re(`^(?:what(?:'s| is| was) (?:${THIS}|LINK) (?:about|all about|saying)|what(?:'s| is) (?:the )?(?:gist|summary|point|message) of ${THIS}|(?:the )?takeaways? (?:of|from) ${THIS})$`),
];
const LISTEN = re(`^(?:listen to|read(?: through)?|go over|analy[sz]e|study) (?:all of |the whole of )?(?:${THIS}|LINK)(?: (?:for me|and tell me (?:about it|what (?:it is about|it says|${WHO} says?))))*$`);
const ASKED = re(`^(?:ask|check with|consult) (?:${THIS}|LINK),? (?:about |for )?(?<q>.+)$`);
const MORE = /^(?:(?:are there |is there |any )?(?:any )?other (?:places?|spots?|parts?|mentions?|times?|passages?|hits?)(?: (?:in the video|where (?:he|she|it|they) .+|for (?:that|this)))?|(?:and )?(?:where|when) else(?: (?:does|do|is|was) .+)?|(?:the )?next (?:place|spot|hit|mention|one|part|passage)|another (?:place|spot|part|mention|one)|(?:show me |go to |play )(?:the )?(?:next|another|other) (?:place|spot|mention|one|hit|part)s?|(?:is|are) (?:that|those|there) (?:the only|all the) (?:places?|times?|mentions?)|anywhere else)$/i;
const BEFORE = /^(?:(?:go )?back to the (?:last|previous|first|other) (?:place|spot|one|hit|mention)|(?:the )?(?:previous|last) (?:place|spot|one|hit|mention)|the one before(?: that)?)$/i;
const INTRO = re(`^(?:skip|jump over|pass|leave out|get past|cut|spare me|fast forward (?:through|past|over))(?: over| past)? (?:the|this|his|her|their|that|all the|all this)? ?(?:long |boring |whole |endless )?(?:intro|introduction|opening|beginning|start|preamble|small ?talk|chit ?chat|welcome|talking at the (?:start|beginning))(?: (?:in|of|on) ${THIS})?(?: and (?:start|begin|get to the point))?$|^(?:go|jump|skip|get|cut) (?:straight |right )?to (?:where it (?:really |actually )?(?:starts|begins|gets (?:interesting|going))|the point|the (?:actual|real) (?:start|beginning|content|thing|video|tutorial|part))(?: (?:in|of) ${THIS})?$`);
const PLACES = `(?:the )?(?:part|bit|place|point|section|chapter|moment|scene|spot|passage|step|minute)`;
const GOTO = [
  re(`^(?:go|jump|skip|scroll|move|forward|fast[- ]?forward|take me|bring me|get|wind|seek)(?: (?:straight|right|back|on|ahead|forward|directly))?(?: (?:to|until|till)) ${PLACES} (?:where|when|in which|that|about|on|with|called|for|of) (?<what>.+)$`),
  re(`^(?:go|jump|skip|fast[- ]?forward|take me|bring me|wind)(?: (?:straight|right|back|on|ahead|forward|directly))? (?:to|until|till) (?:where|when) (?<what>${WHO} .+)$`),
  re(`^(?:go|jump|skip|fast[- ]?forward|take me|bring me|wind)(?: (?:straight|right|back|on|ahead|forward|directly))? to (?<what>.+?) (?:in|of|on) ${THIS}$`),
  re(`^(?:play|show me|find(?: me)?|start(?: (?:at|from|with))?) ${PLACES} (?:where|when|in which|about|on|with|of ${THIS} (?:where|about|on)|called) (?<what>.+)$`),
];
const GOTO_OPEN = /^(?:go|jump|skip|fast[- ]?forward|take me|bring me)(?: (?:straight|right|on|ahead|forward|directly))? to (?:the )?(?<what>[\w][\w' -]{2,60})$/i;
const TIME = re(`^(?:go|jump|skip|play|start|take me|continue)(?: (?:back|on|ahead|forward|playing))?(?: (?:to|at|from)) (?:minute )?(?<time>\\d{1,2}(?::\\d{2}){1,2})(?: (?:in|of|on) ${THIS})?$`);
const ALERT = [
  re(`^(?:tell|let|notify|warn|call|alert|ping|remind|wake|shout at|give)(?: (?:me|us|it|up))*(?: (?:know|up|a shout|a (?:call|sign|heads[- ]up)|out))* (?:when|as soon as|once|if|before|the moment) (?<who>${WHO}|${THIS}) (?:gets?(?: back)?|comes?|is|arrives?|starts?(?: (?:talking|speaking|with|on))?|begins?(?: (?:talking|speaking|with))?|talks?|speaks?|mentions?|explains?|shows?|says?|reaches|turns|moves(?: on)?)(?: (?:to|at|about|on|with|of|talking about))? ?(?<what>.+)$`),
  re(`^(?:tell|let|notify|call|alert|ping)(?: (?:me|us))?(?: know)? when (?<what>.+?) (?:comes|come|starts?|begins?|is (?:mentioned|discussed|shown|explained)|are (?:mentioned|discussed|shown|explained))(?: (?:up|on))? (?:in|on) (?<who>${THIS})$`),
];
const NOALERT = /^(?:(?:never ?mind|forget|stop|cancel)(?: (?:about|telling me|watching|waiting|listening)(?: (?:for|about))?)?(?: (?:the|that|this))? ?(?:alert|heads[- ]up|part|it|video)?|you (?:don'?t|do not) (?:have|need) to tell me(?: any ?more)?)$/i;
const PAGE = /^(?:open|show(?: me)?|go to|where (?:is|are))(?: (?:the|your|my))? (?:videos? (?:page|list)|steps(?: (?:of|from) the (?:video|tutorial))?|list of steps|what you (?:have )?learned from (?:the )?videos?)$/i;

const ASKS = /^(?:what|what's|whats|when|when's|where|where's|who|who's|which|why|how|how's|does|do|did|is|are|was|were|has|have|can|at (?:what|which)|in which|tell me|explain|find|look up|after how many)\b/i;
const SAYS = re(`\\b(?:does|do|did|is|was|has|had|would) ${WHO} (?:\\w+ )?(?:say|says|mention|explain|talk|use|recommend|mean|call|set|put|add|show|think|suggest|claim|want|do|give|take|start|need|begin|cook|press|click|choose|pick|tell|advise|argue|describe|compare|prefer|pay|say(?:ing)|talking|using|doing|call it|name|cover|discuss|define|solve|make|get|open|cut|buy|spend|wait|leave|finish)\\b|\\b${WHO} (?:says?|said|mentions?|talks?|explains?|uses?|recommends?|sets?|shows?)\\b`);

const straight = (s) => String(s || '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();
const plain = (s) => { let t = straight(s).replace(HEY, ''); t = t.replace(NICE, '').replace(/(?:[,\s]+(?:please|bob|for me|thanks|thank you|now))+(?=[.?!]*$)/i, ''); return t.replace(/[.?!,\s]+$/, ''); };
/** Without the words that only say that it is about the video. */
const subject = (s) => straight(s).replace(re(`^(?:in|from|on) ${THIS}[, ]+`), '').replace(re(`[, ]+(?:in|from|of|on|during) ${THIS}$`), '').replace(re(`^(?:${WHO}|you) (?:(?:is|starts?|begins?|gets?) )?(?:talk(?:s|ing)?(?: about)?|speak(?:s|ing)?(?: about)?|explain(?:s|ing)?|mention(?:s|ing)?|show(?:s|ing)?|say(?:s|ing)?|discuss(?:es|ing)?|cover(?:s|ing)?|get(?:s|ting)? to|use[sd]?|using|demonstrates?|introduces?)(?: (?:about|how|to|that))? `), '').replace(/^(?:about|how|the|a|an|his|her|their|its|to|with|on) /i, '').replace(/^(?:the|a|an|his|her) /i, '').trim();

/**
 * @param state { fresh: a video has just been talked about, words: (text) => how much of it the video knows, 0 to 1 }
 * @returns { act: 'ask' | 'points' | 'more' | 'before' | 'intro' | 'goto' | 'time' | 'alert' | 'noalert' | 'follow' | 'page', ... } or null
 */
function read(text, { fresh = false, alert = false, words = () => 0 } = {}) {
  const link = linkIn(text), raw = straight(link ? text.replace(/(?:https?:\/\/|www\.)\S+|\b(?:youtu\.be|(?:m\.)?youtube\.com|vimeo\.com)\/\S+/i, 'LINK') : text);
  if (!raw || raw.length > 400 || onceOver(raw)) return null;
  const s = plain(raw), about = ABOUT.test(SAYS.test(s) ? s : s.replace(OWN, 'mine')) || !!link, near = about || fresh, more = link ? { link } : {};
  let m;
  for (const f of FOLLOW) if ((m = f.exec(s))) return { act: 'follow', ...more, ...(m.groups?.file ? { file: m.groups.file } : {}) };
  if (fresh && FOLLOW_OPEN.test(s)) return { act: 'follow', ...more };
  if (PAGE.test(s)) return { act: 'page' };
  if (alert && NOALERT.test(s)) return { act: 'noalert' };
  for (const p of POINTS) if ((m = p.exec(s)) && (near || p !== POINTS[0])) {
    if (m.groups?.about?.trim() && !ABOUT.test(m.groups.about) && !fresh) continue;
    return { act: 'points', n: Math.min(12, count(m.groups?.n)) || 5, ...more };
  }
  if (fresh && MORE.test(s)) return { act: 'more' };
  if (fresh && BEFORE.test(s)) return { act: 'before' };
  if (about && LISTEN.test(s)) return { act: 'points', n: 5, ...more };
  if ((m = ASKED.exec(s)) && (about || fresh)) return { act: 'ask', q: m.groups.q, ...more };
  if ((m = INTRO.exec(s))) return { act: 'intro', ...more };
  if (near && (m = TIME.exec(s))) return { act: 'time', at: m.groups.time.split(':').reduce((n, x) => n * 60 + Number(x), 0), ...more };
  for (const a of ALERT) if ((m = a.exec(s))) {
    const person = /^(?:he|she|the \w+)$/i.test(m.groups.who) && !/^the (?:mail|order|package|parcel|download|meeting|game|train|timer)/i.test(m.groups.who);
    if (!(about || (person && fresh) || (fresh && !/^they$/i.test(m.groups.who)) || (person && /\b(?:gets?|comes?) to\b|\btalks? about\b|\bmentions?\b|\bexplains?\b|\bstarts? (?:with|talking)\b/i.test(s)))) continue;
    const what = subject(m.groups.what);
    if (what && !/^(?:home|here|back|online|ready|done|up|it)$/i.test(what)) return { act: 'alert', what, ...more };
  }
  for (const g of GOTO) if ((m = g.exec(s)) && (near || re(`^${WHO} `).test(m.groups.what))) { const what = subject(m.groups.what); if (what) return { act: 'goto', what, ...more }; }
  if (fresh && (m = GOTO_OPEN.exec(s)) && words(m.groups.what) >= 0.95) return { act: 'goto', what: subject(m.groups.what), sure: false, ...more };
  if (ASKS.test(s) || /\?\s*$/.test(raw) || re(`^(?:in|from) ${THIS}\\b`).test(s)) {
    if (/\b(?:i|we) (?:just |have |had |once |recently )?(?:watched|saw|seen|found|opened|had open|was watching|looked at)\b|\b(?:yesterday|last (?:week|night|month|time)|the other day|this morning)\b/i.test(s)) return null; // one that is gone: that is for what looks back
    if (re(`\\b(?:play|open|download|find|search|record|make|edit|upload|share|send|delete|convert)\\b.{0,20}\\b${VIDEO}s?\\b`).test(s) && !SAYS.test(s)) return null;
    // About the thing itself, and not about what is said in it: "how long is this video", "who made it".
    if (re(`^(?:how long (?:is|does)|who (?:made|uploaded|posted)|how many (?:views|likes)|what(?:'s| is) the (?:title|name|link|resolution)|when was) .*\\b${VIDEO}\\b`).test(s) && !SAYS.test(s)) return null;
    if (about && (SAYS.test(s) || ASKS.test(s) || re(`^(?:in|from) ${THIS}\\b`).test(s))) return { act: 'ask', q: raw.replace(/\s*\bLINK\b\s*/, ' ').trim(), ...more };
    if (fresh && (SAYS.test(s) || words(s) >= 0.75)) return { act: 'ask', q: raw, sure: SAYS.test(s) };
  }
  return null;
}

// --- while the list of steps is there --------------------------------------------------------------------------------
const STEP = '(?:steps?|numbers?|points?)';
const GO = /^(?:(?:yes|yeah|yep|sure|ok(?:ay)?|alright|great|good|perfect|fine|looks good|that's good)[,.! ]*)*(?:start|begin|go|go ahead|go on|do it|do (?:them|that|this)|carry (?:it|them) out|let'?s go|run (?:it|them)|start (?:it|now|with it|the steps)|yes|yeah|yep|sure|ok(?:ay)?|do the steps)(?: (?:now|please|then|bob))*$/i;
/** @returns { act: 'start' | 'out' | 'in' | 'value' | 'file' | 'drop', ids, name, value } or null */
function onList(text, steps = []) {
  const s = plain(text);
  let m;
  if (GO.test(s)) return { act: 'start' };
  if (/^(?:no|nope|cancel|never ?mind|forget (?:it|that)|don'?t(?: do (?:it|that))?|not now|leave it|stop|close (?:it|the list))$/i.test(s)) return { act: 'drop' };
  const numbers = (t) => [...new Set([...t.replace(/\b(first|last|\w+(?:nd|rd|th)) one\b/i, '$1').matchAll(/\b(\d{1,2})(?:st|nd|rd|th)?(?:\s*(?:-|to|through|until)\s*(\d{1,2}))?\b|\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last|one|two|three|four|five|six|seven|eight|nine|ten)\b/gi)].flatMap((x) => {
    if (x[3]) { const n = count(x[3]); return [n < 0 ? steps.length : n]; }
    const a = Number(x[1]), b = Number(x[2] || a);
    return Array.from({ length: Math.min(60, Math.max(1, b - a + 1)) }, (_, i) => a + i);
  }))].filter((n) => n >= 1 && n <= steps.length);
  const named = (t) => { const w = t.toLowerCase().replace(/^(?:the|its|his|her|a) |\s+(?:step|one|part)$/g, '').trim(); return w.length > 2 ? steps.map((x, i) => ([x.words, x.label, x.meaning, ...(x.path || [])].some((k) => k && k.toLowerCase().includes(w)) ? i + 1 : 0)).filter(Boolean) : []; };
  if ((m = /^(?:take out|remove|leave out|leave off|delete|drop|skip|don'?t do|do not do|without|not|leave|cut|cross out|strike)(?: the)? (.+?)(?: out| off| away| please)*$/i.exec(s))) {
    const list = re(`\\b${STEP}\\b|^\\d`).test(m[1]) || /^(?:the )?(?:first|last|second|third|\w+th)(?: (?:one|step))?$/i.test(m[1]) ? numbers(m[1]) : named(m[1]);
    if (list.length) return { act: 'out', ids: list.map((n) => steps[n - 1].id) };
  }
  if ((m = /^(?:put (?:back )?|add |take |bring back |keep |include )(?:the )?(.+?)(?: back(?: in)?| in again| in)?$/i.exec(s)) && /\bback\b|\bagain\b|^(?:keep|include|bring)/i.test(s)) {
    const list = numbers(m[1]).length ? numbers(m[1]) : named(m[1]);
    if (list.length) return { act: 'in', ids: list.map((n) => steps[n - 1].id) };
  }
  if ((m = /^(?:set|make|change|put|use)(?: the)? (.+?) (?:to|at|=|as|into) (.+)$/i.exec(s))) {
    const list = named(m[1]).filter((n) => ['set', 'type'].includes(steps[n - 1].does));
    if (list.length === 1) return { act: 'value', ids: [steps[list[0] - 1].id], value: m[2].trim() };
  }
  if ((m = /^(?:(?:use|take|do it (?:on|with|to)|work on|with|on|open) )(?:my |the )?(?:file |photo |picture |document )?(.+?\.\w{2,5}|(?:file|photo|picture|document|table|song) .+)(?: instead)?$/i.exec(s))) return { act: 'file', name: m[1] };
  if (/^(?:choose|pick|select|use|take) (?:another|a different|a|the|my) (?:file|photo|picture|document|table)(?: instead| for me)?$/i.test(s)) return { act: 'file', name: '' };
  return null;
}

/** While a step waits for the user. @returns { kind: 'done' | 'value' | 'skip' | 'stop' | 'name' | 'fine' | 'again', name, value } or null */
function onWait(text, { kind, step } = {}) {
  const s = plain(text);
  let m;
  if (/^(?:stop|stop (?:it|here|there|that)|cancel|end (?:it|here)|quit|abort|that's enough|break (?:it )?off)$/i.test(s)) return { kind: 'stop' };
  if (/^(?:skip(?: (?:it|this|that|this step|that one|the step))?|leave (?:it|that)(?: out)?|without (?:it|that)|not (?:this|that) (?:one|step)|next step|move on|i don'?t (?:need|want) (?:it|that|this))$/i.test(s)) return { kind: 'skip' };
  if (kind === 'taste') {
    if (/^(?:(?:take|use|keep|go with|set) (?:his|her|the author'?s|their|the video'?s|that|the same|its|the one (?:from|in) the video)(?: (?:value|setting|number|one|choice))?|(?:the )?same(?: as (?:in the video|him|her|there))?|like (?:in the video|him|her|there)|yes|as (?:in the video|shown))$/i.test(s)) return { kind: 'value', value: step?.value || '' };
    if ((m = /^(?:(?:set|make|put|take|use|try|change)(?: (?:it|that|this|the \w+(?: \w+)?))?(?: (?:to|at|on))? )?(-?\d+(?:[.,]\d+)?\s*(?:%|percent|px|pixels?|pt|points?|degrees|°|k|hz|db|mm|cm)?|on|off)$/i.exec(s))) return { kind: 'value', value: m[1].replace(/\s*percent$/i, '%') };
  }
  if (/^(?:done|next|go on|continue|carry on|ready|finished|i(?:'ve| have| am|'m)? ?(?:set it|done(?: it| that| so)?|did it|finished|ready|got it|pressed it|clicked it|drawn it)|it'?s (?:set|done|good|fine)|that'?s (?:it|good|fine|done|right)|ok(?:ay)?|good|fine|yes|all set|there)$/i.test(s)) return { kind: kind === 'check' ? 'fine' : 'done' };
  if (kind === 'open' && /^(?:(?:use|take|do (?:it|that|this)|open it|go ahead)(?: (?:in|with|on))? )?(?:your|bob'?s)(?: own)? (?:own )?browser$/i.test(s)) return { kind: 'own' };
  if (kind === 'check' && /^(?:(?:try )?(?:it )?(?:again|once more)|no|do it again|try again|repeat (?:it|that))$/i.test(s)) return { kind: 'again' };
  if (kind === 'missing' && (m = /^(?:(?:it|that|this)(?:'s| is)(?: now)?(?: called| named| under| in)?|(?:look|try|press|click|choose|use|go to|take|open)(?: (?:under|in|on|for))?|called|named|under|now) (.+)$/i.exec(s))) return { kind: 'name', name: m[1].replace(/^(?:the|a) /i, '').replace(/ (?:button|menu|entry|option)$/i, '').replace(/,? (?:and )?then /gi, ' > ') };
  if (kind === 'missing' && s.length < 60 && !ASKS.test(s)) return { kind: 'name', name: s };
  return null;
}

/** After a run: whether it is to be kept. */
function onKeep(text) {
  const s = plain(text);
  let m;
  if ((m = /^(?:(?:yes|yeah|sure|ok(?:ay)?)[, ]+)?(?:(?:and )?(?:keep|save|store|remember|learn) (?:it|that|this|them)|call it|name it)(?: (?:as|under|called|named)(?: a skill(?: (?:called|named))?)?)? ?(.*)$/i.exec(s)) && !/^(?:a )?skill$/i.test(m[1])) return { act: 'keep', name: m[1].replace(/^(?:for (?:next time|later)|(?:the )?name )/i, '').trim() };
  if (/^(?:yes|yeah|yep|sure|ok(?:ay)?|please do|do (?:it|that)|keep(?: (?:it|that))?|good idea|of course|gladly)\b/i.test(s)) return { act: 'keep', name: '' };
  if (/^(?:no|nope|don'?t|not (?:now|needed|necessary)|never ?mind|forget it|no need|throw it away)\b/i.test(s)) return { act: 'drop' };
  return null;
}

module.exports = { linkIn, read, onList, onWait, onKeep, subject, plain };
