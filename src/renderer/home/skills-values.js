// The values of a taught job, one row for each: what it is called, a field that fits it, and whether he asks each time.
const HINT = { date: 'Today, last month, March 3', folder: 'For example Pictures', file: 'The file, for example beach.jpg', number: 'A number' };
const OTHER = '\u0000other';

/** It follows from another value until the user wants to be asked. */
export const follows = (p) => !!p.of && !p.ask;

/** @param said { value: what is typed and not used yet, type(value), set(value), ask(on) } */
export function valueRow({ h, toggle }, skill, p, said) {
  const own = follows(p), from = own && (skill.params.find((x) => x.key === p.of)?.label || p.of);
  const now = said.value ?? (p.ask || own ? '' : p.value), id = `${skill.id} ${p.key}`;
  const hint = own ? 'Worked out by itself' : HINT[p.kind] || '';
  const type = (value) => said.type(value), set = (value) => !p.ask && !own && value.trim() && value !== p.value && said.set(value);
  const text = (more = {}) => h('input', { class: 'input', 'aria-label': p.label, value: now, maxlength: '600', spellcheck: false, placeholder: hint, inputmode: p.kind === 'number' ? 'decimal' : null, 'data-answer': id,
    oninput: (e) => type(e.target.value), onchange: (e) => set(e.target.value), onkeydown: (e) => e.key === 'Enter' && !e.isComposing && e.target.blur(), ...more });

  function choice() {
    const known = p.options.includes(now), other = !known && !!now;
    const box = text({ 'aria-label': `${p.label}, something else`, placeholder: 'Write it here', hidden: !other, 'data-answer': null });
    const pick = h('select', { class: 'input', 'aria-label': p.label, 'data-answer': id, onchange: () => {
      box.hidden = pick.value !== OTHER;
      if (!box.hidden) return type(box.value), box.focus();
      type(pick.value);
      set(pick.value);
    } },
    !known && !other && h('option', { value: '', selected: true }, 'Choose one'),
    ...p.options.map((o) => h('option', { value: o, selected: o === now }, o)),
    h('option', { value: OTHER, selected: other }, 'Something else…'));
    return [pick, box];
  }
  const sub = own ? `Follows from “${from}”` : p.ask ? (p.value ? `Last time: ${p.value}` : 'Different each time') : p.today && p.today !== p.value ? `Today that is ${p.today}` : 'The same each time';
  return h('div', { class: 'sk-value-row' },
    h('div', { class: 'grow' }, h('div', { class: 'title' }, p.label), h('div', { class: 'sub' }, sub)),
    h('div', { class: 'sk-box' }, p.kind === 'choice' && p.options?.length && !own ? choice() : text()),
    h('div', { class: 'sk-ask' }, h('span', { 'aria-hidden': 'true' }, 'Ask each time'), toggle(p.ask, `Ask for ${p.label} each time`, said.ask)));
}
