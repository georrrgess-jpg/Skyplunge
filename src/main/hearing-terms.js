'use strict';
// The words of the programs of 9.0 that a transcriber writes down as everyday ones: "extrude" comes back as "exclude",
// "hi-hat" as "high hat" or "hi, Pat". For each kind of work: how to know that it is what they are at, the words to listen
// for, likeliest first, and what is written in their place when they are missed.
//
// Two uses. expects() are hints for the transcriber, which takes only few, so only those of the program in front.
// mendTerms() puts right what was missed all the same, and only where the work is plain: from the program in front, or from
// a word of the same trade in the sentence. "High hat" at a dinner table stays what it is. It never touches a sentence of
// something else, two such slips of one trade make it plain as well, and it changes nothing that could be meant as it stands in that very program.

// [the programs, words to listen for, [what is written, what was said]]
const FIELDS = {
  blender: [/\bblender\b|\.blend\b/i, ['extrude', 'bevel', 'UV unwrap', 'Eevee', 'Cycles', 'keyframe', 'subdivision', 'retopology', 'boolean', 'weight paint', 'HDRI', 'normals'], [
    [/\b(?:ex ?trued|ex ?true|x ?trude|exclude)(?= (?:the |this |that |it|along|by|up|down|inwards?|outwards?|those|these))/i, 'extrude'], [/\b(?:bevelled|bevil|beveled|be ?vel|devil)(?= (?:the |this |that |all |those |it |modifier))/i, 'bevel'],
    [/\b(?:you ?v|you've ie|u ?v|you be|you ?vee)(?= (?:unwrap|map|editor|maps|island|islands|seams?|layout))/i, 'UV'], [/\b(?:un ?rap|on wrap|unwrapped?)(?= (?:the |this |it))/i, 'unwrap'], [/\b(?:eve|evie|e\.? ?v\.?|ee ?vee)(?= (?:render|instead|renderer|engine))/i, 'Eevee'],
    [/\b(?:key ?frame|he frame|key fame)s?\b/i, 'keyframe'], [/\bsub ?division (?:service|surfaces?)\b/i, 'subdivision surface'], [/\b(?:retro|re) ?topology\b/i, 'retopology'], [/\b(?:bully an|boolean's|bullion)(?= (?:modifier|cut|union|difference))/i, 'boolean'],
    [/\b(?:h\.? ?d\.? ?r\.? ?i\.?|hd rye|age dri)\b/i, 'HDRI'], [/\bshade (?:smooth|smoothie)\b/i, 'shade smooth'], [/\bvertexes\b/i, 'vertices'],
  ]],
  music: [/\b(?:fl studio|ableton|reaper|cubase|logic|bitwig|studio one|garageband|audacity)\b|\.(?:flp|als|rpp)\b/i, ['hi-hat', 'sidechain', 'FL Studio', 'Ableton', 'piano roll', 'reverb', 'EQ', 'MIDI', 'VST', '808', 'BPM', 'quantize'], [
    [/\b(?:high|hi|higher) ?hats?\b|\bhi,? pat\b|\bhigh at\b/i, (m) => (/s$/i.test(m) ? 'hi-hats' : 'hi-hat')], [/\b(?:side|site|sight) ?(?:chain|change|chained)\b/i, 'sidechain'], [/\b(?:f\.? ?l|effel|ef el|flo) studio\b/i, 'FL Studio'], [/\b(?:able ton|abel ton|a bolton|abelton|able tun)\b/i, 'Ableton'],
    [/\bpiano (?:role|rolls?|row)\b/i, 'piano roll'], [/\b(?:re ?verb|river|reaver)(?= (?:on|to|off|tail|send|bus))/i, 'reverb'], [/\be\.? ?q\.?(?= |$)|\beek you\b/i, 'EQ'], [/\b(?:mid-?y|middy|mini)(?= (?:notes?|file|clip|track|keyboard|export))/i, 'MIDI'],
    [/\bv\.? ?s\.? ?t\.?s?\b/i, 'VST'], [/\b(?:eight ?oh ?eight|8 ?0 ?8|eight hundred and eight|eight zero eight)s?\b/i, '808'], [/\b(?:beats per minute|b\.? ?p\.? ?m\.?)\b/i, 'BPM'], [/\b(?:quantise|quantised|quantized?|quantum eyes)\b(?= (?:the|it|this|those|to))/i, 'quantize'],
    [/\b(?:snair|snayer|snare's|snail)(?= (?:up|down|on|louder|quieter|drum|hit|track|and))/i, 'snare'], [/\b(?:kik|kicked)(?= (?:drum|and|on|up|down))/i, 'kick'],
  ]],
  papers: [/\b(?:overleaf|latex|texstudio|texmaker|zotero|mendeley|endnote|jstor|google scholar)\b|\.(?:tex|bib)\b/i, ['LaTeX', 'Zotero', 'Overleaf', 'BibTeX', 'citation', 'DOI', 'abstract', 'preamble', 'footnote', 'et al.', 'APA', 'arXiv'], [
    [/\b(?:la ?tech|lay ?tech|latex|lah tech)\b/i, 'LaTeX'], [/\b(?:zo ?tero|so terror|zotarro|soterro|zoe tarot|zotaro)\b/i, 'Zotero'], [/\b(?:over ?leaf|over leave|overly)(?= (?:project|document|file|and|to|page)|$)/i, 'Overleaf'], [/\b(?:bib ?tech|bib ?tex|bib text|bip tech)\b/i, 'BibTeX'],
    [/\b(?:d\. ?o\. ?i\.?|dee oh eye|(?<=\b(?:the|a|by|its|this|with|from) )d ?o ?i)(?![\w'])/i, 'DOI'], [/\bpre ?amble\b/i, 'preamble'], [/\b(?:et ?all|at all|and tall)(?= (?:19|20)\d\d)/i, 'et al.'], [/\b(?:a\.? ?p\.? ?a\.?|a pa)(?= (?:style|format|seven|7))/i, 'APA'], [/\b(?:archive|ark ?hive|are ?kive)(?= (?:paper|preprint|link|version))/i, 'arXiv'],
  ]],
  making: [/\b(?:tinkercad|fusion|freecad|onshape|openscad|cura|prusaslicer|bambu studio|orcaslicer|solidworks|kicad|arduino)\b|\.(?:stl|3mf|step|ino|gcode)\b/i, ['Tinkercad', 'STL', 'infill', 'fillet', 'chamfer', 'KiCad', 'Arduino', 'PrusaSlicer', 'nozzle', 'G-code', 'breadboard', 'ESP32'], [
    [/\b(?:tinker ?(?:cat|card|cart|cad|kad)|thinker ?cad|tinka cad)\b/i, 'Tinkercad'], [/\bs\.? ?t\.? ?l\.?\b|\bes tee el\b/i, 'STL'], [/\b(?:in ?phil|in ?fill|in fell|infield)\b/i, 'infill'], [/\b(?:fill it|fill-it|filet|fillit)(?= (?:the|those|these|all|every|of))/i, 'fillet'], [/\b(?:champ ?fer|chamber|sham ?fer|champ for)(?= (?:the|those|these|all|every|of))/i, 'chamfer'],
    [/\b(?:key ?cad|ki ?cad|kick ?ad|kai cad|kick add)\b/i, 'KiCad'], [/\b(?:are ?do ?ino|r do we know|arduin ?o|our duino|audrino)\b/i, 'Arduino'], [/\b(?:prusa|proosa|prussia|pressure|bruiser) ?slicer\b/i, 'PrusaSlicer'], [/\b(?:gee|g|jee) ?code\b/i, 'G-code'], [/\bbread ?(?:bored|board)\b/i, 'breadboard'],
    [/\b(?:e\.? ?s\.? ?p\.?) ?(?:32|thirty ?two)\b/i, 'ESP32'], [/\b(?:nozzel|nossle|nuzzle)\b/i, 'nozzle'],
  ]],
  film: [/\b(?:davinci resolve|resolve|premiere|capcut|final cut|after effects|kdenlive|obs(?: studio)?)\b|\.(?:drp|prproj|mov|mp4)\b/i, ['DaVinci Resolve', 'Fairlight', 'colour grade', 'LUT', 'B-roll', 'timeline', 'keyframe', 'crossfade', 'jump cut', 'proxy', 'ripple delete', 'lower third'], [
    [/\b(?:da|the|de) ?vinci (?:resolves?|resolved|result)\b/i, 'DaVinci Resolve'], [/\b(?:fair|fare|ferry) ?(?:light|lights|like)\b/i, 'Fairlight'], [/\b(?:l\.? ?u\.? ?t|lutt|loot|lot)(?= (?:on|to|file|from|for))/i, 'LUT'], [/\b(?:bee|be|b) ?(?:roll|role)\b/i, 'B-roll'], [/\btime ?(?:line|lime|lion)\b/i, 'timeline'],
    [/\b(?:key ?frame|he frame)\b/i, 'keyframe'], [/\bcross ?(?:fade|fate|faith|face)\b/i, 'crossfade'], [/\b(?:ripple|triple|rebel) delete\b/i, 'ripple delete'], [/\b(?:lower|lore|law) ?(?:third|thirds|turd)\b/i, 'lower third'], [/\b(?:colou?r|caller) (?:grade|great|grate)\b/i, 'colour grade'],
  ]],
  design: [/\b(?:figma|illustrator|photoshop|indesign|affinity|canva|gimp|inkscape)\b|\.(?:psd|ai|indd|fig|svg)\b/i, ['kerning', 'Figma', 'SVG', 'CMYK', 'artboard', 'layer mask', 'vector', 'Pantone', 'bleed', 'serif', 'opacity', 'pen tool'], [
    [/\b(?:kurn?ing|curning|turning|cunning|carning|kernning)(?= (?:between|of the (?:letters|word|logo|title|headline)|tighter|looser))/i, 'kerning'], [/\b(?:fig ?ma|sigma|figmar|fick ma)\b/i, 'Figma'], [/\b(?:s\.? ?v\.? ?g\.?|as vg)\b/i, 'SVG'], [/\b(?:c\.? ?m\.? ?y\.? ?k\.?|see my k)\b/i, 'CMYK'], [/\bart ?(?:board|bored)\b/i, 'artboard'],
    [/\b(?:layer|later|lair) (?:mask|masque|max)\b/i, 'layer mask'], [/\b(?:pan ?tone|pan ton|panton)\b/i, 'Pantone'], [/\b(?:sarah ?f|sheriff|seraph|sarif)(?= font|s?$)/i, 'serif'], [/\b(?:o ?pacity|a pacity|capacity)(?= (?:to|of|at|down|up))/i, 'opacity'],
  ]],
  code: [/\b(?:visual studio code|vs ?code|visual studio|github|gitlab|git ?kraken|terminal|powershell|intellij|pycharm|webstorm|postman|docker)\b|\.(?:js|ts|py|java|cs|cpp|rs|go)\b/i, ['git rebase', 'npm', 'pull request', 'merge conflict', 'localhost', 'regex', 'JSON', 'TypeScript', 'Kubernetes', 'Docker', 'linter', 'refactor'], [
    [/\b(?:get|git|gits|jit|good) (?:rebase|re ?base|rebates?|re base|free base)\b/i, 'git rebase'], [/\b(?:get|jit) (?=(?:push|pull|commit|stash|status|checkout|log|diff|merge|fetch|bisect|clone|init|blame)\b)/i, 'git '], [/\b(?:n\.? ?p\.? ?m\.?|end pm|and pm)(?= (?:install|run|start|test|update|i\b|audit|publish))/i, 'npm'], [/\bpool (?:request|requests)\b/i, 'pull request'],
    [/\blocal ?(?:host|ghost|post)\b/i, 'localhost'], [/\b(?:reg ?ex|red ?jacks|rejects|regx)(?= (?:for|that|to|which))/i, 'regex'], [/\b(?:j ?son|jason|jay ?son)(?= (?:file|object|response|array|from|out|into|format|body|schema))/i, 'JSON'], [/\btype ?scripts?\b/i, 'TypeScript'], [/\b(?:cooper ?net(?:t?is|ease)|kuber ?net(?:is|ease|es)|cuban ?et(?:is|ease)s?)\b/i, 'Kubernetes'], [/\b(?:doctor|darker|dock ?her) (?=(?:compose|container|image|desktop|build|file)\b)/i, 'Docker '],
    [/\b(?:re ?factor|refracto?r|re factory)\b/i, 'refactor'], [/\b(?:lin ?ter|lint her|splinter)\b(?= |$)/i, 'linter'],
  ]],
  words: [/\b(?:anki|obsidian|notion|quizlet)\b/i, ['Anki', 'Obsidian', 'cloze', 'flashcard', 'spaced repetition', 'Notion', 'backlink', 'deck'], [
    [/\b(?:an ?key|anky|hanky|on key|angkey)(?= (?:deck|cards?|and|sync))/i, 'Anki'], [/\b(?:ob ?sidian|obsidium|obsideon|up city in)\b/i, 'Obsidian'], [/\b(?:clothes|close|claws|clause)(?= (?:card|cards|deletion|deletions)\b)/i, 'cloze'], [/\bflash ?(?:card|cart|guard)(s?)\b/i, 'flashcard$1'], [/\bspace(?:d)? (?:repetition|petition)\b/i, 'spaced repetition'],
  ]],
};
/** Names of programs in their usual misspellings, which mean nothing else anywhere. */
const PLAIN = /^(?:tinker ?(?:cat|kad|cad)|thinker ?cad|da ?vinci resolve|able ton|abelton|zo tero|zotaro|zotarro|soterro|la tech|bib ?tech|key ?cad|ki cad|prusa slicer|proosa slicer|cooper ?nett?is|kuber net(?:is|es)|fl studio|flo studio|f\.? ?l studio|obsideon|obsidium|audrino)$/i;
const LISTENED = 12, END = /\s[-–—|]\s/;

/** Of a title only its end counts: the program, or the page and the browser. "Notes on Blender - Word" is a letter. */
function programIn(title) {
  const parts = String(title || '').split(END);
  return parts.slice(/\b(?:chrome|edge|firefox|brave|opera|vivaldi|chromium)\b/i.test(parts.at(-1)) || /^\W*$/.test(parts.at(-1)) ? -2 : -1).join(' - ');
}
/** @returns the kinds of work that a window is for */
const fieldsOf = (title) => Object.entries(FIELDS).filter(([, [re]]) => re.test(programIn(title))).map(([name]) => name);

/** Words to listen for with this window in front, likeliest first: for vocabulary({ trade }) in ./hearing.js. */
const expects = (title = '') => [...new Set(fieldsOf(title).flatMap((f) => FIELDS[f][1]))].slice(0, LISTENED);

const looks = new Map(); // how the words of a trade are looked for, made once
const lookFor = (name, list) => looks.get(name) || looks.set(name, new RegExp(`\\b(?:${list.filter((w) => w.length > 4).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') || '(?!)'})s?\\b`, 'i')).get(name);

/** Whether a word of that trade, written as it should be, stands in the sentence: then the work is plain without a window. */
const speaksOf = (text, [re, list, slips], name) => re.test(text) || slips.filter(([slip, right]) => { const m = slip.exec(text); return m && m[0].toLowerCase() !== String(right).toLowerCase(); }).length > 1 || lookFor(name, list).test(text);

/**
 * Puts right what a transcriber makes of these words.
 * @param front the title of the window in front  @param known (text) whether it is understood as it stands; then it is left alone
 * @returns { text, from: what was written, to: what was meant }
 */
function mendTerms(text, { front = '', known = () => false } = {}) {
  const none = { text };
  if (!text || text.length > 600 || /["“”]/.test(text)) return none;
  const here = new Set(fieldsOf(front)), from = [], to = [];
  let now = text;
  for (const [name, field] of Object.entries(FIELDS)) {
    const plain = here.has(name) || speaksOf(now, field, name);
    for (const [re, right] of field[2]) {
      now = now.replace(new RegExp(re.source, 'gi'), (m, ...rest) => {
        const is = typeof right === 'function' ? right(m) : right.replace('$1', typeof rest[0] === 'string' ? rest[0] : ''), end = / $/.test(m) && !/ $/.test(is) ? ' ' : '';
        if ((!plain && !PLAIN.test(m.trim())) || m.trim().toLowerCase() === is.trim().toLowerCase()) return m;
        from.push(m.trim());
        to.push(is.trim());
        return is + end;
      });
    }
  }
  return from.length && !known(text) ? { text: now, from: from.join(', '), to: to.join(', ') } : none;
}

module.exports = { expects, mendTerms, fieldsOf, FIELDS };
