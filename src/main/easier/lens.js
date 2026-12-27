'use strict';
// Local control lookup. Only accessibility labels and states are used.
// Distance is to the edge of a control, so a wide field under the pointer wins.
const { plain, kindOf, sameControl, short } = require('../outline');
const { flat, parse } = require('./numbers');
const { isSecret } = require('../memory/secrets');

const TYPES = {
  button: [50000, 50031], link: [50005], field: [50004, 50016], dropdown: [50003],
  checkbox: [50002], tab: [50019], item: [50007, 50024], 'radio button': [50013], 'menu item': [50011],
};
const usable = new Set(Object.values(TYPES).flat());
const ROLE = /^(?:(.*?) )?(menu item|radio button|button|link|field|text box|search box|search bar|check ?box|tab|dropdown|item)s?$/i;
const NEAR = /^(show(?: me)?|number|highlight|find|click(?: on)?|press|tap|point (?:at|to)|focus(?: on)?) (?:all |the |my )*(.*?) ?(?:near(?:est to)?|closest to|around|by|next to|under|beneath|at) (?:the |my )?(?:mouse(?: pointer)?|cursor|pointer)$/i;
const WATCH = /^(?:tell me|let me know|notify me|alert me|ping me) (?:when|once|as soon as) (?:the )?(.{1,70}?) (?:appears|shows up|(?:is|becomes|gets) (?:available|ready|enabled|clickable|active))$/i;
const WHAT = /^(?:what(?:'s| is) (?:right )?(?:under|beneath|at) (?:my |the )?(?:mouse(?: pointer)?|cursor|pointer)|what (?:am i|is my (?:mouse|pointer|cursor)) (?:pointing (?:at|to)|hovering (?:over|on)))$/i;

function request(text, count = 0) {
  if (!text || text.length > 165) return null;
  const t = flat(text).replace(/^(?:(?:can|could|would|will) you )?(?:please )?/i, '').toLowerCase();
  if (count) {
    const r = parse(t, { numbers: count });
    if (r && (r.n || r.act === 'hide')) return { ...r, pick: true };
    if (/^(?:hide|close|stop|dismiss) (?:the )?(?:lens|pointer lens|highlights)$/.test(t)) return { pick: true, act: 'hide' };
  }
  if (WHAT.test(t)) return { act: 'inspect' };
  if (/^(?:stop|cancel|clear|turn off) (?:my |the )?(?:button alert|control alert|watching (?:that|the|this) button)$/.test(t)) return { act: 'cancel' };
  if (/^(?:check (?:my |the )?button alert|button alert status|what button are you watching)$/.test(t)) return { act: 'status' };
  const watch = WATCH.exec(t);
  if (watch && /\bbutton$/.test(watch[1])) {
    const label = watch[1].replace(/ button$/, '');
    if (label !== 'button') return { act: 'watch', label, role: 'button', here: /^(this|that)$/.test(label) };
  }
  if (/^(?:(?:open|show|start|use) (?:the )?pointer lens|show(?: me)? (?:the )?nearby (?:controls|buttons|links)|what(?:'s| is| can i (?:click|press)) (?:near|around|by) (?:my |the )?(?:cursor|mouse|pointer))$/.test(t)) {
    return { act: 'show', role: /\bbuttons$/.test(t) ? 'button' : /\blinks$/.test(t) ? 'link' : '' };
  }
  const near = NEAR.exec(t);
  const find = !near && /^(?:find|highlight|number|show(?: me)?) (?:all |the )*(.{1,70}) (?:on|in) (?:the |this |my )?(?:screen|window|page)$/.exec(t);
  if (!near && !find) return null;
  const target = (near?.[2] ?? find[1]).trim(), type = ROLE.exec(target);
  if (!near && !type) return null; // general searches still belong to the search and OCR skills
  let role = type?.[2] || '', label = type ? type[1] || '' : target;
  if (/^search /.test(role)) label = 'search', role = 'field';
  if (role === 'text box') role = 'field';
  if (role === 'check box') role = 'checkbox';
  if (!role && /^(?:controls?|options?|numbers?|things|everything|what's|what is)$/.test(label)) label = '';
  if (/\b(?:then|and|instead|except|unless|not|don't|before|after)\b|[,;]/.test(label) || label.length > 64) return null;
  const act = !near ? 'find' : /^(?:click|tap|press)/.test(near[1]) ? 'press' :
    near[1].startsWith('focus') ? 'focus' : near[1].startsWith('point') ? 'point' : 'show';
  if ((act === 'press' || act === 'focus') && !role && !label) return null;
  return { act, label, role, here: /\b(?:under|beneath|at) (?:the |my )?(?:mouse(?: pointer)?|cursor|pointer)$/.test(t) };
}

// The model and speech service never receive these names. Don't put values
// or password prompts on the overlay, even if the app calls one a button.
const safe = (r) => r && usable.has(r.type) && !r.away && !r.password && r.w > 4 && r.h > 4 &&
  Number.isFinite(r.x) && Number.isFinite(r.y) && r.name?.trim() && r.name.length <= 160 && !isSecret(r.name) &&
  !/\b(?:password|passcode|verification code|security code|credit card|one.time code)\b/i.test(r.name);
const distance = (r, p) => Math.hypot(Math.max(0, Math.abs(r.x - p.x) - r.w / 2), Math.max(0, Math.abs(r.y - p.y) - r.h / 2));
function choices(outline, ask, p, scale = 1) {
  const all = [...outline.items, ...(outline.grey || []).map((r) => ({ ...r, off: true }))];
  const top = all.some((r) => r.front && !r.away), wanted = plain(ask.label || '');
  const matches = [];
  for (const r of all) {
    if ((top && !r.front) || !safe(r) || (ask.role && !TYPES[ask.role].includes(r.type)) || (ask.act === 'focus' && r.type !== 50004)) continue;
    const name = plain(r.name);
    if (wanted && name !== wanted && !(ask.role === 'field' && wanted === 'search' && /^(search|search box|search bar|type here to search)$/.test(name))) continue;
    const d = p ? distance(r, p) / scale : 0;
    if (d > (ask.here ? 0 : 190)) continue;
    // Preserve identity for a later point check without retaining field values.
    const { name: title, type, x, y, w, h, front, layer, frame, automationId, rowLabel, url, help, own, focused, on, open, off } = r;
    matches.push({ name: title, type, x, y, w, h, front, layer, frame, automationId, rowLabel, url, help, own, focused, on, open, off, d });
  }
  return matches.sort((a, b) => a.d - b.d || a.y - b.y || a.x - b.x);
}
const same = (a, b) => sameControl(a, b) && sameControl(b, a) && a.rowLabel === b.rowLabel &&
  a.on === b.on && a.open === b.open && Math.hypot(a.x - b.x, a.y - b.y) <= 4 && Math.abs(a.w - b.w) <= 4 && Math.abs(a.h - b.h) <= 4;
function describe(r) {
  const state = [r.off && 'disabled', r.focused && 'focused', r.on != null && (r.on ? 'selected' : 'not selected'), r.open != null && (r.open ? 'expanded' : 'collapsed')];
  return ['“' + short(r.name, 56) + '” ' + kindOf(r.type), ...state.filter(Boolean)].join(', ');
}

module.exports = { request, choices, same, safe, describe, distance };
