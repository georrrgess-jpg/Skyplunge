'use strict';
// What is said about Discover, understood on this PC. `opening` is heard at any time and needs plain words of wanting to try or
// explore; `within` only while a picture is in front, and knows its handles, parts and layers by name.
const { plain, core, bare } = require('.');

const PLEASE = /^(?:(?:hey|hi|ok|okay|so|and|now|then|well|bob|please|just|can you|could you|would you|will you|can we|could we|can i|could i|may i|lets|let us|i want to|i want you to|id like to|i would like to|i d like to|i wanna|i want|i gotta|wanna|i need to|let me|is there a way to|show me how to|umm?|uhh?|oh|you know what) )+/;
const PLAY = '(?:play|tinker|experiment|mess|fiddle|fool|toy|have fun)(?: around)? with|try out|explore|look inside|go inside|take apart';
const trim = (s) => plain(s).replace(PLEASE, '').replace(/ (?:please|now|for me|bob)$/, '').trim();
// Things on a PC, and games: to explore or play with those is something else
const THEIRS = /\b(?:my|files?|folders?|desktop|windows|settings?|options?|menus?|internet|web|websites?|chrome|browser|apps?|programs?|documents?|downloads?|photos?|emails?|e mails?|spotify|songs?|games?|minecraft|chess|solitaire|cards?|youtube|cat|dog|kids?|friends?|you|it|this|that|them|him|her|widgets?|playlists?|music|holograms?|slides?|excel|word|code|repo|project)\b/;

/** @returns { act: 'page' } | { act: 'open' | 'teach', topic, sure } or null. sure: only Discover can be meant */
function opening(text) {
  const s = trim(text).replace(/^(?:open|show me|go to|show) (?=(?:the )?discover\b)/, 'open ');
  if (/^open (?:the )?discover(?: page| tab)?$|^discover$|^(?:show me|open) (?:the )?map of ideas$/.test(s)) return { act: 'page' };
  if (/^what (?:is there|is|can i (?:do|see|explore|try|learn|find)|do you have|have you got|(?:things|topics|pictures) (?:are|do you have)(?: there)?)(?: to (?:do|see|explore|try))? (?:in|on|with|under) (?:the )?discover(?: page| tab)?$|^whats (?:in|on) (?:the )?discover(?: page| tab)?$/.test(s)) return { act: 'page' };
  // What was once a page of its own, "Visual lessons", is "Teach me" now
  if (/^(?:(?:open|show me|show|start|go to|bring up) )?(?:the |your )?(?:visual lessons?|lesson studio|picture lessons|visual study(?: tools)?)(?: page| screen| tab)?$/.test(s)) return { act: 'page' };
  const taught = /^(?:(?:give|show|open|start|make)(?: me)? )?(?:an? |the )?(?:visual |picture )?lessons? (?:on|about|for|in) (.+)$/.exec(s) || /^(?:teach me|show me|(?:explain(?: to me)?|walk me through)(?! how )) (?:about )?(.+?) (?:visually|step by step|with (?:pictures|visuals|animations?|a diagram)|as a (?:visual )?lesson)$/.exec(s) || /^visually (?:explain|teach me)(?: about)? (.+)$/.exec(s) || /^teach me visually(?: about)? (.+)$/.exec(s);
  // "Explain how the heart works, with a picture" asks for the explanation on the board, as ever
  if (taught) return { act: 'teach', topic: core(taught[1]), sure: true };
  const plainly = /^(?:teach me|give me a lesson on|i want to learn)(?: about)? (?!how )(.+)$/.exec(s); // "teach me how it works" asks for the explanation on the board
  if (plainly && core(plainly[1]).split(' ').length < 5 && !/ (?:let me|so i can|that i can|i can) /.test(` ${plainly[1]} `)) return { act: 'teach', topic: core(plainly[1]), sure: false };
  let m = /^(?:open|show me|show|find|start|let me see|i want to see|can i see) (.+?)(?: (?:thing|one|picture|page|topic))? (?:in|on|from) (?:the )?discover(?: page| tab)?$/.exec(s) || /^discover (?!weekly\b)(.+)$/.exec(s);
  if (m) return { act: 'open', topic: core(m[1]), sure: true };
  m = /^(?:show me|explain(?: to me)?|teach me) (.+?) (?:with )?(?:something|a thing|a model|one) (?:that )?i can (?:play|mess|tinker|experiment|fiddle|interact)(?: around)?(?: with)?$/.exec(s)
    || /^(?:show me|tell me|explain(?: to me)?|teach me) (.+?) (?:and |so (?:that )?|then )?(?:let me|i can|id like to|i want to) (?:play|tinker|experiment|try|explore|mess|fiddle)(?: (?:around|with|it|out|myself|that|things))*$/.exec(s)
    || /^(?:is there|do you have|have you got|got|give me|show me) (?:something|anything|an?) (?:interactive|hands on|playable|i can (?:play|mess|experiment) with)(?: \w+)? (?:about|on|for|of|to understand) (.+)$/.exec(s)
    || /^(?:make|build|create|give|show)(?: me)? (?:an? |the )?(?:interactive|living|hands on|playable)(?: \w+)? (?:of|about|for|on|that shows|to understand) (.+)$/.exec(s)
    || /^(?:make|build|create|give|show)(?: me)? (?:an? )?(?:simulation|simulator|interactive model) (?:of|about|for) (.+)$/.exec(s) || /^simulate (.+)$/.exec(s);
  if (m && !THEIRS.test(core(m[1]))) return { act: 'open', topic: core(m[1]), sure: true };
  m = new RegExp(`^(?:let me |help me |lets )?(?:${PLAY})(?: how)? (.+?)(?: with me| together| (?:on|by) my own| myself| a bit)?$`).exec(s);
  if (m && /^(?:let me |help me |lets )?(?:look|go) inside .*\bvolcano/.test(s)) return null; // Discover shows volcanoes from afar; what is inside one is for the board and the hologram
  if (m && (/\blet me\b|\bi want(?: to)?\b|\bwanna\b|\bid like to\b|\bi would like to\b|\bhelp me\b|\blets\b|\bcan (?:i|we)\b/.test(plain(text)) || /^explore\b/.test(s)) && !THEIRS.test(core(m[1])) && core(m[1]).split(' ').length < 7) return { act: 'open', topic: core(m[1]), sure: false };
  return null;
}

const NUMBER = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty five': 45, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, 'a hundred': 100, 'a thousand': 1000 };
const wordy = (list) => String(list || '').split(',').map(plain).filter(Boolean);
const has = (s, w) => ` ${s} `.includes(` ${w} `);
const best = (list, s, words) => list.flatMap((x) => words(x).filter((w) => w && has(s, w)).map((w) => ({ x, n: w.length }))).sort((a, b) => b.n - a.n)[0]?.x || null;
const small = new Set(['the', 'a', 'an', 'of', 'and', 'in', 'on', 'one', 'it', 'is', 'to', 'with']);
/** A handle that is named. */
const handle = (topic, s) => best(topic.vars, s, (v) => [plain(v.name), ...wordy(v.words)]);
const parts = (topic) => topic.places.flatMap((p) => (p.parts || []).map((x) => ({ place: p, part: x })));
/** A part or place that is named: that of the place one is in first. */
function partOf(topic, s, here) {
  const all = parts(topic).sort((a, b) => Number(b.place.id === here) - Number(a.place.id === here)), names = ({ part }) => [plain(part.name), bare(part.name), plain(part.name).split(' ').at(-1)].filter((w) => w.length > 2 && !small.has(w));
  const q = ` ${s} ${bare(s)} `, fits = all.flatMap((x) => names(x).filter((w) => has(q, w)).map((w) => ({ x, n: w.length })));
  return fits.sort((a, b) => b.n - a.n)[0]?.x || null;
}
const placeOf = (topic, s) => best(topic.places, `${s} ${bare(s)}`, (p) => [plain(p.name), bare(p.name)]);
function stepOf(x, now, how, times = 1) {
  const span = x.max - x.min, d = (x.log ? null : span * 0.15);
  const to = x.log ? now * (how > 0 ? 1.6 ** times : 1.6 ** -times) : now + how * d * times;
  return Math.max(x.min, Math.min(x.max, Math.round((to - x.min) / x.step) * x.step + x.min));
}
/** "steep" of "steeper", "heavy" of "heavier". */
const baseOf = (w) => { const s = plain(w); return !/er$/.test(s) || s.includes(' ') ? [] : /ier$/.test(s) ? [s.replace(/ier$/, 'y')] : [s.slice(0, -2), s.slice(0, -1)]; };
const least0 = (x) => (x.min <= 0 ? { act: 'set', id: x.id, to: 0 } : { act: 'set', id: x.id, to: x.min, least: true });
const FILL = new Set('make making it its this that the a an bit little lot much far way even more less very get let be have as possible try turn put set go push bring keep still again now then and or all up down to so too slightly somewhat what if i we you would were was is there everything thing things them they one touch'.split(' '));
const many = (s) => (/\b(?:a bit|a little|slightly|a touch|somewhat)\b/.test(s) ? 0.5 : /\b(?:much|a lot|way|far|really|lots)\b/.test(s) ? 2.2 : 1);

/**
 * @param topic with its handles, places and layers  @param now { place, part, v, playing }
 * @returns { act, … } or null: 'set' { id, to }, 'enter' { place }, 'part' { part, place }, 'layer' { id, on }, 'time' { … }, 'task', 'answer', 'what', 'tour', 'teach', 'stop', 'reset', 'out', 'home', 'zoom', 'large', 'back', 'more', 'near'
 */
function within(text, topic, now = {}) {
  const s = trim(text).replace(/^what (?:if|happens (?:if|when)|would happen if) /, 'what if '), v = now.v || {};
  if (!s || s.split(' ').length > 16) return null;
  // Getting about
  if (/^(?:go )?back to (?:the |my )?explanation$/.test(s)) return { act: 'back' };
  if (/^(?:guide me|show me around|(?:take|walk|lead|talk) me through(?: it| this)?|give me (?:a|the) tour|start the tour|the tour)$/.test(s)) return { act: 'tour' };
  if (/^(?:teach me(?: (?:it|this|that|about (?:it|this|that)))?(?: step by step)?|(?:start|give me) (?:the|a) lesson(?: (?:on|about) (?:it|this))?|explain (?:it|this) step by step)$/.test(s)) return { act: 'teach' };
  if (/^(?:stop|end|skip) (?:the )?(?:tour|guiding|guide)(?: me)?$/.test(s)) return { act: 'stop' };
  if (/^(?:zoom|go|come|get|step)(?: back)? (?:out|up)(?: again| of (?:it|there|here|that))?$|^(?:go )?back$|^one level up$/.test(s)) return { act: 'out' };
  if (/^(?:show me )?(?:all of it|everything|the whole(?: thing| picture)?)(?: again)?$|^back to the (?:start|beginning|top|whole)$|^zoom all the way out$/.test(s)) return { act: 'home' };
  if (/^(?:zoom in|closer|go closer|get closer|come closer|nearer)$/.test(s)) return { act: 'zoom', by: 1.7 };
  if (/^(?:zoom out|further|farther|further away|farther away)(?: a bit)?$/.test(s)) return { act: 'zoom', by: 1 / 1.7 };
  if (/^(?:make (?:it|the picture) )?(?:larger|bigger|full ?screen|full size)$/.test(s) && !topic.vars.some((x) => has(plain(x.more), 'bigger'))) return { act: 'large', on: true };
  if (/^(?:leave|exit|end) full ?screen$|^make (?:it|the picture) small(?:er)?$/.test(s)) return { act: 'large', on: false };
  // What there is to find out
  if (/^(?:(?:give me |i need )?(?:a |another )?hint|help me with (?:this|the task)|im stuck|i am stuck)$/.test(s)) return { act: 'task', how: 'hint' };
  if (/^(?:what should i (?:try|do)(?: now| next)?|what can i (?:try|do)(?: here| now)?|give me (?:a|another|the next) (?:task|challenge|mission)|(?:the )?next (?:task|challenge|mission)|another (?:task|challenge|mission))$/.test(s)) return { act: 'task', how: /next|another/.test(s) ? 'next' : 'now' };
  if (/^(?:show|tell)(?: me)? the answer$|^(?:whats|what is) the answer$|^what (?:should|do) i notice$/.test(s)) return { act: 'answer' };
  if (/^what (?:am i (?:looking at|seeing)|is this|do i see(?: here)?|are we looking at)$|^whats this$|^where am i$|^describe (?:it|this|the picture)$/.test(s)) return { act: 'what' };
  if (/^tell me more(?: about (?:it|this|that))?$|^explain (?:it|this|that)(?: to me)?(?: on the board)?$/.test(s)) return { act: 'more' };
  if (/^(?:what (?:belongs|goes|hangs) (?:to|with) (?:it|this)|show me the neighbou?rs|what (?:else )?is (?:it |this )?(?:connected|related) to(?: it| this)?)$/.test(s)) return { act: 'near' };
  if (/^(?:reset(?: it| everything)?|(?:put|set) (?:it|everything) back(?: (?:to )?(?:how it was|the start|normal))?|start over|as it was(?: at the start)?)$/.test(s)) return { act: 'reset' };
  // Time
  if (topic.time) {
    if (/^(?:play|start|run|go on|continue|resume|unfreeze)(?: it| the (?:clock|time|animation))?$|^let it run$/.test(s)) return { act: 'time', play: true };
    if (/^(?:pause|stop|freeze|hold|halt)(?: it| there| the (?:clock|time|animation))?$|^hold it there$/.test(s) && (now.playing || /^(?:pause|freeze)/.test(s))) return { act: 'time', play: false };
    if (/^(?:from the (?:start|beginning)|(?:play|start|run) (?:it )?(?:from the (?:start|beginning)|again|once more)|again|rewind)$/.test(s)) return { act: 'time', t: 0, play: true };
    if (/^(?:slow motion|in slow motion|slow (?:it|time) down|(?:play |run )(?:it )?slower|slower)$/.test(s) && !topic.vars.some((x) => plain(x.less) === 'slower')) return { act: 'time', rate: -1 };
    if (/^(?:speed (?:it|time) up|(?:play |run )(?:it )?faster|faster)$/.test(s) && !topic.vars.some((x) => plain(x.more) === 'faster')) return { act: 'time', rate: 1 };
  }
  // Layers: "show me the forces", "hide the names"
  const seeing = /^(?:show|see|let me see|switch on|turn on|display|with)(?: me)?(?: the)? (.+)$/.exec(s), hiding = /^(?:hide|switch off|turn off|take away|remove|without)(?: the)? (.+)$/.exec(s);
  if (seeing || hiding) { const l = best(topic.layers || [], (seeing || hiding)[1], (x) => [plain(x.name), x.id, ...wordy(x.words)]); if (l) return { act: 'layer', id: l.id, on: !!seeing, name: l.name }; }
  // Handles
  const what = s.replace(/^what if (?:there (?:were|was|is|are) |i |we |you |it (?:were|was|is) |the |its )?/, '');
  const none = /^(?:no|without(?: any)?|take away(?: all)?(?: the)?|remove(?: all)?(?: the)?|zero|get rid of(?: the)?|(?:turn|switch) off(?: the)?) (.+)$/.exec(what) || /^(.+?) (?:is |were |was |to )?(?:gone|zero|off|nothing)$/.exec(what);
  if (none) { const x = handle(topic, none[1]); if (x && 'on' in x) return { act: 'set', id: x.id, to: 0 }; if (x && !x.options) return least0(x); }
  const nil = topic.vars.find((q) => typeof q.zero === 'string' && wordy(q.zero).some((w) => has(what, w)));
  if (nil) return least0(nil);
  const x = handle(topic, s);
  const number = /(-?\d+(?:[.,]\d+)?)(?: ?(k|thousand|million))?/.exec(String(text).replace(/(\d),(?=\d{3}\b)/g, '$1')), said = number ? Number(number[1].replace(',', '.')) * ({ k: 1e3, thousand: 1e3, million: 1e6 }[number[2]] || 1) : Object.entries(NUMBER).sort((a, b) => b[0].length - a[0].length).find(([w]) => new RegExp(`\\b(?:to|at|is|by) ${w}\\b`).test(s))?.[1];
  if (said !== undefined && /\b(?:set|make|put|turn|change|give|move|slide|take|what if|at|to|try)\b/.test(s)) {
    const unit = topic.vars.filter((q) => q.unit && !q.options && (has(plain(text), plain(q.unit)) || (q.unit === '°' && /degrees?|°/.test(text)) || (q.unit === '%' && /percent|%/.test(text)))), it = x || (unit.length === 1 ? unit[0] : null);
    if (it && !it.options && !('on' in it)) return { act: 'set', id: it.id, to: Math.max(it.min, Math.min(it.max, said)), beyond: said < it.min || said > it.max };
  }
  for (const o of topic.vars.filter((q) => q.options)) { const i = o.options.findIndex((w) => has(s, plain(w))); if (i >= 0 && i !== v[o.id]) return { act: 'set', id: o.id, to: i }; }
  if (x && 'on' in x) { const on = /\b(?:on|close|closed|shut|enable|start|with)\b/.test(s), off = /\b(?:off|open|disable|without|stop)\b/.test(s); if (on !== off) return { act: 'set', id: x.id, to: Number(on) }; }
  const verb = /\b(?:make|turn|set|give|add|raise|lower|increase|decrease|reduce|more|less|higher|up|down|double|halve|what if|as|all the way|most|fewer|even|bit|much|drop|boost|put)\b/, line = topic.vars.filter((q) => !q.options && !('on' in q));
  const stem = (w) => plain(w), up = line.find((q) => q.more && has(s, stem(q.more))), down = line.find((q) => q.less && has(s, stem(q.less))), most = /\b(?:as (?:much|high|far|\w+) as (?:possible|it goes|you can)|all the way up|to the (?:max|maximum|top)|maximum)\b/.test(s), least = /\b(?:as (?:little|low|few) as possible|all the way down|to the (?:min|minimum|bottom)|minimum)\b/.test(s);
  const lessOf = line.find((q) => baseOf(q.more).some((w) => has(s, `less ${w}`) || has(s, `not so ${w}`) || has(s, `not as ${w}`) || has(s, `too ${w}`))), moreOf = line.find((q) => baseOf(q.more).some((w) => has(s, `more ${w}`) || has(s, `not ${w} enough`) || has(s, `as ${w}`)));
  const go = (q, how) => ({ act: 'set', id: q.id, to: most ? (how > 0 ? q.max : q.min) : least ? q.min : stepOf(q, v[q.id] ?? q.start, how, many(s)), how });
  // "open" is what leaves do, but "open Chrome" is not: beside the word itself there may only be small ones and the handle
  const alone = (q) => { const mine = new Set(plain([q.name, q.id, q.words, q.more, q.less, ...baseOf(q.more), ...baseOf(q.less)].join(' ')).split(' ')); return s.split(' ').every((w) => FILL.has(w) || mine.has(w)); };
  if (lessOf) return go(lessOf, -1);
  if (moreOf) return go(moreOf, 1);
  if (up && !(x && x !== up && /\bmore\b/.test(s)) && alone(up)) return go(up, 1);
  if (down && alone(down)) return go(down, -1);
  if (x && !x.options && !('on' in x)) {
    if (most) return { act: 'set', id: x.id, to: x.max };
    if (least) return { act: 'set', id: x.id, to: x.min };
    if (/\b(?:double|twice)\b/.test(s)) return { act: 'set', id: x.id, to: Math.min(x.max, (v[x.id] ?? x.start) * 2) };
    if (/\b(?:halve|half)\b/.test(s)) return { act: 'set', id: x.id, to: Math.max(x.min, (v[x.id] ?? x.start) / 2) };
    if (verb.test(s) && /\b(?:more|higher|raise|increase|up|bigger|larger|stronger|add|boost|longer|greater|heavier|faster)\b/.test(s)) return go(x, 1);
    if (verb.test(s) && /\b(?:less|lower|reduce|decrease|down|smaller|weaker|fewer|drop|shorter|lighter|slower)\b/.test(s)) return go(x, -1);
  }
  // Places and parts
  const into = /^(?:go|zoom|look|step|get|take me|fly|dive|let me (?:go|look|see)|show me)(?: me)?(?: (?:right|deep|back))? ?(?:in|into|inside|in to)(?: of)?(?: the| this| that)? ?(.*)$/.exec(s) || /^(?:show me |whats |what is )?(?:the )?inside (?:of )?(?:the )?(.+)$/.exec(s);
  if (into) {
    const all = parts(topic), here = all.filter((q) => q.place.id === now.place && q.part.inside), name = into[1].replace(/^(?:it|there|here|this|that)$/, '');
    const hit = name ? all.find((q) => q.part.inside && partOf(topic, name, now.place)?.part === q.part) : here.find((q) => q.part.id === now.part) || (here.length === 1 ? here[0] : null), place = hit ? hit.part.inside : name && placeOf(topic, name)?.id;
    if (place) return { act: 'enter', place };
    const p = name && partOf(topic, name, now.place);
    if (p) return { act: 'part', part: p.part.id, place: p.place.id, shut: true };
    return name ? null : { act: 'enter', place: null };
  }
  const ask = /^(?:(?:what|where|which)(?: one)?(?: is|s| are|re)?|whats|wheres|show me|point (?:at|to)|show|find|tell me about|go to|highlight|what does|how does)(?: the| a| an)? (.+?)(?: (?:do|does|work|for|here|again|on it))*$/.exec(s);
  if (ask && ask[1].split(' ').length < 5) {
    const p = partOf(topic, ask[1], now.place), names = p && [plain(p.part.name), bare(p.part.name), plain(p.part.name).split(' ').at(-1)];
    if (p && names.some((w) => w === ask[1] || w === bare(ask[1]))) return { act: 'part', part: p.part.id, place: p.place.id };
    const place = /^(?:go to|show me)/.test(s) && placeOf(topic, ask[1]);
    if (place) return { act: 'enter', place: place.id };
  }
  return null;
}

const ASKS = /^(?:why|how|what|where|which|when|who|does|do|is|are|can|could|would|will|explain|tell me|so|but|and)\b/;
const ELSE = /\b(?:weather|time is it|date|day is it|mail|e mail|meeting|calendar|spending|cost me|remind|news|score|playing|song|my|window|screen|chrome|browser|file|folder|bob|you|your|yourself|update|download|install|settings?)\b/;
/** A question of their own that is about what they are looking at. */
function question(text, topic) {
  const s = trim(text).replace(/^(?:so|but|and) /, '');
  if (!ASKS.test(s) || ELSE.test(s) || s.split(' ').length > 30 || s.split(' ').length < 2) return false;
  if (/^(?:why|what if|what happens|what would happen|how come|does it|is it|would it)\b/.test(s)) return true;
  const words = new Set(plain([topic.title, topic.words, ...topic.vars.map((v) => `${v.name} ${v.words || ''}`), ...Object.values(topic.out).map((o) => o.name), ...parts(topic).map((x) => x.part.name)].join(' ')).split(' ').flatMap((w) => [w, bare(w)]).filter((w) => w.length > 3 && !['what', 'with', 'that', 'this', 'from', 'work', 'name'].includes(w)));
  return s.split(' ').some((w) => words.has(w) || words.has(bare(w)));
}
module.exports = { opening, within, question, partOf, handle };
