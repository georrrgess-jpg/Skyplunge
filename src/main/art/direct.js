'use strict';
// The art director. Turns a few spoken words into the commission an artist
// would want: subject, use, arrangement, light, material, colour, lettering and
// format. All on this machine, without asking a model. What the user said
// always comes first and is passed on in their own words.
const { STYLES, findStyle } = require('./styles');

// Sizes that image models accept: edges in steps of 16, at least 655,360 pixels.
const FORMATS = {
  landscape: [1536, 1024], portrait: [1024, 1536], square: [1024, 1024],
  wide: [1536, 864], tall: [864, 1536], banner: [1536, 512],
};
// What it is for: [words, format, how to arrange it, the phrase names a use and not a subject]
const USES = [
  ['phone', /(?:(?:phone|mobile|iphone|android) (?:wallpaper|background|lock ?screen)|lock ?screen)/, 'tall', 'Wallpaper for a phone: calm upper third behind the clock, the subject in the lower half.'],
  ['wallpaper', /(?:(?:desktop|computer|screen|pc|laptop) )?(?:wallpapers?|(?:desktop|screen|computer) ?backgrounds?)/, 'wide', 'Desktop wallpaper: large quiet areas, the left side calm behind icons, nothing important along the bottom edge, not too bright.'],
  ['slides', /(?:slides?|presentations?|power ?point|keynote|deck|talk)/, 'wide', 'For a presentation slide: the subject on the right, a calm even area on the left where a title can stand.'],
  ['banner', /(?:(?:web(?:site)?|email|youtube|linkedin|twitter|facebook) )?(?:banner|header|cover (?:photo|image|picture))/, 'banner', 'Wide banner: the subject at one third, calm on the other side, nothing important near the edges.'],
  ['story', /(?:(?:instagram|insta|snapchat|facebook|tik ?tok) (?:story|stories|reel)|story format)/, 'tall', 'Tall social story: one bold idea in the middle, calm at the top and bottom.'],
  ['post', /(?:(?:instagram|insta|facebook|social media|linkedin) (?:post|picture|image)s?|instagram)/, 'square', 'Social media post: stops the thumb, one bold idea, readable at small size.'],
  ['avatar', /(?:avatar|profile (?:picture|photo|pic|image)|pfp)/, 'square', 'Profile picture: one centred head or mark that still works inside a small circle.'],
  ['card', /(?:(?:birthday|greeting|christmas|thank[- ]you|valentine'?s?|get well|wedding|invitation|party|holiday|easter) )?(?:card|invitation|invite)/, 'portrait', 'Front of a greeting card: warm and festive, one clear motif, calm margin all round.'],
  ['book', /(?:book|album|magazine|cd) cover/, 'portrait', 'Cover: one striking idea, calm area in the upper part for a title.'],
  ['tshirt', /(?:t-? ?shirts?|hoodies?|mugs?|tote bags?) (?:design|print)s?/, 'square', 'Print design: self-contained motif with a clear outline, limited solid colours.', 'none'],
];
const MANY = /,? ?\b(?:in |with |and )?(?:a )?(two|three|four|five|six|couple|few|several|[2-6])(?: of)?(?: \w+)? (?:versions?|variations?|options?|variants?|alternatives?|ideas|drafts?|takes|choices)(?: of(?: it)?)?\b/i;
const SHAPES = [
  [/\b(?:square)\b/, 'square'], [/\b(?:portrait (?:format|orientation|mode)|vertical|upright|tall format)\b/, 'portrait'], [/\b(?:landscape (?:format|orientation|mode)|horizontal)\b/, 'landscape'],
  [/\b(?:widescreen|wide ?screen|panorama|panoramic|16 ?(?:by|:|x) ?9)\b/, 'wide'], [/\b(?:9 ?(?:by|:|x) ?16)\b/, 'tall'],
];
const NO_BACK = /\b(?:(?:with )?(?:a )?(?:transparent|see[- ]through|clear|no|without (?:a |any )?) ?(?:background|backdrop)|cut ?out|on its own background)\b/;
const BEST = /\b(?:best (?:possible )?(?:quality|one|version|you can)|(?:the )?best possible \w+|(?:highest|top|maximum|high|very high|really high|print) (?:quality|res(?:olution)?)|(?:very|really|super|extremely|highly|ultra) detailed|masterpiece|as good as (?:you can|possible)|your best)\b/;
const QUICK = /\b(?:quick(?:ly)?|rough|simple|fast|draft|doodles?|scribbles?)\b/;
const FREE = /\b(?:(?:keep it|for|make it) free|(?:without|don'?t|no) (?:spend(?:ing)?|cost(?:ing|s)?)(?: (?:any )?money)?|by (?:hand|yourself)|(?<!\b(?:draw|paint|sketch|me|of|like|with|and|for|about|show) )yourself|offline|free of charge)\b/;
// "Draw yourself", but not "draw a cat yourself"
const SELF = /(?<=\b(?:draw|paint|sketch|of|like|with|and|for|about|show|me) )yourself\b|\b(?:an? |your )?self[- ]portrait\b(?: of (?:yourself|bob)\b)?(?! of\b)/i;
const BOB = 'Bob is the assistant himself: a round glossy glowing ball without arms or legs, shading from warm orange at the top left through raspberry pink to violet at the bottom right, with a small friendly smile and two bright upright oval eyes. In any role he keeps this face and these colours and only wears what belongs to it.';
const COUNTS = { two: 2, three: 3, four: 4, 2: 2, 3: 3, 4: 4, couple: 2, few: 3, some: 3, several: 4, five: 4, six: 4 };

// Living artists and studios are not imitated: what is general about such a look is described instead.
// [name, look, a last name that others have too or that is an everyday word: it counts only after "in the style of", "like" or "by"]
const LOOKS = [
  [/banksy/, 'stencilled street art in black with a single red accent and dry wit'],
  [/(?:david )?hockney/, 'sunlit pools and gardens in flat bright acrylic colour with playful perspective'],
  [/(?:yayoi )?kusama/, 'surfaces covered in endless dots and organic repetition in two strong colours'],
  [/(?:takashi )?murakami/, 'glossy flat pop colour with crowds of cheerful flowers and thin outlines'],
  [/(?:studio )?ghibli|(?:hayao )?miyazaki/, 'gentle hand-painted animation with lush countryside, towering clouds and quiet wonder'],
  [/pixar|dreamworks/, 'warm three-dimensional family animation with big expressive eyes, soft light and rich textures'],
  [/disney/, 'classic hand-drawn family animation with graceful curves and glowing colour'],
  [/tim burton/, 'gothic whimsy with spindly shapes, spirals, stripes and moonlit gloom', /burton/],
  [/(?:greg )?rutkowski/, 'dramatic painterly fantasy with stormy light and loose visible brushwork'],
  [/(?:shepard )?fairey/, 'bold stencil poster in red, cream and navy with strong contrast'],
  [/kaws/, 'smooth cartoon-like toy figures in flat clean colour'],
  [/beeple/, 'surreal science-fiction scenes with immense scale and glowing haze'],
  [/quentin blake/, 'scratchy lively pen lines with loose splashes of watercolour'],
  [/(?:axel )?scheffler/, 'friendly picture-book animals with clean dark outlines and bright woodland colour'],
  [/oliver jeffers/, 'spare picture-book figures with stick legs, painterly skies and dry humour', /jeffers/],
  [/(?:annie )?leibovitz/, 'theatrical portrait with painterly backdrop and sculpted directional light'],
  [/(?:steve )?mccurry/, 'saturated travel portrait with an intense direct gaze'],
  [/gerhard richter/, 'photographic image softly dragged and blurred while the paint was wet', /richter/],
  [/damien hirst/, 'cool clinical grid of evenly spaced coloured dots', /hirst/],
  [/(?:jeff )?koons/, 'mirror-polished inflated shapes in candy colours'],
  [/junji ito/, 'dense uncanny black ink hatching with spirals', /ito/],
  [/eiichiro oda|one piece (?:manga|anime|comic|character|style)s?/, 'exuberant adventure comic with elastic figures and busy detail', /oda|one piece/],
  [/(?:matt )?groening|simpsons/, 'flat bright cartoon with round eyes and simple even outlines'],
  [/loish|(?:lois )?van baarle/, 'flowing stylised figures with glowing skin tones and sweeping hair'],
  [/sam ?does(?: ?arts)?|(?:ilya )?kuvshinov/, 'luminous stylised portrait with bold colour shadows'],
  [/alex ross/, 'heroic realistic gouache figures lit from below'],
];
// Long gone, part of everyone's heritage: their names may stand.
const MASTERS = /\b(?:bob ross|van gogh|gogh|monet|manet|degas|renoir|cezanne|cézanne|rembrandt|vermeer|da vinci|leonardo|michelangelo|raphael|botticelli|caravaggio|goya|turner|constable|hokusai|hiroshige|klimt|schiele|munch|seurat|gauguin|toulouse|mucha|beardsley|durer|dürer|bosch|bruegel|brueghel|titian|velazquez|velázquez|el greco|kandinsky|klee|mondrian|malevich|rousseau|friedrich|sargent|homer|whistler|doré|dore|rackham|potter|tenniel|audubon|morris|blake)\b/i;
// One of them painted on television, and what is meant is always the same picture.
const BOB_ROSS = [/\bbob ross\b/i, 'oil landscape painted wet into wet in one sitting: soft blended sky, misty snow-capped mountains cut in with a knife, happy little evergreens and bushes tapped in with the corner of a brush, still water with their reflection, warm and peaceful'];
// Names that are not of a person whose hand one could copy.
const NOT_THEM = /^(?:New|San|Santa|Los|Las|Saint|St|Mount|Mt|Lake|Great|North|South|East|West|Old|Big|Golden|Father|Mother|Mr|Mrs|King|Queen|Prince|Princess|Hong|Taj|Eiffel|Notre|Grand|Central|Times|Star|Ice|Art|Pop|United|Christmas|Harry Potter|Sherlock|Robin|Peter Pan|Super|Captain|The)\b|\b(?:City|Street|Park|Bridge|Tower|River|Island|Islands|Sea|Ocean|Beach|Mountain|Mountains|Valley|Castle|Palace|House|Claus|Christmas|Easter|Halloween|Day|Summer|Winter|Spring|Autumn|Wars|Trek|Kong|Mahal|Age|Era|Nouveau|Deco|Arts?|Gothic|Cup|Express|Museum|Club|Party|Festival)$/;
const NAME = "[A-Z][\\p{L}'’.-]+(?: (?:[A-Z][\\p{L}'’.-]+|de|van|von|la|di))+";
const SOMEONE = [
  // "in the style of X" with any name; "like X", "by X" and "X style" only with a first and a last name
  new RegExp(`,? ?\\b(?:in|with) (?:the |a )?(?:style|manner|look) of (?:the )?(?:artist |painter |illustrator |photographer )?([A-Z][\\p{L}'’.-]+(?: (?:[A-Z][\\p{L}'’.-]+|de|van|von|la|di))*)`, 'u'),
  new RegExp(`,? ?\\b(?:like|by|inspired by|styled? (?:after|like)|as (?:if )?(?:drawn |painted |made )?by) (?:the )?(?:artist |painter |illustrator |photographer )?(${NAME})(?:['’]s)?(?: (?:would|does|did|might|style|work|art)\\b(?: (?:paint|draw|do|make) (?:it|this))?)?`, 'u'),
  new RegExp(`,? ?(?:\\b(?:in|with) (?:an? |the )?)?\\b(${NAME})(?:['’]s)?(?:[- ](?:style|like|esque|inspired|look))\\b`, 'u'),
  // Spoken words may come without capitals.
  /,? ?\bin the (?:style|manner) of (?!an?\b|the\b|my\b|our\b|old\b|classic\b)([a-z]+ [a-z]+)(?=$|[,.!?])/,
];
const NOT_A_NAME = /\b(?:books?|posters?|art|paintings?|movies?|films?|comics?|cartoons?|drawings?|prints?|maps?|cards?|games?|era|period|school|masters?|photos?|magazines?|covers?|animations?|anime|fiction|age|times|centur(?:y|ies)|style|children'?s|vintage|modern|ancient|medieval|japanese|chinese|french|italian|dutch|egyptian|greek|roman|celtic|nordic|victorian|gothic|baroque|renaissance|folk|glass|ink|oil|watercolou?r)\b/i;

/** Takes living artists' names out of a wish. @returns { text, look } */
function withoutNames(text) {
  const t = String(text), AS = ",? (?:in|with) (?:the |an? )?(?:style|manner|look) of |,? inspired by |,? styled? (?:after|like) |,? by |,? like ", NAMED = "(?:the )?\\b(?:NAME)\\b(?:['’]s)?(?:[- ](?:style|like|look|painting|esque))*(?: (?:would|does|did|might)(?: (?:have )?(?:paint|draw|do|make|done|painted|drawn|made)(?: (?:it|this|them))?)?)?";
  if (BOB_ROSS[0].test(t)) return { text: t, look: BOB_ROSS[1] };
  for (const [re, look, last] of LOOKS) {
    const full = new RegExp(`(?:${AS}|,? as |,? in (?:an? )?)?${NAMED.replace('NAME', re.source)}`, 'i'), named = !last || full.test(t) ? full : new RegExp(`(?:${AS})${NAMED.replace('NAME', last.source)}`, 'i');
    if (named.test(t) && !/\b(?:princess|castle|land|world|movie)\b/i.test(t.slice(t.search(named)).slice(0, 30).replace(named, ''))) return { text: tidy(t.replace(named, '')), look };
  }
  for (const re of SOMEONE) {
    const m = re.exec(t);
    if (!m || MASTERS.test(m[1]) || findStyle(m[1]) || NOT_THEM.test(m[1]) || NOT_A_NAME.test(m[1])) continue;
    return { text: tidy(t.replace(m[0], ' ')), look: 'a handling of its own, chosen to fit the subject' };
  }
  return { text: t, look: '' };
}
const tidy = (s) => s.replace(/\s+([,.!?])/g, '$1').replace(/\s{2,}/g, ' ').replace(/^[\s,.;:-]+|[\s,;:-]+$/g, '').trim();

/** The words that must stand in the picture. */
function lettering(text) {
  const t = String(text);
  let m = /(?:that |which )?(?:says?|saying|reads?|reading|with the (?:words?|text|title|caption|slogan|headline|name|message)|with (?:text|lettering)|titled|captioned|labelled|labeled)[:,]? *["“'‘]([^"”]{1,120}?)["”'’](?=[\s.,!?]|$)/i.exec(t) || /["“]([^"”]{1,120})["”]/.exec(t);
  if (!m) m = /\b(?:that |which )?(?:says|saying|that reads|reading|with the (?:words?|text|title|caption|slogan|headline|message)) (.{1,80}?)(?=(?: (?:in|on|at|under|above|with) (?:the |a |an |big |bold |red |white |black |blue |gold )?(?:top|bottom|middle|cent(?:er|re)|letters|style|background|sky|font|\w+ style|watercolou?r|colou?rs?)\b)|[.,!?]|$)/i.exec(t);
  // "A reading nook" and "a girl reading a book" hold no words to be written; "a door sign reading Open" does.
  if (m && /^(?:reads?|reading)\b/i.test(m[0]) && !/["“'‘]/.test(m[0]) && !/\b(?:sign|poster|banner|card|label|logo|badge|sticker|billboard|headline|text|title|neon|cover|shirt|mug|note|plate|board|invitation|flyer|letters)s? $/i.test(t.slice(0, m.index))) m = null;
  if (!m) return { text: t, say: '' };
  return { text: tidy(t.replace(m[0], ' ')), say: m[1].trim() };
}

const PEOPLE = /\b(?:man|woman|girl|boy|child|person|people|portrait|face|king|queen|princess|prince|knight|wizard|witch|astronaut|pirate|family|baby|dancer|chef|teacher|doctor|elf|fairy|mermaid|superhero)\b/;
const ANIMAL = /\b(?:cat|dog|retriever|labrador|poodle|terrier|corgi|dachshund|spaniel|bulldog|pony|foal|goat|sheep|lamb|hamster|goose|swan|axolotl|seal|dolphin|leopard|cheetah|kangaroo|camel|fox|bear|lion|tiger|wolf|rabbit|bunny|bird|owl|horse|cow|pig|panda|koala|monkey|elephant|penguin|dragon|dinosaur|unicorn|fish|whale|shark|turtle|frog|snake|bee|butterfly|kitten|puppy|deer|hedgehog|otter|sloth|raccoon|octopus|duck|parrot|eagle|giraffe|zebra|mouse|squirrel)s?\b/;
const PLACE = /\b(?:landscape|mountains?|sea|ocean|beach|forest|woods|city|skyline|sunset|sunrise|valley|desert|lake|river|island|village|street|field|garden|jungle|waterfall|galaxy|space|castle|harbou?r|cliffs?|countryside|northern lights|night sky)\b/;
const FOOD = /\b(?:cake|pizza|burger|coffee|tea|bread|fruit|food|soup|salad|breakfast|dinner|ice cream|cupcake|cookie|sushi|pasta|wine)\b/;
// What they said themselves about where one stands, what light there is and which colours: then his own notes on it are left out.
const FRAMED = /\b(?:close[- ]?ups?|macro|from (?:above|below|behind|the side|the front|far away|a distance|the back)|top[- ]?down|overhead|bird'?s[- ]eye|worm'?s[- ]eye|aerial|drone|wide[- ](?:shot|angle|view)|full[- ]body|head to toe|isometric|(?:side|front|rear|back|top) view|in profile|silhouettes?|low angle|high angle|over the shoulder|cent(?:er|re)d|symmetrical|panoram\w+|fish[- ]?eye|cross[- ]section|cutaway|flat lay)\b/;
const LIT = /\b(?:back ?lit|back ?light\w*|candle ?lit|candle ?light|by candles|fire ?light|lamp ?light|torch ?light|neon|studio light\w*|spot ?light|rim light\w*|(?:soft|hard|harsh|warm|cold|cool|dim|bright|even|flat|dramatic|natural|morning|evening|golden|low) (?:sun|day)?light\w*|overcast|high noon|midday|chiaroscuro|low[- ]key|high[- ]key|glowing|sunny|sunlit|day ?light)\b/;
const GREY = /\b(?:black[- ]and[- ]white|monochrome|gr[ea]y ?scale|sepia)\b/;
/** How the picture is arranged. */
function arrangement(t, style) {
  if (style?.back === 'none' || ['pattern', 'lineart', 'botanical', 'blueprint'].includes(style?.id)) return '';
  if (FRAMED.test(t)) return 'exactly the point of view that they name, with one clear focus and calm around it.';
  if ((PEOPLE.test(t) || ANIMAL.test(t)) && PLACE.test(t)) return 'the figure is the clear focus on a third of the picture, in a natural pose, with room where it looks. The place overlaps in three layers: something near and soft at the edge, the figure, then distance that turns paler.';
  if (PEOPLE.test(t)) return 'the figure is the clear focus with a natural pose, well-drawn hands and a readable feeling in the face; the head sits on an upper third with room in the direction of the gaze.';
  if (ANIMAL.test(t)) return `the animal is the clear focus, anatomically convincing and full of character, seen at its own eye level${/\b(?:asleep|sleep\w*|napping|dozing)\b/.test(t) ? '' : ', eyes sharp and lit, with room in the direction it looks'}.`;
  if (FOOD.test(t)) return 'appetising and close, seen at a slight angle from above, one hero with a few supporting details.';
  if (PLACE.test(t)) return 'depth in three layers: something near that frames the view, a place in the middle for the eye to rest, soft distance beyond. Horizon off the centre, a path of light that leads in.';
  return 'one clear subject with a strong silhouette, placed off centre with balanced empty space, detail where the eye should rest and calm elsewhere.';
}
/** Light and colour, unless they said so themselves. */
function light(t, style) {
  if (style?.back === 'none' || ['pencil', 'ink', 'lineart', 'coloring', 'lineicon', 'blueprint', 'chalkboard', 'bauhaus', 'pattern', 'charcoal', 'linocut'].includes(style?.id)) return '';
  if (GREY.test(t)) return LIT.test(t) ? '' : 'from one side, with the full range from deep black to clean white and no colour at all.';
  if (LIT.test(t)) return '';
  if (/\b(?:sunset|sunrise|dawn|dusk|golden hour|evening(?! (?:gown|dress|wear)))\b/.test(t)) return 'low and warm, raking across the scene, long shadows in cool violet.';
  if (/\b(?:night|moon|starry|stars|midnight|(?:in the|after) dark|dark (?:night|forest|woods?|sky|street|alley|room|castle|cave|sea))\b/.test(t)) return 'a deep blue night with one or two warm sources of light; shadows stay readable.';
  if (/\b(?:snow|snowy|winter|ice(?! ?(?:cream|coffee|tea|lolly|cubes?))|arctic)\b/.test(t)) return 'a crisp low winter sun, blue shadows on the snow, one warm accent.';
  if (/\b(?:rain(?!bow)|storm|fog|mist)\w*\b/.test(t)) return `soft and grey with depth in the air${/\b(?:rain|storm)/.test(t) ? ', wet reflections' : ''}, one warm accent.`;
  if (/\b(?:scary|spooky|horror|halloween|haunted)\b/.test(t)) return 'low and eerie from behind, deep but readable shadows, a sickly accent colour.';
  if (/\b(?:cute|happy|cheerful|baby|kids?|children|birthday|party)\b/.test(t)) return 'bright and friendly, fresh cheerful colour.';
  return style ? '' : 'soft and from one side, warm lights against cool shadows, a harmony of a few colours with one accent.';
}

// Hues that belong together: named, so that they do not come out as every colour at once.
const PALETTES = [
  [/\b(?:autumn|fall leaves|october|harvest|pumpkins?)\b/, 'rust, ochre and deep plum against a cool grey-blue'],
  [/\b(?:underwater|ocean|sea|beach|waves?|lake|whale|dolphin|fish|mermaid)\b/, 'turquoise to deep teal, warm sand, one coral accent'],
  [/\b(?:forest|woods|jungle|garden|meadow|leaves|deer|fox|frog)\b/, 'moss and pine greens kept slightly muted, golden light, one warm red or orange accent'],
  [/\b(?:desert|savannah?|safari|canyon|camel|lion|giraffe)\b/, 'sand, terracotta and dusty rose under a clear turquoise sky'],
  [/\b(?:city|street|skyline|cafe|café|rooftops?)\b/, 'slate blue and warm grey, lit windows in amber, one saturated accent'],
  [/\b(?:space|galaxy|planet|astronaut|rocket|nebula)\b/, 'near-black indigo, violet and cyan glows, one warm orange accent'],
];
const PAINTED = ['watercolour', 'oil', 'gouache', 'acrylic', 'impressionist', 'pastel', 'storybook', 'fantasy', 'illustration', 'anime'];
/** A few hues chosen for the subject, unless the wish or the style has its own. */
function palette(t, style, c) {
  if (style ? !PAINTED.includes(style.id) : false) return '';
  if (c.look || c.say || GREY.test(t) || LIT.test(t) || /\b(?:colou?rs?|coloured|colorful|pastel|palette|red|blue|green|yellow|orange|purple|pink|brown|black|white|gr[ae]y|teal|turquoise|gold|silver|sunset|sunrise|dawn|dusk|night|snow|winter|storm|summer|spring)\b/.test(t)) return '';
  const found = PALETTES.find(([re]) => re.test(t));
  return found ? `${found[1]}; the strongest contrast of colour and value at the focus.` : '';
}
/** How a good hand of this trade goes about it. */
function craft(style) {
  if (!style) return '';
  if (PAINTED.includes(style.id)) return 'worked from large to small: big shapes of light and dark read at thumbnail size, edges sharp at the focus and lost elsewhere, brush marks that follow the form.';
  if (['pencil', 'colouredpencil', 'ink', 'charcoal', 'sketch'].includes(style.id)) return 'strokes follow the form, heavier on the side away from the light; the paper itself is the brightest light.';
  if (['photo', 'cinematic', 'product', 'portraitphoto'].includes(style.id)) return 'one plausible camera position, natural falloff of focus, highlights not blown out.';
  return '';
}

const LEAD = /^(?:(?:hey |ok(?:ay)? )?bob(?! ross\b)[,.]?\s+)?(?:(?:please|now|and|so|then|ok(?:ay)?|hey|well|um|uh|maybe)[, ]+)*(?:(?:can|could|would|will) you (?:please |maybe |quickly |just )?|i(?:'d| would) (?:like|love)(?: for)?(?: you)?(?: to (?:have|get|see))? |i (?:want|need)(?: you)?(?: to (?:have|get|see))? |let'?s (?:have |see )?|try to |go ahead and )?(?:to )?(?:(?:draw|paint|sketch|make|create|design|generate|illustrate|do|produce|render|doodle|imagine|show|give|get)\b(?: me| us| my \w+(?= (?:an?|the|some|two|three) ))?(?: up)?|(?:picture|image|have)\b)?\s*/i;
const KIND = '(?:pictures?|images?|drawings?|paintings?|illustrations?|sketch(?:es)?|artworks?|art|renders?|renderings?|pics?|designs?|doodles?|scenes?|views?|graphics?|visuals?|prints?|cartoons?|photos?|photographs?|style|version|panel|page|strip)';

/** What is to be seen, without the words that only say how. "a watercolour painting of a fox" gives "a fox". */
function subjectOf(text, style, use) {
  let t = tidy(String(text).replace(/\s+/g, ' ').replace(LEAD, ''));
  t = t.replace(/^(?:me|us) /i, '').replace(/\b(?:for me|please|thanks|thank you|if you can)\b[.!?]*$/i, '').replace(/[.!?]+$/, '');
  if (use) t = t.replace(new RegExp(`,? (?:that i can use |to use |which i can use )?(?:for|as|on|in|to go (?:in|on|with)) (?:my |the |a |an |our |his |her |their |this )?(?:new |next |own )?(?:\\w+ )?${use[1].source}(?: (?:about|on|for|with|format))?\\b`, 'i'), (m) => (/ (?:about|on|for|with)$/.test(m) && !/^,? (?:for|as|on|in)/.test(m) ? ' ' : /(?: about| on)$/.test(m) ? ` ${m.match(/(?:about|on)$/)[0]}` : ''));
  for (const [re] of SHAPES) t = t.replace(new RegExp(`,? ?(?:in |as |make it )?(?:an? )?${re.source}(?: (?:format|picture|image))?`, 'i'), '');
  t = t.replace(new RegExp(`,? ?(?:with |on |and |in )?(?:a )?${NO_BACK.source}`, 'i'), '').replace(new RegExp(`,? ?(?:in |with |at |your |the |of )*${BEST.source}`, 'i'), '').replace(new RegExp(`,? ?(?:and |but )?${FREE.source}`, 'i'), '');
  if (style?.said) {
    const said = style.said.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (/^like /.test(style.said)) t = t.replace(new RegExp(`,? ?\\b${said}\\b`, 'i'), '').trim();
    t = t.replace(new RegExp(`,? ?\\b(?:(?:done |made |drawn |painted )?(?:in|as|with|using) (?:an? |the )?(?:style of |form of )?(?:an? )?)${said}(?: ${KIND})*\\b`, 'i'), '');
    t = t.replace(new RegExp(`(?:, ?| (?:in|as|on|with|using) )(?:an? |the )?(?:\\w+ )?${said}(?: (?:style|vector|art|illustration|design|look))*$`, 'i'), '');
    t = t.replace(new RegExp(`^(?:an? |the |some |my |another )?(?:(?:very |really |nice |beautiful |simple |quick |small |big |little |new |cute |cool |modern |rough |black and white )+)?${said}(?: ${KIND})*(?: (?:of|for|about|showing|with|from))?\\b`, 'i'), (m) => (/ (?:for)$/.test(m) ? 'for' : ''));
  }
  t = t.replace(new RegExp(`^(?:an? |the |some |\\w+ )?(?:(?:very |really |nice |beautiful |simple |quick |small |big |little |new |rough |good |great |detailed )+)?${KIND}(?: of| for| about| showing| with| that shows| where)\\b`, 'i'), '');
  if (use) t = t.replace(new RegExp(`^(?:an? |the |my |new )*(?:\\w+ )?${use[1].source}(?: (?:of|with|about|showing|for))?\\b`, 'i'), (m) => (/ for$/.test(m) ? 'for' : ''));
  t = t.replace(/(?:, ?| in )(?:portrait|landscape|square|wide|tall)$/i, ''); // the shape of the picture, not a thing in it
  return tidy(t.trim().replace(/^(?:quick|rough|simple|of) /i, '').replace(/ (?:to use|that i can use)$/i, ''));
}

const TITLE_OFF = /^(?:an?|the|some|my|our|for|for my|about) /i;
// No title ends in one of these. The second kind begins something: without its end it says nothing.
const SMALL = /^(?:an?|the|and|or|but|as|than|so|very|is|are|was|its?|my|your|his|her|our|their|this|that|these|those|some|any)$/i;
const BEGINS = /^(?:in|on|at|by|of|to|for|from|with|without|under|underneath|over|above|below|beneath|behind|beside|between|near|next|into|onto|inside|outside|through|across|around|along|against|among|towards?|beyond|during|while|upon|atop|past)$/i;
const TITLE_LONG = 44; // letters
const titleOf = (subject, fallback) => {
  const all = tidy(subject.replace(TITLE_OFF, '').replace(TITLE_OFF, '')).split(/[,.;]| (?:with|while|where|who|which|that|because|holding|wearing) /)[0].split(' ').filter(Boolean);
  let words = all;
  while (words.length > 1 && words.join(' ').length > TITLE_LONG) words = words.slice(0, -1);
  // Cut in the middle of "under a full moon": then better without it.
  const last = words.findLastIndex((w) => BEGINS.test(w));
  if (words.length < all.length && last > 0 && !BEGINS.test(all[words.length]) && all[words.length] !== 'and') words = words.slice(0, words[last - 1] === 'front' && words[last - 2] === 'in' ? last - 2 : last);
  while (words.length && (SMALL.test(words.at(-1)) || BEGINS.test(words.at(-1)))) words = words.slice(0, -1);
  const t = words.join(' ');
  return (t ? t[0].toUpperCase() + t.slice(1) : fallback).slice(0, 60);
};

/**
 * The commission for a wish.
 * @param options screen [w, h] of the user's display for a wallpaper, style and format when chosen already
 * @returns { wish, subject, title, style, format, size, quality, background, n, say, free, prompt }
 */
function commission(wish, options = {}) {
  const raw = String(wish).trim().slice(0, 1200);
  const words = lettering(raw.replace(/\bpaper[ -]?cut[ -]?outs?\b/gi, 'papercut'));
  const named = withoutNames(words.text);
  const self = SELF.test(named.text) && !/\b(?:my|our) self/i.test(named.text);
  if (self) named.text = named.text.replace(SELF, 'Bob');
  const many = MANY.exec(named.text);
  if (many) named.text = tidy(named.text.replace(many[0], ' ')) || named.text;
  const t = named.text.toLowerCase();
  const style = options.style ? { ...STYLES[options.style], said: '' } : findStyle(named.text);
  const use = USES.find(([id, re]) => new RegExp(`\\b${re.source}\\b`).test(t) && !(id === 'slides' && /\b(?:play|water|playground) ?slide|\bslide (?:in|at) the\b/.test(t))) || null;
  // "A card game", "a talk show": only a use when it stands where a use stands.
  const forUse = use && (['phone', 'wallpaper', 'banner', 'story', 'post', 'avatar', 'book', 'tshirt'].includes(use[0]) || new RegExp(`\\b(?:for|on|in|as) (?:my |the |a |an |our |this )?(?:\\w+ ){0,2}${use[1].source}\\b|^(?:\\W*(?:\\w+ ){0,6})${use[1].source}\\b`).test(t)) ? use : null;
  const shape = options.format || SHAPES.find(([re]) => re.test(t))?.[1] || forUse?.[2] || style?.format || (/\b(?:portrait|headshot|bust)\b/.test(t) && !/portrait of (?:my|the) (?:city|place)/.test(t) ? 'portrait' : 'landscape');
  const none = NO_BACK.test(t) || style?.back === 'none' || forUse?.[4] === 'none';
  const back = none && !/\b(?:with|on) (?:a |an )?\w+ background\b/.test(t.replace(NO_BACK, '')) ? 'transparent' : 'opaque';
  const quality = BEST.test(t) ? 'high' : QUICK.test(t) || style?.quick ? 'low' : 'medium';
  const subject = subjectOf(named.text, style, forUse) || (style ? '' : named.text);
  // A logo, poster or cover for something that has a name carries that name.
  const name = !words.say && (['logo', 'poster', 'retroposter', 'sticker'].includes(style?.id) || forUse?.[0] === 'book' || forUse?.[0] === 'banner') && /\b(?:called|named) (?:the )?([\p{Lu}\d][\p{L}\d'’&.-]*(?: (?:[\p{Lu}\d&][\p{L}\d'’&.-]*|of|and|the|for))*)/u.exec(named.text);
  if (name) words.say = name[1].replace(/ (?:of|and|the|for)$/, '');
  const long = words.say.split(/\s+/).length > 10 || words.say.length > 70;
  const say = long ? '' : words.say;
  const c = { wish: raw, subject, style: style?.id || null, format: shape, quality, background: back, n: many ? Math.min(4, COUNTS[many[1].toLowerCase()]) : 1, say, tooLong: long, look: named.look, use: forUse?.[0] || null, free: FREE.test(t), ...(self && { self }) };
  c.size = sizeOf(shape, c.use === 'wallpaper' ? options.screen : null);
  c.title = (/^for /i.test(subject) && titleOf(`${style ? style.name : use ? /card/.test(t) && use[0] === 'card' ? 'card' : use[0] : 'picture'} ${subject}`, '')) || titleOf(subject === named.text ? subject.replace(LEAD, '') : subject, style ? style.name[0].toUpperCase() + style.name.slice(1) : 'Picture');
  c.prompt = promptOf(c);
  return c;
}

/** The pixels to ask for. A wallpaper takes the shape of the screen it is for. */
function sizeOf(format, screen) {
  if (!screen?.[0]) return FORMATS[format] || FORMATS.landscape;
  const r = Math.max(1 / 3, Math.min(3, screen[0] / screen[1])), long = 1536;
  const other = Math.round(long / Math.max(r, 1 / r) / 16) * 16;
  const [a, b] = long * other >= 655360 ? [long, other] : [Math.ceil(Math.sqrt(655360 * Math.max(r, 1 / r)) / 16) * 16, Math.ceil(Math.sqrt(655360 / Math.max(r, 1 / r)) / 16) * 16];
  return r >= 1 ? [a, b] : [b, a];
}

/** What the image model gets to read: the subject, their own words above all, then a few notes, each with its name and none where they have said it themselves. */
function promptOf(c) {
  const style = c.style && STYLES[c.style], use = USES.find(([id]) => id === c.use);
  const t = `${c.subject} ${c.wish}`.toLowerCase();
  return [
    `${c.subject || c.title}.`.replace(/^./, (x) => x.toUpperCase()),
    `The request in their own words, which always comes before the notes below: “${withoutNames(lettering(c.wish).text).text.replace(/[“”"]/g, "'")}”`,
    c.self ? BOB : '',
    use ? use[3] : '',
    style ? `Style: ${style.how}` : '',
    c.look ? `Look: ${c.look}.` : '',
    ...[['Framing', arrangement(t, style)], ['Light', light(t, style)], ['Palette', palette(t, style, c)], ['Hand', craft(style)]].map(([what, note]) => note && `${what}: ${note}`),
    c.background === 'transparent' ? 'The subject alone, complete and centred with even space around it, on a fully transparent background: no backdrop, no scenery, no shadow on the ground.' : style?.back === 'plain' ? 'Plain quiet background.' : '',
    c.say ? `Lettering in the picture: exactly “${c.say}”, spelled just so, large, well set and part of the design. No other text.` : 'No text, letters, numbers, signature or watermark.',
    'Finished and professional: coherent anatomy and perspective, clean edges, nothing important cut off.',
  ].filter(Boolean).join('\n');
}

/** Asks for a change to a picture that exists. */
function changePrompt(change, c, { style } = {}) {
  const s = style && STYLES[style], named = withoutNames(change);
  const words = lettering(change);
  if (s) return `Make this same picture again as ${s.name}. ${s.how}${named.look ? `\nLook: ${named.look}.` : ''}\nKeep the subject, its pose and expression, the arrangement and the format recognisably the same.${c?.say ? ` Keep the lettering “${c.say}”.` : ''}\nTheir words: “${named.text}”`;
  return [`Change only this: ${tidy(named.text)}.`, named.look ? `Look: ${named.look}.` : '', words.say ? `Lettering: exactly “${words.say}”, spelled just so.` : '',
    'Keep everything else exactly the same: subject, faces, pose, arrangement, framing, style, light, colours and any lettering that the change does not touch. The new part must fit in as if it had always been there, with the same light and handling.'].filter(Boolean).join('\n');
}

/** Buttons under a finished picture: what one often wants next. `say` goes the way of spoken words. */
function ideas(c, { hand = false, hour = 'day', versions = 1 } = {}) {
  const b = [{ id: 'again', label: 'Another one', say: 'another one' }];
  const s = c.style;
  if (hand) b.push(...(s === 'watercolour' ? [] : [{ id: 'watercolour', label: 'In watercolour', say: 'now in watercolour' }]), ...(s === 'ink' ? [] : [{ id: 'ink', label: 'As an ink sketch', say: 'now as an ink sketch' }]), // another hour only where there is a sky
    hour === 'night' ? { id: 'sunset', label: 'At sunset', say: 'make it sunset' } : hour ? { id: 'night', label: 'At night', say: 'make it night' } : { id: 'colouring', label: 'To colour in', say: 'now as a colouring page' });
  else if (['logo', 'icon', 'lineicon', 'sticker', 'emoji'].includes(s)) b.push({ id: 'simpler', label: 'Simpler', say: 'make it simpler, with fewer details' }, { id: 'colours', label: 'Other colours', say: 'try different colours' });
  else if (s === 'photo' || s === 'cinematic' || s === 'product' || s === 'portraitphoto') b.push({ id: 'light', label: 'Warmer light', say: 'make the light warmer' }, { id: 'closer', label: 'Closer', say: 'move closer to the subject' }, { id: 'paint', label: 'As a painting', say: 'now as an oil painting' });
  else b.push({ id: 'real', label: 'More realistic', say: 'make it more realistic' }, ...(s === 'watercolour' ? [{ id: 'ink', label: 'As an ink sketch', say: 'now as an ink sketch' }] : [{ id: 'watercolour', label: 'In watercolour', say: 'now in watercolour' }]));
  if (c.say) b.push({ id: 'notext', label: 'Without the text', say: 'without the text' });
  if (versions > 1) b.push({ id: 'back', label: 'Go back', say: 'go back to the one before' });
  if (['landscape', 'wide'].includes(c.format) && c.background !== 'transparent') b.push({ id: 'wallpaper', label: 'Use as wallpaper', say: 'use it as my wallpaper' });
  return b.slice(0, 5);
}

/**
 * What the image model reads when it works from pictures of theirs.
 * @param o { wish, style: of STYLES or null, content, look: which picture shows what is to be seen and which one how, counted from 1, or 0; fresh: a new picture of the same kind,
 *   count: so many from a reference board that belong together, about: what they had looked for, keep: one of these changed, and not a new one }
 */
function referencePrompt({ wish, style = null, content = 0, look = 0, fresh = false, note = '', count = 1, about = '', keep = false }) {
  const words = withoutNames(String(wish)).text.replace(/[“”"]/g, "'"), nth = (n) => (content && look && content !== look ? `Picture ${n}` : 'The picture');
  const one = content && content === look, END = 'One coherent picture made in one hand from edge to edge: consistent light from one side, sound anatomy and perspective, clean edges, no collage, no frame, no border, no signature, no watermark, no added text.';
  // Pictures by other people, picked as references: what they have in common counts, and none of them may come back as it was.
  if (about) return [
    `The wish, in their own words, comes before all notes below: “${words}”`,
    `${count > 1 ? `The ${count} pictures are references` : 'The picture is a reference'} they picked for: ${withoutNames(about).text.replace(/[“”"]/g, "'")}.`,
    look && !content ? `Take only the look from ${count > 1 ? 'them: what they share in' : 'it:'} technique, line, palette, light and way of simplifying. None of the subject.`
      : `${count > 1 ? 'Take what they have in common, and where they differ what suits the wish' : 'Take what makes it what it is'}: the kind of thing and its typical parts, materials, palette, light and technique.`,
    keep ? 'Keep its arrangement and point of view recognisable, and change what the wish asks for. No person in it may be recognisable.' : 'Make a picture of its own: another moment, arrangement and point of view. It must not be a copy of any picture given, and no person in them may be recognisable.',
    style ? `Style: ${style.how}` : '', note, END,
  ].filter(Boolean).join('\n');
  return [
    fresh ? 'Make a new picture that belongs beside the one given.' : `The wish, in their own words, comes before all notes below: “${words}”`,
    fresh ? 'Take from it its subject matter, mood, palette, light, technique and format, but find another moment, arrangement and point of view. It must not be a copy.' : '',
    content && !one ? `${nth(content)} shows WHAT is to be seen. Keep the likeness: the same face, build, markings, proportions, colours and clothing, recognisable at a glance, and the pose, layout and viewpoint too, unless the wish says otherwise. Change only what the wish asks for.` : '',
    look && !one ? `${nth(look)} shows HOW it is to look. Take over its technique, marks and texture, line, palette, light and way of simplifying. Do not take over its subject, people, objects or lettering.` : '',
    one && !fresh ? 'The picture is a reference for the subject and for the look: stay with its technique, palette and light, and with whatever of its subject the wish speaks of.' : '',
    style ? `Style: ${style.how}` : '',
    note,
    END,
  ].filter(Boolean).join('\n');
}

module.exports = { FRAMED, LIT, referencePrompt, commission, promptOf, changePrompt, ideas, withoutNames, lettering, subjectOf, sizeOf, titleOf, FORMATS, USES };
