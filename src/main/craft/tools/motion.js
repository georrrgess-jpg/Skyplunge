'use strict';
// Moving pictures out of nothing: explainers, intros, logos that come alive, birthday greetings, words that dance, charts that race.
// The model writes a few lines for each scene, Bob draws every frame in his hidden window (../motion) and makes an MP4 or a GIF of
// them. A cut of the user's own clips is ./film.js, a scene in three dimensions ./blender.js.
const { late } = require('../../late');
const M = late(() => require('../motion/make'));
const deck = late(() => require('../motion/deck'));
const wishes = require('../motion/wishes');
const ff = require('../film/ffmpeg');

const brief = `You make short films out of type, drawings and numbers: you write scenes, an engine lays them out for the size, animates them and draws every frame. You are the director: one thought per scene, few words, a surprise, an ending.

size: 16:9
palette: sea
look: shapes
music: warm acoustic, hopeful

== title 3.5s
kicker: Biology in a minute
head: How *vaccines* train your body
art: syringe

== points 8s cut=circle
head: What it brings
- [virus] A harmless piece of a germ | It can’t make you ill
- [eye] Your body notices it
- [shield] It practises the defence

== number 4.5s on=ink
value: 14 days
label: until the protection is built

== end 3s
head: Ready *before* it matters
line: Ask your doctor

At the top: size 16:9, 9:16 (phone, reels, stories), 1:1, 4:5. palette ember midnight forest sea mono ink clay candy lemon grape ice sage noir cobalt, or their own colours: accent: #e4431b, ground: …, ink: …, second: …. look shapes glow grid paper rays plain. fonts: only when the palette’s own don’t fit, two with + (Anton, Archivo, Bricolage Grotesque, Space Grotesk, Unbounded, Oswald, Bodoni Moda, Instrument Serif, Fraunces, Pacifico, Caveat, Permanent Marker, Special Elite, JetBrains Mono, Onest, Nunito). music: a few words (upbeat pop, calm piano, cinematic, lo-fi), not for a GIF. loop: yes, when it has to go round without a seam. as: mp4, gif or web, only if it is not clear from the wish.

Scenes, “== KIND SECONDS cut=… on=… in=…”. Every one may have kicker:, head:, art:, say: (one line of subtitles), fx: confetti snow sparks bubbles.
title: head, sub. end: head, sub, line (in a button).
words: lines with “- ”, one after another as large as the picture; fit: stack piles them up as a poster.
points, steps, row: “- [sign] Text | a little more”. steps have an order, row stands side by side with large pictures.
number: value: $8.1 billion; label:, note:, of: 100 draws a ring.
chart: kind: bars columns line donut; “- Name | 12 %”; * marks the one that matters; source:.
compare: left: [bike] By bike, right: [car] By car, head: vs, “- on the left | on the right”.
timeline: “- 1969 | Two people stand on the moon”. quote: head, by, role.
picture: art fills the picture; head: over it; move: in out left right.
logo: name, line and art: with the mark (or an <svg> of your own drawn in var(--hi) and var(--fg)), in=spin draw pop drop letters.

*word* gives colour to the one word that matters. \\n breaks a line. “@2.5” at the end of a “- ” line: it comes 2.5 seconds after the scene begins.
art: is a sign: check arrow shield heart star bolt clock calendar home people money coins phone mail chat lock key search gear bulb cart tag chart growth globe pin flag target gift play camera music mic book pencil page cloud rain sun moon drop fire leaf tree sprout wave eye brain syringe virus cell dna pill pulse hand smile trophy truck plane wifi battery code screen wrench cup bell recycle box question warning fork run bike;
or a drawing, with a colour: dog brown, cat, rocket, house, car, cake, partyballoon red, apple, robot, astronaut, castle, woman red long hair, and some 200 more things;
or a whole view: scene: sky sunset | sea 62 | sun 70 45 7 | boat 40 74 16;
or a picture they gave you, by its name.
cut: cut fade push up wipe circle panels slices zoom; left out it changes by itself. on: ground quiet ink accent second. in: rise words letters type pop zoom left right drop blur spin flip draw.

What a director knows:
- The first scene catches in two seconds; the last one says what to do or remember. In between every scene says one new thing, in the order in which somebody would ask.
- Time to read: a second, plus a third of a second for each word. title 3 to 4 s, points 2 s each, number 4 s. An intro lasts 4 to 7 s in all, a GIF 2 to 5, an explainer 30 to 60, a greeting 15 to 25.
- Heads of two to six words, never whole sentences; lines of a list under six. Change the kind of scene: never three lists in a row. A picture in every second scene at least.
- Show it instead of saying it: a process as steps, a share as a ring, a change as a line, how something works as a stage.
- Facts: only what they said, what stands in what you were given, and what is known for sure, with source: or note:. Round numbers, and say so. No invented reviews, prices, addresses or dates.`;

const more = [
  { // the numbers overtake one another
    when: /\brac(?:e|es|ing)\b|\bover (?:time|the years)\b|\b(?:by|per|each) (?:year|month)\b|\branking\b/i,
    text: 'RACE: “== race 16s”, head:, years: 1960 1980 2000 2020 (moments in order, also months), unit: M, then “- Name | 12 15 19 30” with one number for each moment (- for none), 6 to 14 names, source:. Between the moments it counts on by itself. 1.5 to 3 s for each moment. With a table they gave: “table: sales.csv | name column | time column | value column”, no numbers of your own.',
  },
  { // something moves that the scenes do not know
    when: /\b(?:bounc\w*|ball|gifs?|loops?|looping|loader|loading|spin\w*|roll\w*|fly\w*|flies|walk\w*|swing\w*|pendulum|orbit\w*|planets?|gears?|wheels?|works?|explain\w*|how|draw\w*|cartoon|character|logo|icon|animat\w*|moves?|moving)\b/i,
    text: `STAGE, a drawing whose parts move: “== stage 4s”, then <svg viewBox="0 0 1600 900"> (1000 1000 for 1:1, 900 1600 for 9:16) with an id for each part, colours as var(--fg) var(--hi) var(--other) var(--block) with var(--on-block) on it, var(--soft) var(--mid) var(--bg) or plain ones; then lines
move ID: 0.2-1.4 x -900 0 turn -180 0 out   (from-to in seconds; x y turn size wide high show draw, each from and to; draw 0 1 draws the lines; then in out both line spring or bounce)
loop ID: bounce 420 0.9   (bounce float spin swing pulse wiggle orbit blink shadow; how far; seconds for one round; a third number starts it later: bounce 90 0.8 0.15 for a wave of dots)
x and y are added to where the part stands, turn and size go round its middle, a swing hangs from its top, a bounce stands on its bottom. What bounces has a flat ellipse under it with “loop ID: shadow 45 0.9”, at the same pace. Large simple shapes, ground under their feet, 3 to 8 moving parts, and one that surprises. head: stands above it; side: yes puts it beside. For a GIF: loop: yes, one stage, only loops whose seconds divide its length.`,
  },
];

module.exports = {
  key: 'motion', name: 'motion', makes: 'animated films and GIFs: explainers, intros, moving logos, chart races', critic: 'motion', asks: '', brief, more, sure: true, side: 1400,
  wants: (text) => !require('../music/wishes').onAir(text) && wishes.motion(text), // for the ears, and not for the eyes
  follows: (text, made) => wishes.follows(text, made),
  says: ['Make a short explainer video about how vaccines work', 'Make an intro for my channel', 'Make an animated bar chart race of world population'],

  async prepare({ request, given, project, inputs = [], signal, step, run, ask }) {
    const about = { request, given, project, inputs }, wish = M.wished(`${project?.brief || ''}\n${request}`), slides = wishes.deck(request) ? await deck.read({ inputs, given }) : '';
    // For a GIF nothing is missing here; nobody is asked for a program that is not needed.
    const program = wish.film ? await ff.get({ ask, run, signal, step }) : '';
    return { about, program, given: [slides, wish.seconds && `They want about ${wish.seconds} seconds.`, wish.shape && `Its size is ${wish.shape}.`, wish.gif && !wish.film && 'It becomes a GIF, without sound.'].filter(Boolean).join('\n') };
  },
  check: (source, o) => M.check(source, o),
  make: (o) => M.make(o),
  finish: (o) => M.finish(o),
  open: (p) => p.files[0]?.path,
};
