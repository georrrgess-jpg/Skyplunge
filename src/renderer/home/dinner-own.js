// "Your recipes" of the dinner planner: they come in from the open page, a photo or typed, are looked over, and stay on a shelf.
import { ICONS } from '../icons.js';
import { plate } from './dinner-plates.js';

export const GEAR = { bowl: 'no cooking', pan: 'stove', microwave: 'microwave', oven: 'oven' };
const KNOWN = [['pan', 'Stove'], ['oven', 'Oven'], ['microwave', 'Microwave'], ['bowl', 'No cooking']];
export const people = (n) => (n === 1 ? '1 person' : `${n} people`);

/** @param t what the page lends: { ui, ask, h, run, say, field, busy(fn), show(state), state(), cook(id, button) }
 *  @returns { el, propose(found) } */
export function shelf(t) {
  const { ui, ask, h, say } = t, el = h('div', { class: 'dinner-shelf' });
  const lines = (text) => text.split('\n').map((x) => x.trim()).filter(Boolean);

  /** What was read, or what is to be typed. Only "Keep recipe" keeps it. */
  function review(found = {}) {
    const known = found.id !== undefined;
    const name = ui.input({ value: found.name || '', maxlength: 90, placeholder: 'Grandma’s lentil soup' }), serves = ui.input({ type: 'number', min: 1, max: 40, value: found.servings || 4 });
    const minutes = ui.input({ type: 'number', min: 1, max: 1440, value: found.minutes || 30 });
    let gear = found.gear || '';
    const how = ui.seg('What it is made with', KNOWN, gear || 'pan', (v) => { gear = v; });
    const items = ui.area({ value: (found.items || []).join('\n'), rows: 6, placeholder: '2 cups red lentils\n1 onion\n6 cups water' });
    const steps = ui.area({ value: (found.steps || []).join('\n'), rows: 6, placeholder: 'Chop the onion.\nSimmer everything for 25 minutes.' });
    const title = h('h2', { tabindex: '-1' }, known ? 'Change this recipe' : found.items?.length ? 'Look it over' : 'Your own recipe');
    const fields = { name: t.field('Name', name), items: t.field('Ingredients, one on each line', items, 'The amount first, as in “2 cups red lentils”.'), steps: t.field('Steps, one on each line', steps), how: t.field('Made with', how) };
    const keep = ui.button(known ? 'Save changes' : 'Keep recipe', () => t.run(async () => {
      for (const [key, box, words] of [['name', name, 'Give the recipe a name.'], ['items', items, 'Write down at least one ingredient.'], ['steps', steps, 'Write down at least one step.']]) {
        fields[key].wrong(box.value.trim() ? '' : words);
        if (!box.value.trim()) return box.focus();
      }
      const next = await ask('keep', { id: found.id, name: name.value, servings: +serves.value, minutes: +minutes.value, gear, items: lines(items.value), steps: lines(steps.value), from: found.from });
      t.show(next, `${name.value.trim()} is in your recipes.`);
    }, keep), 'flow');
    el.replaceChildren(h('section', { class: 'card k-free dinner-review' },
      h('div', { class: 'dinner-title' }, title, h('p', {}, found.items?.length && !known ? `I read this ${found.from ? `on ${found.from}` : 'for you'}. Please check the amounts, then keep it.` : 'It goes into your weeks like my own recipes, with the same allergy check.')),
      ui.fields(Object.assign(fields.name, { className: `${fields.name.className} k-whole` }), h('div', { class: 'dinner-pairs' }, t.field('Serves', serves), t.field('Minutes in all', minutes)), Object.assign(fields.how, { className: `${fields.how.className} k-whole` })),
      h('div', { class: 'dinner-two' }, fields.items, fields.steps),
      ui.acts({ away: ui.button('Cancel', () => { draw(); el.querySelector('button')?.focus(); }, 'quiet'), main: keep })));
    title.focus({ preventScroll: true });
    title.scrollIntoView({ block: 'nearest' });
  }

  /** One of them in full. */
  function open(r) {
    const title = h('h2', { tabindex: '-1' }, r.name), can = t.days(r.id);
    const cook = ui.button('Cook it this week', () => t.cook(r.id, cook), 'flow');
    cook.disabled = !can.length;
    el.replaceChildren(h('section', { class: 'card k-free dinner-full' },
      h('div', { class: 'dinner-intro' }, plate(looks(r)), h('div', {}, title, h('p', {}, [`${r.minutes} min`, GEAR[r.gear], `serves ${r.servings}`, r.from].filter(Boolean).join(' · ')))),
      !!r.against.length && ui.note(`I leave it out of your weeks: it has ${r.against.join(', ')}.`, 'wait'),
      h('div', { class: 'dinner-two' }, h('div', {}, h('h3', {}, 'Ingredients'), h('ul', { class: 'dinner-items' }, r.items.map((x) => h('li', {}, h('span', {}, x))))),
        h('div', {}, h('h3', {}, 'Steps'), ui.steps(r.steps))),
      ui.acts({ away: ui.button('Back', () => draw(), 'quiet'), other: ui.button('Change', () => review(r)), main: cook })));
    title.focus({ preventScroll: true });
  }
  // The drawing knows foods by their short names, and a line of a recipe says more than that.
  const looks = (r) => ({ id: r.id, foods: r.foods || [], steps: r.steps });

  function row(r) {
    const more = ui.button('', () => ui.menu(more, [{ text: 'Change', run: () => review(r) }, { text: 'Delete', danger: true, run: () => remove(r, line) }]), 'quiet dinner-more');
    more.append(ui.icon(...ICONS.more));
    more.setAttribute('aria-label', `More for ${r.name}`);
    const line = ui.row({ mark: plate(looks(r)), title: r.name, sub: [`${r.minutes} min`, `serves ${r.servings}`, r.from, r.against.length && `left out: has ${r.against.join(', ')}`].filter(Boolean).join(' · '),
      acts: [ui.button('Open', () => open(r)), more] });
    line.classList.add('dinner-own');
    return line;
  }
  async function remove(r, line) {
    await t.run(async () => {
      await ask('forget', { id: r.id });
      ui.undone(line, `${r.name} is deleted.`, async () => { await ask('back'); t.show(await ask('view')); });
    });
  }
  const from = (what, extra) => t.run(async () => review(await ask('find', { from: what, ...extra })));
  function draw() {
    const { own } = t.state();
    const place = ui.drop({ title: own.length ? 'Add a recipe' : 'Drop a photo of a recipe here', text: 'A photo of a cookbook or a card, or a screenshot. Windows reads it on this PC.', sign: ICONS.camera, accept: ['.jpg', '.jpeg', '.png', '.webp', '.bmp'], most: 30 * 1048576,
      choose: 'Choose a photo', small: own.length > 0, take: async ([file]) => review(await ask('find', { from: 'photo', bytes: new Uint8Array(await file.arrayBuffer()) })),
      acts: [ui.button('From the open page', () => from('page')), ui.button('Type it', () => review())] });
    const paste = ui.note('You can also say “save this recipe” while its page is open in your browser.', 'tip');
    el.replaceChildren(ui.section('Your recipes', { text: own.length ? 'They come up in your weeks like my own, with the same allergy check.' : 'Add the dishes you already love. They come up in your weeks like mine, with the same allergy check.' },
      place, paste, own.length ? ui.card(...own.map(row)) : null),
    ui.note('Your recipes stay on this PC, encrypted. Reading them costs nothing.', 'safe'));
  }
  return { el, review, draw };
}
