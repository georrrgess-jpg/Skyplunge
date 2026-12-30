'use strict';
// What a strict expert looks at, for each kind of thing: four to six points, how much each weighs, and what 3, 6 and 9 out of
// 10 look like. Without such examples a model gives everything a 7 or an 8, its own work most of all. A measure in ./measures
// may bring `points` of its own; its free text (`rubric`) goes along either way.
//
//   point: [key, weight, what it is about, a 3, a 6, a 9]     the key is one word, as the model writes it back

const WISH = (nine = 'everything that was asked for is there, down to the small print') => ['wish', 3, 'is it what was asked for, word by word', 'something asked for is missing or another thing was made', 'all of the main things, one detail ignored', nine];

const KINDS = {
  model: [
    WISH(), ['shape', 3, 'proportions and silhouette', 'lumpy, parts float or stick through each other', 'recognizable at once, one part is off', 'the outline alone tells what it is, every part sits right'],
    ['detail', 2, 'second and third look: edges, small forms', 'bare boxes and balls, razor-sharp edges', 'the big forms are finished, close up it is empty', 'bevels, small parts and variation where the eye rests'],
    ['surface', 2, 'colors and materials', 'one gray or random bright colors', 'fitting colors, all of the same dull material', 'a chosen palette; metal, cloth and skin differ'],
    ['light', 1, 'light, camera and background of the picture', 'too dark or burnt out, subject cut off', 'all is visible but flat', 'the subject stands out, soft shadow, good angle'],
  ],
  picture: [
    WISH(), ['layout', 3, 'order, alignment, room', 'things touch, overlap or hang off the edge', 'tidy, but nothing leads the eye', 'one thing is seen first, then second; margins are even'],
    ['type', 2, 'letters: choice, size, legibility', 'words can not be read or are cut off', 'legible, too many sizes or a dull default', 'readable from where it will hang, two fonts at most'],
    ['color', 2, 'palette and contrast', 'colors fight, words vanish in the background', 'fits, but has no accent', 'few colors, a clear accent, strong contrast'],
    ['craft', 2, 'finish: edges, sharpness, light', 'pixels, halos, stretched pictures', 'clean at first sight, a flaw close up', 'nothing gives away how it was made'],
  ],
  photo: [
    WISH('that was done which was asked for, and only that'), ['light', 3, 'exposure and contrast', 'burnt white or drowned black where something was to be seen', 'even, but flat', 'detail in clouds and shadows, and the eye goes to the main thing'],
    ['color', 2, 'white balance, skin, saturation', 'a color cast, orange or grey skin', 'right, but dull or a little too much', 'whites are white, skin is skin, rich and believable'], ['frame', 2, 'crop, horizon, what is in it', 'a tilted horizon, a cut-off head', 'straight, with things at the edge that distract', 'nothing could be left out, the crop leads to what matters'],
    ['natural', 3, 'traces of the work', 'halos, smears, fringes round a cutout', 'an edit that one notices when told of it', 'nobody would think that it was edited'],
  ],
  slides: [
    WISH('covers the topic for these listeners in the time they have'), ['message', 3, 'each slide says one thing, in its title', 'titles such as “Introduction”, paragraphs of text', 'one topic for each slide, titles only name it', 'read the titles alone and you know the whole talk'],
    ['words', 2, 'as little text as will do', 'walls of text below 18 points', 'bullets on every slide', 'under 30 words on most slides, large'],
    ['look', 2, 'layout, one style, alignment', 'overlapping boxes, a style on each slide', 'consistent but plain template', 'calm, one grid, the important thing is large'],
    ['proof', 2, 'charts, pictures, sources', 'decoration, or figures from nowhere', 'some charts, labels or sources missing', 'each claim has its figure and source, each chart its point'],
  ],
  music: [
    WISH('genre, mood, tempo and length are met'), ['groove', 3, 'drums and rhythm', 'stiff, random hits, clashes', 'steady loop that never changes', 'makes you nod; ghost notes, fills, small shifts'],
    ['harmony', 2, 'chords, bass and key', 'wrong notes, bass against the chords', 'right but only the four usual chords', 'the bass leads, voices move smoothly, some color'],
    ['hook', 2, 'something one remembers', 'nothing stands out', 'a melody that fits and is forgotten', 'one can hum it after hearing it once'],
    ['form', 2, 'how it develops', 'one loop from start to end', 'parts are there, all equally full', 'builds up, drops out, comes back changed'],
    ['mix', 1, 'balance and room', 'clipping or mud, one thing drowns the rest', 'all audible, narrow', 'low end clear, wide, nothing hurts'],
  ],
  film: [
    WISH(), ['story', 3, 'does it hold from the first second', 'no beginning, long dead stretches', 'clear order, slow start', 'a reason to stay in three seconds, each shot adds something'],
    ['cut', 2, 'rhythm of the cuts', 'jumps, cut-off words', 'clean, all shots equally long', 'cuts sit on the beat or the movement'],
    ['sound', 2, 'voice, music, loudness', 'voice drowned or clipping', 'understandable, music does not duck', 'voice clear, even loudness, quiet where it counts'],
    ['picture', 2, 'color, framing, words on screen', 'shots do not match, words cut off', 'even, but untouched', 'one look, titles in the safe area, readable'],
  ],
  audio: [
    WISH(), ['clarity', 3, 'is each word understood', 'hiss, hum or echo over the words', 'understandable, some noise in the pauses', 'close, clean, no distraction'],
    ['level', 2, 'loudness', 'clips, or changes so that one reaches for the volume', 'mostly even, too quiet or loud for its use', 'even from start to end at the usual loudness'],
    ['pace', 2, 'pauses, slips, cuts', 'long silences, cuts within words', 'tidy, some “um” left', 'flows, and no cut can be heard'],
    ['tone', 1, 'balance of bass and treble', 'boomy or tinny', 'a little dull or sharp', 'warm and clear, voices alike'],
  ],
  circuit: [
    WISH(), ['works', 3, 'would it work, and stay whole', 'short circuit, no resistor, floating input', 'works at the desk, no margin', 'right values with reserve, safe when a wire comes off'],
    ['wiring', 2, 'pins, polarity, ground', 'wrong pins or parts turned round', 'right, but tangled', 'each pin on purpose, ground shared, colors tell what is what'],
    ['code', 2, 'the program for it', 'does not fit the wiring', 'does it, with delay() blocking all else', 'names, no blocking, limits checked'],
    ['clear', 1, 'could somebody build it from this', 'values or labels missing', 'complete, order unclear', 'a beginner builds it at the first try'],
  ],
  shape: [
    WISH('measures and fit are met'), ['fit', 3, 'measures, tolerances, does it go together', 'sizes ignored, parts cannot join', 'sizes right, no play left', 'clearances of 0.2 to 0.4 mm where parts meet'],
    ['print', 3, 'can it be made', 'open or paper-thin walls, floating parts', 'prints with a lot of support', 'flat base, no steep overhang, walls thick enough'],
    ['strength', 2, 'does it hold in use', 'breaks where it is loaded', 'holds, sharp inner corners', 'fillets and ribs where the force goes'],
    ['form', 1, 'is it nice to look at and touch', 'raw blocks', 'plain and tidy', 'edges broken, proportions considered'],
  ],
  program: [
    WISH(), ['works', 3, 'does it do its job, also with odd input', 'stops with an error, or is wrong', 'right for the usual case', 'empty, huge and wrong input are handled'],
    ['use', 2, 'is it pleasant to use', 'one has to guess', 'clear, bare', 'says what it wants, answers at once, forgives slips'],
    ['code', 2, 'could somebody else go on with it', 'one lump, names like x1', 'readable, repeated pieces', 'small functions, plain names, reasons in comments'],
    ['look', 1, 'what it looks like', 'defaults, things out of line', 'tidy', 'calm, consistent, works on a small screen'],
  ],
  notebook: [
    WISH(), ['method', 3, 'does the analysis answer the question', 'wrong test, or result without a basis', 'fits, assumptions not looked at', 'right method, assumptions checked, limits said'],
    ['figures', 2, 'charts and tables', 'no labels or units', 'labeled, the point is hard to see', 'each says one thing, with units and readable'],
    ['story', 2, 'words between the cells', 'code only', 'headings, no conclusions', 'question, what was done, what it means'],
    ['again', 1, 'runs from top to bottom, for anybody', 'errors, or cells out of order', 'runs, paths of this PC', 'runs anywhere, seeds set'],
  ],
  latex: [
    WISH(), ['content', 3, 'is it right and enough', 'mistakes or gaps in substance', 'right, thin in places', 'an examiner finds nothing to add'],
    ['set', 2, 'how it is set', 'overfull lines, broken references', 'default look, some loose lines', 'nothing sticks out, figures where they are spoken of'],
    ['math', 2, 'formulas and notation', 'plain letters for math, changing signs', 'right, signs not explained', 'each sign is introduced once and kept'],
    ['sources', 2, 'references', 'missing or made up', 'there, not all of them in one form', 'each claim can be followed'],
  ],
  text: [
    WISH('kind, length, reader and every point asked for are met'), ['thread', 3, 'does one thought lead to the next', 'a heap of paragraphs in any order', 'beginning, middle and end, some jumps', 'cut any paragraph and something is missing'],
    ['substance', 3, 'something concrete, and true', 'only general words, claims from nowhere', 'some examples, one claim hangs in the air', 'examples, figures and names that carry the point; what is unsure is said'],
    ['style', 2, 'sentences one likes to read', 'padding, stock phrases, all sentences alike', 'clear, a little stiff or wordy', 'every word needed, verbs do the work, lengths vary'],
    ['voice', 1, 'does it sound like this person and suit the reader', 'like a brochure or a machine', 'neutral', 'one hears who wrote it'],
  ],
  sheet: [
    WISH(), ['right', 3, 'do the figures and formulas hold', 'errors, sums that leave rows out', 'right today, numbers typed into formulas', 'every result is a formula, checked by a second way'],
    ['order', 2, 'is it built so that one finds things', 'tables mixed on one sheet, no headings', 'headings there, inputs among results', 'inputs, sums and results apart; one row, one thing'],
    ['read', 2, 'can it be read at a glance', '##### or 14 decimals, no units', 'readable, the main result must be looked for', 'the answer stands on top, formats and units everywhere'],
    ['safe', 1, 'does it survive the next change', 'a new row breaks it', 'works if one is careful', 'new rows are taken along, wrong input is caught'],
  ],
  cards: [
    WISH(), ['right', 3, 'is each answer true and complete', 'mistakes', 'right, some half answers', 'nothing to correct'],
    ['one', 3, 'one question, one fact', 'lists of five to learn at once', 'mostly single facts', 'every card can be answered in five seconds'],
    ['ask', 2, 'does the question make one think', '“What is X?” all the way', 'some ask why or how', 'why, how and when, with context'],
  ],
  design: [
    ['purpose', 3, 'does it do its job for the one who looks at it', 'unclear what it is or what to do', 'clear after a moment', 'clear in three seconds, and one wants to act'],
    ['layout', 3, 'order, alignment, room', 'crowded, nothing lines up', 'tidy, nothing leads the eye', 'one thing first, then the next'],
    ['type', 2, 'letters', 'hard to read', 'legible, default', 'readable, with character'],
    ['color', 2, 'palette and contrast', 'fights', 'fits', 'few, with a clear accent'],
    ['finish', 1, 'the small things', 'different gaps, corners and icons', 'mostly alike', 'all of one mold'],
  ],
  any: [
    WISH(), ['whole', 3, 'is it finished', 'gaps or placeholders', 'finished, one part thin', 'nothing missing'],
    ['quality', 3, 'as good as from a professional', 'a rough try', 'decent, needs a pass', 'one would pay for it'],
    ['care', 1, 'the small things', 'slips at first sight', 'a slip close up', 'no slip found'],
  ],
};
/** Other names for the same: what a tool or a person calls it. */
const SAME = { essay: 'text', letter: 'text', report: 'text', paper: 'text', speech: 'text', story: 'text', mail: 'text', writing: 'text', song: 'music', beat: 'music', track: 'music', mix: 'music', podcast: 'audio', voice: 'audio', video: 'film', clip: 'film', presentation: 'slides', deck: 'slides', poster: 'picture', flyer: 'picture', logo: 'picture', selfie: 'photo', portrait: 'photo', image: 'picture', render: 'model', scene: 'model', part: 'shape', spreadsheet: 'sheet', workbook: 'sheet', table: 'sheet', code: 'program', website: 'design', page: 'design', app: 'design' };

const kindOf = (kind) => (KINDS[kind] ? kind : SAME[kind] || 'any');
const tidy = ([key, weight, is, three, six, nine]) => ({ key, weight, is, three, six, nine });
/** @param own the `points` of a measure: as above, or as objects of { key, weight, is, three, six, nine } @returns the points of this kind */
const pointsOf = (kind, own) => (own?.length ? own.map((p) => (Array.isArray(p) ? tidy(p) : p)) : KINDS[kindOf(kind)].map(tidy));

const ask = (p) => `- ${p.key} (weight ${p.weight}): ${p.is}. 3: ${p.three}. 6: ${p.six}. 9: ${p.nine}.`;

module.exports = { KINDS, SAME, kindOf, pointsOf, ask };
