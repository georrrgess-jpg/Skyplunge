'use strict';
// "4 March 2027" into a box that wants MM/DD/YYYY. What the box wants stands in its name, in its hint, or in grey words beside or
// under it. The browser link knows the form of a box from the page itself; this is the same for boxes that are only seen from
// outside. Only a day whose month is a word is written anew: figures are as they were meant.
const { valueFor, dayOf } = require('../browser-link/values');

const FORM = /\b(?:dd?([./-])mm?|mm?([./-])dd?|[tj]{1,2}([./-])mm?)(?:\1|\2|\3)(?:yyyy|yy|jjjj|aaaa)\b|\byyyy([./-])mm?\4dd?\b/i;
const spelled = (text) => /\p{L}{3}/u.test(text) && text.length < 40 && dayOf(text.trim());
const near = (box, r) => {
  const level = Math.abs(r.y - box.y) <= Math.max(box.h || 0, r.h || 0) / 2 + 4, gap = r.x - (r.w || 0) / 2 - (box.x + (box.w || 0) / 2);
  return (level && gap > -6 && gap < 200) || (r.y > box.y && r.y - box.y < 48 && Math.abs(r.x - (r.w || 0) / 2 - (box.x - (box.w || 0) / 2)) < 60);
};

/** @param around what stands in the window, as the outline tells it  @returns the day as the box wants it, or '' */
function written(box, text, around) {
  const day = spelled(text);
  if (!day || day === 'either') return '';
  const own = [box.name, box.help].map((s) => FORM.exec(s || '')?.[0]).find(Boolean);
  const form = own || FORM.exec((around || []).find((r) => r !== box && near(box, r) && String(r.name || '').length < 40 && FORM.test(r.name))?.name || '')?.[0];
  return form ? valueFor({ form: form.toLowerCase() }, text).value || '' : '';
}

/** Costs nothing unless a day is to go in that is written with a word. */
async function asWanted(bob, box, text, hwnd) {
  if (!spelled(text)) return '';
  const own = written(box, text);
  if (own) return own;
  const all = await Promise.resolve(bob.uia.surroundings?.(hwnd)).catch(() => null);
  return all ? written(box, text, [...(all.notes || []), ...(all.headings || []), ...(all.items || [])]) : '';
}

module.exports = { asWanted, written };
