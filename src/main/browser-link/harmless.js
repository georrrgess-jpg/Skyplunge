'use strict';
// Which steps in a tab need no question. The person has opened the site to Bob for good, and the browser
// says of the page that harmless steps are free there. What is left to judge is the step itself.
// The words that make one risky are those of risk.js and web/guard.js: there is no second list here.
// Whatever is not plainly harmless is asked about.
const { assess, replaces } = require('../risk');
const { pressing } = require('../web/guard');
const { OFFERS } = require('../way');
const { plain } = require('../outline');

// Agreeing binds somebody, to cookies as well. Only turning them down binds nobody.
const COOKIES = OFFERS.find((o) => /cookie/.test(o.what));
const AGREES = /(?<!\p{L})(?:accept|agree|consent|approve|akzeptier|zustimm|einverstanden|accepter|j.accepte|acept|accett|aceit|akkoord|accepteer)/iu;
function agrees(name) {
  const bare = plain(name);
  return !COOKIES.no.test(bare) && (AGREES.test(name) || (COOKIES.beside.test(bare) && bare !== 'got it'));
}
const CONTACT = /[^\s@]+@[^\s@]+\.\p{L}{2,}|(?:\d[\s().-]*){7,}/u;
const words = (s) => String(s || '').toLowerCase().normalize('NFKD').match(/[\p{L}\p{N}]{3,}/gu) || [];

/**
 * What a value would carry from somewhere else to this site: words that Bob has only read, in another page,
 * a mail or a file. A page can talk him into that, and typing it in is enough to hand it over.
 * @param said what the person said  @param here what stands on this page  @param heard everything Bob has read
 */
function carried(value, { said = '', here = '', heard = '' } = {}) {
  const known = new Set([...words(said), ...words(here)]), read = new Set(words(heard));
  const odd = [...new Set(words(value))].filter((w) => read.has(w) && !known.has(w));
  return odd.reduce((n, w) => n + (/\d/.test(w) || w.length > 15 ? 2 : 1), 0) >= 2;
}

/**
 * @param page what channel.read gave  @param el the control  @param more { value, said, heard }
 * @returns why it is asked about, or '' when it is harmless
 */
function doubt(page, op, el, { value = '', said = '', heard = '' } = {}) {
  if (page.free !== true) return 'site';
  if (el.act && el.act !== 'search') return el.act;
  const name = el.name.trim();
  if (op === 'fill') {
    if (CONTACT.test(value) && !said.toLowerCase().includes(value.trim().toLowerCase())) return 'contact';
    return carried(value, { said, here: [page.title, page.text, ...page.elements.map((e) => e.name)].join('\n'), heard }) ? 'carried' : '';
  }
  if (op === 'enter') return el.act === 'search' ? '' : 'submit';
  if (assess({ op: 'click', label: name }, { elementName: name }) || replaces(name)) return 'words';
  if (agrees(name)) return 'words';
  const link = el.role === 'link', { why, how } = pressing({ seen: name, label: name, value: '', href: link ? page.origin : '', plain: link });
  return why || how !== 'press' ? 'words' : '';
}

module.exports = { doubt, carried };
