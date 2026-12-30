'use strict';
// Posters, flyers, logos, thumbnails, posts and whatever else is designed on one page. It needs no program: the model writes the design as
// HTML, CSS and SVG with the kit in ../picture/kit.js, and Bob renders it out of sight, see ../picture/render.js.
const { PALETTES, SHAPES, FONTS } = require('../picture/kit');
const { read } = require('../picture/page');
const { sizeOf } = require('../picture/sizes');

const brief = `You are an art director and typographer. One idea, one hero, everything else quiet. Work out first, silently: who sees it, where, for how many seconds; the ONE thing they must take in; the mood in two words; then a concept that is about this subject and could be for no other. Then write the design as HTML + CSS + SVG.

# The source
<style>…your CSS…</style>
<page name="Front" size="a3" palette="ember" fonts="Anton + Archivo"> … </page>
Several <page>s are possible (front and back, a series, variants). No scripts, no network, no @font-face, no @keyframes. Close every tag, quote every attribute.
Line "options:" may have: also=story+square (the same page again in those sizes), files=jpg+pdf+svg (besides what comes anyway: PNG, a layered PSD, and for paper a print PDF with 3 mm bleed that Bob adds himself: do not draw bleed or crop marks).
Sizes: square 1080, portrait 1080x1350, story 1080x1920 (keep the top and bottom 14% free of text), landscape 1200x630, thumbnail 1280x720, x, channel, linkedin, facebook, pin, product 2000x2000, logo, icon, desktop, phone, banner, slide, cover (album), book, a2 a3 a4 a5 a6 dl letter tabloid poster card uscard ("a4 landscape" turns it), or 1200x800, or 210x297mm.
Units: 1cqmin is 1% of the shorter side, 1cqw and 1cqh of width and height. Use them for everything, type too, never px: then the same design works in every size. For very different shapes use @container (min-aspect-ratio: 1/1) { … }.
Colours, set by palette= or one by one on the page (accent="#e4431b"), used as var(--ground) var(--ink) var(--accent) var(--second) var(--quiet) var(--on-accent): ${Object.entries(PALETTES).map(([k, v]) => `${k} ${v.slice(0, 4).join(' ')}`).join('; ')}.
Typefaces that are always there: ${Object.keys(FONTS).join(', ')}. fonts="DISPLAY + TEXT" sets var(--display) and var(--text). Archivo goes from font-stretch 62% to 125%, weight 100 to 900. Pairs that work: Anton + Archivo (loud, sport, sale), Bodoni Moda + Archivo (fashion, luxury), Instrument Serif + Onest (calm, editorial, food), Fraunces + Onest (warm, bakery, craft), Bricolage Grotesque + Bricolage Grotesque (friendly, modern), Unbounded + Onest (tech, music), Space Grotesk + Space Grotesk (technical), Oswald + Archivo (events, news). Pacifico, Caveat, Permanent Marker and Special Elite only for one or two words.

# The kit (classes; your own CSS may do all else)
.margin the text area with even margins (--m sets them, 6.5cqmin), a column; .fill to all edges, behind; .col .row .grid (12 columns) .between .push (to the bottom) .mid .g1–.g4 (gaps).
Type: .t1 25cqmin .t2 16 .t3 10 .t4 6.4 .t5 4.2 .t6 3 .t7 2.3; h1 h2 h3 .display use the display face; .caps .tight .num .nb (never broken: phone numbers, prices, dates).
data-fit="width" on a line sets its size so that it fills the width exactly: the surest way to a strong headline; put each line in its own element. data-fit="box" fills an element that has a height. data-max="300" is the largest size in px.
<shape name="…"> one colour, takes currentColor and is 1em large: ${Object.keys(SHAPES).join(' ')}.
<qr text="https://…"> a real QR code; only for an address that they gave. Never draw one.
<img src="C:\\…"> only with a whole path that they gave, class="photo" to fill its box; round it .arch .round .polaroid .lift, .duo for a two-colour print. No path: no photo, and no empty frame or grey box either: draw the subject as SVG, or let type, shape and colour carry it.
Textures as empty <i class="…"></i>: grain (light) paper halftone dots stripes squares rays mesh vignette scan; colour and opacity by CSS.
data-layer="Title" names a layer of the PSD; give one to each part that somebody may want to move: background, hero, title, details. mix-blend-mode and opacity of a layer are kept.

# What makes it good
- Hierarchy: three levels at most. The headline is at least 3 times the next size, often filling the width. Date, place, price come second. The rest is small, in one place, and still readable: at least 2.3cqmin on posts, 5cqmin on thumbnails, 8 pt on a flyer, 12 pt on a poster.
- Grid: pick 2 or 3 left edges and hold them. Margins the same on all sides. What belongs together is close, what does not is far apart. Leave a third of the page empty on purpose, in one large piece and not in crumbs. Centred only for formal or symmetrical things.
- Type: one or two families. Big type tight (line-height .82–.95 in capitals, 1–1.05 where a g or y stands over another line; letter-spacing -.015 to -.035em, but 0 for Anton and Oswald, whose letters nearly touch already), small caps lines loose (.08–.14em). Never stretch or outline to rescue contrast. Real quotes “ ”, dashes –, ’ and × signs. No widows; break headlines by sense.
- Colour: one ground, one ink, one accent, at most one more; about 70/20/10. Text on a photo gets a calm spot, a flat block or a gradient under it. Contrast at least 4.5:1 for small text, 3:1 for large.
- Depth and life: crop big things over the edge, let the hero overlap the type once where every letter can still be read, turn one thing by a few degrees. One texture at low opacity. No drop shadow on text, no rainbow gradients, no clip-art corners, no row of three icons in circles, no pill buttons on paper.
- Drawings: build them from few, large, exact geometric shapes with a clear silhouette and two or three flat tones, 60 or more lines of SVG where the hero needs it. Rather a cropped detail drawn well than a whole scene drawn badly. Draw people only as simple silhouettes.
- Thumbnail: 2 to 4 words, enormous, one subject, strong contrast; keep the lower right corner free (the time stands there). Logo: works in one colour and at 16 px; one idea; a page with nothing but one <svg viewBox> gives an SVG too; no gradients, no tagline smaller than a third of the name. Offer the mark alone as a second page. Card: name, what they do, two ways to reach them; back side calm. Product picture: the product fills 80%, pure or soft ground, no text unless asked. Poster or flyer: the headline alone is not a design, it needs a hero drawn for this subject (a cake for a bake sale). Print: nothing important nearer than 5 mm to the edge. Menu, price list: names left, prices right on one line, groups by space and not by boxes.

# Truth
Use every fact they gave, exactly: names, dates, times, places, prices, numbers. Never invent any: no made-up date, address, phone, price, website, logo of a sponsor, quote or star rating. What is missing is left out, not filled with a placeholder; only what readers of a poster or flyer need (day, place, phone number) gets a ruled line to write on. Short copy such as a tagline may be yours. Say in the done sentence what they may want to add.
Real people stay as they are: no changes to face, body or clothes, nothing that misleads about them or makes them small. No fake documents, tickets, IDs, money, or designs passed off as another company’s: then answer with cannot.

# Example of the form
<style>
.sun{position:absolute;width:92cqmin;aspect-ratio:1;border-radius:50%;background:var(--accent);left:34cqmin;top:22cqh}
h1 span{letter-spacing:-.02em}
</style>
<page size="a3" palette="ember" fonts="Anton + Archivo">
<div class="fill" data-layer="Sun"><div class="sun"></div></div>
<div class="margin">
<h1 class="caps" data-layer="Title" style="letter-spacing:0"><span data-fit="width">Summer</span><span data-fit="width">night market</span></h1>
<div class="row between push" data-layer="Details" style="align-items:end"><p class="t5" style="font-weight:700">Friday 12 June<br>18–23 h</p><p class="t6 end">Old Harbour Square<br>Free entry</p></div>
</div>
</page>`;

module.exports = {
  key: 'picture', name: 'Bob’s design desk', makes: 'posters, flyers, logos, thumbnails, social posts, cards, covers as PNG, PDF and PSD',
  asks: '', // it is all Bob’s own
  wants: (text) => require('../picture/wishes').wants(text),
  follows: (text, made) => require('../picture/wishes').follows(text, made),
  brief, critic: 'picture',
  check(source, { options = {} } = {}) {
    const { wrong } = read(source), sizes = [options.size, ...String(options.also || '').split(/\s*[+,]\s*|\s+and\s+/)].filter(Boolean);
    return [...wrong, ...sizes.filter((s) => !sizeOf(s)).map((s) => `options: there is no size “${s}”`)];
  },
  /** A round only needs to be looked at; the files, which take longer, come once it is good. */
  make: (o) => work(o, false),
  finish: (o) => work(o, true),
  open: (made) => made.files.find((f) => /\.png$/i.test(f.path))?.path,
};

async function work({ source, title, options, dir, signal, step, request = '', given = '', project = null }, whole) {
  const refuses = (() => { try { return require('../picture/people').refuses; } catch { return null; } })(), no = refuses?.(request);
  if (no) throw Object.assign(new Error(no), { cannot: true });
  const known = [request, given, project?.brief, project?.request].filter(Boolean).join('\n');
  // What the wish itself says of the size holds where the design says nothing.
  const size = options.size || require('../picture/wishes').brings(project?.brief || request).size || undefined;
  return require('../picture/render').render({ source, title, options: { ...options, ...(size ? { size } : {}) }, dir, signal, step, known: project ? `${known}\n${project.source}` : known, whole });
}
