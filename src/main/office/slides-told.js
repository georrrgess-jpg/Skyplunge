'use strict';
// What is said after work on slides: to the model by its lines, and to the user when it was done at once. The title of the
// slide goes along, so that whoever meant another one notices.
const n = (k, one, more = `${one}s`) => `${k} ${k === 1 ? one : more}`;
const on = (r) => `slide ${r.n}${r.title ? `, “${r.title.slice(0, 60)}”` : ', which has no title'}`;
const MOST = 30;

/** Findings in one line for each slide. */
function faults(found, titles = {}, most = MOST) {
  const by = new Map();
  for (const f of found.slice(0, most)) by.set(f.n, [...(by.get(f.n) || []), f.what]);
  const lines = [...by].map(([k, all]) => (k ? `Slide ${k}${titles[k] ? `, “${titles[k].slice(0, 40)}”` : ''}: ${all.join('; ')}` : `Whole deck: ${all.join('; ')}`));
  return lines.join('\n') + (found.length > most ? `\nand ${found.length - most} more` : '');
}

/** @returns '' for what has no words of its own */
function told(what, r, args, where) {
  switch (what) {
    case 'set': return `Changed on ${on(r)}.${r.was ? ` It said: ${r.was.replace(/\n/g, ' / ')}` : ''}${r.over > 2 ? ` It runs ${r.over} pt out of its box now: say it shorter, or slides fit ${r.n}.` : ''}`;
    case 'add': return `${on(r).replace('slide', 'Slide')}, is in ${where}.${r.crowded ? ' That is too much to read on one slide: set it shorter, or go on on the next one.' : ''}`;
    case 'picture': return `The picture is on ${on(r)}.`;
    case 'replace': return `Changed in ${n(r.count, 'place')} on ${r.n ? `slide ${r.n}` : n(r.slides, 'slide')}${r.notes ? `, ${r.notes === r.count ? 'in the notes' : `${r.notes} of them in the notes`}` : ''}.${r.still?.length ? ` “${args.find}” still stands on slide${r.still.length > 1 ? 's' : ''} ${r.still.join(', ')}: tell them.` : ''}${r.apart?.length ? ` Left alone: ${r.apart.join(', ')}.` : ''}`;
    case 'place': return `“${r.shape}” on ${on(r)} is at ${r.box.x},${r.box.y}, ${r.box.w}x${r.box.h} pt.${r.out ? ` That is ${r.out} pt out of the slide.` : ''}`;
    case 'arrange': return r.moved ? `Moved ${r.moved} of ${n(r.all, 'box', 'boxes')} on ${on(r)}.` : `Nothing had to move on ${on(r)}.`;
    case 'look': return `Changed ${n(r.all, 'box', 'boxes')} on ${on(r)}.`;
    case 'fonts': return `${r.head}${r.body !== r.head ? ` and ${r.body}` : ''} everywhere now${r.count ? `; ${n(r.count, 'box', 'boxes')} had another font` : ''}.`;
    case 'sizes': return `${[r.title && `Titles are ${r.title} pt`, r.text && `text is ${r.text} pt`].filter(Boolean).join(', ')} now.${r.front ? ' The front page keeps its own.' : ''}${r.tight.length ? ` Too large for its box on slide ${r.tight.join(', ')}: slides fit.` : ''}`;
    case 'recolour': return `Changed ${n(r.count, 'place')} on ${n(r.slides, 'slide')}${r.theme ? ` and ${n(r.theme, 'colour')} of the theme, which everything else follows` : ''}. Pictures keep their colours.`;
    case 'fit': return `${r.count ? `Made ${n(r.count, 'text')} fit.` : 'Nothing had to be made to fit.'}${r.tight.length ? ` Still too much on slide ${[...new Set(r.tight)].join(', ')}: that needs fewer words.` : ''}`;
    case 'chart': return `The chart is on ${on(r)}.`;
    case 'table': return `The table is on ${on(r)}.${r.crowded ? ' It is too tall for the slide: show fewer rows.' : ''}`;
    case 'alt': return `“${r.shape}” on ${on(r)} has its description.`;
    case 'transition': return r.none ? 'No slide has a transition now.' : 'Every slide fades in now.';
    case 'appear': return `“${r.shape}” on ${on(r)} fades in ${r.points ? 'point by point, each with a click' : 'with a click'}.`;
    case 'layout': return `${on(r).replace('slide', 'Slide')}, has the layout ${r.layout}.`;
    case 'copy': return `The copy is ${on(r)}.`;
    case 'cut': return `Deleted ${on(r)}. The numbers after it are one less now.`;
    case 'move': return `It is ${on(r)} now.`;
    case 'numbers': return `Slide numbers are on${r.front ? ', but for the front page' : ''}. If none show, the layout has no place for them.`;
    case 'check': return r.found.length ? `${n(r.found.length, 'thing')} to better in ${n(r.slides, 'slide')}:\n${faults(r.found, r.titles)}\nslides repair mends what is safe to mend.` : `Checked ${n(r.slides, 'slide')}: nothing found.${r.of > r.slides ? ` There are ${r.of} in all.` : ''}`;
    case 'repair': return `${r.did.length ? `Mended:\n${faults(r.did)}` : 'There was nothing that I could safely mend.'}${r.left.length ? `\nStill to do:\n${faults(r.left)}` : '\nNothing is left.'}`;
    default: return '';
  }
}

const KINDS = { notitle: 'has no title', place: 'has its title elsewhere', empty: 'has an empty box', overflow: 'has text running out of its box', small: 'has text that’s too small', outside: 'reaches over the edge', alt: 'has a picture without a description', words: 'has too many words', overlap: 'has things on top of each other' };
/** The same for the ear: the worst first, and no more than three. */
function spoken(found) {
  if (!found.length) return 'I looked at every slide and found nothing wrong.';
  const rank = ['overflow', 'overlap', 'outside', 'small', 'notitle', 'empty', 'place', 'fonts', 'words', 'alt'], kinds = [...new Set(found.map((f) => f.kind))].sort((a, b) => rank.indexOf(a) - rank.indexOf(b));
  const say = (k) => {
    if (k === 'fonts') return found.find((f) => f.kind === k).what;
    const all = [...new Set(found.filter((f) => f.kind === k).map((f) => f.n))];
    return all.length > 1 ? `${all.length} slides ${KINDS[k].replace(/^has its/, 'have their').replace(/^has/, 'have').replace(/^reaches/, 'reach')}` : `slide ${all[0]} ${KINDS[k]}`;
  };
  const three = kinds.slice(0, 3).map(say).join(', ');
  return `${three.charAt(0).toUpperCase()}${three.slice(1)}${kinds.length > 3 ? ', and there are smaller things' : ''}.`;
}

module.exports = { told, spoken, faults };
