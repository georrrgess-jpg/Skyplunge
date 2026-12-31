'use strict';
// Match the entire request. A file, an extra object, a particular style or a
// change to the open scene needs the normal designer and the full brief.
const models = new Map([
  ['grand piano', 'grand_piano'], ['baby grand piano', 'grand_piano'], ['telescope', 'telescope'],
  ['submarine', 'submarine'], ['lighthouse', 'lighthouse'], ['wishing well', 'wishing_well'],
  ['birdhouse', 'birdhouse'], ['bird house', 'birdhouse'],
  ['espresso machine', 'espresso_machine'], ['coffee machine', 'espresso_machine'],
  ['film camera', 'photo_camera'], ['vintage camera', 'photo_camera'], ['retro camera', 'photo_camera'],
]);
const fruit = new Map([['apple', 'apple'], ['pear', 'pear'], ['orange', 'orange'], ['lemon', 'lemon'], ['strawberry', 'strawberry'], ['banana', 'banana'], ['bananas', 'banana'], ['cherries', 'cherries']]);
const skins = { red: '#b8141c', green: '#86a52b', yellow: '#e2bd3a' };
const colors = { red: '#c63434', blue: '#235eb2', green: '#19835f', yellow: '#f8b928', black: '#171c24', white: '#f7f1e6', orange: '#fd6928', pink: '#f48baf', purple: '#8456b9', teal: '#20888f' };
function starter(request) {
  const m = /^(?:please )?(?:make|build|model|create|render|design)(?: me)? (?:an? )?(?:3d (?:model of (?:an? )?)?)?(?:(red|blue|green|yellow|black|white|orange|pink|purple|teal) )?([a-z ]+?)(?: (?:in|using|with) blender)?(?: on (?:the |my )?screen)?(?: (?:in|using|with) blender)?[.!]?$/.exec(request.trim().toLowerCase().replace(/\s+/g, ' '));
  if (!m) return '';
  if (fruit.has(m[2])) {
    if (m[1] && (!skins[m[1]] || m[2] !== 'apple')) return ''; // a blue banana is for the designer
    return ['title: ' + m[2].replace(/^[a-z]/, (c) => c.toUpperCase()), '```', 'import bob', `bob.fruit('${fruit.get(m[2])}'${m[1] ? `, color='${skins[m[1]]}'` : ''})`, "bob.studio('warm')", "bob.camera('three quarter', blur=0.12)", '```'].join('\n');
  }
  if (!models.has(m[2])) return '';
  const name = models.get(m[2]), color = m[1] ? 'color="' + colors[m[1]] + '"' : '';
  const view = { grand_piano: '(17, 28)', telescope: '(15, 12)', submarine: '(16, 14)', espresso_machine: '(24, 22)' }[name] || '"three quarter"';
  return ['title: ' + m[2].replace(/\b[a-z]/g, (c) => c.toUpperCase()), '```', 'import bob', 'subject = bob.' + name + '(' + color + ')', 'bob.studio()', 'bob.camera(view=' + view + ')', '```'].join('\n');
}

module.exports = { starter, models, fruit };
