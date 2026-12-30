'use strict';
// What a site allows, before anything is collected: its robots file, its terms, what it offers for download instead, and
// whether the list is one of private people. Pure: whoever calls it has fetched the texts.

const LONGEST = 2000; // letters of a path in a robots file
const EXPORT = 'Look for a download on the site, or ask its owner.';

/** robots.txt after RFC 9309. @returns { allows(path), delay } for Bob, who counts as "bob" or else as anybody ("*") */
function robots(text = '', me = 'bob') {
  const groups = [];
  let group = null, names = false;
  for (const line of String(text).slice(0, 512 * 1024).split(/\r\n|\r|\n/)) {
    const m = /^\s*([a-z-]+)\s*:(.*)$/i.exec(line.split('#')[0]);
    if (!m) continue;
    const k = m[1].toLowerCase(), value = m[2].trim();
    if (k === 'user-agent') {
      if (!names) groups.push((group = { names: [], rules: [], delay: 0 }));
      group.names.push(value.toLowerCase());
      names = true;
    } else {
      names = false;
      if (!group) continue;
      // A path of thousands of letters is none. Cut short, a ban still covers all that it did, and a permission would cover more.
      if (value.length > LONGEST && k === 'allow') continue;
      if ((k === 'allow' || k === 'disallow') && value) group.rules.push({ yes: k === 'allow', path: value.slice(0, LONGEST) });
      if (k === 'crawl-delay' && Number(value) > 0) group.delay = Math.max(group.delay, Number(value));
    }
  }
  const mine = groups.filter((g) => g.names.includes(me)), use = mine.length ? mine : groups.filter((g) => g.names.includes('*'));
  const rules = use.flatMap((g) => g.rules).map((r) => ({ ...r, path: norm(r.path) })).map((r) => ({ ...r, fits: glob(r.path) }));
  return {
    delay: Math.max(0, ...use.map((g) => g.delay)),
    allows(url) {
      const u = new URL(url), at = norm(u.pathname + u.search);
      if (u.pathname === '/robots.txt') return true;
      const hits = rules.filter((r) => r.fits(at)).sort((a, b) => b.path.length - a.path.length || b.yes - a.yes);
      return hits[0]?.yes ?? true;
    },
  };
}
/** "*" is anything, "$" at the end is the end. The file is a stranger's: a pattern with many stars, made into a RegExp, would keep all of Bob busy
 *  for minutes. So its pieces are looked for one after the other: the first place of each will do. @returns (path) -> whether it begins like that */
function glob(path) {
  const end = path.endsWith('$'), [first, ...rest] = (end ? path.slice(0, -1) : path).split(/\*+/), last = end ? rest.pop() : undefined;
  return (at) => {
    if (!at.startsWith(first)) return false;
    let i = first.length;
    for (const piece of rest) {
      const found = at.indexOf(piece, i);
      if (found < 0) return false;
      i = found + piece.length;
    }
    if (!end) return true;
    return last === undefined ? i === at.length : at.length - last.length >= i && at.endsWith(last);
  };
}
/** %7E and ~ are the same place. */
function norm(p) {
  return p.replace(/%([\da-f]{2})/gi, (all, h) => { const c = String.fromCharCode(parseInt(h, 16)); return /[A-Za-z\d\-._~]/.test(c) ? c : all.toUpperCase(); }).replace(/[^\x00-\x7f]/gu, (c) => encodeURIComponent(c));
}

/** A robots file that cannot be had: one that does not exist allows all, one that the server fails to give allows nothing. */
function fromAnswer({ status = 0, text = '' }) {
  if (status >= 200 && status < 300) return /^\s*<(?:!doctype|html)/i.test(text) ? robots('') : robots(text);
  if (status >= 400 && status < 500 && status !== 429) return robots('');
  return null;
}

const ROBOT = /\b(?:scrap(?:e|es|ing|ers?)|crawl(?:s|ing|ers?)?|spiders?|robots?|bots?|harvest(?:ing)?|data[- ]?mining|text and data mining|automated (?:means|access|tools?|systems?|quer(?:y|ies)|software|devices?|process(?:es)?|data (?:collection|extraction))|automatically (?:collect|extract|download)|systematic(?:ally)? (?:retriev\w+|download\w*|collect\w*|extract\w*|cop(?:y|ying))|auslesen|automatisiert\w*|crawlern?|systematische[sn]?|extraction automatis[a-zé]*|robots? d['’]indexation|medios automatizados|mezzi automatic\w+)(?![\p{L}\d])/iu;
const BAN = /\b(?:not (?:be )?(?:permitted|allowed|authori[sz]ed)|(?:may|must|shall|can|will|do|should) not|cannot|never|prohibit(?:s|ed)?|forbid(?:s|den)?|agree not to|refrain from|without (?:our |the |prior |express |written |explicit )*(?:consent|permission|approval|authori[sz]ation|agreement)|is a (?:breach|violation)|untersagt|verboten|nicht (?:gestattet|erlaubt|zulässig)|unzulässig|ohne (?:vorherige |schriftliche |unsere |ausdrückliche )*(?:zustimmung|genehmigung|einwilligung|erlaubnis)|interdit\w*|sans (?:autorisation|accord)|prohibid[oa]s?|vietat[oaie]|senza (?:autorizzazione|consenso))\b/i;
const FINE = /\b(?:robots?|bots?|crawl\w*|scrap\w*|automated \w+)\b[^.]{0,60}\b(?:are|is) (?:welcome|permitted|allowed|fine)\b|\byou may (?:use|run) (?:\w+ ){0,3}(?:robots?|bots?|crawlers?|scrapers?|automated)\b/i;
/** @returns the sentence of the terms that forbids it, or '' */
function forbids(text) {
  const parts = String(text || '').replace(/\s+/g, ' ').split(/(?<=[.;!?])\s+(?=[\p{Lu}\d(•"“–-])/u);
  let lead = '';
  for (const s of parts) {
    const ban = BAN.test(s);
    if (ROBOT.test(s) && !FINE.test(s) && (ban || lead)) return short(ban ? s : `${lead} ${s}`, 260);
    // "You agree not to: (a) … ; (b) use robots": what was forbidden above goes on in the list.
    if (ban && /[:;]\s*$|:/.test(s)) lead = s.slice(0, s.indexOf(':') + 1 || 90);
    else if (/[.!?]$/.test(s)) lead = '';
  }
  return '';
}
const short = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

// Sites that give the same data officially. Only what is documented there; no address is made up.
const OFFICIAL = [
  ['github.com', 'the GitHub API', 'https://docs.github.com/rest'], ['npmjs.com', 'the npm registry', 'https://github.com/npm/registry/blob/main/docs/REGISTRY-API.md'],
  ['pypi.org', 'the JSON API of PyPI', 'https://docs.pypi.org/api/'], ['crates.io', 'the database dump of crates.io', 'https://crates.io/data-access'],
  ['wikipedia.org', 'the Wikimedia API', 'https://www.mediawiki.org/wiki/API:Main_page'], ['wikidata.org', 'the query service of Wikidata', 'https://query.wikidata.org/'],
  ['arxiv.org', 'the arXiv API', 'https://info.arxiv.org/help/api/index.html'], ['news.ycombinator.com', 'the Hacker News API', 'https://github.com/HackerNews/API'],
  ['imdb.com', 'the free data files of IMDb', 'https://developer.imdb.com/non-commercial-datasets/'], ['openstreetmap.org', 'the exports of OpenStreetMap', 'https://www.openstreetmap.org/export'],
  ['stackoverflow.com', 'the Stack Exchange API', 'https://api.stackexchange.com/docs'], ['reddit.com', 'the Reddit API', 'https://www.reddit.com/dev/api/'],
  ['ebay.com', 'the eBay API', 'https://developer.ebay.com/'], ['etsy.com', 'the Etsy API', 'https://developers.etsy.com/'], ['amazon.com', 'the Product Advertising API', 'https://webservices.amazon.com/paapi5/documentation/'],
  ['eventbrite.com', 'the Eventbrite API', 'https://www.eventbrite.com/platform/api'], ['ticketmaster.com', 'the Ticketmaster API', 'https://developer.ticketmaster.com/'], ['steampowered.com', 'the Steam Web API', 'https://steamcommunity.com/dev'],
];
const under = (host, site) => host === site || host.endsWith('.' + site);
/** What the site offers instead: links on the page first, then what is known. @returns [{ what, name, url }] */
function official(url, offers = []) {
  const host = new URL(url).hostname, out = offers.map((o) => ({ what: o.what, url: o.url, name: o.text || { calendar: 'A calendar file', file: 'A data file', export: 'An export', api: 'An interface for programs', feed: 'A feed' }[o.what] }));
  for (const [site, name, at] of OFFICIAL) if (under(host, site)) out.push({ what: 'api', name, url: at });
  const order = ['file', 'export', 'calendar', 'api', 'feed'];
  return out.filter((o, i) => /^https?:/.test(o.url) && out.findIndex((x) => x.url === o.url) === i).sort((a, b) => order.indexOf(a.what) - order.indexOf(b.what)).slice(0, 4);
}

// --- private people ------------------------------------------------------------------------------------------
const PEOPLE = ['linkedin.com', 'facebook.com', 'instagram.com', 'xing.com', 'tiktok.com', 'x.com', 'twitter.com', 'threads.net', 'snapchat.com', 'tinder.com', 'bumble.com', 'okcupid.com', 'match.com', 'whitepages.com', 'spokeo.com', 'truepeoplesearch.com', 'beenverified.com', 'fastpeoplesearch.com', 'pipl.com', 'classmates.com', 'vk.com', 'ok.ru'];
// First names that are common in several countries, enough to tell that a column holds people.
const FIRST = new Set('aaron adam adrian ahmed aisha alan albert alex alexander alexandra ali alice alicia alina amanda amelia amir amy ana andrea andreas andrew angela anita anja anna anne annika anthony antonio aria arthur astrid barbara beatrice ben benjamin bernd bianca birgit bjorn brandon brian camille carl carla carlos carmen caroline catherine charles charlotte chen chiara chloe chris christian christina christine christopher claire clara claudia connor craig cristina daniel daniela david deborah denise dennis diana diego dieter dirk dominik donna dorothy dylan edward elena eli elias elisabeth elizabeth ella emil emilia emily emma eric erik erika ethan eva evelyn fabian fatima felix fernando fiona florian frank franziska fred gabriel gabriela george gerhard giulia giuseppe grace greta guillaume hannah hans harry hassan heather heike helen helena henry holger hugo ian ibrahim ines ingrid irene isabel isabella ivan jack jacob jake james jan jana jane janet jason javier jean jennifer jens jeremy jessica jesus joan joanna joao joe johann johannes john jonas jonathan jorge jose joseph joshua juan judith julia julian julie jun jürgen karen karin karl kate katharina katherine katja kevin kim klaus kristina kyle lars laura lea lena leo leon leonie liam lily linda lisa logan louis louise luca lucas lucia lucy luis luisa lukas madison manfred manuel marc marco margaret maria marie marina mario mark markus marta martin martina mary mateo matthew matthias maurice max maya megan mehmet melanie melissa mia michael michelle miguel mohamed mohammed monica monika muhammad nadia nadine natalie nathan nicholas nick nicole nina noah nora olga oliver olivia omar oscar pablo pamela patricia patrick paul paula pedro peter petra philip philipp pierre rachel rafael ralf raj rebecca renate ricardo richard robert roberto rosa ruth ryan sabine sam samantha samuel sandra sara sarah sebastian sergio sharon silke silvia simon simone sofia sonja sophia sophie stefan stefanie stephanie stephen steven susan susanne sven tanja teresa theo theresa thomas tim timothy tobias tom tomas torsten ulrich ulrike ursula uwe valentina vanessa vera veronica victor victoria vincent wei werner william wolfgang yan yusuf yvonne zoe'.split(' '));
const person = (s) => {
  const words = String(s).replace(/^(?:mr|mrs|ms|dr|prof|herr|frau)\.?\s+/i, '').split(/[\s,]+/).filter(Boolean);
  return words.length >= 2 && words.length <= 4 && words.every((w) => /^\p{Lu}[\p{L}'’.-]*$|^(?:de|del|della|di|da|dos|van|von|der|den|la|le|bin|al|y|zu)$/u.test(w)) && words.some((w) => FIRST.has(w.toLowerCase().normalize('NFC')));
};
const mostly = (list, test, part) => list.length > 1 && list.filter(test).length >= list.length * part;
const ABOUT_PEOPLE = /\b(?:people|persons?|members? (?:list|directory)|members|profiles?|users|singles|dating|residents?|tenants|neighbou?rs|phone ?book|white ?pages|students|pupils|parents|patients|alumni|classmates|staff|employees|contacts?(?: list)?|personen|mitglieder(?:liste|verzeichnis)?|telefonbuch|profile|mitarbeiter)\b/i;
// What companies, clubs and places are called, and what a page or a column says that is about these.
const COMPANY = /\b(?:inc|llc|ltd|gmbh|ag|kg|ug|corp|co|plc|sarl|srl|bv|e\.?v|club|society|association|union|team|company|group|partners|services?|solutions|studio|shop|store|market|bakery|caf[eé]|bar|grill|restaurant|bistro|kitchen|pizzeria|hotel|inn|hostel|clinic|dental|pharmacy|bank|school|college|university|academy|institute|museum|gallery|theat(?:re|er)|church|library|garage|motors|salon|gym|fitness|farm|garden|center|centre|council|office|agency|foundation|trust|verein|schule|praxis|apotheke|b[aä]ckerei)\b/i;
const TRADE = /\b(?:restaurants?|places|shops?|stores?|clubs?|hotels?|compan(?:y|ies)|business(?:es)?|firms?|suppliers?|dealers?|venues?|schools?|museums?|doctors?|clinics?|pharmacies|caf[eé]s|bars|salons?|garages?|farms?|branches|locations|services|products?|events?|eat|stay|unternehmen|gesch[aä]fte|vereine|[aä]rzte)\b/i;
/** Two to four words with a capital, and none that a company or a place has. Which names somebody knows must not decide who is left alone. */
const shaped = (s) => {
  const words = String(s).replace(/^(?:mr|mrs|ms|dr|prof|herr|frau)\.?\s+/i, '').split(/[\s,]+/).filter(Boolean);
  return words.length >= 2 && words.length <= 4 && !COMPANY.test(s) && words.every((w) => /^\p{Lu}(?:[\p{Ll}\p{M}'’.-]|\p{Lu}(?=\p{Ll}))*$|^(?:de|del|della|di|da|dos|van|von|der|den|la|le|bin|al|y|zu)$/u.test(w));
};
/** Whether the entries are private people. @param list what was found { columns } @param page { url, title, heading } @returns the reason, or '' */
function people(list, { url, title = '', heading = '' }) {
  if (PEOPLE.some((p) => under(new URL(url).hostname, p))) return 'site';
  const said = `${title} ${heading}`, texts = list.columns.filter((c) => c.take === 'text'), about = ABOUT_PEOPLE.test(said);
  const names = texts.filter((c) => mostly(c.samples, person, 0.5)), reach = list.columns.filter((c) => /^(?:phone|mail|e-?mail|address|street|mobile|birth|born|date of birth|telefon|adresse)/i.test(c.name) || mostly(c.samples || [], mail, 0.6));
  const lead = list.columns.find((c) => c.take === 'text' && /^(?:title|name|member|person)/i.test(c.name)) || list.columns.find((c) => c.take === 'text' && c.unique > 0.8) || texts[0];
  // An author, a coach or a speaker beside a book, a club or an event is a value of that; a list whose entries are people is not.
  if (names.length && (names.some((n) => n === lead) || about)) return 'people';
  if (!reach.length || !lead) return '';
  // A list of members with their numbers, unless the members are companies.
  if (about && !mostly(lead.samples, (s) => COMPANY.test(s), 0.5)) return 'people';
  // Names of people nobody has to know: by their shape, and by what stands beside them.
  if (!texts.some((c) => mostly(c.samples, shaped, 0.7) && c === lead)) return '';
  const own = reach.some((c) => /^(?:birth|born|date of birth)/i.test(c.name)) || reach.some((c) => mostly(c.samples || [], mail, 0.6) && c.samples.some((m, i) => (lead.samples[i] || '').toLowerCase().split(/[\s,]+/).some((w) => w.length > 2 && m.toLowerCase().split('@')[0].includes(w))));
  return own || (!TRADE.test(said) && !list.columns.some((c) => /^(?:price|rating|reviews|cuisine|category|opening|hours|website|stock)/i.test(c.name))) ? 'people' : '';
}
/** Whether a value is somebody's own: a private person's phone number or mail address beside their name. */
const mail = (s) => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(s);

const WALL = { login: 'That page wants a sign-in. I don’t collect behind a login.', paywall: 'That page is behind a paywall. I don’t go round it.', robot: 'That page checks for robots. I don’t get round such a check.' };
/** What he says when it is not allowed. @returns the words, with what is offered instead */
function refusal(why, { host, quote = '', offers = [] }) {
  const said = WALL[why] || { asks: `${host} asks programs in the page itself to leave it alone. So I do.`, robots: `${host} does not let programs read that page: its robots file says so. So I leave it.`, unknown: `I could not read what ${host} allows, so I leave it alone for now. Try again later.`, terms: `The terms of ${host} do not allow collecting by a program${quote ? `: “${quote}”` : '.'} So I leave it.`, people: 'This list is about private people. I don’t collect people, their profiles, addresses or photos.', site: `${host} is about people and their profiles. I don’t collect those.` }[why];
  if (why === 'people' || why === 'site') return said;
  return offers.length ? `${said} But there is an official way: ${offers[0].name}.` : ['robots', 'terms', 'asks'].includes(why) ? `${said} ${EXPORT}` : said;
}

module.exports = { robots, fromAnswer, forbids, official, people, person, mail, refusal, WALL };
