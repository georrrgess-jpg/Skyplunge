'use strict';
// Forty-odd ways of making a picture, each with what an artist would decide:
// material, light, colour, line, arrangement and background. `by` is the medium
// of our own painter (pic.js) that comes closest when no image model is used,
// `also` are further words people use for the style.
const S = {};
const add = (id, name, also, how, o = {}) => (S[id] = { id, name, also, how, by: 'paint', ...o });

// Painting
add('watercolour', 'watercolour', /water ?colou?rs?|aquarelle/, 'Watercolour on cold-pressed paper: transparent washes that bleed softly into each other, pigment gathering at the edges, a few crisp details painted last, white of the paper left for the lights. A limited harmony of three or four hues. The scene dissolves into loose paper towards the edges.', { by: 'watercolour' });
add('oil', 'oil painting', /oils?(?: paint(?:ing)?)?/, 'Oil on canvas: confident visible brushwork, thick paint in the lights and thin glazes in the shadows, rich deep colour, one clear direction of light, soft lost edges away from the centre of interest.');
add('gouache', 'gouache', /gouache/, 'Gouache illustration: opaque matt paint in clean simplified shapes, dry-brush texture at the edges, a warm light against cool shadows, a small considered palette.', { by: 'flat' });
add('acrylic', 'acrylic painting', /acrylics?/, 'Acrylic painting: bold opaque strokes, saturated clean colour, crisp layered edges, light canvas texture.');
add('impressionist', 'impressionist painting', /impressionis(?:t|m|tic)/, 'Impressionist painting in the open air: broken dabs of pure colour placed side by side, shimmering daylight, violet and blue in the shadows, form suggested rather than outlined.');
add('expressionist', 'expressionist painting', /expressionis(?:t|m|tic)/, 'Expressionist painting: daring non-natural colour, swirling directional strokes, strong contrast, feeling before accuracy.');
add('abstract', 'abstract painting', /abstract(?: art)?/, 'Abstract composition: a clear rhythm of large and small shapes, a restrained palette with one accent, layered translucent paint, generous empty space, no recognisable objects unless they were asked for.');
add('pastel', 'soft pastel', /(?:soft |chalk )?pastels?/, 'Soft pastel on toned paper: velvety blended masses, visible grain of the paper, a few firm strokes on top for light and accents, tender muted colour.', { by: 'pastel' });
add('ukiyoe', 'Japanese woodblock print', /ukiyo ?-?e|(?:japanese )?wood ?block(?: prints?)?/, 'Traditional Japanese woodblock print of the 1800s: flat areas of ink with graded skies, even flowing outlines, asymmetrical arrangement with a strong foreground, indigo, vermilion and soft ochre, faint grain of the wood.', { by: 'flat' });
add('botanical', 'vintage botanical plate', /(?:vintage )?botanical(?: plate| illustration| drawing)?/, 'Plate from a nineteenth-century natural history book: precise fine pen lines with delicate hand-tinted watercolour, the subject isolated on aged cream paper with details arranged around it, no lettering.', { by: 'watercolour', back: 'plain' });

// Drawing
add('pencil', 'pencil drawing', /pencil(?: (?:drawing|sketch))?|graphite/, 'Graphite pencil drawing on fine white paper: confident construction, varied line weight, patient cross-hatching and smooth shading, a full range from bright paper to deep black, only grey.', { by: 'pencil', quick: true });
add('colouredpencil', 'coloured pencil drawing', /colou?red pencils?|crayons?/, 'Coloured pencil drawing: layered visible strokes following the form, burnished highlights, warm and cool hues mixed in the shadows, texture of the paper.', { by: 'pastel' });
add('ink', 'ink sketch', /(?:pen and )?ink(?: (?:drawing|sketch|wash))?|pen sketch|line and wash|(?:black )?(?:line|outline) (?:drawing|sketch)/, 'Pen and ink sketch: lively lines that swell and thin, hatching for the shadows, plenty of untouched paper, details concentrated where the eye should rest. Black ink on warm white paper.', { by: 'ink', quick: true });
add('charcoal', 'charcoal drawing', /charcoal/, 'Charcoal drawing on textured paper: broad smudged masses, velvety blacks, lights lifted out with an eraser, dramatic single light, unfinished loose edges.', { by: 'pencil' });
add('lineart', 'minimal line art', /(?:minimal(?:ist)? )?line ?art|one[- ]line(?: drawing)?|continuous line|single line/, 'Minimal line art: one elegant continuous line of even weight, only the essential contours, no shading, wide empty background, deep ink on off-white.', { by: 'ink', back: 'plain', quick: true });
add('chalkboard', 'chalkboard drawing', /chalk ?board|black ?board|chalk(?: drawing)?/, 'Chalk drawing on a dark slate board: dusty broken strokes in white and a few soft colours, smudges, hand-drawn charm.', { by: 'chalk' });
add('childlike', "child's drawing", /(?:a |my )?(?:child|children|kid|toddler|preschooler)(?:'s|s') (?:drawing|painting|art|scribble)s?|like (?:a|my) (?:\w+ )?(?:child|kid|toddler)(?: \w+)? (?:would|did|drew|draws|made)(?: (?:it|draw|draw it|paint|paint it))?/, 'Drawing by a six-year-old in wax crayon on white paper: wobbly brave outlines, colour that strays over the lines, simple proud shapes, a strip of sky and a strip of grass, joyful and sincere.', { by: 'pastel' });
add('coloring', 'colouring page', /colou?ring(?: (?:page|book|sheet|picture))?|to colou?r in/, 'Page of a colouring book: clean closed black outlines of even thickness on pure white, large friendly shapes that are easy to colour, no grey, no shading, no fill, a little background scenery.', { by: 'colouring', format: 'portrait', quick: true });
add('sketch', 'sketch', /(?:rough |quick )?sketch(?:y|ed)?/, 'Quick expressive sketch: searching pencil and ink lines, light washes of tone, energy before finish, plenty of paper left.', { by: 'pencil', quick: true });

// Illustration
add('flat', 'flat illustration', /flat(?: (?:vector|design|illustration|style))?|vector(?: (?:art|illustration))?/, 'Modern flat vector illustration: simplified geometric shapes, no outlines, a cohesive palette of five colours with one accent, subtle two-tone shading, a clear silhouette, generous space.', { by: 'flat' });
add('isometric', 'isometric illustration', /isometric/, 'Isometric illustration: true thirty-degree projection without perspective, tidy little three-dimensional forms, three tones per colour for top, left and right, a soft single shadow, plain light background.', { by: 'flat', back: 'plain' });
add('lowpoly', 'low poly art', /low[- ]?poly/, 'Low poly render: faceted triangular planes with flat shading, clear light from one side, fresh graded colour, crisp silhouette.');
add('pixel', 'pixel art', /pixel(?:ated)?(?: art)?|8[- ]?bit|16[- ]?bit/, 'Pixel art: a coarse even grid with hard square pixels, no smoothing, a limited palette of about twenty-four colours, careful dithering, readable silhouette, like a beloved sixteen-bit game.', { by: 'flat', after: 'pixel' });
add('comic', 'comic', /comics?(?: (?:book|strip|panel|style))?|graphic novel|cartoons?(?: style)?/, 'Comic panel: bold confident ink outlines, spot blacks, expressive poses, flat colour with halftone dots in the shadows, a dynamic camera angle, no speech bubbles unless asked for.', { by: 'flat' });
add('anime', 'anime-style illustration', /anime(?:[- ](?:style|like))?|manga/, 'Hand-painted animation still: clean fine outlines on the figures, large expressive eyes, cel shading in two tones, luscious painted background with towering clouds and glowing light.');
add('storybook', 'storybook illustration', /story ?book|children'?s book|fairy ?tale|bedtime story/, 'Picture-book illustration: warm hand-painted textures, rounded friendly characters with a clear feeling, cosy light, small discoveries in the background, gentle harmonious colour.');
add('papercut', 'paper cut art', /paper ?-?cut(?:s|out)?(?: art)?|cut paper|layered paper|origami/, 'Layered paper cut-out: crisp shapes of coloured card stacked in depth, real soft shadows between the layers, visible paper fibre, a limited palette graded from near to far.', { by: 'papercut' });
add('linocut', 'linocut print', /lino(?:cut|leum)?(?: prints?)?|block print|woodcut/, 'Linocut print: bold carved shapes, lively gouge marks, strong play of black and white with one or two flat inks slightly out of register, texture of ink on paper.', { by: 'ink' });
add('stainedglass', 'stained glass window', /stained[- ]glass(?: window)?|mosaic/, 'Stained glass window: jewel-coloured panes divided by dark lead lines, light shining through from behind, slight ripples and bubbles in the glass, ornamental border.', { by: 'neon' });
add('embroidery', 'embroidery', /embroider(?:y|ed)|cross[- ]?stitch|needlework/, 'Hand embroidery on natural linen: satin stitch, long and short stitch and small knots, sheen of the thread, the subject centred, fabric softly lit from the side so that every thread is raised.');
add('clay', 'clay render', /clay(?:mation| render)?|plasticine|3d (?:render|cartoon|character|style)|3d/, 'Charming three-dimensional clay render: rounded handmade forms with faint fingerprints, matt material, soft studio light from the upper left, gentle shadow on a plain pastel ground, shallow depth.');
add('graffiti', 'graffiti', /graffiti|street art|spray[- ]paint(?:ed)?|mural/, 'Street mural in spray paint: bold outlines, vivid fades, drips and overspray, energetic shapes filling the wall, texture of the bricks showing through.');
add('popart', 'pop art', /pop[- ]art/, 'Pop art: flat screaming colour in unexpected pairs, heavy black contours, enlarged halftone dots, a plain bright background, the subject cropped large.', { by: 'flat', after: 'halftone' });
add('neon', 'neon', /neon(?: (?:sign|art|glow|lights?))?|synth ?wave|cyber ?punk/, 'Glowing neon: luminous magenta, cyan and violet light against deep night blue, reflections on wet surfaces, haze, strong silhouettes.', { by: 'neon' });

// Design
add('poster', 'poster', /posters?|flyer|movie poster/, 'Poster by a master designer: one striking central image readable from across the street, dramatic scale, a palette of three or four colours, strong silhouette, calm area for lettering, print grain.', { by: 'flat', format: 'portrait' });
add('retroposter', 'retro travel poster', /(?:retro|vintage)(?: travel)? posters?|travel posters?/, 'Vintage travel poster of the 1930s: simplified monumental shapes in flat screen-printed colour, long graded skies, sunlit warmth against cool shadow, grand sense of place, narrow cream border.', { by: 'flat', format: 'portrait' });
add('artdeco', 'art deco', /art[- ]deco/, 'Art deco design: stately symmetry, fans, sunbursts and stepped forms, fine parallel gold lines on deep navy and black, stylised elegant figures, lacquer-like finish.', { by: 'flat', format: 'portrait' });
add('artnouveau', 'art nouveau', /art[- ]nouveau/, 'Art nouveau design: long whiplash curves, flowing hair and plants, ornamental frame of flowers, muted gold, sage and rose, elegant contour of varying weight.', { format: 'portrait' });
add('bauhaus', 'bauhaus design', /bauhaus|swiss(?: design)?|geometric(?: (?:art|design))?/, 'Bauhaus composition: circles, squares and bars in exact balance, red, blue, yellow, black and warm white, strict grid with one daring diagonal, visible paper grain.', { by: 'flat' });
add('logo', 'logo', /logos?|brand ?mark|emblem|badge/, 'Original professional logo: one simple memorable mark built from clean geometry, balanced positive and negative space, two or three solid colours, recognisable at thumbnail size, flat, no gradient, no mock-up, single centred design with generous clear space.', { by: 'flat', format: 'square', back: 'none' });
add('icon', 'icon', /(?:app )?icons?/, 'Single app icon: one bold simplified object, centred, smooth rounded forms, a fresh two-colour harmony with subtle depth, instantly readable when tiny, even clear space around it.', { by: 'flat', format: 'square', back: 'none' });
add('lineicon', 'line icon', /(?:line|outline) icons?/, 'Line icon: one even stroke with round ends, simple geometry on a square grid, no fill, no shading, consistent gaps, single dark colour.', { by: 'ink', format: 'square', back: 'none' });
add('sticker', 'sticker', /stickers?|decals?/, 'Die-cut sticker with a thick white border of even width all along the outline and a soft drop shadow: one cheerful subject with a clear silhouette, bold clean shapes, simple shading, nothing around it.', { by: 'flat', format: 'square', back: 'none' });
add('emoji', 'emoji', /emojis?|emoticons?/, 'Emoji-like character: one round glossy object with an unmistakable expression, soft gradients, gentle top light, very few details, centred.', { format: 'square', back: 'none' });
add('pattern', 'seamless pattern', /(?:seamless )?(?:patterns?|textile|wrapping paper)/, 'Seamless repeating pattern that tiles perfectly on all sides: motifs of three sizes scattered evenly at changing angles, no obvious rows, harmonious palette of five colours on a flat ground.', { by: 'flat', format: 'square' });
add('infographic', 'visual explainer', /visual explainer/, 'Clean visual explanation: one clear idea at a time, simple consistent pictograms, strong order from left to right, ample white space.', { by: 'flat' });

// Photography and technical
add('photo', 'photo', /photos?(?:graph(?:ic|y|s)?)?(?:[- ]?(?:like|realistic|real))?|photo ?-?realis(?:tic|m)|realistic(?: photo)?|life ?like/, 'Natural photograph: believable materials with small imperfections, real light with a clear source and soft fall-off, true colour, a considered viewpoint at eye level, 50 mm lens look, focus on the subject and gentle blur behind.');
add('cinematic', 'cinematic photo', /cinematic|(?:movie|film) (?:still|scene|look)/, 'Still from a feature film: wide framing, motivated light with deep shadows, haze that shows the light, subtle teal and amber grade, shallow focus, fine film grain, a moment that hints at a story.', { format: 'wide' });
add('product', 'product photo', /product (?:photo|shot|photography|picture)s?|studio (?:photo|shot)/, 'Commercial product photograph: the object as hero on a seamless softly graded background, large soft light from the side with a crisp rim, precise reflections, honest materials, a grounded soft shadow.', { back: 'plain' });
add('portraitphoto', 'portrait photo', /headshot|portrait photo(?:graph)?/, 'Portrait photograph: soft window light from one side, catchlights in the eyes, natural skin texture, 85 mm look, calm blurred background.', { format: 'portrait' });
add('blueprint', 'blueprint', /blue ?prints?/, 'Blueprint: fine white and pale blue drafting lines on deep blue paper, exact front view with construction lines and tidy unlabelled dimension marks, faint grid.', { by: 'blueprint' });
add('technical', 'technical illustration', /(?:technical|engineering|patent|exploded|cutaway|scientific)(?: (?:illustration|drawing|view|diagram))?/, 'Technical illustration: exact clean line work with subtle tonal shading, cutaway or exploded parts along clear axes, logical order, neutral light background, no lettering unless asked for.', { by: 'ink', back: 'plain' });
add('fantasy', 'fantasy art', /fantasy(?: (?:art|painting))?|epic|concept art/, 'Epic concept painting: vast scale with a tiny figure or landmark for size, layered depth in the air, a dramatic break of light, rich painterly detail near the centre of interest and calm elsewhere.');
add('vintage', 'vintage illustration', /vintage(?: (?:illustration|style|look))?|retro(?: style)?/, 'Mid-century printed illustration: simplified lively shapes, slightly faded warm inks, coarse print grain, charming hand lettering only if asked for.', { by: 'flat' });
add('minimal', 'minimalist illustration', /minimal(?:ist|istic|ism)?/, 'Minimalist illustration: one subject reduced to its essential shapes, wide calm empty space, two or three quiet colours, perfect balance.', { by: 'flat', back: 'plain' });
add('illustration', 'illustration', /illustrations?|digital (?:art|painting)/, 'Polished editorial illustration: strong clear silhouette, painterly texture within clean shapes, an expressive limited palette with one accent, thoughtful light from one side, foreground, middle and distance.');

// The more exact words come first: "pop art poster", "product photo", "line icon".
const ORDER = ['childlike', 'retroposter', 'lineicon', 'lineart', 'portraitphoto', 'product', 'cinematic', 'colouredpencil', 'coloring', 'chalkboard', 'stainedglass', 'watercolour', 'ukiyoe', 'botanical', 'papercut', 'linocut', 'pixel', 'lowpoly', 'isometric', 'popart', 'artdeco', 'artnouveau', 'bauhaus', 'comic', 'anime', 'storybook', 'embroidery', 'clay', 'graffiti', 'neon', 'charcoal', 'pencil', 'ink', 'gouache', 'acrylic', 'impressionist', 'expressionist', 'abstract', 'pastel', 'oil', 'blueprint', 'technical', 'sticker', 'emoji', 'logo', 'icon', 'pattern', 'infographic', 'photo', 'fantasy', 'flat', 'vintage', 'poster', 'minimal', 'sketch', 'illustration'];

/** The style the words ask for, with the place where they say it. */
function findStyle(text) {
  const t = String(text).toLowerCase();
  for (const id of ORDER) {
    const s = S[id], m = new RegExp(`\\b(?:${s.also.source})\\b`).exec(t);
    if (!m) continue;
    // "An icon of oil" and "a photo of a comic book": what stands after "of" is the subject, up to a comma.
    const of = t.search(/(?<!\bstyle )\bof\b/);
    if (of >= 0 && m.index > of && !/,\s*(?:\w+ )?$/.test(t.slice(0, m.index)) && !/\b(?:in|as|style|like)\b/.test(t.slice(of, m.index + m[0].length + 7))) continue;
    if (id === 'oil' && !/paint|\bin oils?\b|on canvas/.test(t)) continue;
    if (id === 'neon' && /neon (?:green|pink|blue|yellow|orange)/.test(t)) continue;
    return { ...s, said: m[0], at: m.index };
  }
  return null;
}

module.exports = { STYLES: S, findStyle, ORDER };
