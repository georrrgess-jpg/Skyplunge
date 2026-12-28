'use strict';
// What the model is told when they want more of an explanation: what they have seen and heard already, where they stand in
// it, and what this one has to do that the last did not. Made here, from what is on the board, so it costs a few hundred
// words once and nothing on any other request.
//
// The plan is the point. "Go deeper" alone brings the same sentences back with longer words; told which question the last
// one left open and what each scene is for, it goes one level down.

const PLANS = {
  deeper: 'Go one level below it. 4 to 6 scenes: the question it left open; `zoom` or `parts`, what does the work inside, by its real names; `cause` or arrows, how one thing brings about the next, and what fails without it; `worked`, `scale` or `plot`, one real case with real numbers; `myth`, the mistake most people make, or an everyday comparison and where it breaks; `recap`, back to the whole.',
  see: 'They want to SEE it, not hear it told once more. 3 to 5 scenes that would be understood with the sound off: the thing itself, large, with its real parts (`zoom` or `parts`); what moves, goes through it or changes, one thing for each scene; one everyday thing drawn beside it that works the same way; `recap`, all of it in one picture. One short sentence for each scene.',
  on: 'Tell them the next thing worth knowing, which it did not cover: what follows from it, where it is used, where it fails. 4 to 6 scenes, the first one linking back, the last a `recap`.',
  simpler: 'Say it so that a child of ten gets it. 3 or 4 scenes, one everyday thing they know carried through all of them, short words, short sentences, no terms. Then one scene with what each thing of the comparison is in reality.',
  lost: 'It did not work for them, so do not repeat it, and do not say it is easy. Find the step that is hardest to believe or takes something for granted. 3 or 4 scenes: something everyday that they surely know; the one idea that everything hangs on, alone, with a tiny example; one thing at a time from there back to the picture they saw. Few terms.',
  another: 'Come at it from another side: if it went by the parts, go by the story of one thing that passes through; if it went by the cause, begin with the result and work back; use other forms. 3 to 5 scenes.',
  example: 'One real case, not a made-up one, from beginning to end, with real names and numbers: `worked` where something is reckoned, else arrows or `steps` with the figures at the things. 3 to 5 scenes: the case; what happens in it, step by step; how it would differ if one number changed; what it shows about the whole.',
  analogy: 'One comparison from everyday life, carried through: the everyday thing alone; `compare`, what stands for what; what it explains; and honestly, where it breaks. 3 or 4 scenes.',
  steps: 'Slowly, one thing per scene, 5 to 8 scenes: what is there, what happens to it, why, what is there now. Each begins where the last one ended. Nothing is skipped, not even what seems plain.',
  exam: 'As for an examiner. 6 to 8 scenes: the definition in one exact sentence; the mechanism in order, with the terms (`| term`); the numbers or the formula and what they mean; a `worked` question of the kind that is asked; `compare` with what it is mistaken for; `myth`, the usual mistake; `recap`. Three `| ask`.',
  why: 'Answer why, down to a reason that needs no other. 3 to 5 scenes: what one would expect; `cause`, the chain of reasons, each with its because; what the world would be like if it were not so; `recap`.',
  whatif: 'Change that one thing and follow it through. 3 to 5 scenes: how it is now, in short; what changes first, and why; `cause`, what that brings about; what stays the same; `recap`. Say what is known and what is a guess.',
  compare: '3 to 5 scenes: what both are for; `compare` on the points that matter; the one difference that explains the others, drawn; when it is this and when that; how to tell them apart.',
};
const LEVELS = {
  beginner: 'They are new to this: everyday words, any term with its meaning.',
  exam: 'They learn for an exam: exact terms and numbers.',
};
const DEEP = ['', '', 'This is the second level down: be as exact as a good textbook.', 'This is the third level down or more: the finest mechanism that is known, the figures, and what is still not understood.'];

const short = (s, n) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1).replace(/\s+\S*$/, '')}…` : t;
};
const KEEP = 'Never say again what they have heard; one sentence to link back is enough. ';
// The same thing once more, but told better: "never again" would send these somewhere else.
const SAME = new Set(['see', 'simpler', 'lost', 'another', 'analogy', 'steps']), KEEP_IT = 'It is about the same thing, but none of the same sentences, comparisons or pictures. ';
const keep = (kind) => (SAME.has(kind) ? KEEP_IT : KEEP);
const BOARD = 'Use `explain` with a title of its own that says what is new, and end with an `| ask` they can answer only now. How many scenes and which ones, this plan says and not the general rules.';

/** Which way of explaining fits what they asked. */
const planOf = (kind) => PLANS[kind] || PLANS.deeper;

/**
 * About an explanation on the board.
 * @param o.title     o.world
 * @param o.scenes    [{ title, kind, say, parts: [names] }]
 * @param o.i         the step they are at, or named
 * @param o.part      the part of the picture they pointed at
 * @param o.trail     the titles of the explanations this one grew out of
 * @param o.asked     what they wanted before, in their words
 * @param o.level     '' | 'beginner' | 'exam'
 * @param o.kind      see wishes.js    @param o.about  what it is to be compared with, or what is to be different
 */
function briefOf({ title, world = '', scenes = [], i = 0, part = '', trail = [], asked = [], level = '', kind = 'deeper', about = '' }) {
  const room = scenes.length > 7 ? 70 : 110;
  const seen = scenes.map((s, k) => `${k + 1} ${s.title || 'Scene'}${s.kind ? ` (${s.kind})` : ''}: ${short(s.say, k === i ? 260 : room)}${k === i && s.parts?.length ? ` [in the picture: ${s.parts.slice(0, 8).join(', ')}]` : ''}`);
  const s = scenes[i], whole = scenes.length < 2 || !s;
  const lines = [
    `They have just seen and heard your explanation “${title}”${world && world !== 'neutral' ? ` @${world}` : ''}${trail.length ? `, a level below ${trail.map((t) => `“${t}”`).join(' › ')}` : ''}:`,
    ...seen,
    part ? `They mean “${part}”${whole ? '' : ` in step ${i + 1}`}. All of the new one is about that.` : whole ? '' : `They are at step ${i + 1}, “${s.title}”. The new one is about that step, not about all of it.`,
    asked.length ? `Before this they asked: ${asked.slice(-3).map((a) => `“${short(a, 80)}”`).join(', ')}.` : '',
    `Now: ${kind === 'whatif' && about ? `${/^without /.test(about) ? 'what would happen' : 'what if'} ${short(about, 120)}? ` : kind === 'compare' && about ? `compared with ${short(about, 80)}. ` : ''}${planOf(kind)}`,
    [LEVELS[level], kind === 'deeper' ? DEEP[Math.min(3, trail.length + 1)] : ''].filter(Boolean).join(' '),
    `${keep(kind)}Keep the names of the parts${world && world !== 'neutral' ? ` and @${world}` : ''}. ${BOARD}`,
  ];
  return lines.filter(Boolean).join('\n');
}

// What the matter itself calls for, see visual/form.js: a scene that shows just that.
const LOOKS = { chart: 'One scene shows the numbers as a chart (`plot`, `worked` or `| donut`), with these very numbers.', timeline: 'One scene lays the dates out as a timeline.', comparison: 'One scene sets both side by side (`compare`).' };
/** They have asked for more than words: then more words alone are no answer, unless there is nothing in it that could be drawn. */
const DRAWN = new Set(['see', 'deeper', 'steps', 'example', 'lost']);
/**
 * About something he only said or wrote. @param asked their question  @param answer what he answered
 * @param look 'chart' | 'timeline' | 'comparison' when that suits it  @param drawn a picture is wanted in any case
 */
function spokenBrief({ asked, answer, level = '', kind = 'deeper', about = '', look = '', drawn = kind === 'see' }) {
  return [
    `This is about your last answer. They asked: “${short(asked, 200)}” You said: “${short(answer, 700)}”`,
    `Now: ${kind === 'compare' && about ? `compared with ${short(about, 80)}. ` : ''}${planOf(kind)}`,
    LEVELS[level], LOOKS[look],
    `${keep(kind)}${drawn ? 'Use `explain` as planned, with an `| ask` at the end: they are to see it.' : DRAWN.has(kind) ? 'Use `explain` as planned, with an `| ask` at the end, so that they see it while they hear it. Only a matter of words or taste, with nothing in it that one could draw, gets `done` in 60 to 120 words instead: the reason, a real example, the exception.' : 'If it has parts, steps, causes or numbers, which is nearly always so, use `explain` as planned, with an `| ask` at the end. If it is a small thing of words or opinion, `done` with the same plan in 60 to 120 words instead: the reason, a real example, the exception.'} If your last answer was wrong or unsure somewhere, say so first. Nothing on the screen matters here.`,
  ].filter(Boolean).join('\n');
}

/** What the short answers in between are told while an explanation is on the board. */
const besideOf = ({ title, i, scene }) => `(On the board they are looking at your explanation “${short(title, 80)}”, step ${i + 1}, “${short(scene.title, 60)}”: “${short(scene.say, 260)}” If they ask about that, answer from there: the reason or the meaning in plain words, with an example.)`;
/** And when they ask what was meant. */
const meantOf = (answer) => `(They ask what you meant by your last answer: “${short(answer, 500)}” Do not repeat it. Say in other, plainer words what it means, explain the hardest word in it, and give one small example. Up to four sentences.)`;

module.exports = { briefOf, spokenBrief, besideOf, meantOf, planOf, PLANS, LEVELS };
