'use strict';
// Which sentences ask for a drawing after a picture that is there already: "draw
// this", "copy this drawing", "sketch the photo beach.jpg", "a poster in this
// style". Says where the picture is, how to draw it, and whether that can be done
// by hand on this computer or wants a new picture from the image model.
const { core, newPicture } = require('./wish');
const { findStyle } = require('./styles');

// Things that somebody has drawn, and things that a camera or a screen has made. "Copy this photo" means the clipboard, "copy this drawing" does not.
const ART = '(?:drawings?|paintings?|sketch(?:es)?|artworks?|logos?|illustrations?|doodles?|cartoons?|portraits?|posters?|icons?)';
const PIC = '(?:pictures?|photos?|images?|photographs?|pics?|screen ?shots?|selfies?|snapshots?|scans?)';
const ANY = `(?:${ART}|${PIC})`;
const KIND = '(?:picture|photo|image|file|drawing|painting|sketch|screen ?shot|logo|pic)';
const FOLDER = '(downloads?|desktop|pictures|photos|documents|screenshots)(?: folder)?';
const IN = `(?: (?:from|in|on|out of) (?:my |the )?${FOLDER})?`;
const NICE = '(?:(?:nice|lovely|beautiful|cool|little|old|great|cute|whole|entire|original|selected|copied|open|attached|amazing) )*';
const GOT = "(?: (?:that |which )?i(?:'ve| have)? (?:just )?(copied|selected|highlighted|opened|dropped|gave you|clicked)(?: (?:here|there|in explorer))?)?";
const NOTE = "(?: (?:in front(?: of me)?|here|there|under (?:my|the) (?:mouse|cursor|pointer)|(?:on|in) (?:my|the|this) (?:screen|browser|window|page|tab|website|viewer)))?";

/** What a phrase says about where the picture is. @returns { kind, name?, folder?, clear } or null; clear: it cannot be Bob's own */
function sourceOf(said) {
  const raw = said.trim().replace(/^["“]|["”]$/g, ''), t = raw.toLowerCase();
  let m;
  // "The picture on the left": of what lies side by side on the screen.
  if ((m = /^(.+?) (?:(?:that(?:'s| is) )?(?:on|to|at) )(?:the |my )?(left|right)(?:[- ]hand)?(?: side| half)?(?: of (?:my |the |this )?(?:screen|page|window|monitor))?$/.exec(t))) {
    const what = /^(?:the|this|that) (?:one|thing)$/.test(m[1]) ? { kind: 'pointed' } : sourceOf(m[1]);
    return what && ['pointed', 'front'].includes(what.kind) ? { kind: 'front', side: m[2], clear: true } : null;
  }
  if (/^(?:this|this one)$/.test(t)) return { kind: 'pointed', bare: true };
  if ((m = new RegExp(`^(?:the |my |this )?(?:${KIND} |file )?(?:called |named )?["“']?([^"”'/\\\\]{1,80}\\.(?:png|jpe?g|gif|webp|bmp|heic|avif|svg))["”']?${IN}$`).exec(t))) return { kind: 'file', name: raw.slice(t.indexOf(m[1]), t.indexOf(m[1]) + m[1].length), folder: m[2] || '', clear: true };
  if ((m = new RegExp(`^(?:the |my )?(?:very )?(?:last|latest|newest|most recent) (${KIND}|download)(?: i (?:took|made|saved|downloaded))?${IN}$`).exec(t))) return { kind: 'latest', name: /screen/.test(m[1]) ? 'screenshot' : '', folder: m[2] || (m[1] === 'download' || /downloaded/.test(t) ? 'downloads' : ''), clear: true };
  if ((m = new RegExp(`^(?:the |my |a )${KIND} (?:called|named|with the name) ["“']?(.{1,60}?)["”']?${IN}$`).exec(t))) return { kind: 'file', name: m[1], folder: m[2] || '', clear: true };
  if ((m = new RegExp(`^(?:the |my )${KIND} of (?:the |my |our |a )?(.{1,40}?) (?:from|in|on) (?:my |the )?${FOLDER}$`).exec(t) || new RegExp(`^(?:the |my )(.{1,40}?) ${KIND} (?:from|in|on) (?:my |the )?${FOLDER}$`).exec(t))) return { kind: 'file', name: m[1], folder: m[2], clear: true };
  if (/^(?:what i(?:'ve| have)? (?:just )?copied|(?:my|the) clipboard|(?:the |my )?(?:picture|photo|image|drawing) (?:on|in|from) (?:my|the) clipboard)$/.test(t)) return { kind: 'copied', clear: true };
  if (/^(?:the|my) reference(?: (?:picture|photo|image))?$/.test(t)) return { kind: 'kept', clear: true };
  if ((m = new RegExp(`^(?:this|that|the|my|these) ${NICE}(${ANY})${GOT}${NOTE}$`).exec(t))) {
    if (/^my (?:pictures|photos|images|drawings)$/.test(t)) return null;
    const how = m[2] || (/\bcopied\b/.test(t) ? 'copied' : /\bselected\b/.test(t) ? 'selected' : '');
    if (/copied/.test(how)) return { kind: 'copied', clear: true };
    if (/dropped|gave/.test(how)) return { kind: 'kept', clear: true };
    if (/selected|highlighted|clicked/.test(how)) return { kind: 'selected', clear: true };
    const seen = /\b(?:on|in) (?:my|the|this) (?:screen|browser|window|page|tab|website|viewer)$|\b(?:mouse|cursor|pointer|in front(?: of me)?)$/.test(t);
    // "The picture" is the one that they talk about, and that may be anything.
    if (/^the /.test(t) && !seen && !how) return { kind: 'pointed', vague: true };
    return { kind: seen ? 'front' : 'pointed', drawn: new RegExp(`^${ART}$`).test(m[1]), clear: seen || /photo|screen|selfie|scan|snap/.test(m[1]) || !!how };
  }
  if (/^(?:this|that) (?:part|area|corner|bit|piece|region) of (?:my|the) screen$/.test(t)) return { kind: 'front', clear: true };
  if ((m = /^(?:a (?:picture|photo|portrait|drawing) of )?(?:my|our) ((?:little |old |new )?(?:dog|cat|puppy|kitten|horse|pony|rabbit|bunny|hamster|guinea pig|parrot|bird|fish|turtle|tortoise|pet|car|bike|motorbike|boat|house|garden|son|daughter|baby|kids?|children|wife|husband|girlfriend|boyfriend|mum|mom|dad|mother|father|grandma|grandpa|grandmother|grandfather|family|friend|face|room))$/.exec(t))) return { kind: 'mine', name: m[1].replace(/^(?:little|old|new) /, ''), clear: true };
  return null;
}

// How it is to be drawn by hand. The more exact words stand first.
const MEDIA = [
  ['colourpencil', /colou?red pencils?|colou?r pencils?|crayons?|wax crayons?/],
  ['pencil', /pencils?(?: (?:drawing|sketch))?|graphite|charcoal|sketch|pencil (?:on|with) paper/],
  ['lines', /(?:clean |simple |black |thin )?(?:line ?-?(?:art|drawing|work)|lines(?: only)?|outlines?|contours?)|colou?ring page|just (?:the )?(?:lines|outlines?)/],
  ['ink', /(?:pen and )?ink(?: (?:drawing|sketch|pen))?|(?:ballpoint |fountain |black )?pen(?: drawing| sketch)?|biro|cross ?-?hatch(?:ing|ed)?|etching|engraving/],
  ['watercolour', /water ?-?colou?rs?(?: (?:painting|picture))?|aquarelle/],
  ['flat', /flat (?:vector|colou?rs?|shapes|illustration|design)|flat|vector(?: (?:art|graphic|drawing|illustration))?/],
  ['oil', /oils?(?: (?:paint|colou?rs?|painting|on canvas))?|acrylics?|gouache|impasto|(?:thick |big |bold )?brush ?strokes|(?:a )?painting/],
];
const mediumOf = (words) => MEDIA.find(([, re]) => new RegExp(`^(?:an? |the )?(?:nice |simple |quick |rough |soft |loose |detailed )?(?:${re.source})(?: (?:style|drawing|sketch|version|picture))?$`).test(words))?.[0] || null;

const BY = { draw: 'paint', sketch: 'pencil', doodle: 'lines', paint: 'oil', repaint: 'oil', trace: 'lines', copy: 'paint', replicate: 'paint', recreate: 'paint', reproduce: 'paint', redraw: 'paint', imitate: 'paint', 're-draw': 'paint', reproduct: 'paint' };
const HAND = /^(draw|sketch|doodle|paint|repaint|trace|copy|replicate|recreate|reproduce|redraw|re-draw|imitate|draw a copy of|make a (?:drawing|sketch|painting|copy|replica|pencil drawing|pencil sketch|line drawing|watercolou?r|watercolou?r painting|oil painting) (?:of|from)|(?:make|do|create) a (?:hand ?-?drawn|hand ?-?painted) (?:copy|version) of) (?:me |us )?(.+)$/;
// Ways to say how, at the end. Each takes itself off and leaves the rest.
const MANNER = [
  [/,? (?:in|into|on|with|using|inside) (?:ms |microsoft )?paint$/, () => ({ paint: true })],
  [/,? (?:by hand|yourself|by yourself|stroke by stroke|line by line|with your own hand|on (?:the|your) (?:board|canvas)|on paper|for free|here|now|again|for me|please|,)$/, () => ({ hand: true })],
  [/,? (?:as (?:well|closely|exactly|faithfully|accurately|precisely|good) as (?:you can|possible)|(?:exactly|just)(?: (?:as|like|the way) it (?:is|looks))?|faithfully|precisely|accurately|(?:exactly )?one to one|1:1|in (?:great|full|high|fine|lots of|as much) detail(?: as (?:you can|possible))?|in detail|with (?:all|every|lots of) (?:the )?details?)$/, () => ({ hand: true, detail: 1.7 })],
  [/,? (?:roughly|quickly|simply|loosely)$/, () => ({ detail: 0.5 })],
  [/,? in (?:black and white|gr[ae]y|grey ?scale)$/, () => ({ colour: false })],
  [/,? in (?:full )?colou?rs?$/, () => ({ colour: true })],
];
const OTHER_PROGRAM = /\b(?:in|into|on|with|using|inside) (?:my |the |a |an |this |ms |microsoft |google |adobe )*(?:word|excel|powerpoint|photoshop|illustrator|canva|figma|gimp|krita|inkscape|docs?|document|sheets?|slides?|spreadsheet|table|notion|code|html|css|svg|python|autocad|blender|email|chat|file)\b/;
const SCHEME = /\b(?:diagram|flow ?-?chart|chart|graph|mind ?-?map|table|timeline|infographic|schema|spreadsheet|summary|list|text|conclusion|curtains?|attention|line in the sand|close|end|plan|wire ?-?frame|mock-?up|documents?|presentations?|letters?|emails?|folders?|songs?|essays?|report|website|app|widget|video|gif|pdf|png|jpe?g)\b/;
const THEN = /\b(?:then|and (?:then |also )?(?:save|send|email|open|print|post|upload|paste|attach|insert|put|add|share|copy|show|tell|write|find|search))\b/;

/** Takes the words about the manner off the end. @returns { rest, how } */
function manner(t) {
  let how = {}, rest = t, m;
  for (let again = true; again; ) {
    again = false;
    for (const [re, say] of MANNER) if ((m = re.exec(rest)) && m.index > 3) (rest = rest.slice(0, m.index)), (how = { ...say(m), ...how }), (again = true);
    if (!how.medium && (m = /,? (?:as|in|into|with|like|to) ([\w-]+(?: [\w-]+){0,4} ?)$/.exec(rest)) && mediumOf(m[1])) (how.medium = mediumOf(m[1])), (rest = rest.slice(0, m.index)), (again = true);
  }
  return { rest, how };
}

/**
 * @returns null, or
 *  { way: 'hand', source, medium, detail?, colour?, paint? }
 *  { way: 'model', source?, style?, wish, change, look? } source: what is to be seen, style: what it is to look like
 *  { way: 'keep', source }
 */
function fromReference(text) {
  const raw = core(text), t = raw.toLowerCase();
  if (!t || t.length > 300 || /\?$/.test(String(text).trim()) && !/\b(?:can|could|would|will) you\b/i.test(text) || /^(?:how|what|why|when|where|who|which|is|are|do|does|did|if|don't|do not|never)\b/.test(t) || THEN.test(t)) return null;
  const same = (part) => raw.slice(t.indexOf(part), t.indexOf(part) + part.length);
  let m;
  // "Use this as a reference", and what for.
  if ((m = /^(?:use|take|keep|remember) (.+?) (?:as (?:a |the |your |my )?(?:style )?(?:reference|inspiration|model|template)|for reference)(?:(?: for| to draw| and draw| to make| and make|,? then draw) (.+))?$/.exec(t))) {
    const source = sourceOf(m[1]);
    if (!source) return null;
    return m[2] ? fresh(same(m[2]), source, 'both', raw) : { way: 'keep', source };
  }
  // A new picture that takes after this one.
  if ((m = /^(?:(?:draw|paint|sketch|make|create|design|generate|do)(?: me| us)? )?(?:a |another |one more |some )(?:new )?(?:picture|image|one|photo|drawing|painting|something)s? (?:(?:just |a lot |much |very )?like|similar to|based on|inspired by|from) (.+)$/.exec(t))) {
    const source = sourceOf(m[1].replace(/^(?:this|that) one$/, 'this'));
    if (source) return { way: 'model', source, wish: 'a new picture like this one', change: '', fresh: true, clear: true };
  }
  const like = /^(draw|paint|sketch|make|create|design|generate|illustrate)(?: me| us)? (.+?),? (?:in (?:this|that|the same|its|the reference'?s?) (?:style|look|manner)|(?:in|with) the (?:same )?(?:style|look|manner) (?:of|as|from) (.+)|(?:like|based on|inspired by|from|after) (.+)|(?:with|using|and use) (.+?) as (?:a |the |my )?(?:style )?(?:reference|inspiration|model|template))$/.exec(t);
  if (like) {
    const [, verb, what, styled, after, using] = like, source = styled || after || using ? sourceOf((styled || after || using).replace(/^(?:this|that) one$/, 'this')) : { kind: 'pointed', clear: true }, content = sourceOf(what);
    // "Draw my dog in the style of this painting": one picture for each.
    if (source && content && !after) return { way: 'model', source: content, style: { ...source, clear: true }, wish: same(what), change: '', clear: true };
    if (source) return fresh(`${verb} ${same(what)}`, source, styled || (!after && !using) ? 'style' : 'both', raw);
  }
  // "Turn my dog into an astronaut", "draw this photo as a superhero".
  const turned = /^(?:turn|make|change|transform|convert) (.+?) (?:into|look like) (.+)$/.exec(t);
  if (turned) {
    const source = sourceOf(turned[1]);
    return source && source.kind !== 'pointed' && source.kind !== 'copied' && !SCHEME.test(turned[2]) && !OTHER_PROGRAM.test(t) ? { way: 'model', source, wish: same(turned[2]), change: raw, look: findStyle(turned[2])?.id || null, clear: true } : null;
  }
  if (!(m = HAND.exec(t))) return null;
  const verb = m[1].split(' ')[0], made = /^(?:make|do|create) an? (.+?) (?:of|from)$/.exec(m[1])?.[1], { rest, how } = manner(m[2]);
  if (OTHER_PROGRAM.test(rest) || OTHER_PROGRAM.test(t.replace(/\bpaint\b/g, ''))) return null;
  // "Redraw it in pencil" with nothing of his on the board is about theirs.
  const source = rest === 'it' && (how.medium || /^(?:redraw|trace|replicate)$/.test(verb)) ? { kind: 'pointed', bare: true } : sourceOf(rest);
  if (source) {
    if (source.vague && !how.medium && !how.hand && !how.paint && !/^(?:replicate|recreate|reproduce|redraw|trace|sketch)/.test(verb)) return null;
    // "Copy this picture" is for the clipboard. By hand, or a drawing: then it is for the pencil.
    if (verb === 'copy' && !(source.drawn || how.hand || how.medium || how.paint)) return null;
    if (source.bare && /^(?:copy|recreate|reproduce|imitate|doodle)$/.test(verb) && !Object.keys(how).length) return null;
    const medium = how.medium || (made && mediumOf(made)) || (verb === 'trace' && source.drawn ? 'paint' : BY[verb] || 'paint');
    return { way: 'hand', source, medium, ...(how.detail ? { detail: how.detail } : {}), ...('colour' in how ? { colour: how.colour, ...(how.colour && medium === 'pencil' ? { medium: 'colourpencil' } : {}) } : {}), ...(how.paint ? { paint: true } : {}), clear: !!source.clear };
  }
  // "Draw my dog as an astronaut": something else becomes of it.
  if ((m = /^(.+?),? (as|into|in|with|wearing|on|at|riding|holding|playing) (.+)$/.exec(rest)) && !SCHEME.test(m[3]) && /^(?:draw|paint|sketch|redraw|repaint)$/.test(verb)) {
    const from = sourceOf(m[1]);
    if (!from || from.bare || from.vague || (from.kind === 'pointed' && !/^(?:as|into|in|wearing)$/.test(m[2]))) return null;
    const look = findStyle(m[3]);
    return { way: 'model', source: from, wish: same(`${m[2]} ${m[3]}`), change: raw, look: look && !m[3].replace(look.said, '').replace(/\b(?:an?|the|style|of|picture|character)\b/g, '').trim() ? look.id : null, clear: !!from.clear };
  }
  return null;
}
const MADE = new RegExp(`^(?:an? |the |some |another |my |our |two |three )?(?:[\\w'-]+ ){0,3}(?:${ART}|${PIC}|wallpapers?|(?:birthday |christmas |greeting )?cards?|banners?|flyers?|stickers?|(?:book |album )?covers?|avatars?|patterns?|comics?)(?: (?:for|of|about|with|that says) .+)?$`, 'i');
/** A wish of their own, made with a picture beside it. It has to be a wish for a picture. */
function fresh(wish, source, role, raw) {
  const plain = /^(?:draw|paint|sketch|make|create|design|generate|illustrate)\b/i.test(wish) ? wish : `draw ${wish}`, thing = plain.replace(/^\w+ (?:me |us )?/, '');
  if (SCHEME.test(thing.toLowerCase()) || !(MADE.test(thing) || newPicture(plain) || newPicture(plain.replace(/^(?:make|create|design|generate)\b/i, 'draw')) || (/^(?:draw|paint|sketch)\b/i.test(plain) && newPicture(`draw ${thing} in a garden`)))) return null;
  if (/^(?:it|this|that|them|him|her|me|us)\b/i.test(thing)) return null;
  return { way: 'model', ...(role === 'style' ? {} : { source }), style: source, wish: thing, change: '', said: raw, clear: true };
}

/** What they want of a drawing that Bob has made after a picture. @returns { kind: 'redo', ...how } or compare, original, paint, or null */
function aboutReplica(text) {
  const t = core(text).toLowerCase().replace(/^(?:but |and |now |then |ok |make it |do it |try it |draw it |redraw it |paint it )+/, '').trim(), all = core(text).toLowerCase();
  if (!t || t.length > 120) return null;
  if (/^(?:compare (?:it|them|this|that|both|the (?:drawing|picture|two))(?: (?:with|to|and|against) (?:the )?(?:original|photo|picture|reference|real one))?|(?:show (?:me )?)?(?:it |them |both )?(?:side by side|next to (?:the original|each other))(?: with the original)?|(?:show me )?how close is it(?: to the original)?)$/.test(all.replace(/^(?:now |and )+/, ''))) return { kind: 'compare' };
  if (/^(?:show (?:me )?|let me see )(?:the original|the original (?:picture|photo|one)|the reference|my (?:photo|picture))(?: again)?$/.test(all)) return { kind: 'original' };
  if (/^(?:(?:draw|paint|do|copy|put) )?(?:it |this |that |the drawing )?(?:again )?(?:in|into|with) (?:ms |microsoft )?paint$/.test(t)) return { kind: 'paint' };
  if (/^(?:a (?:lot|bit|little) |much |even |with )?(?:more|finer) details?$|^(?:a (?:lot|bit|little) |much |even )?more detailed$|^(?:a (?:lot|bit|little) |much |even )?(?:closer|nearer|truer|more (?:accurate|precise|exact|faithful|similar)|more like)(?: to)?(?: (?:it|the (?:original|photo|picture|reference)))?$|^(?:look )?more like (?:the )?(?:original|photo|picture|reference)$|^closer$/.test(t)) return { kind: 'redo', more: 1.6 };
  if (/^(?:a (?:lot|bit|little) |much |even |with )?(?:less|fewer) (?:details?|strokes)$|^(?:a (?:lot|bit|little) |much |even )?(?:looser|simpler|rougher|less detailed)$/.test(t)) return { kind: 'redo', more: 0.55 };
  if (/^(?:use |with |in )?(?:a (?:lot|bit|little) |much |even )?(?:bigger|broader|larger|thicker|wider|bolder|coarser)(?: (?:brush ?-?strokes?|strokes?|brush(?:es)?|lines?|pencil|pen))$/.test(t)) return { kind: 'redo', broad: 1.6 };
  if (/^(?:use |with |in )?(?:a (?:lot|bit|little) |much |even )?(?:smaller|finer|thinner|narrower)(?: (?:brush ?-?strokes?|strokes?|brush(?:es)?|lines?|pencil|pen))$/.test(t)) return { kind: 'redo', broad: 0.65 };
  if (/^(?:in (?:full )?colou?rs?|coloured|colored|with colou?rs?|colou?r it(?: in)?)$/.test(t)) return { kind: 'redo', colour: true };
  if (/^(?:in )?(?:black and white|grey ?scale|gr[ae]y)$/.test(t)) return { kind: 'redo', colour: false };
  const m = /^(?:(?:how about|what about|try|the same|again) )?(?:it )?(?:in|as|with|into) (.+)$/.exec(t), medium = m && mediumOf(m[1]);
  return medium ? { kind: 'redo', medium } : null;
}

module.exports = { fromReference, aboutReplica, sourceOf, mediumOf };
