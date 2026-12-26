'use strict';
// Extra context for a password or payment form. A concern here is a quiet
// second look only. Strong signals are handled first in check.js. Don't score
// long paths or query strings. They are normal on real sign-in pages.
const IDENTITY = /^(?:login|signin|account|verify|password|secure|oauth|sso|portal|auth|webmail|access|payment|checkout|confirm|online)$/;
const ACTION = /\b(?:unlock|reactivate|suspended|validate|verification|update (?:your |my )?(?:account|card)|reset (?:your )?password|claim (?:your )?(?:prize|reward))\b/i;
const digits = (s) => s.replace(/\D/g, '').length;
function opaque(label) {
  if (label.length < 7 || label.startsWith('xn--') || /^[a-z]{3,}-?20\d\d$/.test(label)) return false;
  const numbers = digits(label);
  return /[a-z]\d+[a-z]+\d+[a-z]|[a-f0-9]{11}/.test(label) ||
    (numbers >= 4 && (numbers > label.length / 3 || /\d[a-z]+\d/.test(label))) ||
    (/[bcdfghjklmnpqrstvwxz]{5}/.test(label) && (numbers > 0 || label.length >= 10));
}
function concern(dest, title) {
  if (!dest?.host || !dest.site) return '';
  const text = typeof title === 'string' ? title.trim().slice(0, 240) : '';
  const name = dest.site.split('.')[0];
  const prefix = dest.host.slice(0, -dest.site.length).replace(/^www\./, '').replace(/\.$/, '');
  const labels = prefix ? prefix.split('.') : [];
  const parts = [...labels, name].filter((label) => !label.startsWith('xn--'));
  const long = prefix.length >= 15;
  const nested = labels.length >= 2;
  const obscure = parts.some(opaque);
  const words = parts.join('-').split('-');
  const asks = words.some((word) => IDENTITY.test(word));
  const fragments = parts.join('').replace(/-/g, '');
  // A complete-looking address can appear to the left of the controlling
  // domain. Ignore common region codes and a plain path or query redirect.
  if (nested && /(?:^|\.)[a-z0-9-]{3,}\.(?:com|org|net|gov|edu|co\.uk)(?:\.|$)/.test(prefix)) {
    return 'A second site name appears before the domain that controls this form.';
  }
  const login = /(?:signin|log[-]?in|unlock|account|reset|recovery|authenticate|verify|checkout|payment|security)/;
  if (prefix.length > 12 && login.test(prefix) && (/[-0-9]/.test(prefix) || prefix.length > 20)) {
    return 'A long sign-in or payment label comes before the actual domain name.';
  }
  if (prefix.length >= 16 && !prefix.includes('xn--') &&
      (/[\d][a-z]+\d|[a-z]\d{3,}|[-\d].*[-\d]/.test(prefix) || (nested && prefix.length > 22))) {
    return 'An unusually complex subdomain makes the site requesting private details hard to identify.';
  }
  // Plain subdomains of a business, localised hostnames and dates alone are
  // common. Require corroboration for identifiers assigned to individual sites.
  if (labels.some(opaque) && (nested || long || asks || digits(prefix) >= 4)) {
    return 'This form is on a subdomain with a hard-to-recognize code in its name.';
  }
  if (nested && long && (obscure || digits(prefix) >= 2 || prefix.includes('-') || labels.filter((w) => w.length >= 5).length >= 3)) {
    return 'Several layers of names precede the domain that controls this form.';
  }
  if (obscure && (nested || asks || digits(fragments) >= 4 && /[a-z]\d+[a-z]+\d/.test(fragments))) {
    return 'The site requesting private details has a name that looks like a generated code.';
  }
  if (words.length >= 4 && (asks || ACTION.test(text)) && (long || obscure || digits(fragments) >= 2)) {
    return 'This address combines sign-in or payment wording with an unusually complicated site name.';
  }
  if (ACTION.test(text) && (obscure || nested || words.length >= 3) && name.length >= 4 && !text.toLowerCase().includes(name)) {
    return 'The page requests account action without clearly identifying the domain in its title.';
  }
  return '';
}
module.exports = { concern };
