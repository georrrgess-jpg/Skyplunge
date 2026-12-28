'use strict';
// Extra context for a page that asks for a password or a card: whose turn it is when address.js found nothing.
// A concern here is a quiet second look only. Long paths and query strings do not count, real sign-in pages
// have them.
const ACTION = /\b(?:unlock|reactivate|suspended|validate|verification|update (?:your |my )?(?:account|card)|reset (?:your )?password|claim (?:your )?(?:prize|reward))\b/i;
// “unlock-account-update” in front of a name: no company calls a part of its own site that.
const URGES = /(?:unlock|verif|confirm|suspend|restor|recover)\w*[-.](?:your-?|my-?)?account|account[-.](?:unlock|verif|confirm|suspend|restor)/;
const digits = (s) => s.replace(/\D/g, '').length;
function opaque(label) {
  if (label.length < 7 || label.startsWith('xn--') || /^[a-z]{3,}-?20\d\d$/.test(label)) return false;
  const numbers = digits(label);
  return /[a-z]\d+[a-z]+\d+[a-z]|[a-f0-9]{11}/.test(label) || (numbers >= 4 && (numbers > label.length / 3 || /\d[a-z]+\d/.test(label)));
}
function concern(dest, title) {
  if (!dest?.host || !dest.site || /\.(?:gov|edu|mil|int)$|\.(?:gov|gob|gouv|edu|ac|mil)\.[a-z]{2}$/.test(dest.site)) return '';
  const text = typeof title === 'string' ? title.trim().slice(0, 240) : '';
  const name = dest.site.split('.')[0], path = dest.u?.pathname || '/';
  const prefix = dest.host.slice(0, -dest.site.length).replace(/^www\./, '').replace(/\.$/, '');
  const labels = prefix ? prefix.split('.') : [];
  // A complete-looking address can appear to the left of the one that counts.
  if (labels.length >= 2 && /(?:^|\.)[a-z0-9-]{3,}\.(?:com|org|net|gov|edu|co\.uk)(?:\.|$)/.test(prefix)) {
    return `Another site’s address stands in front of the real one here. The form belongs to ${dest.site}.`;
  }
  if (URGES.test(prefix)) return `This address is made to look like a warning about your account. The form belongs to ${dest.site}.`;
  if (labels.some((l) => opaque(l) && l.length > 9) && prefix.length >= 12 || prefix.length >= 18 && /(?:signin|log[-]?in|unlock|account|recover|verif|checkout|payment|security).*[-\d].*\d/.test(prefix)) {
    return `The front of this address is a long code. The form belongs to ${dest.site}.`;
  }
  if (/^\/(?:\d{6,}|(?=[A-Za-z\d]*[a-z])(?=[A-Za-z\d]*[A-Z])(?=[A-Za-z]*\d)[A-Za-z\d]{5,9})\/?$/.test(path) && !/bb\d/i.test(path) || path === '/' && /^\?\w{1,3}=[a-f0-9]{8}-[a-f0-9]{4}-/i.test(dest.u?.search || '')) {
    return 'This form came from a link that was made for one person. Go to the company’s own site instead.';
  }
  if (/^\/~\w+\//.test(path)) return 'This form is in one customer’s folder on a hosting service, not on a company’s site.';
  if (ACTION.test(text) && name.length >= 4 && !text.toLowerCase().includes(name) && (labels.length >= 2 || (name + prefix).split('-').length >= 3 || opaque(name) || labels.some(opaque))) {
    return 'This page wants you to act on an account, but does not say whose it is.';
  }
  return '';
}
module.exports = { concern };
