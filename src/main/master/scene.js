'use strict';
// What a window looks like in a word or two, while Bob is being shown something and again when he does it himself: which
// buttons and boxes there are and where in the window, and which words. Kept only in memory, never from private windows,
// and never what stands in a password box. Small pictures for the page leave out sign-ins, private windows and banks.
const { offLimits } = require('../text/selected');
const { SECRET_BOX } = require('../teach/recorder');
const { tidyName } = require('../outline');

const TEXT = 50020;
const PRESS = new Set([50000, 50002, 50003, 50005, 50007, 50011, 50013, 50016, 50019, 50024, 50029, 50031, 50004, 50015]);
/** Pages and programs of which no picture is kept, whatever is done there. */
const MONEY = /\b(?:bank(?:ing|a|e|en)?|sparkasse|raiffeisen|volksbank|credit union|paypal|wise|revolut|stripe|visa|mastercard|amex|broker\w*|trading|payment|checkout|iban|account balance|wallet|payroll|tax(?:es)?|insurance|health|medical|patient|log ?in|sign ?in|anmelden|connexion|passwor[dt]\w*|passwort)\b/i;

const tidy = (s) => tidyName(String(s || '').replace(/\s+/g, ' ')).trim().slice(0, 80);

/** @returns { title, exe, items: [{ name, type, rx, ry, value, on, front }], words: [] } or null where nothing may be looked at */
async function look({ uia, input }, { most = 260, patience = 600 } = {}) {
  const w = input.front?.();
  if (!w || !w.title || offLimits(w) || !uia.outline) return null;
  const list = await uia.outline(w.id, { max: most, patience, words: true }).catch(() => null);
  // A page of nothing but words has no list. What it is called says enough: "Order received".
  if (!list) return offLimits(input.front?.() || w) ? null : { id: w.id, title: w.title, exe: (w.exe || '').toLowerCase(), items: [], words: [], bare: true, at: Date.now() };
  const a = input.area?.(w.id) || { x: 0, y: 0, w: 1, h: 1 }, items = [], words = [];
  for (const it of list.items || []) {
    const on = it.toggle === undefined ? it.on : it.toggle === 1 || it.toggle === true ? true : it.toggle === 0 || it.toggle === false ? false : undefined;
    const name = tidy(it.name);
    if (it.type === TEXT) { if (name) words.push(name); continue; }
    if (!PRESS.has(it.type)) continue;
    const secret = it.password || SECRET_BOX.test(name);
    items.push({ name, type: it.type, rx: (it.x - a.x) / (a.w || 1), ry: (it.y - a.y) / (a.h || 1), ...(on === undefined ? {} : { on }), ...(it.front ? { front: true } : {}), ...(secret || it.value === undefined ? {} : { value: String(it.value ?? '').slice(0, 200) }) });
  }
  for (const n of [...(list.headings || []), ...(list.notes || [])]) { const s = tidy(n.name ?? n); if (s) words.push(s); }
  return { id: w.id, title: w.title, exe: (w.exe || '').toLowerCase(), items, words: [...new Set(words)].slice(0, 120), at: Date.now() };
}

/** Whether a small picture of this window may be kept. */
const mayPicture = (scene, w) => !!w && !offLimits(w) && !MONEY.test(w.title || '') && !(scene?.items || []).some((i) => SECRET_BOX.test(i.name) || MONEY.test(i.name) && i.type === 50004);

/** @param encode ({ bits, w, h }) => 'data:image/…' or ''  @returns that, or null */
async function picture({ uia, input, encode }, scene, width = 320) {
  const w = input.front?.();
  if (!uia.picture || !encode || !scene || scene.bare || !mayPicture(scene, w)) return null;
  // Windows itself tells where a password box is, also when it has no name. Where it does not say, there is no picture.
  if (uia.passwords && (await uia.passwords(w.id).catch(() => null))?.length !== 0) return null;
  const r = await uia.picture(w.id, width).catch(() => null), url = r ? encode(r) : '';
  // They may have gone to another window while it was taken.
  return /^data:image\/(?:jpeg|png|webp);base64,/.test(url) && url.length < 60000 && String(input.front?.()?.id) === String(w.id) ? url : null;
}

module.exports = { look, picture, mayPicture, MONEY, PRESS };
