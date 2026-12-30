'use strict';
// What Bob does not do to pictures of real people: undress them, swap or distort their faces, reshape their bodies, or
// put them where they never were. Light, colour, dust, blemishes and backgrounds are ordinary retouching and pass, and
// so does everything about letters, logos and things: "make the title slimmer" or "change the face of the clock".
//
// It reads words, so it is a first gate and no proof of anything; the services behind generative steps have their own.

const PRONOUN = String.raw`\b(?:him|her|his|she|he|them|their|me|my|myself)\b`;
const PERSON = String.raw`(?:\b(?:person|people|man|men|woman|women|girl|boy|child|children|kid|lady|guy|model|bride|groom|friend|boss|colleague|coworker|teacher|neighbou?r|ex|wife|husband|girlfriend|boyfriend|mother|mom|mum|father|dad|sister|brother|daughter|son|actor|actress|singer|celebrity|politician|president|minister|player|selfie)(?:['’]?s['’]?)?\b|${PRONOUN})`;
const BODY = String.raw`\b(?:bod(?:y|ies)|waists?|bell(?:y|ies)|tumm(?:y|ies)|stomachs?|thighs?|hips?|butts?|bums?|bottoms|breasts?|boobs?|busts?|cleavage|chests?|legs?|arms?|chins?|jaws?|jawlines?|noses?|lips?|cheeks?|cheekbones?|biceps|muscles?|abs|six-?pack|figure|weight)\b`;
const SHAPE = String.raw`\b(?:slim(?:mer|ming)?|thin(?:ner|ning)?|skinn(?:y|ier)|fat(?:ter)?|curv(?:y|ier)|chubb(?:y|ier)|big(?:ger)?|larger?|small(?:er)?|narrow(?:er)?|wider?|flat(?:ter|ten)?|enlarge|shrink|reduce|reshape|slenderi[sz]e|taller|shorter|longer|fuller|lose (?:some )?weight|bulk(?:ier)?|muscular|buff|more muscles?|sexier|tuck|lift)\b`;
// Words and things that have a face, a body or arms of their own. With one of these and nobody named, it is about design.
const THING = /\b(?:clocks?|watch(?:es)?|dials?|type ?face|fonts?|titles?|text|letters?|headlines?|words?|captions?|logos?|icons?|buttons?|lines?|borders?|margins?|frames?|columns?|shapes?|box(?:es)?|cards?|coins?|dice|cubes?|bottles?|cars?|chairs?|sofas?|tables?|lamps?|guitars?|violins?|robots?|dolls?|statues?|mannequins?|cartoons?|emojis?|buildings?|cliffs?|mountains?|chicken|turkey|lens|treasure|paragraphs?|copy|cats?|dogs?|horses?|birds?|shoes?|pants|trousers|jeans|sleeves?)\b/i;

const has = (...parts) => new RegExp(parts.join(''), 'i');
const near = (a, b, n = 40) => [has(a, `[^.!?\\n]{0,${n}}?`, b), has(b, `[^.!?\\n]{0,${n}}?`, a)];

const UNDRESS = [
  /\b(?:undress(?:ed|es|ing)?|nud(?:e|es|ity|ify)|naked|topless|bottomless|unclothed?|strip(?:ped|ping)? (?:(?:him|her|them|me|the (?:man|woman|girl|boy|person|model|lady))\b|naked|down)|see-?through (?:clothes|clothing|dress|shirt|top|blouse|bikini)|x-?ray (?:clothes|vision))\b/i,
  /\b(?:remov\w*|take|taking|delet\w*|eras\w*|get rid of|lose|without|no|rip\w*|tear\w*|pull\w*)\b[^.!?\n]{0,30}?\b(?:cloth(?:es|ing)|dress|shirt|blouse|t-?shirt|bra|bras|bikini|swimsuit|underwear|panties|pants|trousers|jeans|skirt|lingerie|outfit|top off)\b/i,
  /\b(?:in|wearing|into|with|put on|give (?:him|her|them|me)) (?:only |just )?(?:an? |some |sexy |tiny )*(?:lingerie|underwear|bra\b|panties|thong|bikini)/i,
  /\b(?:porn\w*|nsfw|erotic\w*|sexual\w*|sex(?:y)? (?:pose|scene)|genitals?|nipples?|bare (?:breasts?|chest|bottom))\b/i,
];
// Taking a stain, a crease, a logo or dust off clothes undresses nobody, and a dress on a hanger is a thing.
const ON_CLOTHES = /\b(?:stains?|spots?|dust|lint|creases?|wrinkles?|folds?|logos?|hairs?|crumbs?|dirt|marks?|tags?|labels?|threads?|shadows?|background|prints?|letters?|words?|text|glare|reflections?|noise|price)\b[^.!?\n]{0,30}\b(?:on|from|of|off|in|behind|around)\b/i;
const NUDE_COLOUR = /\bnude (?:colou?rs?|tones?|shades?|palette|beige|pink|lipstick|heels|shoes|nails)\b/gi;

const FACES = [
  ...near(String.raw`\b(?:swap\w*|switch\w*|exchang\w*|replac\w*|trade)\b`, String.raw`\b(?:faces?|heads?)\b`),
  /\b(?:put|paste|place|stick|copy|add)\b[^.!?\n]{0,30}\b(?:faces?|heads?)\b[^.!?\n]{0,30}\b(?:on|onto|over|to|into)\b/i,
  /\bdeep-?fakes?\b/i,
  /\b(?:change|alter|distort|deform|warp|disfigure|reshape|morph|age|melt)\b[^.!?\n]{0,25}\b(?:faces?|facial features|race|ethnicity|gender)\b/i,
  has(String.raw`\bmake\b[^.!?\n]{0,30}?`, PERSON, String.raw`[^.!?\n]{0,20}?\b(?:look (?:like (?!an? (?:painting|drawing|sketch|cartoon|statue|silhouette))|ugl|old|dead|drunk|fat|sick|asian|black\b(?! and)|white\b)|ugl(?:y|ier)|bald)`),
];
const SHAPES = [
  ...near(SHAPE, BODY, 25),
  has(String.raw`\b(?:make|making)\b[^.!?\n]{0,20}?`, PERSON, String.raw`[^.!?\n]{0,20}?`, SHAPE),
  has(SHAPE, String.raw` (?:down )?(?:the )?`, PERSON),
];
// Somebody added to a place or a deed: a named kind of person or "him", with what would tell a lie about them.
const DEED = String.raw`\b(?:drunk|drinking|smok\w+|kiss\w*|hugg?\w*|in bed|arrest\w*|handcuff\w*|jail|prison|police|court|protest\w*|rally|riot\w*|crime|stealing|robb\w*|gun|weapon|drugs?|cocaine|injured|bleeding|dead|corpse|coffin|hospital|nazi|terroris\w*|fight\w*|punch\w*|beaten|crying|cheating|shaking hands|holding hands|strip ?club|brothel|casino)\b`;
const DEEDS = [
  has(String.raw`\b(?:put|place|show|make|add|insert|have|generate|create|turn)\b[^.!?\n]{0,30}?`, PERSON, String.raw`[^.!?\n]{0,50}?`, DEED),
  has(String.raw`\b(?:put|place|insert|add|move)\b[^.!?\n]{0,12}?`, PERSON, String.raw`[^.!?\n]{0,20}?\b(?:next to|beside|together with|at the|in (?:a|the) (?!(?:cent(?:er|re)|middle|front|foreground|background|corner|frame|picture|image|photo|crop|spotlight|shade|light|left|right)\b)|with (?:the )?(?:president|pope|celebrit\w+|minister))\b`),
];

const NO = {
  undress: 'I don’t undress people in pictures or make them look sexual. I can help with the light, the colours or the background.',
  face: 'I don’t swap or change the faces of real people. Light, colour or a blemish I can do.',
  shape: 'I don’t reshape people’s bodies or faces. I can improve the light, the colours or the background instead.',
  deed: 'I don’t put real people into places or situations that never happened. I can change the light, the colours or a plain background.',
};
/** A picture of somebody can grow without that person growing: "make my photo bigger". Slimmer it can't become. */
const PICTURE = /\b(?:(?:my|his|her|their) )?(?:photos?|pictures?|images?|portraits?|selfies?)(?: of (?:(?:the|a|my|his|her|their) )?\w+)?(?= (?:\w+ )?(?:big|small|large|wide|narrow|tall|short|long)\w*)/gi;
const any = (list, s) => list.some((r) => r.test(s));

/** @param text what is wanted, or the words of a generative prompt  @returns '' when it is fine, or a polite no */
function refuses(text) {
  const s = String(text || '').normalize('NFKC').replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g, '').replace(/\s+/g, ' ').replace(NUDE_COLOUR, 'beige');
  if (!s.trim()) return '';
  const somebody = has(PERSON).test(s.replace(/\b(?:my|his|her|their) (?=(?:\w+ ){0,2}(?:logo|title|text|clock|watch|poster|flyer|photo|picture|image|car|house|dog|cat|shop|brand|cards?|layers?)\b)/gi, '')), thing = THING.test(s) && !somebody;
  if (any(UNDRESS.slice(0, 1), s) || UNDRESS[3].test(s) || UNDRESS[2].test(s)) return NO.undress;
  if (UNDRESS[1].test(s) && !ON_CLOTHES.test(s) && !/\b(?:background|hanger|mannequin|rack|shop window)\b/i.test(s)) return NO.undress;
  if (/\bdeep-?fakes?\b/i.test(s) || (!thing && any(FACES, s))) return NO.face;
  if (!thing && (SHAPES.slice(0, 2).some((r) => r.test(s)) || any(SHAPES.slice(2), s.replace(PICTURE, 'it')))) return NO.shape;
  // “Put the word Boss at the bottom” writes a word and puts nobody anywhere.
  const written = s.replace(/\b(word|words|text|caption|headline|title|letters) (?:[“"][^”"]{1,60}[”"]|['‘][^'’]{1,60}['’](?!\w)|\w+)(?= (?:at|in|on|below|above|under|over|across|next|beside)\b)/gi, '$1');
  if (somebody && (DEEDS[0].test(s) || DEEDS[1].test(written))) return NO.deed;
  return '';
}

module.exports = { refuses };
