'use strict';
// One value explicitly approved in Bob, for a uniquely named ordinary text
// field on the same secure origin. Never read field values off the page.
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { ownerOf } = require('./activity');
const { record } = require('../daily/common');
const { forget } = require('../safe-file');
const { blockedReason, privateNumber, HIDDEN } = require('../paperwork/security');
const { privateLine } = require('../translation/layout');
const { isDelicate } = require('../memory/secrets');

const LABEL = /^(?:name|(?:first|last|full|preferred|display|given|family) name|city|town|state|province|country|region|language|company|organi[sz]ation|department|team|project|workspace|business|(?:company|organi[sz]ation|project|team|workspace|business) name|job title|role|industry|subject|title|category|topic|search|search query|color|colour)$/;
const nameOf = (e) => typeof e?.name === 'string' ?
  e.name.normalize('NFKC').trim().toLowerCase().replace(/\s+/gu, ' ').replace(/[ *:]+$/, '') : '';
function target(page, ref) {
  if (!Number.isInteger(ref) || ref < 1 || !Array.isArray(page?.elements) || !page.doc ||
      typeof page.origin !== 'string' || !page.origin.startsWith('https://') || !URL.canParse(page.origin) ||
      new URL(page.origin).origin !== page.origin) return null;
  const matches = page.elements.filter((e) => e.ref === ref);
  const field = matches[0], label = nameOf(field);
  if (matches.length !== 1 || field.role !== 'textbox' || !LABEL.test(label) || blockedReason(field.name) ||
      field.sensitive || field.password || field.disabled || field.readOnly || field.hidden ||
      page.elements.filter((e) => e.role === 'textbox' && nameOf(e) === label).length !== 1) return null;
  return { origin: page.origin, label };
}

function allowed(value) {
  if (typeof value !== 'string' || value.length > 120 || HIDDEN.test(value)) return false;
  const s = value.normalize('NFKC');
  return /^[\p{L}][\p{L}\p{M}0-9&., '’-]*$/u.test(s) && (s.match(/\d/g) || []).length < 4 &&
    !/\b(?:bearer|phone|e-?mail|birth|address|key|mobile|token|code|pwd)\b/i.test(s) &&
    !privateLine(s) && !blockedReason(s) && !privateNumber(s) && !isDelicate(s);
}

function createForms(ctx) {
  const id = 'browser-forms', file = path.join(ctx.app.getPath('userData'), id + '-private.json');
  const owner = ownerOf(ctx), generation = ctx.settings.keyGeneration;
  const db = record(ctx, id);
  let disposed = false;
  function read() {
    if (disposed || generation !== ctx.settings.keyGeneration || owner !== ownerOf(ctx) || ctx.talk?.fromPreviousAccount?.()) {
      throw Error('The account changed. Read the form again.');
    }
    const all = db.read();
    return { all, entries: all[owner] || [] };
  }
  function put(all, entries) {
    if (entries.length) all[owner] = entries;
    else delete all[owner];
    if (Object.keys(all).length) db.put(all);
    else db.list().forEach((r) => db.drop(r.id));
    forget(file); // An older backup must not bring a replaced value back.
  }
  const same = (a, b) => a.origin === b.origin && a.label === b.label;
  return {
    // The controller approves both the original value and each later fill.
    save(page, ref, value) {
      const key = target(page, ref);
      if (!key || !allowed(value)) throw Error('I can only remember short, non-sensitive text for a clearly labelled field.');
      const { all, entries } = read(), other = entries.filter((x) => !same(x, key));
      if (other.length >= 100) throw Error('Remove a remembered form value before saving another.');
      const entry = { ...key, value, at: Date.now(), id: randomUUID() };
      put(all, [...other, entry]);
      return true;
    },
    lookup(page, ref) {
      const key = target(page, ref);
      if (!key) return null;
      const item = read().entries.find((x) => same(x, key));
      return allowed(item?.value) ? item.value : null;
    },
    count: () => read().entries.length,
    // No origin, label or value on the general saved-items page.
    list: () => read().entries.map(({ id, at }) => ({ id, at, name: 'Browser form value' })),
    drop(key) {
      const { all, entries } = read();
      const rest = entries.filter((item) => item.id !== key);
      if (rest.length !== entries.length) put(all, rest);
    },
    forget() {
      const { all, entries } = read();
      if (entries.length) put(all, []);
    },
    dispose() { disposed = true; },
  };
}

module.exports = { createForms };
