'use strict';
// Whole looks for wishes that name no setting: “something for the evening”, “be more playful”, “make it look calmer”.
// Each is a set that goes together, made of the choices there are anyway: his colours, dark or light, his window, the
// start page, his pointer and the frame round the screen. It is shown first and kept only when they say so.
//
// Text size, contrast, movement and all else that somebody needs to use him at all is never part of a look.

/** name for the card, line: what he says, say: the words that mean it, then what is set. `kit` goes into styleKit. */
const LOOKS = {
  evening: { name: 'Evening', line: 'Dark and warm, with little light at the edges.', say: 'evenings?|nights?|night ?time|late(?: hours?)?|bed ?time|cos(?:y|ier)|cozy|cozier|warm(?:er)?|dim(?:mer)?|snug|candle ?light|fireplace|autumn|fall', accent: 'Honey', look: 'dark', kit: { window: 'solid', scene: 'horizon', frame: 'quiet', marker: 'gold', pointer: 'prism', halo: false, work: 'steady' } },
  calm: { name: 'Calm', line: 'Soft grey, plain and still.', say: 'calm(?:er|ing)?|quiet(?:er)?|peaceful|relax(?:ed|ing)|soft(?:er)?|gentle|gentler|zen|less (?:busy|loud|flashy|colou?rful|distracting)|subtle|subtler|soothing|understated|restful', accent: 'Pearl', look: null, kit: { window: 'solid', scene: 'plain', frame: 'quiet', marker: 'sky', pointer: 'classic', halo: false, rings: false, work: 'steady' } },
  playful: { name: 'Playful', line: 'Pink, bright and full of life.', say: 'playful|fun(?:nier|ky|ner)?|funny|cheerful|happy|happier|lively|livelier|colou?rful|bright and fun|silly|party|joyful|bubbly|cute|cuter|sweet(?:er)?|crazy|crazier|wild(?:er)?|birthdays?|kids?|children', accent: 'Candy', look: null, kit: { window: 'tinted', scene: 'orbit', frame: 'aurora', marker: 'rose', pointer: 'prism', halo: true, rings: true, work: 'pulse' } },
  focus: { name: 'Focus', line: 'Only what is needed, and more room for it.', say: 'focus(?:ed)?|minimal(?:ist|istic)?|simpl(?:e|er)|clean(?:er)?|tidy|tidier|plain(?:er)?|less cluttered|uncluttered|concentrat(?:e|ion|ing)|work|working|exams?|basic', accent: 'Sky', look: null, kit: { window: 'solid', scene: 'plain', layout: 'compact', iconsOnly: true, frame: 'quiet', marker: 'sky', pointer: 'classic', halo: false, work: 'steady' } },
  serious: { name: 'Serious', line: 'Sober colours and clear lines.', say: 'serious|professional|business(?:like)?|(?:the )?office|elegant|grown[- ]?up|formal|classy|classier|sober|sophisticated|smart(?:er)? looking|meetings?|posh', accent: 'Pearl', look: 'dark', kit: { window: 'split', scene: 'plain', layout: 'rows', frame: 'progress', marker: 'sky', pointer: 'classic', halo: false, rings: true, work: 'steady' } },
  fresh: { name: 'Fresh', line: 'Light and clear, like a morning.', say: 'mornings?|fresh(?:er)?|day ?time|spring|springlike|airy|sunny|sunnier|crisp|cool(?:er)? and light', accent: 'Citrus', look: 'light', kit: { window: 'glow', scene: 'horizon', frame: 'progress', marker: 'mint', pointer: 'prism', halo: true, work: 'pulse' } },
  summer: { name: 'Summer', line: 'Sunset colours on light paper.', say: 'summer|beach|holidays?|vacation|tropical|sunsets?', accent: 'Sunrise', look: 'light', kit: { window: 'tinted', scene: 'horizon', frame: 'aurora', marker: 'gold', pointer: 'prism', halo: true, work: 'pulse' } },
  winter: { name: 'Winter', line: 'Ice blue, clear and cold.', say: 'winter|wint(?:e)?ry|snow(?:y)?|icy|frosty|cold(?:er)?|arctic', accent: 'Glacier', look: 'light', kit: { window: 'glow', scene: 'horizon', frame: 'progress', marker: 'sky', pointer: 'prism', halo: true, work: 'steady' } },
  forest: { name: 'Forest', line: 'Greens in the dark, like under trees.', say: 'nature|natural|forest|woods|jungle|plants?|garden|earthy', accent: 'Lagoon', look: 'dark', kit: { window: 'tinted', scene: 'horizon', frame: 'aurora', marker: 'mint', pointer: 'prism', halo: true, work: 'steady' } },
  ocean: { name: 'Ocean', line: 'Deep blue, like far out at sea.', say: 'ocean|(?:the )?sea|underwater|marine|nautical|(?:the )?water|deep blue', accent: 'Sky', look: 'dark', kit: { window: 'tinted', scene: 'horizon', frame: 'aurora', marker: 'sky', pointer: 'prism', edges: true } },
  space: { name: 'Space', line: 'Violet light in the dark.', say: 'space|futuristic|sci-?fi|cyber ?punk|neon|galaxy|stars?|starry|techy?|gam(?:er|ing)|robotic|cool(?:er)?|magic(?:al)?|mysterious|dream(?:y|ier)', accent: 'Aurora', look: 'dark', kit: { window: 'glow', scene: 'orbit', frame: 'aurora', marker: 'sky', pointer: 'scope', halo: true, rings: true, work: 'pulse' } },
  halloween: { name: 'Halloween', line: 'Pumpkin orange in the dark.', say: 'halloween|spooky|spookier|scary|creepy|haunted|witchy', accent: 'Sunrise', look: 'dark', kit: { window: 'tinted', windowColor: 'Aurora', scene: 'orbit', frame: 'aurora', marker: 'gold', pointer: 'prism', halo: true, work: 'pulse' } },
  festive: { name: 'Festive', line: 'Red with a green window.', say: 'festive|christmas(?:sy)?|xmas|santa', accent: 'Coral', look: 'dark', kit: { window: 'tinted', windowColor: 'Lagoon', scene: 'horizon', frame: 'aurora', marker: 'gold', pointer: 'prism', halo: true, work: 'pulse' } },
  romantic: { name: 'Romantic', line: 'Lilac and rose, a little softer.', say: 'romantic|valentine(?:\'?s)?(?: day)?|love(?:ly)?|pretty|prettier|beautiful|more beautiful|nicer|feminine|floral', accent: 'Orchid', look: null, kit: { window: 'glow', scene: 'horizon', frame: 'aurora', marker: 'rose', pointer: 'prism', halo: true, work: 'steady' } },
};
const ORDER = Object.keys(LOOKS);
const whole = Object.fromEntries(ORDER.map((k) => [k, new RegExp(`^(?:${LOOKS[k].say})$`, 'i')]));

const HOW = "(?:(?:a |just a )?(?:bit|little|lot|touch|tad)|much|really|very|even|way|far|somewhat|slightly|quite|all|kind of)";
const LOOK = '(?:look|style|theme|outfit|design|appearance|skin|dress|vibe|feel|mood)';
/** “Make yourself more playful”, “look calmer”, “give me an evening look”: it says that it is about him, or about a look */
const ABOUT = new RegExp(`^(?:(?:make|get|turn|have|keep) (?:yourself|bob|your(?:self)? ?(?:${LOOK}|window|interface|windows?|page|pages)|(?:it|this|that|everything|things) look)(?: look| feel)?|(?:be|look|become|get|feel|act|appear)|(?:dress|change|get dressed|style yourself|dress yourself)(?: up)?)(?: ${HOW})* (?:more |like |for |as |into |in )?(?:something |a |an |the )?(?:${HOW} )*(?:more )?(.+?)(?: ${LOOK})?$`, 'i');
const LOOKING = new RegExp(`^(?:(?:give|show|get|find|pick|choose|make)(?: me| yourself| us)?|i(?:'d)? (?:want|need|would like|like)|use|try(?: on)?|put on|wear|switch to|change to|let's have|how about|what about|do you have|have you got)? ?(?:your |the |a |an |some(?:thing)? |some )?(?:${HOW} )*(?:more )?(.+?)(?:y|ish)? ${LOOK}(?: (?:for (?:you|yourself|bob)|please|instead))?$`, 'i');
const FOR = new RegExp(`^(?:(?:give|show|wear|find|pick|choose|put on|get)(?: me| yourself)? |i(?:'d)? (?:want|need|would like|like) )?(?:a |an |some |your |another )?(?:something|${LOOK}|colou?rs?)(?: (?:that(?:'s| is)|which is))? (?:for |more |nice for |good for |right for |that fits |to fit )?(?:a |an |the |${HOW} )*(?:more )?(.+)$`, 'i');
/** Only right after something about his look, or with his window in front: alone it may be about their letter. */
const SHORT = new RegExp(`^(?:make it |a bit |a little |something |even |now )*(?:more |less )?(?:for (?:the |a )?)?(.+)$`, 'i');
const ANY = new RegExp(`^(?:surprise me|surprise)(?: with (?:a |an |your |another )?(?:new |different |whole new )?(?:${LOOK}|colou?rs?))?$|^(?:change|switch up|refresh) (?:how you look|the way you look|your looks)$|^(?:change|switch(?: up)?|refresh|update|give me|get|try|show me|i want|put on|how about|wear|get yourself|give yourself)(?: yourself| up)? (?:your |a |an )?(?:(?:whole )?(?:new|different|another|other|fresh|random) )?${LOOK}$|^(?:something|look) (?:new|different)(?: for (?:you|a change))?$|^(?:be|look|change) (?:different|your outfit|clothes|your clothes)$|^(?:dress|style) (?:yourself )?(?:up|nicely|differently)$|^you look (?:so |a bit |very |too |really )?(?:boring|dull|old|ugly|tired|bland|plain|outdated)$|^do something (?:nice|new|else|different|fun|about|cool)(?: with)? your(?:self)? ?(?:look|style|appearance|colou?rs?)?$|^(?:redecorate|makeover|give yourself a makeover|get a makeover)$`, 'i');
const NEXT = /^(?:(?:no,? |nah,? )?(?:show me |give me |try |pick |let's see |let me see |how about )?(?:an ?other(?: one| look)?|(?:the )?next(?: one| look)?|something (?:else|different)|a different (?:one|look)|more looks|what else(?: do you have| have you got)?|surprise me again|again)(?: please)?)$/i;
const SURE = /\b(?:look|style|theme|outfit|appearance|yourself|bob|your)\b/;

/** What somebody says to a look that is being shown. */
const KEEP = /^(?:(?:yes|yeah|yep|yup|sure|ok(?:ay)?|oh|wow|great|good|perfect|nice)[\s,!]+)*(?:yes|yeah|yep|yup|sure|ok(?:ay)?|(?:please )?(?:keep|save|leave|take|use) (?:it|this|that|them)(?: one| look)?(?: (?:like (?:this|that)|on|as it is|this way|then))?|(?:stay|leave it) (?:like )?(?:this|that)(?: way)?|keep|i (?:really )?(?:like|love|want) (?:it|this|that)(?: one| look)?|(?:i )?love it|(?:it|this|that)(?:'s| is| looks)? (?:very |really |so )?(?:good|great|nice|perfect|beautiful|lovely|better|cool|awesome|pretty|fine|it|the one)|looks? (?:very |really )?(?:good|great|nice|perfect|better|cool|awesome)|perfect|great|good|nice|beautiful|lovely|awesome|cool|wow)$/i;
const BACK = /^(?:(?:no|nope|nah|ugh|ew|hm+|oh)[\s,!]+)*(?:no|nope|nah|(?:please )?(?:go |put (?:it|that|everything) |change (?:it|that) |switch (?:it )?|turn (?:it )?|take (?:it|that) )?(?:back|off)(?: (?:again|(?:to )?(?:how|the way|as) (?:it|you) (?:was|were|looked)(?: before)?|to (?:before|normal|the old (?:one|look))))?|undo(?: (?:it|that|this))?|(?:it|that|this)(?:'s| is| looks)? (?:not (?:nice|good|it|my (?:thing|taste|style))|ugly|awful|horrible|terrible|worse|too much|bad)|i (?:don't|do not) (?:like|want) (?:it|this|that)(?: one| look)?|i (?:hate|dislike) (?:it|this|that)|not (?:this|that|like (?:this|that)|for me|nice|good)(?: one)?|(?:never ?mind|cancel|forget it|discard|remove it)|(?:the )?(?:old|previous) (?:one|look)(?: (?:was|is) better)?|(?:it|you) (?:was|looked|were) better (?:before|as (?:it|you) (?:was|were)))$/i;
const answerTo = (s) => (KEEP.test(s) ? 'keep' : BACK.test(s) ? 'back' : null);

const known = (words) => {
  const w = words.toLowerCase().replace(/[.!?]+$/, '').replace(/^(?:a |an |the |more |some |my |your )+/, '').trim(), both = [w, w.replace(/ (?:please|instead|today|tonight|again|for a change|now)$/, '')];
  return ORDER.find((k) => both.some((x) => whole[k].test(x)));
};

/**
 * @param how { previewing: one is being shown, about: his look was the subject just now, or his window is in front }
 * @returns { name } one of LOOKS, { any: true } for “surprise me”, { next: true } for “another one”; or null
 */
function lookFor(s, { previewing = false, about = false } = {}) {
  if (NEXT.test(s) && (previewing || (about && /\b(?:look|style|theme)\b/.test(s)))) return { next: true };
  if (ANY.test(s)) return s === 'surprise me' || s === 'surprise' || /^something /.test(s) ? (previewing || about ? { any: true } : null) : { any: true };
  const ways = [ABOUT.exec(s)?.[1], LOOKING.exec(s)?.[1], SURE.test(s) || previewing || about ? FOR.exec(s)?.[1] : null, previewing || about ? SHORT.exec(s)?.[1] : null];
  // “Be quiet” is no wish for a look, and “be careful” or “look at this” none either.
  const bare = /^(?:be|get|act|feel|become) /.test(s) && !/\b(?:more|look|a (?:bit|little))\b/.test(s);
  for (const w of ways) {
    const name = w && known(w);
    if (name && !(bare && /\b(?:quiet|quieter|funny|fun|nicer|sweet|cool|smart|serious|work|working|professional|cold|simple|late)\b/.test(s)) && !/\b(?:quiet|quieter|funnier|funny|smarter)\b/.test(!/\blook\b/.test(s) && !previewing && !about ? s : '')) return { name };
  }
  return null;
}

/** What a look sets. @param style the look and way of working as they are: what a look does not name stays */
function patchOf(name, style = {}) {
  const { THEMES } = require('../../renderer/themes.js'), l = LOOKS[name], hex = (n) => THEMES.find((t) => t.name === n).a;
  return { accent: hex(l.accent), ...(l.look && { look: l.look }), styleKit: { ...style, windowColor: 'match', singleColor: false, ...l.kit, ...(l.kit.windowColor && { windowColor: hex(l.kit.windowColor) }) } };
}

/** Another one than those that were shown. */
function another(shown = [], random = Math.random) {
  const left = ORDER.filter((k) => !shown.includes(k)), from = left.length ? left : ORDER.filter((k) => k !== shown.at(-1));
  return from[Math.floor(random() * from.length) % from.length];
}

module.exports = { LOOKS, lookFor, patchOf, another, answerTo };
