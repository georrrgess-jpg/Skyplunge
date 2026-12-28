'use strict';
// "Mock up a poster for a jazz night", "a logo for a bakery called Crumb", "a label for strawberry jam", "a cosy living
// room": first a sketch of his own, laid out like a designer would and free of charge, with nothing on it that they
// did not say. Only after a yes does the image model paint it, and it gets the sketch as its layout.
// Here is what is understood, the sheets themselves (SVG, made on this PC), and the methods of Studio that show them.
const { core } = require('./wish');
const { commission, FORMATS } = require('./direct');
const { compose } = require('./compose');
const { paint } = require('./scene');
const { THINGS } = require('./things');
const { CREATURES } = require('./creatures');
const C = require('./colour');
const { STYLES } = require('./styles');

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');
const titled = (s) => s.replace(/\p{L}[\p{L}'’]*/gu, (w, at) => (at && /^(?:a|an|the|of|and|for|in|on|at|to|with|de|la)$/i.test(w) ? w.toLowerCase() : cap(w)));
const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n1 = (v) => Math.round(v * 10) / 10;

// ------------------------------------------------------------------- words ---
const KINDS = [
  ['poster', /^(?:(?:[a-z]+ ){0,3}?(?:posters?|flyers?|fliers?)|(?:book|album|record|magazine) (?:covers?|sleeves?))\b/i],
  ['logo', /^(?:[a-z]+ ){0,2}?(?:logos?|brand ?marks?|emblems?|wordmarks?)\b/i],
  ['label', /^(?:(?:[a-z]+ ){0,3}?(?:labels?|packag(?:e|ing)|packs?)|(?:[a-z]+ ){0,2}?(?:jars?|bottles?|cans?|tins?|bags?|candles?))\b/i],
  ['room', /^(?:[a-z]+[ ,]+(?:and )?){0,4}?(?:(?:living|dining|bed|bath|sitting|kids'?|children'?s|guest|reading|game|hotel) ?rooms?|bedrooms?|bathrooms?|kitchens?|nurser(?:y|ies)|home offices?|stud(?:y|ies)|lounges?|rooms?|interiors?)\b/i],
];
const LEAD = /^(?:(?:can|could|would|will) you (?:please )?|please |let'?s |i(?:'d| would) like (?:you )?to (?:see )?|i (?:want|need) (?:you to )?|show me |give me |help me )?(?:(?:quickly |just )?mock (?:me )?up (?:me )?|(?:do|make|create|draw|design|build|sketch|give me|show me|i (?:want|need))? ?(?:me )?(?:a |an |some )?(?:quick |rough |simple |first |free )*(?:mock-?ups?|mock ups?) (?:of |for |with )?)/i;
const WHEN = /\b(?:on |this |next )?((?:mon|tues|wednes|thurs|fri|satur|sun)day(?: (?:night|evening|morning|afternoon))?(?:,? (?:the )?\d{1,2}(?:st|nd|rd|th)?(?: of)?(?: (?:january|february|march|april|may|june|july|august|september|october|november|december))?)?|(?:the )?\d{1,2}(?:st|nd|rd|th)?(?: of)? (?:january|february|march|april|may|june|july|august|september|october|november|december)|(?:january|february|march|april|may|june|july|august|september|october|november|december) \d{1,2}(?:st|nd|rd|th)?|tonight|tomorrow)\b/i;
const HOUR = /\b(?:at |from )(\d{1,2}(?:[:.]\d{2})? ?(?:am|pm|a\.m\.|p\.m\.|o'?clock)?(?: (?:to|till|until) \d{1,2}(?:[:.]\d{2})? ?(?:am|pm)?)?|noon|midnight)(?=$|[ ,.])/i;
const PLACE = /\b(?:at|in) ((?:the |our )?[\p{L}\d][\p{L}\d'’&. -]{2,34}?)(?=$|,| on | from | at |\.$)/iu;
// "At sunset" and "in the snow" belong to the picture; a place to go to has a name of its own or is a kind of house.
const VENUE = /\p{Lu}|\b(?:hall|school|church|park|club|bar|pub|caf[eé]|library|street|square|cent(?:re|er)|theat(?:re|er)|museum|gallery|stadium|arena|hotel|market|beach|studio|office|garden)\b/u;
const NAME = /(?:\b(?:called|named|titled|entitled|with the (?:name|title|words?)|that says|saying) )(?:["“‘']([^"”’]{1,40})["”’]|(.{1,40}?)(?=$|,| on (?:mon|tue|wed|thu|fri|sat|sun|the|\d)| at | in (?:black|white|red|blue|green|gold|pink|orange|yellow|purple|navy|dark|light|bright|a |the style)| with ))/i;
const COLOURS = '(?:(?:dark|light|deep|bright|pale|soft|warm|navy|pastel) )?(?:black|white|red|blue|green|gold|golden|pink|orange|yellow|purple|violet|brown|beige|cream|navy|teal|turquoise|grey|gray|silver|coral|mint|lavender|burgundy|olive)';
const IN_COLOURS = new RegExp(`,? (?:in|with) (${COLOURS}(?:(?:,| and|, and)? ${COLOURS}){0,2})(?: colou?rs| tones)?(?=$|[ ,.])`, 'i');

/** @returns { kind, wish, topic, name, lines, colours } or null when no mock-up of one of these is wished for */
function mockWish(text) {
  const t = core(text).replace(/[.!?]+$/, ''), lead = LEAD.exec(t);
  if (!lead || !/mock/i.test(lead[0])) return null;
  const wish = t.slice(lead[0].length).replace(/^(?:of |for |with )/i, '').trim(), bare = wish.replace(/^(?:a|an|the|my|our|some|two|three)\s+/i, '');
  const kind = KINDS.find(([, re]) => re.test(bare))?.[0];
  return kind ? { kind, wish, ...wordsOf(bare, kind) } : null;
}

/** What is written on it. Only what they said: no date, place or slogan is made up. */
function wordsOf(bare, kind) {
  let rest = ` ${bare} `;
  const quoted = /["“]([^"”]{1,40})["”]/.exec(rest)?.[1], named = NAME.exec(rest), name = quoted || (named && (named[1] || named[2])) || '';
  if (named) rest = rest.replace(named[0], ' ');
  const inks = IN_COLOURS.exec(rest);
  if (inks) rest = rest.replace(inks[0], ' ');
  const hour = HOUR.exec(rest), when = WHEN.exec(rest);
  if (hour) rest = rest.replace(hour[0], ' ');
  const day = when && (kind === 'poster' || kind === 'label') ? when : null;
  if (day) rest = rest.replace(day[0], ' ');
  const found = kind === 'poster' && PLACE.exec(rest), place = found && VENUE.test(found[1]) ? found : null;
  if (place) rest = rest.replace(place[0], ' ');
  rest = rest.replace(/\s+/g, ' ').trim();
  const kindWords = KINDS.find(([k]) => k === kind)[1].exec(rest)?.[0] || '', after = rest.slice(kindWords.length).trim();
  const topic = (after.replace(/^(?:for|of|about|on|with|showing|to advertise|advertising|announcing)\s+/i, '') || kindWords.replace(/\b(?:posters?|flyers?|fliers?|logos?|labels?|covers?|packag(?:e|ing)|modern|simple|vintage|retro|minimal(?:ist)?|bold|nice|beautiful|new|small|big|bottle|jar|can)\b/gi, '')).replace(/^(?:(?:a|an|the|my|our|your|his|her|their|some)\s+)+/i, '').replace(/[ ,.]+$/, '').trim();
  const lines = [[day && cap(day[1].replace(/^the /i, '')), hour && hour[1].replace(/ ?o'?clock/i, '').replace(/(\d) ?(am|pm)/i, '$1 $2')].filter(Boolean).join(', '), place && titled(place[1].replace(/^our /i, '').trim())].filter(Boolean);
  return { topic, name: name.trim(), lines, colours: inks ? inks[1].split(/,| and /i).map((c) => C.read(c.trim())).filter(Boolean) : [], jar: /\b(jars?|bottles?|cans?|tins?|candles?|box|bags?)\b/i.exec(bare)?.[1].toLowerCase().replace(/s$/, '') || '' };
}

/** "Paint it", "another layout", "in other colours": what is said to a sketch that hangs there. */
function aboutMock(text) {
  const t = core(text).toLowerCase().replace(/[.!?,]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (/^(?:(?:yes|yeah|yep|ok|okay|sure|great|perfect|good|nice|i like it)(?: please)? )?(?:now )?(?:(?:have (?:openai|it) )?(?:paint(?:ed)?|finish|render|make) (?:it|this|that|this one|that one|the real one)?(?: (?:now|properly|for real|real|please|with openai))*|make (?:the )?(?:real|finished|proper) (?:one|version|picture)|go ahead(?: and paint it)?|do it)$/.test(t) && !/^make(?: it| this| that)?$/.test(t)) return { kind: 'mock', what: 'paint' };
  if (/^(?:yes|yeah|yep|yes please|sure|go on|okay do it)$/.test(t)) return { kind: 'mock', what: 'paint', short: true };
  if (/^(?:(?:show me |give me |try |make )?(?:a|an)?(?:nother| different| new) (?:layout|one|version|design|arrangement|idea|mark|symbol)|(?:a )?different(?:ly)?|something else)$/.test(t)) return { kind: 'mock', what: 'layout' };
  if (/^(?:(?:show me |try |make it |do it |now )?(?:in |with )?(?:other|different|new) colou?rs|change the colou?rs)$/.test(t)) return { kind: 'mock', what: 'colours' };
  const m = new RegExp(`^(?:now |make it |do it |try (?:it )?)?(?:in |with )?(${COLOURS}(?:(?:,| and|, and)? ${COLOURS}){0,2})$`, 'i').exec(t);
  if (m) return { kind: 'mock', what: 'colours', colours: m[1].split(/,| and /i).map((c) => C.read(c.trim())).filter(Boolean) };
  const say = /^(?:change|make|call|name) (?:the )?(?:name|title|text|words|it|headline)(?: to| say| read)? (.{1,40})$/.exec(t) && /(?:name|title|text|words|headline)(?: to| say| read) |^(?:call|name) it /.test(t);
  if (say) return { kind: 'mock', what: 'name', name: core(text).replace(/^.*?(?:\b(?:to|say|read)\b|\bit\b)\s+/i, '').replace(/^["“]|["”.!]+$/g, '') };
  return null;
}

// ------------------------------------------------------------------ colours ---
// deep: the dark ground, paper: the light one, ink: letters on the light one, sun: what shines, pop: the second voice.
const SETS = [
  { deep: '#14233f', paper: '#f6eedd', ink: '#17213a', sun: '#f7a823', pop: '#e4513d' },
  { deep: '#1d3b34', paper: '#f4ecd9', ink: '#1c2f2a', sun: '#edb64a', pop: '#c8553d' },
  { deep: '#7a2230', paper: '#fbeee0', ink: '#3a1420', sun: '#f4b860', pop: '#2f6f73' },
  { deep: '#2b1f47', paper: '#f7effa', ink: '#291c42', sun: '#ff8a5b', pop: '#4fb6a8' },
  { deep: '#0f4c63', paper: '#f2f3ea', ink: '#12303b', sun: '#ffd166', pop: '#ef6f51' },
];
const WARM = [[/christmas|santa|wine|berr|cherry|jam|valentine|rose|chilli|tomato/i, 2], [/garden|plant|organic|leaf|farm|tea\b|herb|forest|olive|honey|eco|nature|vegan/i, 1], [/sea|surf|beach|sail|swim|water|fish|travel|ocean|summer|lemon/i, 4], [/party|disco|halloween|magic|space|dream|lavender|night market|game/i, 3]];
/** The same colour, made darker or lighter until it can be read on that ground. */
function legible(c, ground) {
  const L = (v) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }, on = L(ground), to = on > 0.2 ? '#101018' : '#ffffff';
  for (let k = 0; k <= 1; k += 0.08) { const v = C.mix(c, to, k), [a, b] = [L(v), on].sort((x, y) => y - x); if ((a + 0.05) / (b + 0.05) >= 4.5) return v; }
  return to;
}
const hash = (s) => [...String(s)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7) >>> 0;
function palette({ topic, name, colours = [], tint = 0 }) {
  const at = (WARM.find(([re]) => re.test(topic))?.[1] ?? (/jazz|concert|music|film|coffee|book/i.test(topic) ? 0 : hash(topic + name) % SETS.length)) + tint, set = { ...SETS[at % SETS.length] };
  if (!colours.length) return set;
  // Their own colours: the darkest carries it, the lightest is the paper, the liveliest shines.
  const by = [...colours].sort((a, b) => C.luma(a) - C.luma(b)), dark = by[0], light = by[by.length - 1];
  const deep = C.luma(dark) < 0.36 ? dark : C.mix(dark, '#140c14', 0.5);
  return { deep, paper: C.luma(light) > 0.86 && by.length > 1 ? light : C.mix(C.mix(dark, '#ffffff', 0.9), '#fff6e6', 0.5), ink: C.shade(deep, 0.35), sun: by.length > 1 && C.luma(by[1]) > 0.32 ? by[1] : C.mix(dark, '#ffffff', 0.45), pop: by[2] || C.mix(by[by.length - 1], '#ffffff', 0.2) };
}

// ------------------------------------------------------------------ letters ---
const FACE = {
  tall: ["Impact, Haettenschweiler, 'Arial Narrow Bold', 'Liberation Sans Narrow', sans-serif", 700, 0.79], black: ["'Segoe UI Black', 'Arial Black', 'Segoe UI', Arial, sans-serif", 900, 1.12],
  serif: ["Georgia, 'Times New Roman', serif", 700, 1.02], plain: ["'Segoe UI Semibold', 'Segoe UI', Arial, sans-serif", 600, 0.98],
};
/** How wide a line is, roughly, in parts of its size. The line is then held to exactly that, whatever font there is. */
const across = (s, face, gap = 0) => [...s].reduce((n, c) => n + gap + (c === ' ' ? 0.28 : /[iIl.,:;'’|!j]/.test(c) ? 0.3 : /[tfr()\-1]/.test(c) ? 0.4 : /[MWmw@%&]/.test(c) ? 0.87 : /[A-ZÄÖÜ0-9]/.test(c) ? 0.68 : 0.56) * FACE[face][2], 0);
/** Breaks a title into the rows that let it be as large as can be. */
function rows(text, { w, h, most = 4, face, gap = 0, lead = 1, largest = 1e3 }) {
  const words = text.split(/\s+/).filter(Boolean), out = { size: 0, rows: [text] };
  const cuts = (from, left) => (left === 1 ? [[words.slice(from).join(' ')]] : Array.from({ length: words.length - from - left + 1 }, (_, i) => cuts(from + i + 1, left - 1).map((r) => [words.slice(from, from + i + 1).join(' '), ...r])).flat());
  for (let n = 1; n <= Math.min(most, words.length, words.length > 9 ? 3 : 4); n++) for (const cut of cuts(0, n)) {
    const size = Math.min(largest, w / Math.max(...cut.map((r) => across(r, face, gap))), h / (n * lead));
    if (size > out.size * 1.04) Object.assign(out, { size, rows: cut });
  }
  return out;
}
const write = (text, x, y, size, fill, { face = 'plain', anchor = 'middle', gap = 0 } = {}) => {
  const [family, weight] = FACE[face], wide = across(text, face, gap) * size;
  return `<text x="${n1(x)}" y="${n1(y)}" font-family="${family}" font-weight="${weight}" font-size="${n1(size)}" text-anchor="${anchor}" fill="${fill}"${[...text].length > 1 ? ` textLength="${n1(wide)}" lengthAdjust="spacingAndGlyphs"` : ''}>${xml(text)}</text>`;
};
/** Rows of a title, the first one's top at y. @returns [svg, where it ends] */
function block(t, x, y, fill, { face, anchor = 'middle', lead = 1, gap = 0 }) {
  return [t.rows.map((r, i) => write(r, x, y + t.size * (0.78 + i * lead), t.size, fill, { face, anchor, gap })).join(''), y + t.size * (0.78 + (t.rows.length - 1) * lead)];
}

// ------------------------------------------------------------ what is on it ---
// For what he cannot draw himself, something that stands for it.
const STANDS = [
  [/jazz|concert|gig|band\b|blues|music|festival|folk|guitar|open mic/i, 'guitar'], [/recital|classical|piano/i, 'piano'], [/drum|percussion/i, 'drum'], [/coffee|caf[eé]|espresso|barista|roaster/i, 'cup'], [/\btea\b|tearoom/i, 'teapot'],
  [/ice cream|gelato|sorbet/i, 'icecream'], [/bak(?:e|ery|er|ing)\b|pastr|cupcake|cake|muffin/i, 'cupcake'], [/pizz/i, 'pizza'], [/burger|diner|grill/i, 'burger'], [/donut|doughnut/i, 'donut'], [/honey|bee/i, 'bee'], [/cider|apple|orchard/i, 'apple'], [/jam|strawberr|berr/i, 'strawberry'], [/cherr/i, 'cherries'],
  [/book|librar|read(?:ing|ers)|writer|poet|school|class|stud(?:y|ent)|lecture|course/i, 'book'], [/florist|flower|spring|bloom/i, 'tulip'], [/rose|wedding|perfume|spa\b|beauty/i, 'rose'], [/lavender|soap/i, 'lavender'], [/garden|plant|organic|eco|nature|herb|leaf|vegan|oil\b|tea leaves/i, 'leaf'],
  [/surf|beach|sail|regatta|harbou?r|seafood|marina/i, 'boat'], [/swim|dolphin|aquarium/i, 'dolphin'], [/fish/i, 'fish'], [/travel|trip|flight|holiday|vacation|tour\b/i, 'airplane'], [/space|science|astronom|planetarium|star party/i, 'planet'], [/launch|start-?up|rocket/i, 'rocket'], [/film|movie|cinema|photo|camera|studio/i, 'camera'],
  [/christmas|xmas/i, 'christmastree'], [/halloween|spook|haunted/i, 'pumpkin'], [/birthday|party|celebrat/i, 'partyballoon'], [/football|soccer|basketball|match\b|sport/i, 'ball'], [/marathon|run\b|running|race|tournament|cup final|quiz|award/i, 'trophy'], [/camp|hik|outdoor|scout|mountain|trail/i, 'tent'], [/ski|winter|snow/i, 'snowpine'],
  [/valentine|love|charity|donat/i, 'heart'], [/bike|bicycl|cycl/i, 'bicycle'], [/pet|vet|dog|animal shelter/i, 'dog'], [/farm|barn|harvest|milk|dairy/i, 'barn'], [/tech|software|computer|code|laptop/i, 'laptop'], [/candle|wax/i, 'candle'], [/hotel|key\b|real estate|estate agent/i, 'key'], [/jewel|diamond|gem/i, 'diamond'], [/magic|theatre|theater|circus|opera/i, 'crown'], [/sale|market|gift|shop/i, 'gift'], [/build|architect|house/i, 'house'],
];
function thingIn(topic) {
  const words = topic.toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter(Boolean), known = (w) => Object.hasOwn(THINGS, w) || Object.hasOwn(CREATURES, w), one = (w) => (known(w) ? w : w.endsWith('s') && known(w.slice(0, -1)) ? w.slice(0, -1) : '');
  for (let i = words.length - 1; i >= 0; i--) { const two = i && one(words[i - 1] + words[i]); if (two) return two; }
  return words.map(one).findLast(Boolean) || STANDS.find(([re]) => re.test(topic))?.[1] || '';
}
let count = 0;
/** One of his own drawings as a part of a sheet; its names are made its own, so that several fit on one. */
function inset(script, { x, y, w, h, medium = 'paint', clear = true, seed = 'mock', add = '' }) {
  const mine = `m${count++}`, k = Math.min(3, 1200 / Math.max(w, h)), { svg } = paint(script, { w: Math.round(w * k), h: Math.round(h * k), medium, clear, seed });
  return svg.replace(/\bid="/g, `id="${mine}`).replace(/url\(#/g, `url(#${mine}`).replace(/href="#/g, `href="#${mine}`).replace(/^<svg ([^>]*?)width="[^"]*" height="[^"]*"/, `<svg $1x="${n1(x)}" y="${n1(y)}" width="${n1(w)}" height="${n1(h)}" ${add}`);
}
// Tall things and round ones fill a square differently.
const FILLS = { cup: 62, teapot: 64, bee: 74, leaf: 86, book: 60, strawberry: 74, cherries: 80, apple: 78, pizza: 80, donut: 72, burger: 66, cupcake: 82, laptop: 60, camera: 66, key: 70, bicycle: 62, airplane: 50, planet: 62, fish: 50, dolphin: 58, dog: 82, cat: 84, ball: 76, trophy: 84, tent: 66, heart: 80, diamond: 70, crown: 56, gift: 76, house: 80, barn: 76, piano: 74, drum: 70, boat: 88, key2: 1 };
const thing = (name, box, o = {}) => (name ? inset(`clear | ${name} 50 ${o.y || 92} ${o.size || FILLS[name] || 84}`, { ...box, ...o }) : '');
/** The same as one plain shape in one colour: that is what a mark is made of. */
const cutout = (name, box, colour, id) => (name ? `<filter id="${id}" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feComponentTransfer in="SourceAlpha" result="a"><feFuncA type="linear" slope="3.4" intercept="-2"/></feComponentTransfer><feFlood flood-color="${colour}"/><feComposite in2="a" operator="in"/></filter><g filter="url(#${id})">${thing(name, box, { medium: 'flat' })}</g>` : '');

const grain = (w, h, strength = 0.1) => `<filter id="grain" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${strength * 9} ${-strength * 4}"/></filter><rect width="${w}" height="${h}" filter="url(#grain)" opacity=".35"/>`;
const page = (w, h, inside) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${inside}</svg>`;
const rays = (cx, cy, r, n, fill, op) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI, b = a + Math.PI / n; return `M${n1(cx)} ${n1(cy)}L${n1(cx + r * Math.cos(a))} ${n1(cy + r * Math.sin(a))}L${n1(cx + r * Math.cos(b))} ${n1(cy + r * Math.sin(b))}Z`; }).join('').replace(/^/, `<path fill="${fill}" opacity="${op}" d="`).concat('"/>');
const rings = (cx, cy, r, n, colour) => Array.from({ length: n }, (_, i) => `<circle cx="${cx}" cy="${cy}" r="${n1(r * (1 - i / n))}" fill="none" stroke="${colour}" stroke-width="${n1((r / n) * 0.34)}"/>`).join('');

// ------------------------------------------------------------------ posters ---
const titleOf = (m, upper) => { const t = m.name || trade(m) || titled(m.topic) || 'Your title'; return upper ? t.toUpperCase() : t; };
const trade = (m) => titled(m.kind === 'label' ? m.topic.replace(/\b(?:jars?|bottles?|cans?|tins?|bags?|candles?)$/i, (w) => (/candle/i.test(w) ? w : '')).trim() : m.topic);
const under = (m) => [m.name && m.topic ? trade(m) : '', ...m.lines].filter(Boolean);
const POSTERS = [
  // The sun behind it, rays around, letters as tall as they go.
  (m, p, W, H) => {
    const t = rows(titleOf(m, true), { w: W - 130, h: 350, most: 3, face: 'tall', lead: 1.02 }), lines = under(m), [title, end] = block(t, W / 2, H - 440 - (lines.length ? 0 : -50) + (350 - t.size * t.rows.length * 1.02) / 2, p.paper, { face: 'tall', lead: 1.02 });
    const cy = 510;
    return `<rect width="${W}" height="${H}" fill="${p.deep}"/>${rays(W / 2, cy, 1500, 22, p.sun, 0.13)}<circle cx="${W / 2}" cy="${cy}" r="372" fill="${p.sun}"/>${m.thing ? '' : rings(W / 2, cy, 372, 9, p.pop)}<circle cx="${W / 2}" cy="${cy}" r="${m.thing ? 318 : 70}" fill="${m.thing ? p.pop : p.deep}"/>${thing(m.thing, { x: 110, y: 110, w: 780, h: 780 })}`
      + `<rect y="${H - 480}" width="${W}" height="480" fill="${p.deep}"/><rect x="65" y="${H - 480}" width="${W - 130}" height="7" fill="${p.sun}"/>${title}`
      + lines.slice(0, 3).map((l, i, all) => write(l.toUpperCase(), W / 2, Math.max(end + 66, H - 96 - (all.length - 1) * 25) + i * 50, Math.min(38, (W - 140) / across(l.toUpperCase(), 'plain', 0.14)), i ? p.paper : p.sun, { gap: 0.14 })).join('');
  },
  // A window with a round top, a serif title under it.
  (m, p, W, H) => {
    const said = compose(m.topic, { ratio: 740 / 850, seed: m.topic }), scene = said?.sure && /(?:^|\| )(?:sky|sea|forest|hills|mountains|nebula)\b/.test(said.script) ? said : null, x = 130, y = 118, w = W - 260, h = 880, lines = under(m);
    const t = rows(titleOf(m), { w: W - 200, h: lines.length ? 250 : 320, most: 3, face: 'serif', lead: 1.06, largest: 150 }), [title, end] = block(t, W / 2, y + h + 62, p.ink, { face: 'serif', lead: 1.06 });
    return `<rect width="${W}" height="${H}" fill="${p.paper}"/><rect x="36" y="36" width="${W - 72}" height="${H - 72}" fill="none" stroke="${p.ink}" stroke-width="3" opacity=".8"/><clipPath id="arch"><path d="M${x} ${y + h}V${y + w / 2}a${w / 2} ${w / 2} 0 0 1 ${w} 0V${y + h}Z"/></clipPath><linearGradient id="sky" x2="0" y2="1"><stop stop-color="${p.deep}"/><stop offset="1" stop-color="${C.mix(p.deep, p.pop, 0.75)}"/></linearGradient>`
      + `<g clip-path="url(#arch)">${scene ? inset(scene.script, { x, y, w, h, clear: false, seed: m.topic }) : `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#sky)"/><circle cx="${W / 2}" cy="${y + 420}" r="250" fill="${p.sun}"/><path d="M${x} ${y + h}V${y + h - 150}Q${x + w * 0.3} ${y + h - 260} ${x + w * 0.62} ${y + h - 160}T${x + w} ${y + h - 190}V${y + h}Z" fill="${p.deep}"/>${thing(m.thing, { x: x + 40, y: y + 130, w: w - 80, h: w - 80 })}`}</g>`
      + title + lines.slice(0, 3).map((l, i) => write(l, W / 2, end + 76 + i * 56, Math.min(42, (W - 220) / across(l, 'plain', 0.03)), i ? p.ink : legible(p.pop, p.paper), { gap: 0.03 })).join('');
  },
  // Large letters from the left, one large circle that leaves the page.
  (m, p, W, H) => {
    const lines = under(m), foot = lines.length ? 172 : 44, t = rows(titleOf(m), { w: W - 150, h: 560, most: 4, face: 'black', lead: 0.98, largest: 210 }), [title] = block(t, 72, 78, p.paper, { face: 'black', anchor: 'start', lead: 0.98 });
    return `<rect width="${W}" height="${H}" fill="${p.pop}"/><circle cx="640" cy="1020" r="520" fill="${p.sun}"/><circle cx="640" cy="1020" r="520" fill="none" stroke="${p.paper}" stroke-width="3" opacity=".7" transform="translate(-46 -46)"/>${m.thing ? thing(m.thing, { x: 215, y: 782 - foot, w: 780, h: 780 }) : rings(640, 1020, 440, 8, p.deep)}`
      + `<rect y="${H - foot}" width="${W}" height="${foot}" fill="${p.deep}"/>${title}`
      + lines.slice(0, 3).map((l, i, all) => write(l, all.length === 1 ? 72 : 72 + i * ((W - 144) / all.length), H - 74, Math.min(38, ((W - 144) / all.length - 24) / across(l, 'plain')), i ? p.paper : p.sun, { anchor: 'start' })).join('');
  },
];

// -------------------------------------------------------------------- logos ---
const SMALL_WORDS = /^(?:a|an|the|of|and|for|in|&|und|de)$/i;
const initials = (s) => s.split(/\s+/).filter((w) => /[\p{L}\d]/u.test(w) && !SMALL_WORDS.test(w)).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || 'A';
/** The mark by itself in a square of 200 around 0,0. @param on the colour it lies on */
const MARKS = [
  (m, { main, on, second }, id) => `<circle r="100" fill="${main}"/><circle r="88" fill="none" stroke="${on}" stroke-width="2.5" opacity=".75"/>${m.thing ? cutout(m.thing, { x: -76, y: -78, w: 152, h: 152 }, on, id) : `${write(initials(m.word), 0, initials(m.word).length > 1 ? 29 : 40, initials(m.word).length > 1 ? 84 : 116, on, { face: 'serif' })}<circle cy="60" r="6" fill="${second}"/>`}`,
  (m, { main, on, second }) => `<rect x="-100" y="-100" width="200" height="200" rx="52" fill="${main}"/><path d="M100 -6V48A52 52 0 0 1 48 100H-6A106 106 0 0 1 100 -6Z" fill="${second}"/>${write(m.word[0].toUpperCase(), 0, 54, 152, on, { face: 'black' })}`,
  (m, { main, second, on }, id) => (m.thing ? `<path d="M0 -104C62 -104 104 -62 104 0S62 104 0 104 -104 62 -104 0-62 -104 0 -104Z" fill="none"/><circle cx="26" cy="-22" r="70" fill="${second}"/>${cutout(m.thing, { x: -100, y: -104, w: 200, h: 200 }, main, id)}` : `<path d="M-96 96V-4A100 100 0 0 1 4 -104V96Z" fill="${main}"/><circle cx="58" cy="42" r="54" fill="${second}"/><circle cx="58" cy="-58" r="34" fill="none" stroke="${main}" stroke-width="18"/><rect x="-200" y="-200" width="1" height="1" fill="${on}" opacity="0"/>`),
];
function logo(m, p, W, H, turn) {
  const mark = MARKS[turn % MARKS.length], face = ['serif', 'black', 'plain'][turn % 3], word = m.word, sub = m.name && m.topic ? titled(m.topic) : '', L = 880;
  const light = { main: p.deep, on: p.paper, second: p.sun }, night = { main: p.sun, on: p.deep, second: p.pop }, put = (x, y, k, set, id) => `<g transform="translate(${x} ${y}) scale(${k})">${mark(m, set, id)}</g>`;
  const t = rows(word, { w: L - 180, h: 210, most: 2, face, lead: 1.04, largest: 150 }), [name, end] = block(t, L / 2, 610, p.ink, { face, lead: 1.04 });
  const x = L, w = W - L, half = H / 2, small = rows(word, { w: w - 270, h: 120, most: 2, face, lead: 1.04, largest: 64 }), [line] = block(small, x + 205, half / 2 - (small.size * small.rows.length * 1.04) / 2, p.paper, { face, anchor: 'start', lead: 1.04 });
  return `<rect width="${W}" height="${H}" fill="${p.paper}"/>${put(L / 2, 368, 1.72, light, 'c1')}${name}${sub ? write(sub.toUpperCase(), L / 2, end + 62, Math.min(28, (L - 220) / across(sub.toUpperCase(), 'plain', 0.24)), legible(p.pop, p.paper), { gap: 0.24 }) : ''}`
    + `<rect x="${x}" width="${w}" height="${half}" fill="${p.deep}"/>${put(x + 118, half / 2, 0.62, night, 'c2')}${line}`
    + `<rect x="${x}" y="${half}" width="${w / 2}" height="${half}" fill="${p.sun}"/>${put(x + w / 4, half * 1.5, 0.98, { main: p.deep, on: p.sun, second: p.paper }, 'c3')}`
    + `<rect x="${x + w / 2}" y="${half}" width="${w / 2}" height="${half}" fill="${C.mix(p.paper, p.ink, 0.1)}"/><rect x="${x + w * 0.75 - 92}" y="${half * 1.5 - 92}" width="184" height="184" rx="44" fill="${p.paper}" filter="url(#lift)"/>${put(x + w * 0.75, half * 1.5, 0.62, { main: p.pop, on: p.paper, second: p.sun }, 'c4')}<filter id="lift" x="-.4" y="-.4" width="1.8" height="1.8"><feDropShadow dy="16" stdDeviation="16" flood-color="${p.ink}" flood-opacity=".28"/></filter>`;
}

// ------------------------------------------------------------------- labels ---
const VESSELS = [['candle', /candle|wax/i], ['can', /\bcans?\b|\btins?\b|soda|cola|energy drink|craft beer/i], ['bottle', /bottle|wine|beer|oil|gin\b|juice|cider|syrup|shampoo|sauce|vinegar|whisk|rum\b|vodka|lemonade|perfume/i], ['bag', /coffee|tea\b|granola|flour|cookies|crisps|chips|bag/i], ['jar', /./]];
const VESSEL = {
  jar: { body: 'M250 372Q250 330 300 322H700Q750 330 750 372V1010Q750 1066 694 1066H306Q250 1066 250 1010Z', label: [250, 470, 500, 440], top: (p) => `<rect x="276" y="206" width="448" height="112" rx="20" fill="${p.deep}"/><rect x="276" y="284" width="448" height="34" rx="12" fill="#000" opacity=".18"/><rect x="300" y="216" width="38" height="92" rx="16" fill="#fff" opacity=".2"/>`, glass: 0.72 },
  bottle: { body: 'M424 176H576V352Q576 420 632 470Q690 520 690 604V1046Q690 1090 646 1090H354Q310 1090 310 1046V604Q310 520 368 470Q424 420 424 352Z', label: [310, 640, 380, 350], top: (p) => `<rect x="416" y="120" width="168" height="150" rx="16" fill="${p.sun}"/><rect x="416" y="248" width="168" height="12" fill="#000" opacity=".2"/>`, glass: 1 },
  can: { body: 'M286 260Q286 214 336 204H664Q714 214 714 260V1016Q714 1062 664 1074H336Q286 1062 286 1016Z', label: [286, 262, 428, 752], top: () => '<path d="M336 204H664L648 178H352Z" fill="#c9ced4"/><ellipse cx="500" cy="180" rx="146" ry="15" fill="#e8ebee"/><ellipse cx="500" cy="180" rx="118" ry="10" fill="#aab1b9"/>', glass: 0 },
  bag: { body: 'M262 232L278 200 294 232 310 200 326 232 342 200 358 232 374 200 390 232 406 200 422 232 438 200 454 232 470 200 486 232 500 204 514 232 530 200 546 232 562 200 578 232 594 200 610 232 626 200 642 232 658 200 674 232 690 200 706 232 722 200 738 232L752 1040Q752 1078 712 1078H288Q248 1078 248 1040Z', label: [310, 420, 380, 470], round: [246, 508], flat: 0.7, top: (p) => `<path d="M258 330H742" stroke="${C.shade(p.deep, 0.4)}" stroke-width="5" opacity=".6"/>`, glass: 0 },
  candle: { body: 'M270 470Q270 440 300 440H700Q730 440 730 470V1010Q730 1066 674 1066H326Q270 1066 270 1010Z', label: [270, 560, 460, 340], top: (p) => `<path d="M500 440V372" stroke="#3b3036" stroke-width="9" stroke-linecap="round"/><path d="M500 262Q548 330 524 366Q500 394 476 366Q452 330 500 262Z" fill="${p.sun}"/><path d="M500 312Q520 342 511 362Q500 374 489 362Q480 342 500 312Z" fill="#fff6d8"/>`, glass: 0.4 },
};
function label(m, p, W, H, turn) {
  const kind = m.vessel || (VESSELS.find(([k]) => k === m.jar) || VESSELS.find(([, re]) => re.test(`${m.topic} ${m.jar}`)))[0], v = VESSEL[kind], [x, y, w, h] = v.label, cx = x + w / 2, style = turn % 3;
  const inside = /strawberr|jam|cherr|berr|tomato|wine/i.test(m.topic) ? '#a5243a' : /honey|oil|beer|cider|syrup|mustard/i.test(m.topic) ? '#d98a1f' : /pickle|pesto|mint|olive/i.test(m.topic) ? '#7d8f3a' : /peanut|chocolate|coffee/i.test(m.topic) ? '#6b4226' : C.mix(p.pop, p.paper, 0.15);
  const body = kind === 'can' ? p.pop : kind === 'bag' ? p.deep : kind === 'bottle' && /wine|oil|beer/i.test(m.topic) ? C.mix(p.deep, '#143323', 0.55) : kind === 'candle' ? C.mix(p.paper, '#ffffff', 0.45) : inside;
  const face = ['serif', 'black', 'tall'][style], word = style === 2 ? titleOf(m, true) : titleOf(m), ground = [p.paper, p.sun, p.deep][style], ink = [p.ink, p.ink, p.paper][style], full = kind === 'can', pic = h * (full ? 0.4 : m.thing ? 0.47 : 0.34), [from, wide] = v.round || [x, w];
  const small = under(m)[0], room = h - pic - (small ? 116 : 84), t = rows(word, { w: w - 84, h: Math.min(room, h * 0.4), most: 3, face, lead: 1.04, largest: full ? 128 : 88 }), top = y + pic + 36 + Math.max(0, (room - t.size * t.rows.length * 1.04) * 0.36), [title, end] = block(t, cx, top, ink, { face, lead: 1.04 });
  return `<radialGradient id="air" cx=".5" cy=".42" r=".8"><stop stop-color="${C.mix(p.paper, '#ffffff', 0.35)}"/><stop offset="1" stop-color="${C.mix(p.paper, p.sun, 0.34)}"/></radialGradient><linearGradient id="round"><stop stop-color="#000" stop-opacity=".42"/><stop offset=".16" stop-color="#000" stop-opacity=".08"/><stop offset=".3" stop-color="#fff" stop-opacity=".3"/><stop offset=".42" stop-color="#fff" stop-opacity="0"/><stop offset=".78" stop-color="#000" stop-opacity=".07"/><stop offset="1" stop-color="#000" stop-opacity=".48"/></linearGradient><filter id="soft" x="-.5" y="-2" width="2" height="5"><feGaussianBlur stdDeviation="22"/></filter><clipPath id="body"><path d="${v.body}"/></clipPath>`
    + `<rect width="${W}" height="${H}" fill="url(#air)"/><ellipse cx="500" cy="1078" rx="${w * 0.66}" ry="34" fill="${p.ink}" opacity=".45" filter="url(#soft)"/><path d="${v.body}" fill="${body}"/>${v.top(p)}`
    + `<g clip-path="url(#body)"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${ground}"/>${style === 1 ? `<rect x="${x}" y="${y + h - 46}" width="${w}" height="46" fill="${p.pop}"/>` : `<rect x="${x + 20}" y="${y + 18}" width="${w - 40}" height="${h - 36}" rx="${style ? 0 : 14}" fill="none" stroke="${style ? p.sun : p.ink}" stroke-width="3" opacity=".75"/>`}`
    + (full ? `<path d="M${x} ${y + h * 0.8}q${w * 0.25} -70 ${w * 0.5} -6t${w * 0.5} -26V${y + h}H${x}Z" fill="${style === 1 ? p.pop : p.sun}"/><path d="M${x} ${y + h * 0.88}q${w * 0.25} -60 ${w * 0.5} -6t${w * 0.5} -22V${y + h}H${x}Z" fill="${style === 1 ? p.deep : p.pop}"/>` : '')
    + (m.thing ? (style === 2 ? `<circle cx="${cx}" cy="${y + 40 + pic / 2}" r="${n1(pic * 0.46)}" fill="${p.sun}"/>` : '') + thing(m.thing, { x: cx - pic / 2, y: y + 34, w: pic, h: pic }) : rings(cx, y + 40 + pic / 2, pic * 0.42, 5, style === 1 ? p.pop : p.sun) + `<circle cx="${cx}" cy="${n1(y + 40 + pic / 2)}" r="${n1(pic * 0.06)}" fill="${p.pop}"/>`)
    + title + (small && end + 38 < y + h - 28 ? write(small.toUpperCase(), cx, end + 38, Math.min(22, (w - 100) / across(small.toUpperCase(), 'plain', 0.16)), legible(style === 2 ? p.sun : style ? p.ink : p.pop, ground), { gap: 0.16 }) : '')
    + `<rect x="240" y="100" width="520" height="1000" fill="url(#round)" opacity="${v.flat || 1}" transform="translate(${n1(from)} 0) scale(${n1((wide / 520) * 1000) / 1000} 1) translate(-240 0)"/></g>`;
}

/** A room that has no name of its own is furnished as a living room. */
function furnished(m) {
  const how = { ratio: SIZE.room[0] / SIZE.room[1], seed: m.wish, turn: m.turn || 0, tint: m.tint || 0 };
  return compose(m.wish, how) || compose(m.wish.replace(/\brooms?\b/i, 'living room'), how);
}
const SIZE = { poster: [1000, 1500], logo: [1500, 1000], label: [1000, 1200], room: [1536, 1024] };
/**
 * The sketch itself. @param m from mockWish, with turn (which layout) and tint (which colours)
 * @returns an SVG, or null for a room that he does not know how to furnish
 */
function sheet(m) {
  const [W, H] = SIZE[m.kind], turn = m.turn || 0;
  if (m.kind === 'room') {
    const known = furnished(m);
    return known?.sure || known?.room ? paint(known.script, { w: W, h: H, medium: 'paint', seed: `${m.wish} ${turn}` }).svg : null;
  }
  const p = palette(m), full = { ...m, word: m.name || titled(m.topic) || 'Your name', thing: thingIn(m.topic) || thingIn(m.name) };
  if (m.kind === 'poster') return page(W, H, POSTERS[turn % POSTERS.length](full, p, W, H) + grain(W, H));
  return page(W, H, m.kind === 'logo' ? logo(full, p, W, H, turn) : label(full, p, W, H, turn));
}

/** What the image model reads: the sketch is its layout, their words come before everything else. */
function paintPrompt(m) {
  const WHAT = {
    poster: `a finished, printable poster: ${STYLES.poster.how}`, logo: 'a finished brand sheet: the same mark and name, drawn with perfect geometry, shown large on the light ground and small on the other fields', label: 'a real product photograph: the same vessel with this label printed on it, studio light, true glass, metal or paper, shallow depth of field', room: 'a photograph for an interiors magazine of this room, with real materials, natural light and lived-in details',
  };
  const said = [m.kind === 'room' ? '' : m.name || titled(m.topic), ...(m.kind === 'room' ? [] : under(m))].filter(Boolean);
  return [`Turn picture 1, a rough layout sketch, into ${WHAT[m.kind]}`, `What was asked for: “${m.wish.replace(/[“”"]/g, "'")}”`, 'Keep the arrangement, the proportions and the colours of the sketch; replace its simple drawing with work of the highest quality.',
    said.length ? `The only lettering, spelled exactly: ${[...new Set(said)].map((s) => `“${s}”`).join(', ')}. No other words, dates, prices or logos.` : 'No text, letters or watermark.'].join('\n');
}

// ----------------------------------------------------------- in the studio ---
const OFFER = /Say “paint it” and OpenAI paints it for about/;
const NOUN = { poster: 'poster', logo: 'logo', label: 'label', room: 'room' };
const methods = {
  mockCost(m) { return this.maker.price({ ...commission(m.wish), n: 1, quality: 'medium', inputs: 1 }); },
  /** A free sketch on the board; with a key, the offer to have it painted, and what that costs. */
  mockUp(m, { signal, bill, onBegin = () => {}, change = '' } = {}) {
    const svg = sheet(m);
    if (!svg) return this.create(m.wish, { signal, bill, onBegin, hand: true });
    // What he cannot draw he says, rather than leave them looking for it.
    const without = m.kind === 'room' && !change ? furnished(m).missed : [], [w, h] = SIZE[m.kind], base = commission(m.wish), c = { ...base, n: 1, quality: 'medium', background: 'opaque', loose: false, size: FORMATS[m.kind === 'room' || m.kind === 'logo' ? 'landscape' : 'portrait'], format: m.kind === 'room' || m.kind === 'logo' ? 'landscape' : 'portrait', title: cap(m.name && m.kind !== 'room' ? `${m.name}, ${NOUN[m.kind]}` : base.title) };
    return this.work(async (stop, job) => {
      if (change && this.now) job.id = this.now.id;
      else this.wait(job, { ...c, size: [w, h] }, 'Bob is sketching it');
      onBegin(c);
      const image = await this.easel.picture({ src: svg, width: Math.round(w * 1.2), height: Math.round(h * 1.2) }, stop);
      if (!change) await this.watch(job.id, await this.easel.read({ src: image, most: 760 }, stop), stop, { ms: 2600 }).catch((e) => { if (stop.aborted) throw e; });
      if (stop.aborted) throw Object.assign(new Error('stopped'), { code: 'stopped' });
      this.keep({ c, image, mock: m, did: change || 'My sketch' }, { fresh: !change, id: job.id });
      return { ok: true, text: change ? '' : `Here’s a sketch.${without.length ? ` Not in it yet: ${without.slice(0, 3).join(', ')}.` : ''}${this.maker.model ? ` Say “paint it” and OpenAI paints it for about ${this.inCents(this.mockCost(m))}.` : ''}`, note: `On the board: your own free sketch of ${c.title}. "paint it", "another layout" and "other colours" work on it.` };
    }, { signal, bill, title: c.title }).catch((e) => ({ ok: false, text: e.message }));
  },
  inCents: (usd) => (usd < 1 ? `${Math.max(1, Math.round(usd * 100))} cents` : `$${usd.toFixed(2)}`).replace(/^1 cents$/, '1 cent'),
  mockIdeas({ mock }) {
    return [...(this.maker.model ? [{ id: 'paintit', label: `Paint it · about ${this.inCents(this.mockCost(mock))}`, say: 'paint it' }] : []), { id: 'layout', label: 'New layout', say: 'another layout' }, { id: 'tint', label: 'New colours', say: 'in other colours' }];
  },
  onMock(a, how) {
    const { mock: m } = this.version;
    if (a.what === 'layout') return this.mockUp({ ...m, turn: (m.turn || 0) + 1 }, { ...how, change: 'Another layout' });
    if (a.what === 'colours') return this.mockUp({ ...m, ...(a.colours?.length ? { colours: a.colours } : { colours: [], tint: (m.tint || 0) + 1 }) }, { ...how, change: 'Other colours' });
    if (a.what === 'name') return this.mockUp({ ...m, name: a.name }, { ...how, change: `“${a.name}”` });
    return this.paintMock(m, how);
  },
  /** The painted one. Their yes was given to a price that they have seen; the limits hold all the same. */
  paintMock(m, { signal, bill, onBegin = () => {} } = {}) {
    if (!this.reach()) return Promise.resolve(this.beyond());
    const { c, image } = this.version;
    return (async () => {
      if (!(await this.afford(this.mockCost(m), 'Painting it'))) return { ok: false, refused: true, text: 'Okay, I won’t.' };
      return this.work(async (stop, job) => {
        job.id = this.now.id;
        const title = 'OpenAI is painting it', making = this.making(c, { change: true });
        this.board.show({ id: job.id, kind: 'picture', title: c.title, image, waiting: { title, size: c.size }, actions: [], extra: { making } });
        onBegin({ ...c, doing: title });
        const sketch = await this.easel.picture({ src: image, width: c.size[0], height: c.size[1], type: 'image/jpeg', back: '#ffffff' }, stop);
        const made = await this.order(job, { ...c, prompt: paintPrompt(m), images: [sketch] }, { signal: stop, agree: this.again(c, 1) });
        this.keep({ c: { ...c, prompt: paintPrompt(m) }, image: made.image, usd: made.usd, did: 'Painted' });
        return { ok: true, text: 'Here it is.', note: `On the board: ${c.title}, painted after your sketch.` };
      }, { signal, bill, title: c.title });
    })().catch((e) => ({ ok: false, text: e.message, note: `It could not be painted: ${e.message}` }));
  },
};

module.exports = { OFFER, mockWish, aboutMock, sheet, paintPrompt, palette, thingIn, methods, SIZE };
