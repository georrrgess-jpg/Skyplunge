'use strict';
// The renderer receives numbered boxes and local previews, never paths, URLs,
// control handles, document bindings or arbitrary properties from a reader.
const { randomUUID } = require('node:crypto');
const { blockedReason, checkboxAllowed, HIDDEN } = require('./security');
const { choices, local, prepare } = require('./match');
const { checked, own, titleOf } = require('./labels');

const ANSWER = 'own:Answer'; // for a box whose name says nothing: typed once, never kept
const invalid = () => { throw new Error('I couldn’t line up the boxes. Try another copy of the form.'); };
const usable = (x) => Number.isFinite(x) && x > 0;
// What belongs to this one form and not to the person, so that there is nothing to keep for the next one.
const ONCE = /^(?:your |the |today['’]?s |any |other )*(?:(?:start|end|due|event|signature|signing) )?(?:date|time|place|message|comments?|notes?|remarks?|subject|reasons?|amount|quantity|total|event|description|details|questions?|answer|feedback|number of .+)s?(?:(?: and|,| \/) (?:date|time|place))?[:*\s]*$/i;
/** The order in which a form wants a date: "Date of birth (MM/DD/YYYY)". */
const ORDER = /\s*[([]?\s*\b(DD?|MM?|YYYY)([/.-])(DD?|MM?)\2(YYYY|DD?)\b\s*[)\]]?/i;
function dated(label, iso) {
  const ask = ORDER.exec(label), [y, m, d] = iso.split('-');
  return ask ? [ask[1], ask[3], ask[4]].map((x) => ({ y, m, d })[x[0].toLowerCase()]).join(ask[2]) : iso;
}
function form(source, name, card, web) {
  if (!Array.isArray(source.pages) || !source.pages.length || source.pages.length > 12 ||
      !Array.isArray(source.fields) || source.fields.length > 250) invalid();
  const pages = source.pages.map(({ width, height, image }) => {
    if (!usable(width) || !usable(height) ||
        (!web && (typeof image !== 'string' || !/^data:image\/(?:png|jpeg|webp);base64,/i.test(image)))) invalid();
    return web ? { width, height } : { width, height, image };
  });
  const { values, derived } = choices(card), mine = Object.keys(values);
  const ids = new Set();
  const fields = source.fields.map((raw, index) => {
    const { id, kind, page, x, y, w, h } = raw;
    if (typeof id !== 'string' || !id || Object.hasOwn(Object.prototype, id) || ids.has(id) ||
        !Number.isInteger(page) || !pages[page] || !['checkbox', 'text'].includes(kind)) invalid();
    ids.add(id);
    if (!web && (![x, y].every(Number.isFinite) || x < -1 || y < -1 || !usable(w) || !usable(h) ||
        x + w > pages[page].width + 1 || y + h > pages[page].height + 1)) invalid();
    const reason = blockedReason(raw.label);
    const label = typeof raw.label === 'string' && !HIDDEN.test(raw.label) && raw.label.length <= 240 ? raw.label.trim() : '';
    const blocked = reason || (raw.blocked && typeof raw.blocked === 'string' && raw.blocked.length < 160 ? raw.blocked : '') ||
      ((raw.blocked || !label || label === 'Unlabelled box' || (kind === 'checkbox' && (web || !checkboxAllowed(label)))) ? 'Complete this box yourself.' : '');
    const found = !blocked && kind === 'text' && local(label.replace(ORDER, ''), mine);
    const key = found?.key || '';
    return Object.freeze({
      id: index + 1, label: label || 'Unlabelled box', page, kind, ...(!web && { x, y, w, h }),
      // What is typed into a box with a name of its own can be kept under that name.
      blocked, key, own: blocked || kind !== 'text' || key || ONCE.test(label) ? '' : own(label), ...(key === 'birthDate' && values[key] && { value: dated(label, values[key]) }), guess: !!(raw.guess || found?.guess || derived.includes(key)),
    });
  });
  const site = web && typeof source.site === 'string' && /^[a-z\d.-]{1,253}$/i.test(source.site) ? source.site : '';
  const packet = prepare(fields, values);
  const view = { id: randomUUID(), name, web, site, pages, fields, values, derived, unclear: packet.labels.length };
  return { source, view, packet, bindings: [...ids] };
}

// Rebuild the precise preview in main. Every use, including a typed correction,
// must pass the same checks as a saved entry. Corrections are never saved.
function review(open, picks) {
  const { view, bindings } = open;
  if (!Array.isArray(picks) || !picks.length || picks.length > view.fields.length) throw new Error('Say yes to at least one answer first.');
  const used = new Set(), values = {}, rows = [], fresh = new Map(), had = view.values;
  const bad = () => { throw new Error('Something changed. Look at your answers once more.'); };
  for (const pick of picks) {
    if (!Number.isInteger(pick?.id) || used.has(pick.id) || pick.confirmed !== true) bad();
    const field = view.fields[pick.id - 1];
    if (!field || field.blocked || blockedReason(field.label)) bad();
    used.add(pick.id);
    let value;
    if (field.kind === 'checkbox') {
      if (pick.value !== true || !checkboxAllowed(field.label)) bad();
      value = true;
    } else {
      try {
        value = checked(pick.key, pick.value);
        if (view.web && field.key && field.key !== pick.key) checked(field.key, value);
      } catch { throw new Error('I can’t put that into “' + field.label + '”. Check how it is written, and type private numbers in yourself.'); }
    }
    // Something new about the person, or something that has changed: they may want it kept.
    if (value !== true && titleOf(pick.key) && pick.key !== ANSWER && had[pick.key] !== value && !fresh.has(pick.key)) fresh.set(pick.key, { key: pick.key, title: titleOf(pick.key), value, was: had[pick.key] || '' });
    values[bindings[field.id - 1]] = value;
    rows.push({ id: field.id, value });
  }
  return { rows, values, fresh: [...fresh.values()] };
}

module.exports = { form, review, ANSWER };
