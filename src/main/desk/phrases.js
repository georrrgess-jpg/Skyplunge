'use strict';
// What is said about monitors, windows and tabs, as something that doer.js can do. Here is only
// what it means. When a part of a sentence makes no sense here, all of it goes on to the others.
//
// A window is { here: true } for the one in front, { id, name } for one that is open, or
// { open: a step of the instant lane, name } for one that has to be opened first.
const { remembered } = require('../later');
const { tidy, loose, number } = require('../language');
const { windowOf, labelOf, GENERIC, NOT_A_NAME, bare } = require('../phrases');
const { monitorIn, takeOut, RESERVED, N, ONE, MOUSE } = require('./places');
const { several } = require('./many');
const { rx, rxi, exactly } = require('../patterns');

const made = new Map();
const re = (source) => made.get(source) || (made.size < 3000 && made.set(source, new RegExp(`^(?:${source})$`, 'i')).get(source)) || new RegExp(`^(?:${source})$`, 'i');
const PUT = '(?:make|put|move|send|throw|bring|drag|shift|place|stick|slide|push|pull|toss|snap|dock|tile|take|get|pop|shove|chuck|fling|transfer|switch|have|show|set|keep|want|position|line up|arrange|park|relocate|kick|swing|yank|plop|drop|shoot|zip|lob|hop|grab|leave|fit)';
const OPEN = '(?:open(?: up)?|launch|start(?: up)?|pull up|bring up|fire up|load(?: up)?|run|boot up|get up|give me|show me|put up|throw up|pop up|pop open)';
const SEARCH = '(?:search|google|look up|look for|search up|find me|play|watch)';
const WIN = '(?:window|app|program|programme|application|thing|tab|page|browser)';
const IT = `(?:it|this|that|this one|that one|(?:this|that|the|the current|the active|my|my current|this current|this whole|the whole) (?:window|app|program|programme|application|page|thing|screen here)|the one in front|what i(?:'m| am) (?:in|on|looking at|using))`;
const BESIDE = '(?:side by side(?: with)?|next to(?: each other| one another)?|beside(?: each other)?|alongside|side to side|in (?:a )?split[ -]?(?:screen|view)|as (?:a )?split[ -]?(?:screen|view)|half and half|split[ -]?screen(?:ed)?|to share (?:the|my) screen)';
const SPLIT = '(?:split[ -]?(?:screen|view|window)s?|side by side(?: (?:view|mode|windows?))?)';
const OUT = '(?:screen between|spreadsheet|sheet|document|column|row|cell|table|slide|picture|photo|image|logo|title|heading|text|paragraph|chart|font|cursor|calendar|meeting|appointment|email|mail|message|file|folder|money|bill)';
const HOW = /\b(?:how (?:do|to|can|does|would)|what(?:'s| is| does)|why|when|whether|if|unless|until|don'?t|do not|never|did|tell|write|say|says|remind|remember|email|message|text|note that|every time|always|from now on|whenever|call(?=\s)|before|after)\b/i;

/** The sentence without what only leads up to it, and with "no, the left one" taken for what it is. */
const plain = remembered((text) => {
  let t = tidy(text).replace(/[’`]/g, "'").replace(/\bim\b/gi, "i'm").replace(/\bill\b(?= (?:need|want|have|be))/gi, "i'll").replace(/\s+/g, ' ').replace(/[\s,.!?]+$/, '');
  t = t.replace(/^(?:(?:ok(?:ay)?|hey|hi|so|and|now|then|bob|please|just|actually|also|alright|right|um+|uh+|er+|well|like|yo|yeah|quickly|real quick|quick)[ ,]+)+/i, '');
  t = t.replace(/^(?:(?:can|could|would|will) (?:you|u|ya)|i(?:'d| would) like (?:you )?to|i (?:want|need) (?:you )?to|i(?:'d| would) like|go ahead and|let's|try to|would you mind|do me a favou?r and|help me|you can|you could|make sure to|(?:can|could|may) i (?:please )?(?:get|have|see)|let me (?:get|have|see))(?: (?:please|just|maybe|quickly|go ahead and))* /i, '');
  t = t.replace(/^(?:please|just|maybe|like) /i, '').replace(/,? (?:please|for me|thanks|thank you|bob|real quick|quickly|if you can|if possible|would you|will you|okay|ok|now|right now|instead|again|then)$/i, '').replace(/,? (?:please|for me|thanks)$/i, '');
  // "I need this on my other monitor", "take the flights tab and put it on ..."
  t = t.replace(/^i(?:'d like| need| want) (?=(?:\S+ ){1,4}?(?:on|in|over|at|to) )/i, 'put ').replace(rxi`^(?:take|grab|get) (.+?),? and (?:then )?${PUT} (?:it|that|them) `, 'put $1 ');
  t = t.replace(/^(?:get|have) (.{2,25}?) (?:going|running|playing|open|opened|pulled up|up) (?=(?:on|in|over|where) )/i, 'open $1 ').replace(/^(open(?: up)?|launch|start) (?:a |another )(?:new )?(?=\S+ (?:on|in|where) )/i, '$1 ');
  t = t.replace(/ on one (?:side|half),? (?:and|with) (.+?) on the other(?: side| half| one)?(?= |$)/i, ' on the left and $1 on the right');
  return t.replace(/\b(?:um+|uh+|er+|like,|you know,?|i mean,?(?= (?:my|the) ))\s*/gi, '').replace(/\s+/g, ' ').replace(/,\s*,/g, ',').trim();
});

/** "on my main monitor, no, the left one": the last one counts. */
function settled(t, names) {
  const m = /^(.*?),? *(?:no|nope|wait|sorry|actually|i mean|or rather|not that|no wait|no sorry|wait no|oh no|scratch that)[, ]+(?:(?:no|wait|sorry|actually|i mean|make (?:it|that)|put it|on|to|the other|sorry|like)[, ]+)*(?=(?:the|my|monitor|screen|this|where)\b)(.+)$/i.exec(t);
  if (!m) return null;
  const ref = monitorIn(m[2].replace(/^(?:on|to|onto|in) /i, ''), names) || monitorIn(m[2], names);
  if (!ref) return null;
  const { monitors } = takeOut(m[1], names);
  return monitors.length ? { t: m[1], ref } : null;
}

const strip = (s) => s.replace(/^(?:and|then|also|with|put|move|have)\s+/i, '').replace(/^,\s*|\s*,$/g, '').trim();

/** What a name stands for: the window in front, one that is open, or something to open. */
function thing(raw, c, { open = false } = {}) {
  const s = strip(raw).replace(/\s+(?:over|back|up|there|again|side)$/i, '').trim();
  if (!s) return null;
  if (re(IT).test(s)) return { here: true };
  if (/^(?:the )?(?:other|last|previous|second)(?: (?:one|window|app|program))?$/i.test(s)) return { other: true };
  const name = s.replace(/^(?:the|my|that|this) (?=.)/i, '').replace(rxi` ${WIN}s?$`, '');
  if ((!open && rxi`\\b${OUT}\\b`.test(name)) || name.split(' ').length > 6) return null;
  if (!open && c.findWindow) {
    const w = windowOf(name, c) || (name !== s && windowOf(s, c));
    if (w) return { id: w.w.id, name: called(w) };
  }
  // What is not open is opened, if there is no doubt what it is.
  const step = c.opening?.(open || name);
  return step ? (step.kind === 'focus' ? { id: step.window, name: step.name } : { open: step, name: step.title || step.app?.name || step.name || /^Opening (.{2,30})$/.exec(step.doing || '')?.[1] || name }) : null;
}
const idOnly = (w) => (w?.id ? w : null);
const called = ({ w, name }) => {
  const label = labelOf(w).replace(/^(?:Google|Microsoft\W*|Mozilla) /i, '');
  if (label.toLowerCase().startsWith(name.toLowerCase())) return label.slice(0, name.length); // "Spotify Premium"
  return label && label.length < 24 ? label : name.charAt(0).toUpperCase() + name.slice(1);
};

/** "Word and Excel", "Word, Excel and Chrome" as windows, or null when one of them is unknown. */
function things(raw, c, most = 4) {
  const whole = !/,| and /i.test(raw) ? null : c.windows && c.findWindow && windowOf(raw, c); // "Food and Drink"
  if (whole) return [{ id: whole.w.id, name: called(whole) }];
  const parts = raw.split(/\s*,\s*(?:and |plus )?|\s+(?:and|plus|&|with)\s+(?:then )?/i).map(strip).filter(Boolean);
  if (!parts.length || parts.length > most) return null;
  const all = parts.map((p) => thing(p.replace(rxi`^${OPEN} `, ''), c));
  return all.every(Boolean) && new Set(all.map((x) => x.id || x.name || 'here')).size === all.length ? all : null;
}

/** Where, from the marks that takeOut() left: "{s0} {m0}". */
function spotFrom(marks, got) {
  const s = /\{s(\d)\}/.exec(marks), m = /\{m(\d)\}/.exec(marks);
  return { ...(s && { spot: got.spots[s[1]] }), ...(m && { to: got.monitors[m[1]] }) };
}
const MARKS = '((?:\\s*,?\\s*\\{[sm]\\d\\})+)';

/** "Chrome {s0} and Word {s1} {m0}": who goes where. @returns [{ thing, spot, to }] or null */
function places(body, got, c, opens) {
  const out = [];
  let rest = body.trim();
  while (rest) {
    const m = rxi`^(.+?)${MARKS}(?:\\s*,?\\s*(?:and|then|,)?\\s+(?=\\S)|\\s*,\\s*|$)`.exec(rest);
    if (!m) return null;
    let said = strip(m[1]), open = opens;
    const verb = rxi`^(?:${OPEN}) (?=.)`.exec(said), other = rxi`^${PUT} (?=.)`.exec(said);
    if (verb && out.length) (said = said.slice(verb[0].length)), (open = true);
    else if (other && out.length) (said = said.slice(other[0].length)), (open = false);
    // What is to be opened may have "and" in its name or be a search, so that is tried as it stands first.
    const one = open ? thing(said, c) || thing(said, c, { open: `open ${said}` }) : thing(said, c);
    const all = one ? [one] : things(said, c);
    if (!all) return null;
    const at = spotFrom(m[2], got);
    // "...and make it full screen" is about the one just named.
    if (out.length && all.length === 1 && all[0].here) Object.assign(out.at(-1), at);
    else all.filter((t) => !t.here || all.length === 1 || /\bthis\b/i.test(said)).forEach((t) => out.push({ ...t, ...at })); // "open Word and put it on the left" is one
    rest = rest.slice(m[0].length).trim();
  }
  if (!out.length || out.length > 4) return null;
  // A monitor that is only named at the end is for all of them, as long as none has one of its own.
  const last = out.at(-1).to;
  if (last && out.slice(0, -1).every((o) => !o.to && o.spot)) out.forEach((o) => (o.to = last));
  const first = out[0].to;
  if (first && out.slice(1).every((o) => !o.to && o.spot)) out.forEach((o) => (o.to = first));
  return out;
}

const WAYS = { bigger: 'bigger|larger|big|huge|grow', smaller: 'smaller|tinier|less big|small|shrink', wider: 'wider|broader', narrower: 'narrower|thinner|slimmer|skinnier', taller: 'taller|higher|longer', shorter: 'shorter' };
const wayOf = (s) => Object.keys(WAYS).find((k) => WAYS[k].split('|').includes(s.toLowerCase()));
const ANYWAY = Object.values(WAYS).join('|');

const TAB = '(?:tab|page)';
const THIS_TAB = `(?:(?:this|that|the|the current|the active|my|my current)(?: \\w+)? ${TAB}|it)`;

/** What a tab command means, or null. @param got the places that were taken out of it */
function tabs(t, got, raw) {
  let m;
  const about = (s) => s.replace(/^(?:the|my|that|this|a) /i, '').replace(new RegExp(`(?: ${TAB})?(?: that(?:'s| is))?(?: open)?$`, 'i'), '').trim();
  const own = '(?:(?:in)?to |in |out (?:in)?to |out of (?:here|this window|the window) (?:in)?to )?(?:its|a|an|it\'s) (?:own |new |separate |different |second )+window';
  // out of the window
  if ((m = re(`(?:${PUT}|detach|separate|split(?: off| out)?|tear(?: off| out)?|open|break(?: out| off)?|pop out|make|turn|undock|peel off) (.+?)(?: (?:out|off|away))?(?: ${own}|(?<= out| off))${MARKS}?`).exec(t)) && new RegExp(`\\b${TAB}\\b`, 'i').test(m[1]) || (m = exactly`(?:detach|undock|pop out|tear off|split off|separate) (.+?)${MARKS}?`.exec(t)) && new RegExp(`\\b${TAB}\\b`, 'i').test(m[1])) return tabOf(m[1], { act: 'tabout', ...spotFrom(m[2] || '', got) });
  if ((m = exactly`${PUT} (.+?)${MARKS}`.exec(t)) && new RegExp(`(?:^| )${TAB}$`, 'i').test(m[1])) return tabOf(m[1], { act: 'tabout', ...spotFrom(m[2], got) });
  // into another window
  if ((m = exactly`${PUT} (.+? ${TAB})(?: over| back)? (?:in)?to (?:the|my|that|an) (?:other|others|first|second|main|original|existing|another|big) (?:(?:browser|chrome|edge) )?window`.exec(t))) return tabOf(m[1], { act: 'tabjoin' });
  if ((m = exactly`(?:merge|combine|join) (?:the|my|these|both)? ?(?:two |both )?(?:(?:browser|chrome|edge) )?windows(?: (?:in)?to one| together)?`.exec(t))) return { act: 'merge' };
  // next to each other
  if ((m = exactly`(?:${PUT} |open |view |show )?(.+? ${TAB}) (?:and (.+? ${TAB}) ${BESIDE}|${BESIDE} (.+? ${TAB}))${MARKS}?`.exec(t))) {
    const a = tabOf(m[1], {}), b = tabOf(m[2] || m[3], {});
    return a && b ? { act: 'tabside', a: a.name || '', b: b.name || '', ...spotFrom(m[4] || '', got) } : null;
  }
  if (exactly`(?:${PUT} |view |show )?(?:these|those|the|my|both)(?: (?:two|last two))? tabs ${BESIDE}|split (?:these|the|my) (?:two )?tabs(?: (?:up|side by side|into two windows|into a split view))?`.test(t)) return { act: 'tabside', a: '', b: null };
  // many at once
  if (exactly`(?:close|shut|get rid of|kill|exit|x out of) (?:all(?: of)? |every |the |out )*(?:(?:the|my) )?(?:other|others?|rest of (?:the|my)|remaining)(?: open)? tabs?(?: (?:in this window|here|except (?:for )?this(?: one)?|but this(?: one)?))?`.test(t)
    || exactly`(?:close|shut|get rid of|kill) (?:all(?: of)? |every(?:thing| single)? ?)(?:the |my |other )*tabs? ?(?:here )?(?:except|but|apart from|other than|besides)(?: for)? (?:this|that|the one i(?:'m| am) on|the current)(?: one| tab)?`.test(t)
    || re('(?:close|shut) (?:all |everything |every tab )(?:but|except(?: for)?) this (?:one |tab)?').test(t) || re('(?:only |just )keep (?:only |just )?this tab(?: open)?|keep (?:only|just) this tab(?: open)?').test(t)) return { act: 'tabs', how: 'others', ...(/\bother(?: open)? tab\b/i.test(t) && !/\b(?:all|every|but|except)\b/i.test(t) && { one: true }) };
  if (exactly`(?:close|remove|get rid of|clean up|clear(?: out)?|delete|kill) (?:all |any |of |the |my |out )*(?:duplicate|duplicated|double|doubled|repeated|identical|extra copies of|dupe)s?(?: of)?(?: my| the)?(?: browser| open)? tabs?(?: (?:that are )?(?:open )?(?:in .+)?)?`.test(t) || re('(?:close|get rid of) (?:all |any |the )*tabs? (?:that (?:i have|are) )?(?:open )?(?:twice|double)|(?:de-?dupe|deduplicate) (?:my |the )?tabs').test(t)) return { act: 'tabs', how: 'duplicates' };
  if ((m = exactly`(pin|unpin|mute|unmute|silence) (.+? )?${TAB}|(pin|unpin|mute|unmute|silence) ${THIS_TAB}`.exec(t))) {
    const how = (m[1] || m[3]).toLowerCase().replace('silence', 'mute'), a = tabOf(`${(m[2] || 'this ').trim()} tab`, { act: 'tabs', how });
    return a;
  }
  // Its place in the row: "put the timetable tab right at the front, just after the pinned ones". A "page at the end" is one of a document.
  if ((m = exactly`(?:put|move|bring|shift|slide|drag|get(?! rid\\b)) (.+? )?tab (?:to |at |all the way to |all the way at |right at |right to )*(?:the )?(?:very )?(front|start|beginning|first(?: place| spot| position)?|end|back|last(?: place| spot| position)?)(?: of (?:the |my )?(?:row|tabs|tab bar|window|browser))?(?:,? (?:just |right )?(?:after|behind) the pinned (?:ones|tabs))?`.exec(t))) {
    return tabOf(`${(m[1] || 'this ').trim()} tab`, { act: 'tabs', how: 'move', place: /^(?:end|back|last)/i.test(m[2]) ? 'last' : 'first' });
  }
  // "go to the tab about flights"
  if ((m = exactly`(?:go (?:back )?to|switch (?:back )?to|find|find me|show me|show|get me|get|bring up|pull up|take me (?:back )?to|jump to|open|where(?:'s| is)|bring me (?:back )?to|look for) (?:the|my|that|(?<!open )a) (?:\\w+ )?tabs? (?:about|with|on|for|where i(?:'m| was| am)?|that (?:says|has|shows|is about|had|was about|i had|talks about)|regarding|of|called|named|titled|containing|i (?:had|have) (?:open )?(?:about|on|for|with)) (.+)`.exec(raw))) {
    // "On the far right" is a position. "Named Far Right" and "about the
    // right to vote" are still titles, even without a tab outline.
    if (/\btab on /i.test(raw) && /^(?:the|my) (?:far )?(?:left|right)$/i.test(m[1])) return null;
    const name = about(m[1].replace(/ (?:open|on it|in it|again|up)$/i, ''));
    return name && name.length < 60 ? { act: 'tabgo', name } : null;
  }
  return null;
}

/** "this tab" has no name, "the flights tab" has. */
function tabOf(said, more) {
  const s = said.trim();
  if (new RegExp(`^(?:(?:this|that|the|the current|the active|my|my current|current|this current|this one) ?)?(?:chrome |edge |browser |firefox |whole )?${TAB}$|^it$`, 'i').test(s)) return more;
  const m = new RegExp(`^(?:(?:the|my|that|this) )?(.+?)(?: ${TAB})$`, 'i').exec(s);
  if (!m || /\b(?:other|all|every|new|last|next|previous|these|those|both|first|second|\d)\b/i.test(m[1])) return null;
  return { ...more, name: m[1] };
}

/** Questions about the monitors, their names, and which one is the main one. */
function asked(t, names, c) {
  let m;
  const all = `(?:my |the |your |all |these |of |each |every )*${N}`;
  if (re(`(?:identify|number|label|point out|name|show me|show|highlight|flash) ${all}(?: (?:numbers?|names?|for me))?`).test(t) && /^(?:identify|number|label|point|highlight|flash)|numbers?$|names?$|names? for me$/i.test(t) && !exactly`(?:name|show|show me|highlight) (?:my |the |this )?${N}`.test(t)) return { act: 'identify' };
  if (re(`(?:(?:show|tell) me )?which (?:${N}|one) is which(?: ${N})?|(?:show|tell) me (?:the )?(?:numbers?|names?) (?:of|on|for) ${all}|what(?:'s| is| are) (?:the )?(?:numbers?|names?) (?:of|on|for) ${all}|(?:put|show)(?: me)? (?:the |some )?(?:numbers?|names?) on ${all}|what (?:number|numbers) (?:is|are|does) ${all}(?: have)?|what (?:did i call|are) my ${N} (?:called|named)?`).test(t)) return { act: 'identify' };
  if (exactly`(?:which|what)(?: (?:${N}|one))? (?:am i|are we|is (?:it|this|that|bob)|is (?:my|the) ${MOUSE}|(?:do|does) (?:my|the) ${MOUSE}|are you|am i currently|is this one)(?: (?:on|at|in|using|looking at|working on|currently on|right now|currently))*|(?:which|what) ${N} is (?:this|that|active|current)(?: one)?|where(?:'s| is) (?:my|the) ${MOUSE}|where am i|what(?:'s| is) (?:this|the current) (?:${N}|one)(?: called)?|(?:do you know|can you (?:see|tell)|tell me) (?:which|what) ${N} (?:i(?:'m| am)|we(?:'re| are)|my ${MOUSE} is)(?: (?:on|at|in|using|looking at|working on))*`.test(t)
    && rxi`${N}|${MOUSE}`.test(t)) return { act: 'where' };
  if (exactly`(?:which|what)(?: (?:${N}|one))? (?:is|does|has|have|counts as) (?:my|the|your) (?:main|primary)(?: (?:${N}|one))?|what(?:'s| is) my (?:main|primary) ${N}|which ${N} (?:is|counts as|do you think is) (?:my |the )?(?:main|primary)(?: one)?`.test(t)) return { act: 'whichmain' };
  if (re(`(?:what|which|how many)(?: \\w+)? ${N} (?:do i have|have i got|are (?:there|connected|plugged in|attached|on|hooked up)|can you see|do you see|am i (?:using|running)|i have|i've got|i got)(?: (?:here|connected|plugged in|hooked up|right now|set up))*|(?:list|tell me about|describe) ${all}(?: (?:setup|layout))?|how are my ${N} (?:arranged|set up|laid out)|what(?:'s| is) my (?:monitor|screen|display) (?:setup|layout|arrangement)|do you (?:see|know) (?:all |both )?(?:of )?my ${N}`).test(t)) return { act: 'list' };
  if ((m = exactly`(?:which|what) ${N} (?:is|has|have|did (?:you|i) (?:put|open)) (.+?)(?: (?:on|open|open on|at|in))?|(?:is|where(?:'s| is)) (.+?) on(?: which| what)? ${N}|where(?:'s| is) (?:my |the )?(.+?) window(?: at)?`.exec(t))) {
    const w = thing(m[1] || m[2] || m[3], { ...c, opening: null });
    return w && !w.other ? { act: 'whereis', what: w } : null;
  }

  // names, and the main one
  const ref = '((?:the|my|this|that|monitor|screen|display|where)\\b.*?|it|this|here)';
  const main = `(?:my |the |a |your )?(?:main|primary)(?: ${ONE})?`;
  if ((m = re(`(?:make|set|use|treat|have|mark|let|pick|choose|consider) ${ref} (?:(?:up |be )?(?:as |to be |be |to )?)?${main}`).exec(t)) || (m = exactly`(?:my|the) (?:main|primary)(?: ${ONE})? (?:is|should be|would be|has to be|needs to be|is actually|is now|will be|was meant to be|is really) (.+)`.exec(t)) || (m = re(`${ref} (?:is|should be|is actually|is now|will be|is really) (?:my|the) (?:main|primary)(?: ${ONE})?`).exec(t))) {
    const r = refOf(m[1], names);
    return r && r.by !== 'main' && !/^(?:it|that)$/i.test(m[1]) ? { act: 'setmain', to: r } : null;
  }
  if ((m = re(`(?:call|name|label|rename) ${ref}(?: (?:to|as))? (.+)`).exec(t)) || (m = re(`${ref} (?:is|should be|is called|will be|shall be|should be) (?:called|named|known as|my|the) (.+)`).exec(t)) || (m = re(`(?:remember (?:that )?|from now on )?${ref} is (?:called |named |my |the )(.+)`).exec(t))) {
    // The words may be cut in more than one place: "the left screen work", "this monitor the gaming one".
    const words = t.replace(re('x'), '').split(' '), from = /^(?:call|name|label|rename)$/i.test(words[0]) ? 1 : 0;
    for (let i = words.length - 1; i > from; i--) {
      const r = refOf(words.slice(from, i).join(' ').replace(/ (?:is|should be|will be|shall be)$/i, ''), names, true);
      const name = words.slice(i).join(' ').replace(/^(?:(?:to|as|is|called|named|my|the|a|be|should|will) )+/i, '').replace(rxi` ${ONE}$`, '').replace(/^["“']|["”']$/g, '').trim();
      if (r && r.by !== 'name' && name && name.split(' ').length <= 3 && name.length < 25 && !RESERVED.has(name.toLowerCase()) && !from === /\b(?:is|be) (?:called|named|my)\b|\bknown as\b/i.test(t) && !/\b(?:not|too|so|very|broken|flickering|off|on|dirty|dead|bad|wrong|wide|favou?rite|new|old|best|worst|problem)\b/i.test(name)) return { act: 'name', to: r, name };
    }
  }
  // "This is my gaming monitor"
  if ((m = exactly`(?:this|this one|here|this one here) is (?:my|called(?: the| my)?) (.+?) ${ONE}`.exec(t)) && m[1].split(' ').length < 3 && !RESERVED.has(m[1].toLowerCase()) && !/\b(?:favou?rite|new|old|best|worst|broken|only|wrong|cheap|good|bad|nice|friend'?s?|work'?s|\w+est)\b/i.test(m[1])) return { act: 'name', to: { by: 'cursor' }, name: m[1] };
  if ((m = exactly`(?:forget|remove|delete|clear|undo) (?:the )?(?:name|names) (?:of|for|from) (.+)`.exec(t))) {
    if (re(all).test(m[1])) return { act: 'unname' };
    const r = refOf(m[1], names);
    return r ? { act: 'name', to: r, name: '' } : null;
  }
  return null;
}
/** @param sure it has to say "monitor" or "screen", as "this" and "the left one" may be anything */
const refOf = (said, names, sure = false) => (sure && !new RegExp(`\\b${N}\\b`, 'i').test(said) ? null : monitorIn(said, names) || monitorIn(`${said} monitor`, names));

/**
 * @param text what was said
 * @param c what can be seen: findApp, findWindow, windows(), front() and so on as in ../session.js, and
 *   opening(text): the one step that opens it, or null;  names: of the monitors;  undoable: something was just moved
 * @returns { act, ... } or null when it is not about this
 */
function understand(text, c = {}) {
  if (!text || text.length > 170) return null;
  const names = c.names || [];
  let t = plain(text), last = null;
  if (!t) return null;
  // With two windows there, "want see both" can only mean those, also when nothing was moved before.
  const next = after(text.trim().replace(/^(?:(?:hey |hi )?bob[, ]+)/i, '').replace(/[’`]/g, "'").replace(/[\s,.!?]+$/, ''), c);
  if (next) return next;
  const about = asked(t.replace(/^(?:from now on|remember(?: that)?|by the way|just so you know),? /i, ''), names, c);
  if (about) return about;
  const wide = loose(t) || t;
  if (/^(?:close(?: out of)?|shut|collapse|dismiss|hide|minimi[sz]e|back out of|exit|get rid of|put away) (?:(?:this|that|the) )?(?:(?:open|current|little|active|context|right[ -]click|drop[ -]?down|pop[ -]?up|sub) )?(?:menu|submenu|drop[ -]?down|drop[ -]?down list)$/i.test(t)) return { act: 'dismissmenu' };

  // back again
  let back = null;
  if (c.undoable && !/\btabs?\b|\ball\b/i.test(t) && (c.moved || !/^(?:undo|revert|reverse|take|change|switch|bring|get)\b/i.test(t) || /window|split/i.test(t)) && (back = exactly`(?:put|move|bring|get|take|send|throw) (?:it|them|that|this|everything|(?:the|my|this|that|those|these) (?:${WIN}s?)|(.{2,18})) back(?: (?:to )?(?:where (?:it|they|that) (?:was|were|came from)|how (?:it|they|that) (?:was|were)|the way (?:it|they|that) (?:was|were)|like (?:it|that) was|(?:in |to )?(?:its|their|the) (?:old |original |previous )?(?:place|places|spot|position)s?|as (?:it|they) (?:was|were)|before))?(?: before)?|(?:undo|revert|reverse) (?:it|that|this|the (?:move|split|split screen|split view|swap|last move))|go back to how it was|(?:change|switch) it back(?: to how it was)?|(?:un-?split|undo the split|exit split (?:screen|view)|stop the split ?(?:screen|view))(?: (?:the|my) screen)?`.exec(t))) {
    const name = back[1];
    if (!name || re('it|them|that|this|everything').test(name) || thing(name, { ...c, opening: null })?.id) return { act: 'undo' };
  }

  const open = { ...c, opening: null }, more = several(t, { names, thing: (s) => idOnly(thing(s, open)), things: (s) => things(s, open, 6)?.every((x) => x.id || x.here) ? things(s, open, 6) : null, pinned: c.pinned });
  if (more) return more;

  const late = settled(t, names);
  if (late) (t = late.t), (last = late.ref);
  const got = takeOut(t, names);
  if (last) got.monitors[got.monitors.length - 1] = last;
  // "On my main monitor, open YouTube"
  let body = got.text.replace(rx`^${MARKS}\\s*,?\\s+(?:then |please )?(.+)$`, (_, marks, rest) => `${rest} ${marks.trim()}`).replace(/\s+/g, ' ').trim();
  const raw = body.replace(/ ?\{[sm]\d\}/g, '');

  if (new RegExp(`\\b(?:${TAB}s?)\\b`, 'i').test(body)) {
    const found = tabs(body, got, t);
    // "To the left" moves a tab along its strip, and "the last one" is another tab.
    if (found?.act === 'tabout' && ((found.to && found.to.by !== 'cursor' && !rxi`\\b${N}\\b`.test(t)) || (found.spot && !found.to && !/\b(?:window|half|screen|side|corner|third)\b/i.test(t)))) return null;
    if (found) return found;
  }
  if (HOW.test(raw)) return null;
  body = body.replace(/,? (?:please|for me|again|instead|too|as well|at once|at the same time|together)(?= ?(?:\{|$))/gi, '').trim();
  const at = (marks) => spotFrom(marks || '', got);
  let m;

  // split views
  if ((m = exactly`(?:(?:make|do|give me|create|set up|show me|show|start|open|go (?:in)?to|put (?:it|this|them|everything) in|i want|enter|use|turn on|get|get me|let me have) )?(?:a |the |my |me a )?${SPLIT}(?: (?:it|this|them|(?:the|my) (?:screen|windows?|monitor)))?${MARKS}?`.exec(body)) || (m = exactly`split (?:the |my |up )*(?:screen|monitor|display|windows?|view)(?: (?:in|into) (?:two|half|halves|2))?(?: in half)?${MARKS}?`.exec(body))
    || (m = exactly`(?:${PUT} |make |open |have |view |show me )?(?:(?:these|those|them|both|my|the)(?: (?:two|2|both|open|last two|current))*(?: (?:windows|apps|programs|things|ones))?|both(?: of (?:them|these|those))?|my windows|everything) (?:${BESIDE}|(?:in|into) (?:halves|two halves))${MARKS}?`.exec(body))) return { act: 'split', things: [], ...at(m[1]) };
  const splits = [
    `split (?:the |my |up )*(?:screen|monitor|display|view)(?: up)?(?: ${MARKS.replace('((', '(?:(')})? (?:between|with|for|into|among|across|to show|using) (.+?)${MARKS}?`,
    `(?:(?:make|do|give me|create|set up|show me|show|start|open|i want|get|get me|let me have) )?(?:a |me a )?${SPLIT} (?:between|with|of|for|using|showing) (.+?)${MARKS}?`,
    `(?:(?:${PUT}|make|open|view|show me|show|launch|start|see|run) )?(.+?) ${BESIDE}${MARKS}?`,
    `${SPLIT} (.+? (?:and|with) .+?)${MARKS}?`,
    `(?:tile|arrange) (.+? and .+?)${MARKS}?`,
  ];
  for (const s of splits) {
    if (!(m = re(s).exec(body))) continue;
    const list = things(m[1].replace(/\bboth\b ?/i, ''), c);
    if (list && list.length > 1 && !list.some((x) => x.other)) return { act: 'split', things: list, ...spotFrom(body, got) };
    if (list?.length === 1 && re(splits[1]).test(body)) return { act: 'split', things: list, ...spotFrom(body, got) };
  }
  // "Open Notepad next to Chrome": what is there already stays on the left.
  if ((m = exactly`(?:(?:${PUT}|${OPEN}|have) )(.+?) (?:side by side with|next to|beside|alongside|(?:to|on) the (left|right) (?:side )?of|(left|right) of) (.+?)${MARKS}?`.exec(body)) && !/^(?:each other|one another)$/i.test(m[4])) {
    const opens = rxi`^${OPEN} `.test(body);
    const a = thing(m[1], c) || (opens && thing(m[1], c, { open: `open ${m[1]}` })), b = thing(m[4], c);
    if (a && b && (a.id || a.name) !== (b.id || b.name)) return { act: 'split', things: /left/i.test(m[2] || m[3] || '') ? [a, b] : [b, a], ...at(m[5]) };
  }

  // changing places
  if ((m = exactly`(?:swap|switch|exchange|trade|flip|change)(?: around| round)? (?:(?:them|these|those|both|the two|these two|those two|the two of them|the|my)(?: (?:two|2|both))?(?: (?:windows|apps|programs|ones|sides|halves|places))?|sides|places)(?: (?:around|round|over|places|sides))?`.exec(body)) && !/^(?:switch|change|flip)(?: the| my)? (?:windows|apps|programs|ones|sides|places|the|my|both)?$/i.test(body) && !/^(?:swap|switch|exchange|trade|flip|change) (?:the|my) (?:apps|programs|windows)$/i.test(body)) return { act: 'swap', things: [] };
  if (exactly`(?:swap|switch|exchange|trade|flip) (?:(?:the |my |all |everything |windows |what's |between |on )*(?:two |both |2 )?${N}|(?:the|my|all the) (?:windows|stuff|everything|things) (?:on|between|of) (?:the |my |both |two |these )*${N}|everything between (?:the |my |both |two )*${N})(?: (?:around|round|over|with each other|contents))?`.test(got.monitors.length ? '' : raw) || exactly`(?:swap|switch|exchange) (?:the |my |all |windows |stuff |everything )*(?:around|round)?(?:\\s*\\{m\\d\\})(?: around| round)?`.test(body) && rxi`two ${N}|both ${N}`.test(t)) return { act: 'swapscreens' };
  if ((m = exactly`(?:swap|switch|exchange|trade)(?: around)? (.+?) (?:and|with|for) (.+?)(?: (?:around|round|places|over|sides))?`.exec(body))) {
    const a = thing(m[1], { ...c, opening: null }), b = thing(m[2], { ...c, opening: null });
    if (a && b && (a.id || 0) !== (b.id || 0) && (a.id || b.id)) return { act: 'swap', things: [a, b] };
    return null;
  }

  // size
  const sized = relativeSize(body, c);
  if (sized) return sized;
  if ((m = exactly`(?:make|resize|scale|stretch|have|get) (.+?) (?:(?:a )?(?:little|bit|lot|tad|touch|little bit|tiny bit|way|much|even) )*(${ANYWAY})(?: than it is)?`.exec(body)) || (m = exactly`(shrink|grow|enlarge|widen) (.+?)(?: (?:a )?(?:little|bit|lot|down|up|little bit))*`.exec(body))) {
    const swap = /^(?:shrink|grow|enlarge|widen)$/i.test(m[1]), said = swap ? m[2] : m[1], word = (swap ? m[1] : m[2]).toLowerCase();
    if (/\b(?:page|tab|thing)$/i.test(said)) return null; // that is the zoom
    // "Make it bigger" may be the writing, a widget or a picture, so without a name it has to say "window".
    if (/^(?:it|this|that)$/i.test(said) && !c.moved) return null;
    const w = thing(said, { ...c, opening: null });
    return w && !w.other ? { act: 'size', way: { enlarge: 'bigger', widen: 'wider' }[word] || wayOf(word), what: w } : null;
  }
  if ((m = exactly`cent(?:er|re) (.+?)(?: ?(\\{m\\d\\}))?`.exec(body))) {
    const w = /\bwindow\b/i.test(m[1]) || !re(IT).test(m[1]) ? thing(m[1], { ...c, opening: null }) : null;
    return w && !w.other ? { act: 'put', things: [{ ...w, spot: 'centre', ...at(m[2]) }] } : null;
  }
  if ((m = exactly`(?:restore|un-?maximi[sz]e) ${IT}`.exec(body))) return { act: 'size', way: 'restore', what: { here: true } };

  // everything
  if ((m = exactly`(?:${PUT}|gather|collect|round up) (?:everything|all|all of (?:it|them)|all (?:of )?(?:my |the )?(?:open )?(?:windows|apps|programs|stuff)|my windows|every (?:open )?(?:window|app|program)|(?:all )?the windows)${MARKS}`.exec(body))) {
    const to = at(m[1]);
    return to.to && !to.spot ? { act: 'gather', to: to.to } : null;
  }

  // one or more windows to a place
  if (!got.monitors.length && !got.spots.length) return null;
  if ((m = exactly`(?:maximi[sz]e|full ?screen|blow up) (.+?)${MARKS}`.exec(body))) {
    const w = thing(m[1], c), where = at(m[2]);
    return w && where.to ? { act: 'put', things: [{ ...w, ...where, spot: 'max' }] } : null;
  }
  const opens = exactly`${OPEN} .+`.test(body), searches = exactly`${SEARCH} .+`.test(body);
  if (opens || searches || exactly`${PUT} .+`.test(body) || (/^.+\{s\d\}.*\{s\d\}/.test(body) && !exactly`(?:is|are|was|the|a) .*`.test(body))) {
    if (searches) {
      const s = rx`^(.+?)${MARKS}$`.exec(body);
      const step = s && got.monitors.length && c.opening?.(s[1]);
      return step ? { act: 'put', things: [{ open: step, name: step.title || step.name || 'it', ...at(s[2]) }] } : null;
    }
    const said = opens ? body.replace(rxi`^${OPEN} `, '') : body.replace(rxi`^${PUT} `, '');
    const list = places(said, got, c, opens);
    if (!list || list.some((x) => !x.spot && !x.to)) return null;
    if (list.some((x) => x.other)) return null;
    // "Make this full screen" is mostly about a video.
    if (list.length === 1 && list[0].here && list[0].spot === 'max' && !list[0].to && !/\b(?:window|app|program|whole|entire|monitor)\b/i.test(t)) return null;
    // "Put it in the middle", "move this to the top" is mostly said about something in a page.
    if (!got.monitors.length && list.some((x) => x.here) && !surely(t, got, c)) return null;
    // Two for one place can only be meant as sharing it.
    if (list.length > 1 && list.every((x) => x.spot === list[0].spot && x.to === list[0].to && !x.spot && !opens)) return { act: 'put', things: list };
    return { act: 'put', things: list };
  }
  return null;
}

const SOFT = /^(?:(?:no|nah|hm+|ok(?:ay)?|(?:all )?right(?=,)|and|now|actually|please|could you|can you|then|so)[, ]+)+|[, ]+(?:please|then|now|again|instead|thanks|thank you)$/gi;
/**
 * What is said in half a sentence right after windows were set: "other way round", "just Word", "a bit more room", "make small".
 * @param c with lately: { act, things } of that job
 */
function after(t, c) {
  const s = t.replace(SOFT, '').replace(SOFT, '').trim(), { act = '', things = [] } = c.lately || {}, two = act === 'split' || act === 'swap' || things.length === 2, last = things.length === 1 && !things[0].open ? { ...things[0], spot: undefined, to: undefined } : { here: true };
  if (two && /^(?:(?:it'?s the|(?:do|make|put|have) (?:it|them) the|the) )?(?:other way(?: (?:a)?round)?|opposite(?: way)?(?: round)?|wrong way (?:a)?round|reverse(?: (?:it|them|that|order))?|vice versa)$/i.test(s)) return { act: 'swap', things: [] };
  if (/^(?:(?:i|we) )?(?:(?:just )?(?:want|wanna|need|would like|'d like|like) (?:to )?)?(?:see |have |show (?:me )?)?both(?: of them)?(?: (?:at once|at the same time|together|next to each other|side by side|visible|again|on (?:the )?screen))?$/i.test(s) && (s.includes(' ') || /\bagain\b/i.test(t))) return c.lately || (/\bsee|show\b/i.test(s) && (c.windows?.() || []).filter((w) => w.title && !w.minimized).length === 2) ? { act: 'pair' } : null;
  if (!c.lately) return null;
  let m = /^(?:(?:just|only)(?: the| my)? (.+?)|(.+?) (?:only|alone|on its own|by itself))$/i.exec(s);
  if (m && (two || act === 'size')) { // also after one of them was made wider
    const w = thing(m[1] || m[2], { ...c, opening: null });
    if (w?.id) return { act: 'size', way: 'max', what: w };
  }
  // "Outlook left", with the verb still in their ear.
  if ((m = /^(.{2,40}?) (?:to |on |goes |go )?(?:the )?(left|right)(?: side| half)?$/i.exec(s)) && !/^(?:put|move|go|turn|swipe|scroll|to|the|click|look|drag)\b/i.test(s)) {
    const w = thing(m[1], { ...c, opening: null });
    if (w?.id) return { act: 'put', things: [{ ...w, spot: m[2].toLowerCase() }] };
  }
  // "Word bigger please": only a window that is open by that name, or it may be a word in the text.
  if ((m = /^(.{2,30}?) (?:a (?:little |tiny )?(?:bit )?)?(bigger|larger|wider|taller|smaller|narrower)$/i.exec(s)) && !/^(?:make|the|it|this|that|a|an|my)\b/i.test(s)) {
    const w = thing(m[1], { ...c, opening: null });
    if (w?.id) return { act: 'size', way: m[2].toLowerCase().replace('larger', 'bigger'), what: w };
  }
  // "Give Word a bit more room"
  const room = /^give (?!(?:it|me|this|that|them)\b)(.{2,30}?) (?:a )?(?:(?:little |tiny )?bit |little |lot |some )?(more|less) (?:room|space)$/i.exec(s), roomy = room && thing(room[1], { ...c, opening: null });
  if (roomy?.id) return { act: 'size', way: /more/i.test(room[2]) ? 'bigger' : 'smaller', what: roomy };
  m = /^(?:(?:i |it )?(?:needs?|wants?|give (?:it|me|this)|with|make)? ?)?(?:an? )?(?:(?:tiny |little )?bit |little |lot |some )?(more (?:room|space|width)|bigger|larger|wider|taller|smaller|small|big|less (?:room|space)|narrower)(?: for (.+))?$/i.exec(s);
  if (m) {
    const w = m[2] && !/^(?:it|this|that|me)$/i.test(m[2]) ? thing(m[2], { ...c, opening: null }) : last, word = m[1].toLowerCase();
    if (!w || w.other) return null;
    return { act: 'size', way: /^more|^big/.test(word) ? 'bigger' : /^less|^small/.test(word) ? 'smaller' : word === 'larger' ? 'bigger' : word, what: w };
  }
  return null;
}

/** Whether "it" is a window and nothing in it: they say "window" or "screen", snap it, or have just moved one. */
function surely(t, got, c) {
  if (/\bwindow\b|\b(?:app|program|programme|application)\b|^(?:snap|dock|tile)\b/i.test(t)) return true;
  if (/\b(?:screen|monitor|display|half|corner|quarter|third|thirds)\b/i.test(t) && !/^(?:align|centre|center)\b/i.test(t)) return true;
  return !!c.moved;
}

/** Resize only a known application or an explicit window. A recent move
 * provides context for “it”, which may otherwise mean text or a picture. */
function relativeSize(words, c) {
  let m, target, way, k;
  words = words.replace(/^(make|resize|get) (.+?) (bigger|larger|smaller|wider|narrower|taller|shorter) by (\d{1,3} ?(?:%|per ?cent))$/i, '$1 $2 $4 $3')
    .replace(/^(?:make|get) (.+?) (?:take up|use) (less|more) (?:screen )?(?:room|space)$/i, (_, name, how) => 'scale ' + name + (/less/i.test(how) ? ' down' : ' up'));
  if ((m = /^(?:make|resize|scale|get) (.+?) (?:by )?(\d{1,3}) ?(?:%|per ?cent) (bigger|larger|smaller|wider|narrower|taller|shorter)$/i.exec(words))) {
    target = m[1];
    way = wayOf(m[3]);
    k = 1 + (/bigger|wider|taller/.test(way) ? 1 : -1) * Number(m[2]) / 100;
  } else if ((m = /^(increase|enlarge|grow|widen|shrink|reduce|decrease|narrow) (?:the size of )?(.+?) by (\d{1,3}) ?(?:%|per ?cent)$/i.exec(words))) {
    target = m[2];
    way = /^widen/i.test(m[1]) ? 'wider' : /^narrow/i.test(m[1]) ? 'narrower' : /^(?:shrink|reduce|decrease)/i.test(m[1]) ? 'smaller' : 'bigger';
    k = 1 + (/bigger|wider/.test(way) ? 1 : -1) * Number(m[3]) / 100;
  } else if ((m = /^(?:resize|scale|size|shrink|reduce|enlarge) (.+?) (?:down |up )?to (\d{1,3}) ?(?:%|per ?cent)(?: of (?:its |the )?(?:current )?size)?$/i.exec(words))) {
    target = m[1];
    k = Number(m[2]) / 100;
    way = k > 1 ? 'bigger' : 'smaller';
  } else if ((m = /^(?:make|resize|scale|get|stretch) (.+?) (?:to (?:be )?)?(?:just )?(?:slightly|somewhat|a notch|a hair|a smidge|a little bit|a tad|a touch) (bigger|larger|smaller|wider|narrower|taller|shorter)$/i.exec(words))) {
    target = m[1];
    way = wayOf(m[2]);
    k = /bigger|wider|taller/.test(way) ? 1.1 : 0.9;
  } else if ((m = /^(?:resize|scale|size) (.+?) (up|down)(?: a (?:little|bit|notch))?$/i.exec(words))) {
    target = m[1];
    way = /^up$/i.test(m[2]) ? 'bigger' : 'smaller';
  } else if ((m = /^(increase|reduce|decrease|expand|halve|double) (?:the size of (.+?)|(.+?)(?:'s)? size)$/i.exec(words))) {
    target = m[2] || m[3];
    way = /^(?:increase|expand|double)$/i.test(m[1]) ? 'bigger' : 'smaller';
    k = /^halve$/i.test(m[1]) ? 0.5 : /^double$/i.test(m[1]) ? 2 : undefined;
  } else return null;
  if (k !== undefined && (k < 0.1 || k > 4 || k === 1)) return null;
  if (/\b(?:page|tab|thing|volume|text|font|zoom|picture|image|screen|file|menu|your|bob's)\b/i.test(target)) return null;
  const what = thing(target, { ...c, opening: null });
  if (!what || what.other || (what.here && !c.moved && !/\b(?:window|app|application|program)\b/i.test(target))) return null;
  return { act: 'size', what, way, ...(k && { factor: k }) };
}

module.exports = { understand, plain, thing, things, monitorIn, number, GENERIC, NOT_A_NAME, bare };
