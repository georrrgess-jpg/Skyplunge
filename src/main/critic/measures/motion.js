'use strict';
// A moving picture as a strict director measures it: whether there is time to read, whether anything is cut off, covered or too small
// for a phone, whether it is as long and as large as was asked for, and whether every scene looks like the one before.
// What stands in each scene has been measured in the hidden window by ../../craft/motion/gauge.js.
const quote = (t) => `“${t.slice(0, 34)}”`;
const count = (t) => (t.match(/[\p{L}\p{N}][\p{L}\p{N}'’.,%-]*/gu) || []).length;

function scene(s, wide) {
  const out = [], add = (what, fix, grave = false) => out.push({ what: `Scene ${s.n} (${s.kind}): ${what}`, fix, grave }), live = s.texts.filter((t) => !t.small), W = s.W, H = s.H;
  const words = s.kind === 'words' ? 0 : live.reduce((n, t) => n + count(t.text), 0), need = 0.9 + words / 3.6;
  if (words > 4 && s.sec < need * 0.86) add(`${words} words in ${s.sec} seconds, ${s.sec < need * 0.6 ? 'nobody can read that' : 'that is a lot to read'}`, `Give it ${Math.ceil(need)} seconds, or say half of it`, s.sec < need * 0.6);
  if (words && s.sec > need * 2.6 + 4 && !/^(?:race|stage|picture|chart)$/.test(s.kind)) add(`it stands still for a long time, ${s.sec} seconds for ${words} words`, `About ${Math.ceil(need * 1.6)} seconds are enough`);
  const cut = live.filter((t) => !t.rail && (t.x < -0.4 || t.y < -0.4 || t.x + t.w > W + 0.4 || t.y + t.h > H + 0.8) || (t.last && t.x + t.w > W + 0.4));
  if (cut.length) add(`${quote(cut[0].text)} runs out of the picture`, 'Fewer or shorter words', true);
  const smallest = live.reduce((a, t) => (t.size < a.size ? t : a), { size: 99, text: '' }), least = wide ? 2.4 : 2.6;
  if (smallest.size < least) add(`${quote(smallest.text)} is so small that nobody reads it on a phone`, 'Fewer words in this scene, or make two of it', smallest.size < least * 0.75);
  for (let i = 0, hit = 0; i < live.length && !hit; i++) for (let j = i + 1; j < live.length && !hit; j++) {
    const a = live[i], b = live[j], x = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), y = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (!a.rail && !b.rail && x > 1.5 && y > Math.min(a.size, b.size) * 0.45) { hit = 1; add(`${quote(a.text)} and ${quote(b.text)} run into each other`, a.svg || b.svg ? 'Move one of them in the drawing' : 'Fewer words', true); }
  }
  if (s.kind === 'stage' && !s.moving) add('nothing in the drawing moves', 'Give its parts an id, and move and loop lines', true);
  if (s.lost?.length) add(`${s.lost.slice(0, 4).map((x) => `“${x}”`).join(', ')} ha${s.lost.length > 1 ? 've' : 's'} the colour of what lies behind, so nobody sees it`, 'Another colour for it: on var(--block) it is var(--on-block) or var(--bg), on var(--bg) it is var(--hi) or var(--fg)', true);
  if (s.kind !== 'words' && live.length && s.used < 0.16 && s.kind !== 'logo') add('most of the picture is empty', 'A drawing (art:) or larger words');
  return out;
}

function measure({ request = '', made }) {
  const { seen = [], film, wish } = made || {}, out = [];
  if (!seen.length || !film) return out;
  const wide = film.size[0] > film.size[1], kinds = seen.map((s) => s.kind), add = (what, fix, grave = false) => out.push({ what, fix, grave });
  seen.forEach((s, i) => out.push(...scene({ ...s, moving: film.scenes[i].moves.length + film.scenes[i].loops.length }, wide)));
  const length = film.seconds;
  if (wish?.seconds && Math.abs(length - wish.seconds) > Math.max(1.5, wish.seconds * 0.2)) add(`They asked for ${wish.seconds} seconds, it is ${length}`, 'Change the seconds of the scenes, and scenes with them', Math.abs(length - wish.seconds) > wish.seconds * 0.5);
  if (wish?.shape && film.shape && wish.shape !== film.shape) add(`It has to be ${wish.shape}, and it is ${film.shape}`, `size: ${wish.shape}`, true);
  if (wish?.gif && !wish.film && length > 12) add(`${length} seconds are far too long for a GIF, it becomes a huge file`, 'Two to five seconds', true);
  if (/\b(?:intro|outro|sting|logo (?:animation|reveal))\b/i.test(request) && length > 14 && !wish?.seconds) add(`${length} seconds are too long for an intro`, 'Four to seven');
  if (/\bexplain/i.test(request) && seen.length < 4) add('Too little to explain anything', 'A question, how it works in steps, one number, what follows from it');
  for (let i = 2; i < kinds.length; i++) if (kinds[i] === kinds[i - 1] && kinds[i] === kinds[i - 2] && !/^(?:picture|stage)$/.test(kinds[i])) { add(`Three ${kinds[i]} scenes in a row look like slides`, 'Another kind in between: a number, a chart, a drawing, a compare'); break; }
  const bare = film.scenes.filter((s) => !s.data.art && !s.svg && !s.items.some((it) => it.art) && !/^(?:chart|race|number|compare|timeline|words)$/.test(s.kind));
  if (film.scenes.length > 3 && bare.length > film.scenes.length * 0.6) add('Hardly anything to look at but words', 'art: in the title and every second scene, signs in the lists');
  const figures = film.scenes.filter((s) => /^(?:chart|race)$/.test(s.kind) && !s.data.source && !s.data.note && !s.data.table);
  if (figures.length && !/\d/.test(request)) add('A chart does not say where its numbers come from', 'source: with where they are from, or note: rounded, simplified');
  if (film.scenes.length > 3 && !/^(?:end|logo|title|words|stage|picture)$/.test(kinds.at(-1))) add('It simply stops', 'A last scene that says what to do or remember (end)');
  return out;
}

const points = [
  ['wish', 3, 'is it what was asked for, word by word', 'something asked for is missing or another thing was made', 'all of the main things, one detail ignored', 'everything is there, names and numbers right'],
  ['story', 3, 'does it catch, lead and end', 'slides in any order that simply stop', 'clear order, slow start', 'one thought for each scene, each leads to the next, an ending that stays'],
  ['look', 2, 'large, calm, pictures that show what the words mean', 'small words on empty ground, or clutter', 'tidy, but two scenes look alike', 'could hang on a wall at any moment; few colors, used on purpose'],
  ['motion', 2, 'does what moves help to understand', 'all flies about, or nothing but a fade', 'pleasant, but always the same', 'things come when they are spoken of, one surprise, time to rest'],
  ['craft', 1, 'nothing cut off, touching or left over', 'words cut off or on top of each other', 'clean at first sight', 'nothing gives away how it was made'],
];
const rubric = 'The sheet shows moments of the film in order: each scene as it comes in and as it stands, so a word that is half there is on its way. Is it about this subject, or could any name stand there? Change what is worst, boldly: another kind of scene, fewer words, a drawing that shows it.';

module.exports = { measure, rubric, points };
