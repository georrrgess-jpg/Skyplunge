'use strict';
// What an address gives away by itself: a borrowed name, a page on a free service that anyone can fill in a minute,
// a name nobody could say aloud. Nothing is opened or looked up. Each finding is one sentence with the reason.
//
// weight 5 and more: a clear pretense. 3 and 2: a reason to look twice. Only reasons that real sign-in pages do not
// give are in here; test/guard-fresh.md says how that was measured.
const { domainToUnicode } = require('node:url');
const { FAMILIES, PLAIN, OWN_WORDS, WALLETS, names, belongs } = require('./brands');

// Whoever signs up gets an address below these, often without a name or a card.
const HOSTS = ('github.io gitlab.io pages.dev workers.dev r2.dev netlify.app vercel.app now.sh weebly.com weeblysite.com weebly.site webflow.io cloudfront.net azurewebsites.net ' +
  'azurestaticapps.net azurefd.net blob.core.windows.net web.core.windows.net amazonaws.com amplifyapp.com web.app firebaseapp.com appspot.com onrender.com railway.app ' +
  'fly.dev herokuapp.com wixsite.com wixstudio.com godaddysites.com square.site glitch.me mystrikingly.com jimdosite.com webador.com carrd.co craftum.io tilda.ws ' +
  'sites.google.com forms.gle forms.office.com forms.cloud.microsoft docs.google.com sharepoint.com ngrok-free.app ngrok.io ngrok.app loca.lt trycloudflare.com duckdns.org ' +
  'ddns.net dynv6.net no-ip.org dpdns.org replit.app replit.dev repl.co surge.sh myshopify.com framer.app framer.website framer.wiki framer.media gitbook.io typedream.app wasmer.app ' +
  'bolt.host lovable.app edgeone.dev edgeone.app freehosting.dev freepage.cc rehost.page systeme.io cpanel.site cprapid.com mybluehost.me misitiohostgator.com ' +
  'wpdns.site contaboserver.net contabostorage.com hostcreators.sk sslip.io nip.io b-cdn.net 000webhostapp.com infinityfreeapp.com myfreesites.net site123.me ukit.me ' +
  'streamlit.app hf.space notion.site wordpress.com tumblr.com blogspot.com eu.cc cc.cd ccwu.cc eventshouse.app backname.io mypi.co ' +
  'pinme.dev amplify.app tw1.ru my.id biz.id web.id eu.org ionoscloud.com backblazeb2.com cloudapp.azure.com eventzones.de hostel.town bubbleapps.io frb.io app.link serv00.net filesusr.com hostingersite.com ' +
  'altervista.org epizy.com rf.gd 42web.io great-site.net free.nf wuaze.com kesug.com lovestoblog.com ct.ws iceiy.com gt.tc dns.army v6.rocks myvnc.com hopto.org zapto.org sytes.net freeddns.org mooo.com us.to').split(' ');
const BLOG = /(?:^|\.)blogspot\.(?:com?\.)?[a-z]{2,3}$/;
// Endings that cost next to nothing and that hardly any company uses for its sign-in.
const CHEAP = new Set('click help vip icu cfd sbs cyou bond buzz quest monster xin cam top beauty hair skin makeup autos boats homes yachts pw'.split(' '));
const CHEAPER = new Set([...CHEAP, ...'zip mov lat lol rest tk ml ga cf gq baby beer broker win bet ink cc xyz shop live site online help support info work fit pro website space store fun ws su biz one today cloud digital club rocks'.split(' ')]);
// Cheap as well, but real shops and projects live there too.
const FINE = new Set('shop live site online info work fit store space cloud pro one today website su support biz'.split(' '));
const LURE = new RegExp('^(?:verif(?:y|ied|ication)|auth(?:orize|entication|enticate)?|sign[io]n|sign|log[io]ns?|logon|secur(?:e|ity)|password|suspen(?:d|ded)|unlock|approve|accounts?|billing|reactivate|validat(?:e|ion)|confirm(?:ation)?|protect(?:ion)?|wallet|payments?|refund|rewards?|claim|airdrop|recover(?:y)?|webmail|relogin|authorize|restore|alert|limited|bonus|banking|helpdesk|support|update|withdraw(?:al)?|appeal|kyc|2fa|otp|bank|reset|unusual|locked|invoice|delivery|parcel|tracking|track|customer|service|help|connect|listing|redeem|' +
  // The same words in the languages such messages come in.
  'connexion|compte|securite|paiement|livraison|colis|remboursement|amende|portail|identification|cuenta|seguridad|soporte|pagos?|paquete|envio|verificacion|actualizacion|clientes|conta|atualizacao|fatura|accedi|verifica|sicurezza|pagamento|konto|sicherheit|anmelden|zahlung|paket|rechnung|betaling|inloggen|pakket|platnosc|paczka|dostawa)$');
// The same words run together with others, as in "securefilestorage". Fewer, since "claimant" and "accountancy" are fine.
const STUCK = /(?:^|-)(?:log-?in|sign-?in|logon|verify|verification|recover(?!yroom)|refund|withdraw|airdrop|claims?-)|log-?in-|help-?desk|support-?(?:desk|team|portal)|online-?bank|webmail|customer-?care|package-?(?:track|deliver|find)|accedi|atualizacao|connexion|paiement/;
const HARMLESS = /^(?:readme|stats|badges?|docs|api|sdk|demos?|tutorials?|examples?|templates?|playground|clone|portfolio|plugins?|extensions?|themes?|awesome|learn|blog|widgets?|embed|cli|ui|kit|icons?)$/;
// How usual each pair of letters is in the names of real sites, 0 for hardly ever. From names, not from scams.
const PAIRS = '6566555443456556257635603125651353624657060767453152742370046017247007636000406041710740651171055650002073248343710333820563511030' +
  '6356542121265735277615443160226601800521820626500060622281467004356206626010208212800170123372153561203044655451013658640567140213' +
  '8311702454403084126171310064238335713324530475502040723583108036217302544220508422811270225175025150004063577372514424530267431031' +
  '4355334242466756075564630172237004700620760755502040440030025005222005329240027365813160534472046642205061527107605432551168514020' +
  '7341741870142262056551304057555141512667250777021211602290108001225202314100107010700880020571057010201073616413623142370348120340' +
  '7555534252354486037642412182238233604533730432524256';

const usual = (word) => {
  let before = 0, sum = 0;
  for (const c of word) { const i = c.charCodeAt(0) - 96; sum += +PAIRS[before * 26 + i - 1]; before = i; }
  return sum / word.length;
};
const digits = (s) => s.replace(/\D/g, '').length;
/** A name that a program made up: letters and digits in turn, or letters that nobody could say aloud. */
function random(label) {
  const s = label.toLowerCase();
  if (s.length < 7 || s.startsWith('xn--')) return false;
  const parts = s.split(/[-_]/).filter(Boolean);
  const turns = (p) => (p.match(/[a-z]\d|\d[a-z]/g) || []).length;
  if (parts.some((p) => turns(p) >= 4 || turns(p) >= 3 && digits(p) >= 3)) return true;
  if (parts.length > 1 && parts.filter((p) => turns(p) >= 2 || turns(p) && digits(p) > 1 && p.length < 7).length >= 2) return true;
  if (/^[a-f0-9-]{12,}$/.test(s) && digits(s) >= 4) return true;
  if (digits(s) >= 6 && digits(s) > s.length * 0.4 && /[a-z]/.test(s)) return true;
  return parts.some((p) => /^[a-z]{7,}$/.test(p) && (usual(p) < 3.3 || /[bcdfghjklmnpqrstvwxz]{6}/.test(p) && usual(p) < 4.4));
}

/** Three made-up words in a row, "zavmero-kervdelo-mavzari": full of letters that names and words use sparingly. */
function invented(label) {
  const words = label.split('-').filter((w) => /^[a-z]{5,}$/.test(w)), all = words.join('');
  return words.length >= 3 && all.replace(/[^zvkxqjw]/g, '').length >= all.length * 0.18;
}

const FOLDS = [[/rn/g, 'm'], [/vv/g, 'w'], [/[аα]/g, 'a'], [/[еε]/g, 'e'], [/[оο0]/g, 'o'], [/[рρ]/g, 'p'], [/[іι1ӏl|]/g, 'i'], [/[уγ]/g, 'y'], [/[сϲ]/g, 'c'], [/ѕ/g, 's'], [/[хχ]/g, 'x'], [/ԁ/g, 'd'], [/ɡ/g, 'g'], [/3/g, 'e'], [/4/g, 'a'], [/5/g, 's'], [/7/g, 't']];
const fold = (s) => FOLDS.reduce((t, [a, b]) => t.replace(a, b), s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, ''));
const folded = [...names].map(([name, group]) => ({ name, key: fold(name), group: Object.assign(group, { short: group.short || name }) }));
// How many letters are more, less, other or swapped, up to a most.
function away(a, b, most) {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let last = [], row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], last[j - 2] + 1);
    }
    last = row; row = next;
    if (Math.min(...row) > most) return most + 1;
  }
  return row[b.length];
}
// A long name has room for more slips before it could be another word. In a short one a letter must have moved,
// doubled or gone: "openf1" is not a slip of "openai".
function near(word, name) {
  const most = name.length >= 11 ? 2 : 1;
  if (/\d/.test(word)) return false;
  if (word[0] !== name[0] && name.length < 8) return false;
  if (name.length < 8 && word.length === name.length && [...word].sort().join('') !== [...name].sort().join('')) return false;
  return away(word, name, most) <= most;
}

/** Who holds the page: the labels someone chose, and the free service they stand on, if they do. */
function split(host, site) {
  const service = HOSTS.find((d) => host === d || host.endsWith('.' + d)) || BLOG.exec(host)?.[0].replace(/^\./, '');
  const base = service || site;
  const own = host === base ? '' : host.slice(0, -base.length - 1).replace(/^www\.?/, '');
  return { service, chosen: domainToUnicode(service ? own : (own ? own + '.' : '') + site.split('.')[0]).toLowerCase(), above: own };
}
// These have one address for the whole world.
const ONE = new Set(['roblox', 'bloxlink', 'coinbase', 'binance', 'metamask', 'kucoin', 'bybit', 'steamcommunity', 'trezor', 'uniswap', 'opensea', 'discord', 'trustwallet']);
// The name itself held in a country of its own ("ebay.nl") belongs to the company nearly always.
const BEFORE = /^(?:my|your|get|go|web|app|the|new|help|login|secure|support|online|official|track)$/;
const country = (site, group) => !ONE.has(site.split('.')[0]) && group.domains.some((d) => d.split('.')[0] === site.split('.')[0]) && (/^[a-z-]+\.(?:[a-z]{2}|com?\.[a-z]{2})$/.test(site)) && !CHEAPER.has(site.split('.').at(-1));

/** The name of a company in an address that is not the company's: how it got there, and how clear the pretense is. */
function borrowed(dest, { service, chosen, above }, path, form) {
  const { host, site } = dest, left = '.' + above + '.', ending = site.split('.').at(-1);
  if (above.includes('.')) for (const g of FAMILIES) if (g.domains.some((d) => left.includes('.' + d + '.')) && !belongs(host, g)) return { group: g, how: 'embedded', lure: true };
  if (/\.[a-z0-9-]*\.(?:com|net|org|gov)-/.test('.' + (service ? above : host)) || above.length > 14 && /-com$|-com\./.test(above)) {
    const key = fold(above), group = folded.find((f) => key.includes(f.key))?.group;
    if (group) return { group, how: 'embedded', lure: true };
  }
  const labels = chosen.split('.'), words = labels.flatMap((l) => l.split(/[-_]/)).filter(Boolean);
  const lure = words.some((w) => LURE.test(w)), harmless = words.some((w) => HARMLESS.test(w));
  const all = [...new Set([...words, ...labels])].map((w) => ({ w, k: fold(w), own: OWN_WORDS.has(w), bare: w.replace(/^(?:my|your|go|track|get|web|app)/, '') }));
  let weak = null;
  for (const { name, key, group } of folded) {
    const plain = PLAIN.has(name), long = name.length >= 6 && !plain;
    for (const { w, k, own, bare } of all) {
      const same = w === name;
      const letters = !same && k === key && !own && !/^\d+$/.test(w);
      const typo = !same && !letters && long && !own && !w.includes('-') && !/^t-?mobile$/.test(name) && !w.includes(group.short) && near(w, name);
      const inside = same || !plain && bare === name || WALLETS.has(name) && bare === name ||
        long && (w.startsWith(name) || name.length >= 8 && w.includes(name) || w.endsWith(name) && BEFORE.test(w.slice(0, -name.length)));
      if (!letters && !typo && !inside) continue;
      // Companies hold their own name in many countries, and on GitHub's pages.
      if (belongs(host, group) || !service && country(site, group) || service === 'github.io' && above === name) continue;
      if (letters) return { group, how: 'letters', lure: true };
      if (typo) return { group, how: 'typo', lure };
      const rest = same ? '' : w.replace(name, ' ').trim().replace(/^\d+|\d+$/g, ''), tail = !!rest && LURE.test(rest);
      // "verizonwireless.com", "walmartstores.com": mostly the company itself. Thieves add a word that asks for something.
      if (!service && !above && !same && w.startsWith(name) && !chosen.includes('-') && !CHEAPER.has(ending) && !tail && !lure) continue;
      if (plain && !lure && !(WALLETS.has(name) && (!same || service && service !== 'github.io'))) continue;
      if (!weak?.lure) weak = { group, how: 'name', lure: lure || tail, harmless: harmless && !lure };
    }
  }
  if (weak) return weak;
  const file = path.toLowerCase();
  const named = (least, text) => folded.find((f) => f.name.length >= least && (!PLAIN.has(f.name) || f.name === 'amazon') && f.name !== 'youtube' && text.includes(f.name))?.group;
  if (service && path.length > 5) {
    const group = named(6, file);
    if (group && !belongs(host, group)) return { group, how: 'path', lure: /log-?in|sign-?in|verif|account/.test(file) };
  }
  // Someone else's site with a page that is called like the company: "/linkedin.html".
  if (!service && form && /\.(?:html?|php)\/?$/.test(file)) {
    const group = named(5, file);
    if (group && !belongs(host, group)) return { group, how: 'page', lure: false };
  }
  return null;
}

const HIDDEN = /\/(?:images?|img|css|fonts|\.well-known|cgi-bin|cgi-sys|wp_theme|tmp)\/(?:.*\/)?[^/]+\.(?:php|html?)(?:\/|$)/i;
// Names that such services hand out by themselves: "clear-screen-773059", "jade-pegasus-0d2f8e".
const GIVEN = /^[a-z]+(?:-[a-z]+)+-(?:(?!(?:19|20)\d\d(?:\.|$))\d{4,}|(?=[a-z]*\d)[a-f0-9]{4,8})(?:\.|$)|^[a-z]{2}\d{4}$|^\d{6,}$|^site-[a-z0-9]{6,}$/;
const say = (s) => s.slice(0, 60);
/**
 * dest comes from check.js's parse. `form`: a password or card is asked for there. `pasted`: a person asks about
 * this address on its own. `mail`: it stands in a mail or is its sender.
 */
function address(dest, { form = false, asked = false, pasted = false, mail = false } = {}) {
  const { host, site, u } = dest, out = [];
  const about = split(host, site), { service, chosen, above } = about;
  const path = decode(u.pathname).slice(0, 512), family = FAMILIES.find((g) => belongs(host, g));
  if (family && !service) return out;
  const hit = (weight, reason) => out.push({ weight, reason });
  const serious = form || asked;
  const name = borrowed(dest, about, path, form);
  if (name) {
    const { group: { brand }, how, lure } = name;
    if (how === 'embedded') hit(6, `This starts like a ${brand} address, but the site belongs to someone else: ${say(service || site)}.`);
    else if (how === 'letters') hit(6, `This only looks like ${brand}: letters in the address are swapped for ones that look alike.`);
    else if (how === 'typo') hit(serious || lure ? 5 : 2, `This is one letter away from ${brand}, but it is not ${brand}’s address.`);
    else if (how === 'path') hit(form ? 5 : lure ? 3 : 2, `This names ${brand}, but the page is on ${service}, where anyone can put one.`);
    else if (how === 'page') hit(3, `This page is named after ${brand}, but the site belongs to someone else.`);
    else if (service) hit(serious || lure ? 5 : name.harmless ? 0 : 3, `This has ${brand} in its name, but the page is on ${service}, where anyone can put one.`);
    else hit(lure && (serious || mail) || serious && (site.split('.')[0].includes('-') || CHEAPER.has(site.split('.').at(-1)) || above) ? 5 : lure ? 4 : 2, `This has ${brand} in its name, but the address belongs to someone else.`);
  }
  if (/[a-z][а-яёα-ω]|[а-яёα-ω][a-z]/i.test(domainToUnicode(host).split('.').join(' ')) && host.includes('xn--')) hit(5, 'This address mixes letters from different alphabets that look the same.');
  if (/\/wp-(?:content|includes|admin)\/.+\.(?:html?|php)(?:\/|$)/i.test(path) && !/\/wp-admin\/(?:[\w-]+\.php)$/.test(path)) hit(serious ? 5 : 3, 'This page is hidden in the inner folders of someone’s website, where a break-in leaves things.');
  if (out.length) return out.filter((f) => f.weight);
  if (/^#[^/\s@]+@[\w.-]+\.[a-z]{2,}/i.test(decode(u.hash))) hit(serious ? 4 : 3, 'Somebody’s mail address is already built into this link. Phishing mails do that.');
  if (service) { hosted(); return out; }
  // Endings that only a government, a school or the army gets.
  if (/\.(?:gov|edu|mil|int)$|\.(?:gov|gob|gouv|edu|ac|mil)\.[a-z]{2}$/.test(site) || /^(?:gov|edu|ac|mil)\.[a-z]{2}$/.test(site)) return out;
  const core = site.split('.')[0], tld = site.split('.').at(-1), words = chosen.split(/[-_.]/).filter(Boolean);
  const lures = words.filter((w) => LURE.test(w) && !(/^(?:help|support|service|customer|connect|tracking|track|sign|accounts?)$/.test(w) && !core.split('-').includes(w))).length, letters = core.replace(/[^a-z]/g, '');
  // An unusual ending alone says little: people have homepages there. Together with a name that says nothing, it does.
  const looks = form ? 3 : 2, odd = digits(core) > 0 || core.includes('-') || letters.length > 4 && usual(letters) < 5.6 || random(above.split('.')[0]) || /^\/(?=\w*[A-Z\d])[\w-]{4,}$/.test(path);
  if (/^\d{5,}$/.test(core) && tld !== 'cn' && !/^(?:10010|10000|95516|17173|12306)$/.test(core)) hit(looks, 'The name of this site is only a number, so it does not say who is behind it.');
  else if (/(?:^|[.-])\d{1,3}[-.]\d{1,3}[-.]\d{1,3}[-.]\d{1,3}(?:[.-]|$)/.test(above)) hit(serious ? 4 : 2, 'This is the address of a rented computer, not of a company.');
  else if (/(?:^|[.-])(?:com|co)-(?:[a-z]{2}|[a-z]{4,})(?:[.-]|$)|-(?:com|net|org|co-uk)(?:\.|$)/.test(above)) hit(form ? 5 : 3, `This writes another site’s address in front of its own. It leads to ${site}.`);
  else if (random(core) || above && random(above.split('.')[0]) && above.length > 9 && (form || CHEAPER.has(tld))) hit(looks, 'The name in this address is a random string. Real companies use a name you know.');
  else if (/^www[a-z]/.test(core) && above === '') hit(looks, 'The “www” is part of the name here, without its dot. Real sites do not do that.');
  else if (/^(?:id|member|support|case|ticket|user|page|help|client|agent|admin|ads)-?\d+$/.test(above.split('.')[0])) hit(looks, 'This address was made for one person in a list. Real companies send everyone to the same one.');
  else if (form && STUCK.test(core) || STUCK.test(core) && (CHEAPER.has(tld) || core.split('-').length > 2) || lures >= 2 && (core.includes('-') || CHEAPER.has(tld))) hit(looks, 'This address talks about accounts and security, but does not say whose it is.');
  else if (HIDDEN.test(path)) hit(looks, 'This page is hidden in a folder for pictures or scripts, where a break-in leaves things.');
  else if (form && /\/(?:login|signin|sign[-_]in|verify)[^/]*\.html?$|\.php\/(?:[^/]*\.php)?$/i.test(path)) hit(3, 'This sign-in is a single page put onto someone’s website. Real ones are not built like that.');
  else if (CHEAP.has(tld) && (form || odd || lures)) hit(looks, `Addresses that end in .${tld} are cheap and often used only once. Check who sent it.`);
  else if (CHEAPER.has(tld) && (lures || form && odd && !FINE.has(tld))) hit(looks, `This asks you to act, on an address ending in .${tld} that anyone can buy for a dollar.`);
  else if (form && (digits(core) >= 5 && letters || /[a-z]\d{3,}$/.test(core) && letters.length > 4 && usual(letters) < 4.7)) hit(looks, 'The name in this address ends in a string of numbers. Real companies rarely need them.');
  return out;

  function hosted() {
    const label = chosen.split('.').at(-1) || '', parts = chosen.split(/[-_.]/).filter(Boolean);
    const lured = parts.filter((w) => LURE.test(w)).length;
    if (!above) return;
    if (!form && (service === 'github.io' || parts.some((w) => HARMLESS.test(w)) && !lured)) return;
    if (random(label) || chosen.split('.').some(random) || invented(label) || GIVEN.test(chosen)) hit(form ? 3 : 2, `This page has a random name on ${service}, where anyone can put one in a minute.`);
    else if (lured || STUCK.test(chosen)) hit(form ? 4 : 2, `This is about an account or a payment, but the page is on ${service}, where anyone can put one.`);
    else if (form) hit(3, `This page asks for private details, but it is on ${service}, where anyone can put one.`);
  }
}
function decode(s) { try { return decodeURIComponent(s); } catch { return s; } }

module.exports = { address, split, random, usual, fold };
