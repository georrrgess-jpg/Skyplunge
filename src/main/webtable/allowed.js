'use strict';
// What a site allows, before anything is collected: its robots file, its terms, what it offers for download instead, and
// whether the list is one of private people. Pure: whoever calls it has fetched the texts.

const LONGEST = 2000; // letters of a path in a robots file
// A timer takes no more than 2^31 ms, and anything longer would fire at once: 24 days between two pages are as good as never.
const SLOWEST = 2e6;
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
      if (k === 'crawl-delay' && Number(value) > 0) group.delay = Math.min(SLOWEST, Math.max(group.delay, Number(value)));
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

/** A robots file that cannot be had: one that does not exist allows all, one that the server fails to give allows nothing.
 *  Nor does a page in its place: it may be a check for robots, or an error, and what the site wants is not known. */
function fromAnswer({ status = 0, text = '' }) {
  if (status >= 200 && status < 300) return /^[\s\ufeff]*</.test(text) ? null : robots(text);
  if (status >= 400 && status < 500 && status !== 429) return robots('');
  return null;
}

const LIMITS = /^(?:max-snippet|max-image-preview|max-video-preview|unavailable_after)$/i;
/** What a page asks of programs, in its head or in the answer of the server: "noai", "none", or its rights reserved against data mining.
 *  @param page { robots, tdm } from its meta tags  @param said the headers it came with { 'x-robots-tag', 'tdm-reservation' } */
function asks(page, said) {
  const list = (v) => [v ?? []].flat().map(String), no = (s) => /(?<![\w-])(?:noai|none)(?![\w-])/i.test(s);
  // "googlebot: none" is meant for somebody else.
  const mine = list(said?.['x-robots-tag']).filter((s) => { const who = /^\s*([\w-]+)\s*:/.exec(s)?.[1]; return !who || LIMITS.test(who) || /^(?:bob|\*)$/i.test(who); });
  return no(page?.robots || '') || mine.some(no) || [page?.tdm, ...list(said?.['tdm-reservation'])].some((s) => /^\s*1(?!\d)/.test(s || ''));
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
const SURNAMES = /^(?:[王李张張刘劉陈陳杨楊赵趙黄黃周吴吳徐孙孫胡朱高林何郭马馬罗羅梁宋郑鄭谢謝韩韓唐冯馮于董萧蕭程曹袁邓鄧许許傅沈曾彭吕呂苏蘇卢盧蒋蔣蔡贾賈丁魏薛叶葉余潘杜戴夏钟鍾汪田任姜范方石姚谭譚廖邹鄒熊金陆陸郝孔崔康毛邱秦江史顾顧侯邵孟]\p{Script=Han}{1,2}|(?:佐藤|鈴木|高橋|田中|伊藤|渡辺|渡邊|山本|中村|小林|加藤|吉田|山田|佐々木|山口|松本|井上|木村|斎藤|斉藤|清水|山崎|池田|橋本|阿部|石川|山下|中島|石井|小川|前田|岡田|長谷川|藤田|後藤|近藤|村上|遠藤|青木|坂本|福田|太田|西村|藤井|岡本|藤原|三浦|中野|原田|松田|竹内|上田|中川|小野|田村|森田)[ 　]?[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]{1,4}|[김이박최정강조윤장임한오서신권황안송류홍전고문손양배백허유남심노하곽성차주우구민진나지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모][가-힣]{2})$/u;
/** Two to four signs that begin with a common family name. Many a vegetable does too, so this never decides alone. */
const eastern = (s) => SURNAMES.test(String(s).trim());
const person = (s) => {
  const words = String(s).trim().replace(/^[^\p{Lu}]+$/u, (t) => t.replace(/(?<!\p{L})\p{Ll}/gu, (c) => c.toUpperCase())).replace(/^(?:mr|mrs|ms|dr|prof|herr|frau)\.?\s+/i, '').split(/[\s,]+/).filter(Boolean);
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
  if (words.length > 1 && words.length < 5 && !COMPANY.test(s) && words.every((w) => /^(?:\p{Lu}[\p{Lu}\p{M}'’-]+|\p{Lu}\.)$/u.test(w))) return true; // ROWAN ELLERY
  return words.length >= 2 && words.length <= 4 && !COMPANY.test(s) && words.every((w) => /^\p{Lu}(?:[\p{Ll}\p{M}'’.-]|\p{Lu}(?=\p{Ll}))*$|^(?:de|del|della|di|da|dos|van|von|der|den|la|le|bin|al|y|zu)$/u.test(w));
};
const ABOUT_EAST = /会员|會員|成员|成員|名单|名簿|员工|員工|社員|学生|學生|会員|회원|명단|직원|학생/, EAST_TRADE = /商店|餐厅|餐廳|公司|店舗|会社|レストラン|病院|식당|회사|매장|병원/;
const GIVEN = /^(?:first|given|fore|christian)[ _-]?names?$|^(?:vorname|prénom|prenom|nombre|voornaam|förnamn|fornavn|imię|名)$/i, FAMILY = /^(?:last|family|sur|second)[ _-]?names?$|^(?:nachname|familienname|nom(?: de famille)?|apellidos?|cognome|achternaam|efternamn|etternavn|nazwisko|姓)$/i;
/** A first name in one column and a last name in the next are one name. */
function joined(list) {
  const find = (re) => list.columns.find((c) => c.take === 'text' && re.test(c.name.trim()));
  const family = find(FAMILY), given = find(GIVEN) || (family && find(/^(?:name|nome)$/i));
  if (!given || !family || given === family) return list;
  return { ...list, columns: [{ name: 'Name', take: 'text', fill: 1, unique: 1, samples: given.samples.map((s, i) => `${s} ${family.samples[i] || ''}`.trim()), whole: true }, ...list.columns.filter((c) => c !== given && c !== family)] };
}
/** Whether the entries are private people. @param list what was found { columns } @param page { url, title, heading } @returns the reason, or '' */
function people(list, { url, title = '', heading = '' }) {
  if (PEOPLE.some((p) => under(new URL(url).hostname, p))) return 'site';
  list = joined(list);
  const said = `${title} ${heading}`, texts = list.columns.filter((c) => c.take === 'text'), about = ABOUT_PEOPLE.test(said);
  const names = [...texts, ...list.columns.filter((c) => c.take === 'alt' || c.take === 'said')].filter((c) => mostly(c.samples, person, 0.5)), reach = list.columns.filter((c) => /^(?:phone|mail|e-?mail|address|street|mobile|birth|born|date of birth|telefon|adresse|电话|電話|手机|手機|携帯|地址|住所|邮箱|メール|전화|휴대|주소|이메일|生年月日|생년월일)/i.test(c.name) || mostly(c.samples || [], mail, 0.6));
  // "No. 17" in front of a name is not what the entry is called.
  const wordy = texts.filter((c) => !mostly(c.samples, (s) => !/\p{L}{2}/u.test(s) || /^\p{L}{0,4}[-. ]?\d+$/u.test(s), 0.6));
  const lead = wordy.find((c) => /^(?:title|name|member|person|姓名|氏名|名前|お名前|이름|성명)/i.test(c.name)) || wordy.find((c) => c.unique > 0.8) || wordy[0] || texts[0];
  const business = TRADE.test(said) || list.columns.some((c) => /^(?:price|rating|reviews|cuisine|category|opening|hours|website|stock)/i.test(c.name)) || (lead && mostly(lead.samples, (s) => COMPANY.test(s), 0.5));
  // An author, a coach or a speaker beside a book, a club or an event is a value of that; a list whose entries are people is not.
  if (names.length && (names.some((n) => n === lead) || about)) return 'people';
  // "Flat 3, Anna Berger, 0555 0112": the name stands further back, with a way to reach the person beside it.
  if (names.length && reach.length && !business) return 'people';
  const far = texts.find((c) => mostly(c.samples, eastern, 0.6));
  if (far && (/^(?:姓名|氏名|お名前|성명)/.test(far.name) || ABOUT_EAST.test(said) || (reach.length && !business && !EAST_TRADE.test(said)))) return 'people';
  if (!reach.length || !lead) return '';
  // A list of members with their numbers, unless the members are companies.
  if (about && !mostly(lead.samples, (s) => COMPANY.test(s), 0.5)) return 'people';
  // Names of people nobody has to know: by their shape, and by what stands beside them.
  if (!texts.some((c) => mostly(c.samples, shaped, 0.7) && c === lead)) return '';
  const own = reach.some((c) => /^(?:birth|born|date of birth)/i.test(c.name)) || reach.some((c) => mostly(c.samples || [], mail, 0.6) && c.samples.some((m, i) => (lead.samples[i] || '').toLowerCase().split(/[\s,]+/).some((w) => w.length > 2 && m.toLowerCase().split('@')[0].includes(w))));
  return own || !business ? 'people' : '';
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

module.exports = { asks, robots, fromAnswer, forbids, official, people, person, mail, refusal, WALL };
