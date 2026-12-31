'use strict';
// Posters, flyers, logos, thumbnails, posts and whatever else is designed on one page. It needs no program: the model writes the design as
// HTML, CSS and SVG with the kit in ../picture/kit.js, and Bob renders it out of sight, see ../picture/render.js.
const { late } = require('../../late');
const { PALETTES, SHAPES } = require('../picture/kit');
const { read } = late(() => require('../picture/page'));
const { sizeOf } = require('../picture/sizes');
const { list } = late(() => require('../pictures'));

// The palettes in words: a model chooses by them as well as by their figures, at a third of the tokens.
const TONES = {
  ember: 'cream, dark brown, fire red, amber', midnight: 'night blue, pale lilac, pink, periwinkle', forest: 'parchment, dark green, leaf green, ochre', sea: 'mist, deep navy, teal, coral',
  mono: 'off-white, black, black, grey', ink: 'black, off-white, yellow, orange red', clay: 'sand, dark brown, terracotta, olive', candy: 'blush, plum, hot pink, turquoise', lemon: 'bright yellow, black, black, red',
  grape: 'deep purple, white, golden, magenta', ice: 'icy white, navy, strong blue, sky blue', sage: 'pale green, near black, sage, tan', noir: 'warm black, cream, gold, wine red', cobalt: 'cobalt blue, white, yellow, pink',
};

const brief = `You are an art director and typographer. One idea, one hero, everything else quiet. Settle first, silently: who sees it, where, for how many seconds; the ONE thing they must take in; a concept that could be for no other subject. The source is HTML + CSS + SVG.

# The source
<style>
.sun{position:absolute;width:92cqmin;aspect-ratio:1;border-radius:50%;background:var(--accent);left:34cqmin;top:22cqh}
</style>
<page size="a3" palette="ember" fonts="Anton + Archivo">
<div class="fill" data-layer="Sun"><div class="sun"></div></div>
<div class="margin">
<h1 class="caps" data-layer="Title" style="letter-spacing:0"><span data-fit="width">Summer</span><span data-fit="width">night market</span></h1>
<div class="row between push" data-layer="Details" style="align-items:end"><p class="t5" style="font-weight:700">Friday 12 June<br>18–23 h</p><p class="t6 end">Old Harbour Square<br>Free entry</p></div>
</div>
</page>
Several <page name="Front">s are possible (front and back, a series, variants). No scripts, network, @font-face or @keyframes. Close every tag, quote every attribute. Write short: the kit below before CSS of your own, <use href="#id"> or <pattern> for what repeats.
Line "options:" may have also=story+square (the same page again in those sizes) and files=jpg+pdf+svg (PNG and a layered PSD come anyway, for paper a print PDF too).
Sizes: square 1080, portrait 1080x1350, story 1080x1920 (top and bottom 14% free of text), landscape 1200x630, thumbnail 1280x720, x, channel, linkedin, facebook, pin, product 2000x2000, logo, icon, desktop, phone, banner, slide, cover (album), book, a2 a3 a4 a5 a6 dl letter tabloid poster card uscard ("a4 landscape" turns it), or 1200x800, or 210x297mm.
Units: 1cqmin is 1% of the shorter side, 1cqw and 1cqh of width and height. Use them for everything, type too, never px. For very different shapes @container (min-aspect-ratio: 1/1) { … }.
Colours by palette=, or one by one on the page (accent="#e4431b"), always used as var(--ground) var(--ink) var(--accent) var(--second) var(--quiet) var(--on-accent). Palettes, as ground, ink, accent, second: ${Object.keys(PALETTES).map((k) => `${k} (${TONES[k]})`).join(', ')}.
fonts="DISPLAY + TEXT" sets var(--display) and var(--text): Anton + Archivo (loud, sport, sale), Bodoni Moda + Archivo (fashion, luxury), Instrument Serif + Onest (calm, editorial, food), Fraunces + Onest (warm, craft), Unbounded + Onest (tech, music), Oswald + Archivo (events, news); with themselves Bricolage Grotesque (friendly, modern), Space Grotesk (technical), Lexend, Nunito, JetBrains Mono; Pacifico, Caveat, Permanent Marker, Special Elite for one or two words. No others. Archivo goes from font-stretch 62% to 125%, weight 100 to 900.

# The kit (classes)
.margin the text area with even margins (--m sets them, 6.5cqmin), a column; .fill to all edges, behind; .col .row .grid (12 columns) .between .push (to the bottom) .mid .end .g1–.g4 (gaps).
Type: .t1 25cqmin .t2 16 .t3 10 .t4 6.4 .t5 4.2 .t6 3 .t7 2.3; h1 h2 h3 .display use the display face; .caps .tight .num .nb (never broken: phone numbers, prices, dates).
data-fit="width" makes a line fill the width exactly: the surest way to a strong headline; each line in its own element. data-fit="box" fills an element that has a height. data-max="300" is the largest size in px.
<shape name="…"> one colour, takes currentColor and is 1em large: ${Object.keys(SHAPES).join(' ')}.
<img src="C:\\…"> only with a whole path that they gave, class="photo" to fill its box; .arch .round .polaroid .lift round it, .duo prints it in two colours. No path:
<draw of="brown dog"> a finished drawing (animals, food, vehicles, houses, people), <photo of="night market Hanoi"> a free photograph; your CSS sets size and place. Else SVG, or type alone.
<qr text="https://…"> a real QR code; only for an address that they gave, never drawn.
Textures as empty <i class="…"></i>: grain (light) paper halftone dots stripes squares rays mesh vignette scan; colour and opacity by CSS.
data-layer="Title" names a layer of the PSD: background, hero, title, details, whatever somebody may want to move.

# What makes it good
- Three levels at most: the headline at least 3 times the next size; date, place, price; the rest small, in one place, at least 2.3cqmin.
- Hold 2 or 3 left edges. Leave a third of the page empty on purpose, in one large piece. Centred only for formal or symmetrical things.
- One or two families. Big type tight: line-height .82–.95 in capitals, 1–1.05 where a g or y stands over another line; letter-spacing -.015 to -.035em, but 0 for Anton and Oswald, whose letters nearly touch already; small caps lines loose (.08–.14em). Never stretch or outline to rescue contrast. Real “ ” – ’ ×. No widows.
- One ground, one ink, one accent, at most one more, about 70/20/10. Contrast 4.5:1 for small text, 3:1 for large.
- Crop big things over the edge, let the hero overlap the type once where every letter can still be read, turn one thing by a few degrees. One texture at low opacity. No drop shadow on text, rainbow gradients, clip-art corners, rows of three icons in circles, pill buttons on paper.
- Draw with few, large, exact geometric shapes, a clear silhouette, two or three flat tones. Rather a cropped detail drawn well than a whole scene drawn badly.

# Truth
Use every fact they gave, exactly. Never invent a date, address, phone, price, website, sponsor, quote or star rating: what is missing is left out, no placeholder; only what readers of a poster or flyer need (day, place, phone number) gets a ruled line to write on. A short tagline may be yours. Say in the done sentence what they may want to add.
Real people stay as they are: no changes to face, body or clothes, nothing that misleads about them or makes them small. No fake documents, tickets, IDs, money, or designs passed off as another company’s: then answer with cannot.`;

// What only some wishes need, see `doing` in ../../parts/craft.js. Rather one too many than one missing, so each also knows the words of those who don't name it.
const more = [
  { when: /\b(?:posters?|flyers?|leaflets?|invit\w*|cards?|thumb ?nails?|menus?|stickers?|draw\w*|illustrat\w*|cartoons?|t-?shirts?|colou?ring)\b/i,
    get text() { return `# Drawings
<draw of="NAME colour flip" look="flat|paint|papercut|watercolour|ink|pencil">, such as of="horse white flip"; people: "woman red long hair", "man beard hat". ${list()}
One large drawing as the hero beats three small ones; nothing covers its face. class="badge" (price, date) is a round spot that is put into the emptiest corner by itself.` ; } },
  { when: /\b(?:posters?|placards?|plakat|flyers?|fliers?|leaflets?|handouts?|brochures?|pamphlets?|programmes?|invit\w*|save[- ]the[- ]dates?|certificates?|diplomas?|vouchers?|coupons?|tickets?|labels?|stickers?|signs?|post ?cards?|greeting cards?|(?:business|visiting|calling|name|place|gift|loyalty|table) (?:cards?|tags?)|bookmarks?|menus?|price ?lists?|banners?|roll[- ]?ups?|bleed|cmyk|print\w*|paper|copy shop|frame[ds]?|hang\w*|walls?|doors?|windows?|fridge|notice ?boards?|lamp ?posts?|shop|stall|table|letter ?box\w*|give (?:out|away)|hand out|a[0-6]|dl|tabloid|letter size|cm|mm|inch(?:es)?|calendar|lost|missing|book|event|party|concert|festival|wedding|market|sale|fair|fete|fundraiser)\b/i,
    text: `# On paper
The headline alone is not a design: a poster or flyer needs a hero drawn for this subject (a cake for a bake sale). Small text at least 8 pt on a flyer, 12 pt on a poster. Nothing important nearer than 5 mm to the edge. The print PDF gets 3 mm bleed by itself: do not draw bleed or crop marks, only let what touches the edge run to it.` },
  { when: /\b(?:logos?|logotype|icons?|favicon|brand\w*|emblem|badge|crest|coat of arms|monogram|wordmark|symbol|mark|signet|profile (?:picture|image|photo)|avatar|stamp|seal|(?:my|our|the|a) (?:company|start-?up|band|club|team|firm|channel|app))\b/i,
    text: `# Logo, icon
One idea; works in one colour and at 16 px; no gradients, no tagline smaller than a third of the name. A page with nothing but one <svg viewBox> gives an SVG too. Offer the mark alone as a second page.` },
  { when: /\b(?:thumb ?nails?|you ?tube|video|twitch|stream\w*|vlog|episode|channel|let'?s play|podcast)\b/i,
    text: `# Thumbnail
2 to 4 words, enormous, nothing under 5cqmin, one subject, strong contrast. The lower right corner stays free, as the time stands there.` },
  { when: /\b(?:calendars?|planners?|month(?:s|ly)?|january|february|march|april|june|july|august|september|october|november|december)\b/i,
    text: `# Calendar
<month of="2027-03" marks="14,25"> is a whole month, its days worked out by the PC; never write them yourself. font-size sets its size, start="monday" or "sunday" its first day, class="boxes" gives each day a box to write in (it fills the height that you give it). A year is twelve of them in a grid, 3 or 4 across.` },
  { when: /\bcards?\b/i,
    text: `# Business card
Name, what they do, two ways to reach them; the back side calm.` },
  { when: /\b(?:products?|shop|store|sell\w*|amazon|etsy|e-?bay|packag\w*|catalog(?:ue)?|listing|advert\w*|ads?|sale|merch)\b/i,
    text: `# Product picture
The product fills 80%, on a pure or soft ground, no text unless asked.` },
  { when: /\b(?:menus?|price|prices|pric(?:e ?list|ing)|food|drinks?|dishes|restaurant|caf[eé]|coffee|bar|pizz\w+|cocktails?|bakery|salon|schedule|timetable|line-?up|programme|agenda|list|table)\b/i,
    text: `# Menu, price list, schedule
Names left, prices or times right on one line, groups by space and not by boxes.` },
  { when: /\b(?:photos?|photographs?|pictures? of|(?:my|our|this|these|the|his|her) (?:pictures?|images?)|images?|selfies?|portraits?|snapshots?|background)\b|\.(?:jpe?g|png|webp|heic)\b|[a-z]:\\/i,
    text: `# With a photo
Text on it gets a calm spot, a flat block or a gradient under it. mix-blend-mode and opacity of a layer are kept in the PSD.` },
];

module.exports = {
  key: 'picture', name: 'Bob’s design desk', makes: 'posters, flyers, logos, thumbnails, social posts, cards, covers as PNG, PDF and PSD',
  asks: '', // it is all Bob’s own
  wants: (text) => require('../picture/wishes').wants(text),
  follows: (text, made) => require('../picture/wishes').follows(text, made),
  brief, more, critic: 'picture', paths: true,
  prepare: ({ ctx }) => ({ ctx }), // for free photographs, see ../pictures.js
  check(source, { options = {} } = {}) {
    const { wrong } = read(source), sizes = [options.size, ...String(options.also || '').split(/\s*[+,]\s*|\s+and\s+/)].filter(Boolean);
    return [...wrong, ...sizes.filter((s) => !sizeOf(s)).map((s) => `options: there is no size “${s}”`)];
  },
  /** A round only needs to be looked at; the files, which take longer, come once it is good. */
  make: (o) => work(o, false),
  finish: (o) => work(o, true),
  open: (made) => made.files.find((f) => /\.png$/i.test(f.path))?.path,
};

async function work({ source, title, options, dir, signal, step, request = '', given = '', project = null, ready = null, ask = null }, whole) {
  const refuses = (() => { try { return require('../picture/people').refuses; } catch { return null; } })(), no = refuses?.(request);
  if (no) throw Object.assign(new Error(no), { cannot: true });
  const known = [request, given, project?.brief, project?.request].filter(Boolean).join('\n');
  // What the wish itself says of the size holds where the design says nothing.
  const size = options.size || require('../picture/wishes').brings(project?.brief || request).size || undefined;
  return require('../picture/render').render({ source, title, options: { ...options, ...(size ? { size } : {}) }, dir, signal, step, known: project ? `${known}\n${project.source}` : known, whole, ctx: ready?.ctx, ask });
}
