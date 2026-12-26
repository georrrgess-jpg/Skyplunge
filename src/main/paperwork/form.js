'use strict';
// The renderer receives numbered boxes and local previews, never paths, URLs,
// control handles, document bindings or arbitrary properties from a reader.
const { randomUUID } = require('node:crypto');
const { blockedReason, checkboxAllowed, HIDDEN } = require('./security');
const { choices, local, prepare } = require('./match');
const { checked } = require('./labels');

const invalid = () => { throw new Error('I couldn’t line up the boxes. Open a new copy of the form.'); };
const usable = (x) => Number.isFinite(x) && x > 0;
function form(source, name, card, web) {
  if (!Array.isArray(source.pages) || !source.pages.length || source.pages.length > 12 ||
      !Array.isArray(source.fields) || source.fields.length > 250) invalid();
  const pages = source.pages.map(({ width, height, image }) => {
    if (!usable(width) || !usable(height) ||
        (!web && (typeof image !== 'string' || !/^data:image\/(?:png|jpeg|webp);base64,/i.test(image)))) invalid();
    return web ? { width, height } : { width, height, image };
  });
  const { values, derived } = choices(card);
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
    const found = !blocked && kind === 'text' && local(label);
    const key = found?.key || '';
    return Object.freeze({
      id: index + 1, label: label || 'Unlabelled box', page, kind, ...(!web && { x, y, w, h }),
      blocked, key, guess: !!(raw.guess || found?.guess || derived.includes(key)),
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
  if (!Array.isArray(picks) || !picks.length || picks.length > view.fields.length) throw new Error('Confirm at least one box first.');
  const used = new Set(), values = {}, rows = [];
  const bad = () => { throw new Error('Check each box you want to include and review the form again.'); };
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
      } catch { throw new Error('Check the answer in box ' + field.id + '. Use the selected type of detail and leave private numbers and secrets out.'); }
    }
    values[bindings[field.id - 1]] = value;
    rows.push({ id: field.id, value });
  }
  return { rows, values };
}

module.exports = { form, review };
