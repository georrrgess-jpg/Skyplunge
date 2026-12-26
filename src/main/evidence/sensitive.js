'use strict';
const { isSecret, blot } = require('../memory/secrets');

// A label, a column separator and a line break can stand in for the colon
// in "PIN: …". Check both the original text and its table-shaped equivalents.
function secretText(s) {
  if (/[\p{Cf}\p{Cs}\x00-\x08\x0b\x0c\x0e-\x1f]/u.test(s) || isSecret(s) || blot(s) !== s) return true;
  if (!/[\r\n\t|,;：]/.test(s)) return false;
  return isSecret(s.replace(/[\n\r\t|,;：]+/g, ': ')) || isSecret(s.replace(/[\s|,;：]+/g, ' '));
}
function secretColumn(s) {
  // A tax amount can be five digits without being an ID.
  const sample = /\btax(?: amount| rate| total)?$/i.test(s) ? ': x' : ': 00000';
  return secretText(s) || isSecret(s + sample);
}
module.exports = { secretText, secretColumn };
