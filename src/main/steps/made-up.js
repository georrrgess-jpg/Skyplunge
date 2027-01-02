'use strict';
// "We have sent a code to your phone", and in goes 123456. A code, a PIN or a password of digits is either somewhere to be read or
// theirs to tell; whoever makes one up locks them out after a few tries. Said before it is put in, once for each, as it may come
// from what Bob knows about them. Costs no request.
const { plain } = require('../outline');

const SECRET = /\b(?:code|pin|otp|passcode|tan|mfa|2fa|verification|one-time password|bestätigungscode|code de vérification|código|codice)\b/iu;
// These are called a code and are none.
const HARMLESS = /\b(?:post(?:al)? ?code|zip|area|country|dial\w*|colou?r|discount|promo\w*|voucher|coupon|gift|source|product|item|sort|bar ?code|qr|language|currency|cost|order|booking|project|tax|new|choose|create|set)\b/i;
const CHOOSES = /\b(?:make (?:one|it|a \w+) up|make up|invent|random|any (?:code|pin)|choose|pick|come up with|new (?:code|pin|passcode)|test)\b/i;
const COUNTED = /\b(?:zero|oh|one|two|three|four|five|six|seven|eight|nine|double)\b/gi;

/** Whether these digits for that box are in nothing that was said or read. */
function madeUp(name, text, { said = '', read = '' } = {}) {
  const digits = String(text || '').replace(/[\s-]/g, '');
  if (!/^\d{3,8}$/.test(digits) || !SECRET.test(name || '') || HARMLESS.test(name) || CHOOSES.test(said)) return false;
  if ((said.match(COUNTED) || []).length >= 3) return false; // "it is four one seven two"
  const all = `${said}\n${read}`;
  return !all.includes(digits) && !all.replace(/(?<=\d)[\s.-]+(?=\d)/g, '').includes(digits);
}

class MadeUp {
  constructor() {
    this.told = new Set();
  }

  /** @throws before such a code goes in */
  check(bob, name, text) {
    const key = `${plain(name || '')} ${text}`;
    if (this.told.has(key)) return;
    const said = [bob.goal?.words() || '', ...(bob.history || []).filter((h) => h.role === 'user').map((h) => h.text)].join('\n');
    if (!madeUp(name, text, { said, read: bob.ledger?.known.read || '' })) return;
    this.told.add(key);
    throw Object.assign(new Error(`“${name}” was not filled in: that number is in nothing they said and nothing you have read. Never guess a code. Ask them for it, or look where it was sent if they let you. If you do have it from them, do it again`), { pushedBack: true });
  }
}

module.exports = { MadeUp, madeUp };
