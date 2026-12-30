'use strict';
// Which steps in a tab need no question. The person has opened the site to Bob for good, and the browser
// says of the page that harmless steps are free there. What is left to judge is the step itself.
// A button can do anything, whatever it is called, in any language. So one is pressed unasked only when its
// words say that it shows, turns or narrows something (./looking.js), when the page itself says that it only
// opens something, or when the person has named it. The words that make a link or a tick risky are those of
// risk.js and web/guard.js, and those of looking.js for the languages that these do not know.
const { assess, replaces } = require('../risk');
const { pressing } = require('../web/guard');
const { OFFERS } = require('../way');
const { plain } = require('../outline');
const { looks, decides, sets, turns } = require('./looking');

// Agreeing binds somebody, to cookies as well. Only turning them down binds nobody.
const COOKIES = OFFERS.find((o) => /cookie/.test(o.what));
const AGREES = /(?<!\p{L})(?:accept|agree|consent|approve|akzeptier|zustimm|einverstanden|accepter|j.accepte|acept|accett|aceit|akkoord|accepteer)/iu;
function agrees(name) {
  const bare = plain(name);
  return !COOKIES.no.test(bare) && (AGREES.test(name) || (COOKIES.beside.test(bare) && bare !== 'got it'));
}
const CONTACT = /[^\s@]+@[^\s@]+\.\p{L}{2,}|(?:\d[\s().-]*){7,}/u;
// "Reject all" turns down cookies here, and somebody's changes there.
const waves = (page, name) => COOKIES.no.test(plain(name)) && /cookie|consent/i.test(`${name} ${page.title} ${page.text}`);
// Where something is ordered, or agreed to by going on, even "Next" is asked about. Going on with cookies is no such thing.
const ORDERS = /\b(?:order (?:total|summary)|place (?:your |my |the )?order|(?:shipping|delivery|billing) (?:address|method)|amount due|total (?:due|to pay)|review (?:your|my) (?:order|application|booking))\b|(?<!\p{L})(?:lieferadresse|gesamtbetrag|adresse de livraison|direcci[oó]n de env[ií]o|indirizzo di spedizione|bezorgadres|endere[cç]o de entrega)(?!\p{L})/iu;
const BINDS = /\bby (?:clicking|continuing|pressing|tapping|selecting|proceeding)[^.]{0,160}\b(?:you|agree|accept)\b[^.]*|(?<!\p{L})(?:mit (?:dem |einem )?klick|en cliquant|al hacer clic|cliccando|door te klikken|ao clicar)[^.]*/giu;
const binds = (text) => ORDERS.test(text) || (text.match(BINDS) || []).some((s) => !/cookie/i.test(s));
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

/** Whether the person has said the name of the button themselves, all of it and in this order. */
function named(name, said) {
  const flat = (s) => (String(s).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).join(' '), it = flat(name);
  return it.length > 2 && ` ${flat(said)} `.includes(` ${it} `);
}

/**
 * @param page what channel.read gave  @param el the control  @param more { value, said, heard }
 * @returns why it is asked about, or '' when it is harmless
 */
function doubt(page, op, el, { value = '', said = '', heard = '' } = {}) {
  if (page.free !== true) return 'site';
  const written = String(page.text || '').replace(/\n/g, ' ');
  if (el.act && el.act !== 'search') return el.act;
  const name = el.name.trim();
  if (op === 'fill') {
    if (CONTACT.test(value) && !said.toLowerCase().includes(value.trim().toLowerCase())) return 'contact';
    return carried(value, { said, here: [page.title, written, ...page.elements.map((e) => e.name)].join('\n'), heard }) ? 'carried' : '';
  }
  if (op === 'enter') return el.act === 'search' ? '' : 'submit';
  if (waves(page, name)) return '';
  if (assess({ op: 'click', label: name }, { elementName: name }) || replaces(name)) return 'words';
  if (agrees(name)) return 'words';
  // One entry of a list that is open: it only says what stands in the box.
  if (el.pick && !decides(name) && !sets(name) && !binds(written)) return '';
  const link = el.role === 'link';
  if (el.role === 'button') {
    if (turns(name)) return binds(written) ? 'words' : '';
    if (looks(name)) return '';
    return !decides(name) && (el.opens === true || named(name, said)) ? '' : 'words';
  }
  if (link ? decides(name, true) : decides(name) || sets(name)) return 'words';
  const { why, how } = pressing({ seen: name, label: name, value: '', href: link ? page.origin : '', plain: link });
  return why || how !== 'press' ? 'words' : '';
}

module.exports = { doubt, carried };
