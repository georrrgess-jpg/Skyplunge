'use strict';
// Local control lookup. Only accessibility labels and states are used.
// Distance is to the edge of a control, so a wide field under the pointer wins.
const { plain, kindOf, sameControl, short } = require('../outline');
const { flat, parse } = require('./numbers');
const { isSecret } = require('../memory/secrets');

const TYPES = {
  button: [50000, 50031], link: [50005], field: [50004, 50016], dropdown: [50003],
  checkbox: [50002], switch: [50002, 50000, 50031], tab: [50019], item: [50007, 50024], 'radio button': [50013], 'menu item': [50011],
};
const usable = new Set(Object.values(TYPES).flat());
const ROLE = /^(?:(.*?) )?(menu item|radio button|button|link|field|text box|search box|search bar|check ?box|switch|toggle|tab|drop[ -]?down|item)s?$/i;
const NEAR = /^(show(?: me)?|number|highlight|find|click(?: on)?|press|tap|point (?:at|to)|focus(?: on)?) (?:all |the |my )*(.*?) ?(?:near(?:est to)?|closest to|around|by|next to|under|beneath|at) (?:the |my )?(?:mouse(?: pointer)?|cursor|pointer)$/i;
const WATCH = /^(?:tell me|let me know|notify me|alert me|ping me) (?:when|once|as soon as) (?:the )?(.{1,70}?) (?:appears|shows up|(?:is|becomes|gets) (?:available|ready|enabled|clickable|active))$/i;
const WHAT = /^(?:what(?:'s| is) (?:right )?(?:under|beneath|at) (?:my |the )?(?:mouse(?: pointer)?|cursor|pointer)|what (?:am i|is my (?:mouse|pointer|cursor)) (?:pointing (?:at|to)|hovering (?:over|on)))$/i;
const ACT = /^(click(?: on)?|press|tap|point (?:at|to)|focus(?: on)?|describe|highlight|number|show(?: me)?|(?:un)?(?:check|tick)|(?:turn|switch) (?:on|off)) (?:the )?(.+)$/;
const NEXT = /^(.+?) (next to|beside|(?:to (?:the )?)?(?:left|right) of|(?:in|on) (?:the )?row (?:for|with|named|labell?ed)|on the same row as) (.+)$/;
const SURFACE = /^(.+) (?:on|in) (?:this |the |my )?(page|window|screen)$/;
const MIXED = /\b(?:and|or|then|instead|except|unless|not|don't|never|before|after|if|when|while|but|until|without)\b|[,;\r\n]/i;
const quote = (s) => s.replace(/^["“]([^"“”]+)["”]$/, '$1');

function control(target) {
  const type = ROLE.exec(target.replace(/(box|switch)es$/, '$1'));
  let role = type?.[2] || '', label = type ? type[1] || '' : target;
  if (/^search /.test(role)) label = label ? label + ' ' + role : 'search', role = 'field';
  if (role === 'text box') role = 'field';
  if (role === 'check box') role = 'checkbox';
  if (role === 'toggle') role = 'switch';
  if (role.startsWith('drop')) role = 'dropdown';
  return { role, label };
}

// Require both a literal control and a location. "Press Enter for me",
// "focus on my project" and "show orders for June" are different tasks.
// Keep trailing names intact: "Bob" and "Now" can be real row labels.
function scoped(text) {
  const t = text.toLowerCase().replace(/[‘’]/g, "'").trim().replace(/^(?:(?:hey )?bob[,\s]+)?(?:please )?(?:(?:can|could|would|will) you )?(?:please )?/, '')
    .replace(/(?:,? please)?[.!?]*$/, '').replace(/\s+/g, ' ');
  const m = ACT.exec(t);
  if (!m) return null;
  const set = /^(?:un)?(?:check|tick)$|^(?:turn|switch) (?:on|off)$/.test(m[1]);
  const act = set ? 'set' : /^(click|press|tap)/.test(m[1]) ? 'press' : m[1].startsWith('focus') ? 'focus' :
    m[1].startsWith('point') ? 'point' : m[1] === 'describe' ? 'what' : 'show';
  const mixed = /[\r\n]/.test(text) || MIXED.test(t.replace(/["“][^"“”\r\n]+["”]/g, ''));
  if ((act === 'press' || set) && mixed && /\b(?:buttons?|links?|fields?|items?|tabs?|check ?box(?:es)?|switch(?:es)?|toggles?) (?:on|in) (?:this |the |my )?(?:window|page|screen)\b/.test(t)) return { act: 'clarify' };
  const page = SURFACE.exec(m[2]), body = page?.[1] || m[2];
  const next = NEXT.exec(body), row = !next && /^(.+?) (?:on|in) (?:the )?(.+) row$/.exec(body);
  const forName = !next && !row && /^(.+?) for (.+)$/.exec(body);
  if (!next && !row && !forName && !page) return null;
  const target = (next?.[1] || row?.[1] || forName?.[1] || body).replace(/^all (?:the )?/, '');
  const anchor = next?.[3] || row?.[2] || forName?.[2] || '';
  const { role, label } = control(target);
  const all = /^controls?$/.test(target);
  if (set && !['checkbox', 'switch'].includes(role)) return null;
  if (set && !label) return { act: 'clarify' };
  const namedAction = /^(?:click|tap)/.test(m[1]) && /^(?:edit|delete|remove|view|details|download|export|open|save|send|archive|reply|rename|approve|reject)$/.test(quote(label));
  if (!role && (!anchor || (forName && !namedAction) || (act !== 'press' && !(all && act === 'show') && act !== 'point'))) return null;
  if (act === 'focus' && role !== 'field') return null;
  if (!anchor && act === 'show' && !label) return null; // existing "highlight links on this page"
  if (forName && /^(?:me|us|now|him|her|them|a (?:moment|second|while)|\d+ (?:seconds?|minutes?))$/.test(anchor)) return null;
  if (mixed || isSecret(t) || label.length > 64 || anchor.length > 90 || /^(?:it|that|this|all|everything|anything|every|each)$/.test(label) ||
      (/^(?:all |every |each )/.test(body) && act !== 'show') || (role && /s$/.test(target) && act !== 'show') ||
      (!role && /^(?:enter|return|space|escape|esc|tab|ctrl|shift|alt|backspace|f\d{1,2})$/.test(label))) return { act: 'clarify' };
  const side = next?.[2].endsWith('left of') ? -1 : next?.[2].endsWith('right of') ? 1 : 0;
  const scope = { row: quote(anchor), side, page: page?.[2] === 'page' };
  if (quote(label) !== label) scope.literal = true;
  if (set) scope.checked = /^(?:check|tick)$| on$/.test(m[1]);
  return { act: all || !label ? 'show' : act, label: all ? '' : quote(label), role, scope };
}

function request(text, count = 0) {
  if (!text || typeof text !== 'string') return null;
  if (text.length > 165) return scoped(text.slice(0, 320)) ? { act: 'clarify' } : null;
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
  const exact = !near && scoped(text);
  if (exact) return exact;
  const find = !near && /^(?:find|highlight|number|show(?: me)?) (?:all |the )*(.{1,70}) (?:on|in) (?:the |this |my )?(?:screen|window|page)$/.exec(t);
  if (!near && !find) return null;
  const target = (near?.[2] ?? find[1]).trim();
  let { role, label } = control(target);
  if (!near && !role) return null; // general searches still belong to the search and OCR skills
  if (!role && /^(?:controls?|options?|numbers?|things|everything|what's|what is)$/.test(label)) label = '';
  if (/\b(?:then|and|instead|except|unless|not|don't|before|after)\b|[,;]/.test(label) || label.length > 64) return null;
  const act = !near ? 'find' : /^(?:click|tap|press)/.test(near[1]) ? 'press' :
    near[1].startsWith('focus') ? 'focus' : near[1].startsWith('point') ? 'point' : 'show';
  if ((act === 'press' || act === 'focus') && !role && !label) return null;
  return { act, label, role, here: /\b(?:under|beneath|at) (?:the |my )?(?:mouse(?: pointer)?|cursor|pointer)$/.test(t) };
}

// The model and speech service never receive these names. Don't put values
// or password prompts on the overlay, even if the app calls one a button.
const named = (r) => r && !r.away && !r.password && r.w > 4 && r.h > 4 &&
  Number.isFinite(r.x) && Number.isFinite(r.y) && r.name?.trim() && r.name.length <= 160 && !isSecret(r.name) &&
  !/\b(?:password|passcode|verification code|security code|credit card|one.time code)\b/i.test(r.name);
const safe = (r) => r && usable.has(r.type) && named(r);
const distance = (r, p) => Math.hypot(Math.max(0, Math.abs(r.x - p.x) - r.w / 2), Math.max(0, Math.abs(r.y - p.y) - r.h / 2));
function choices(outline, ask, p, scale = 1) {
  const all = [...outline.items, ...(outline.grey || []).map((r) => ({ ...r, off: true }))];
  const top = all.some((r) => r.front && !r.away), wanted = plain(ask.label || '');
  const matches = [];
  for (const r of all) {
    if ((top && !r.front) || !safe(r) || (ask.role && !TYPES[ask.role].includes(r.type)) || (ask.act === 'focus' && r.type !== 50004)) continue;
    if (ask.role === 'switch' && r.type !== 50002 && r.on == null) continue;
    const name = plain(r.name);
    if (wanted && name !== wanted && !(ask.role === 'field' && wanted === 'search' && /^(search|search box|search bar|type here to search)$/.test(name))) continue;
    const d = p ? distance(r, p) / scale : 0;
    if (d > (ask.here ? 0 : 190)) continue;
    // Preserve identity for a later point check without retaining field values.
    const { name: title, type, x, y, w, h, front, layer, frame, automationId, rowLabel, rowKey, url, help, own, focused, on, open, off } = r;
    matches.push({ name: title, type, x, y, w, h, front, layer, frame, automationId, rowLabel, rowKey, url, help, own, focused, on, open, off, d });
  }
  return matches.sort((a, b) => a.d - b.d || a.y - b.y || a.x - b.x);
}
const same = (a, b) => sameControl(a, b) && sameControl(b, a) && a.rowLabel === b.rowLabel &&
  a.on === b.on && a.open === b.open && Math.hypot(a.x - b.x, a.y - b.y) <= 4 && Math.abs(a.w - b.w) <= 4 && Math.abs(a.h - b.h) <= 4;
function describe(r) {
  const selection = r.type === 50002 ? (r.on ? 'checked' : 'unchecked') :
    [50000, 50011, 50031].includes(r.type) ? (r.on ? 'on' : 'off') : (r.on ? 'selected' : 'not selected');
  const state = [r.off && 'disabled', r.focused && 'focused', r.on != null && selection, r.open != null && (r.open ? 'expanded' : 'collapsed')];
  return ['“' + short(r.name, 56) + '” ' + kindOf(r.type), ...state.filter(Boolean)].join(', ');
}

module.exports = { request, choices, same, safe, describe, distance, TYPES, named };
