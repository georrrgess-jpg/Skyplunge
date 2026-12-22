'use strict';
// Text that somebody else wrote: mails, pages, files, results of tools. It may ask for things that the
// user never asked for. Here it is marked so that it cannot pretend to have ended, and an address
// that would carry some of it away is found, whatever the model was talked into.
const { siteOf } = require('./web/address');

const KEPT = 120000; // letters
/** The marks around what is content, taken out of the content itself. */
const tame = (s) => String(s).replace(/<<</g, '‹‹‹').replace(/>>>/g, '›››');
/** A question without what turns its letters round or hides in it. */
const legible = (s) => String(s).replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ').replace(/[\u00ad\u061c\u180e\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, '');

const words = (s) => String(s).toLowerCase().normalize('NFKD').match(/[\p{L}\p{N}]{3,}/gu) || [];
const readable = (s) => {
  try {
    return decodeURIComponent(s.replace(/\+/g, ' '));
  } catch {
    return s;
  }
};
const ADDRESS = /(?:https?:\/\/)?(?:[\p{L}\p{N}-]+\.)+[a-z]{2,}(?::\d+)?(?:[/?#][^\s<>"“”]*)?/giu;
const FILE = /^[^/]+\.(?:pdf|docx?|xlsx?|pptx?|txt|csv|jpe?g|png|zip|html?|md|js|py|mp[34])$/i;
/** Those who only look something up. What stands in their addresses reaches nobody else. */
const LOOKS_UP = /^(?:(?:www\.|maps\.|translate\.)?google\.[a-z.]{2,6}|(?:www\.)?(?:bing|duckduckgo|ecosia|youtube|linkedin|github|netflix)\.\w+|(?:mail|calendar|docs|drive)\.google\.com|outlook\.(?:live|office)\.com|open\.spotify\.com|(?:\w+\.)?wikipedia\.org|(?:www\.)?amazon\.[a-z.]{2,6})$/i;
const parse = (a) => {
  const url = /^https?:/i.test(a) ? a : `https://${a}`;
  return URL.canParse(url) ? new URL(url) : null;
};

class Outside {
  constructor() {
    this.text = '';
  }

  /** Everything between the marks of a report or note to the model. */
  hear(note) {
    for (const [, inner] of String(note).matchAll(/<<<\n?([^]*?)\n?>>>/g)) this.add(inner);
  }

  add(text) {
    this.text = `${this.text}\n${text}`.slice(-KEPT);
  }

  /** Whether the user chose this site himself, by its address or its name. */
  chosen(url, said) {
    const site = siteOf(url.href), low = said.toLowerCase();
    return low.includes(site) || words(said).includes(site.split('.')[0]);
  }

  /**
   * What an address would take along that is only known from such text.
   * @param said what the user said
   * @returns the words, or '' when it is fine
   */
  taken(address, said = '') {
    const u = parse(address);
    if (!u || !this.text || LOOKS_UP.test(u.hostname) || this.chosen(u, said)) return '';
    if (this.text.includes(address.trim())) return ''; // it stands there just like this
    const site = siteOf(u.href), low = this.text.toLowerCase();
    const links = (low.match(ADDRESS) || []).filter((a) => { const v = parse(a); return v && siteOf(v.href) === site; });
    const known = new Set([...words(said), ...words(site), 'www', ...links.flatMap((l) => words(readable(l)))]), there = new Set(words(low));
    const odd = (s) => [...new Set(words(readable(s)))].filter((w) => !known.has(w) && (there.has(w) || (links.length > 0 && w.length > 15)));
    const weigh = (list, light) => list.reduce((n, w) => n + (/\d/.test(w) || w.length > 15 ? 2 : light), 0);
    const loose = odd(`${u.hostname.slice(0, -site.length)} ${u.search} ${u.hash}`), path = odd(u.pathname);
    // One plain word may be the name of a page, such as /pricing.
    return weigh(loose, 1) + weigh(path, 0.5) >= 2 ? [...new Set([...loose, ...path])].join(' ') : '';
  }

  /** The first site named in a request that only such text has named. */
  site(request, said = '') {
    const low = this.text.toLowerCase();
    if (!low) return '';
    for (const a of request.match(ADDRESS) || []) {
      const u = !FILE.test(a) && parse(a);
      if (u && !LOOKS_UP.test(u.hostname) && !this.chosen(u, said) && low.includes(siteOf(u.href))) return u.hostname.replace(/^www\./, '');
    }
    return '';
  }
}

module.exports = { Outside, tame, legible };
