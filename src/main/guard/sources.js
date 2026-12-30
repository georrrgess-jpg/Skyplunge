'use strict';
// Translate only labels, visible words and link destinations into checks. Never copy field values.
const { isBrowser } = require('../apps');
const { isPrivate } = require('../hearing');
const { isProtected, version } = require('../private-view');
const { parse, signals, strange } = require('./check');
const { fromHtml } = require('../connect/mime');
const CARD = /\b(?:card (?:number|details|no\b)|(?:credit|debit|payment) card|cc-number|cvv2?|cvc2?|cardholder name|card security code)\b/i;
const DOWNLOAD = /\b(?:download(?: now| file| update| installer)?|install(?: now| update)?|save file)\b/i;
// The first step of a sign-in in two: one box for the mail address, and a button that goes on.
const WHO = /^(?:(?:enter|type) )?(?:your )?(?:(?:work|business|corporate|company|personal) )?(?:e-?mail(?: address)?|user ?(?:name|id)|login(?: id)?|account(?: name| id)|(?:e-?mail|phone)(?:,? (?:address )?(?:or|and|\/) ?(?:e-?mail|phone|mobile|skype|user ?name)[\w ]*)+|e-?mail, phone[\w ,]*)\s*[:*]?$/i;
const SIGN_IN = /\b(?:sign[ -]?in|log[ -]?(?:in|on))\b/i, NEXT = /^(?:next|continue|sign[ -]?in|log[ -]?(?:in|on)|submit|verify)\s*[>→]?$/i;
// The words of a wallet, asked for in one box or in twelve.
const PHRASE = /\b(?:seed|(?:secret )?recovery|secret|backup|mnemonic|wallet)[ -](?:phrase|words)\b|\bmnemonic\b|\b(?:12|24|twelve|twenty-four)[ -]words? (?:phrase|key)\b/i, NUMBERED = /^(?:word )?#?\s?\d{1,2}[.):]?$/i;
// Forms anyone can make have no box of their own for passwords, so the question is what gives them away. Their own
// footer ("Never submit passwords") is a sentence, not a question.
const MADE = /^(?:docs\.google\.com|forms\.gle|forms\.office\.com|forms\.cloud\.microsoft|form\.jotform\.com|tally\.so)$/;
const QUESTION = /^(?:\d+[.)] )?(?:(?:please )?(?:enter|type|provide|confirm|write) )?(?:your )?(?:(?:e-?mail|account|current|old|new|login|bank|online|banking|school|work|office|microsoft|google|outlook|webmail) ){0,3}(?:pass ?word|pass ?code|(?:atm |card )?pin(?: code)?|cvv2?|social security number|ssn)\s*[:*?]*(?: ?required)?$/i;
const EDIT = 50004, input = (el) => el.type === EDIT || el.kind === 'input';
const field = (s, max = 200) => typeof s === 'string' ? s.slice(0, max).trim() : '';
// A shared desktop job can give Bob a virtual foreground. Never use that
// window or fall back to it if the physical foreground could not be read.
function front({ input, agent }) {
  try {
    if (input.raw?.frontWindow) return input.raw.frontWindow();
    return input.front?.() || agent.front?.();
  } catch { return null; }
}

function pageData(url, title, elements, password = false) {
  const page = { url, title: field(title, 200), password, card: false, download: false };
  const words = [];
  let chars = 0, who = false, next = false, phrase = false, numbered = 0;
  const made = MADE.test(parse(url)?.host || '');
  for (const el of elements) {
    if (!el || el.frame || el.off || el.away) continue;
    if (el.password || el.type === 'password') { page.password = true; continue; }
    const name = typeof el === 'string' ? field(el, 560) : field(el.name || el.label);
    if (!name) continue;
    if (CARD.test(name)) page.card = true;
    if (made && QUESTION.test(name.replace(/\s+/g, ' '))) page.password = true;
    if (typeof el === 'object' && input(el)) {
      if (WHO.test(name)) who = true;
      if (PHRASE.test(name)) page.seed = true;
      if (NUMBERED.test(name)) numbered++;
    } else {
      if (PHRASE.test(name)) phrase = true;
      if (NEXT.test(name)) next = true;
    }
    if ((el.type === 50000 || el.type === 50005 || el.kind === 'button' || el.kind === 'link') && DOWNLOAD.test(name)) page.download = true;
    // Some apps put the contents of an edit control into its name as well.
    if (chars < 10000 && (typeof el === 'string' || [50020, 50005, 50000].includes(el.type) || ['button', 'link'].includes(el.kind))) {
      words.push(name);
      chars += name.length;
    }
  }
  page.text = words.join('\n');
  if (who && next && !page.password && SIGN_IN.test(page.title + '\n' + page.text)) page.signin = true;
  if (phrase && numbered >= 10) page.seed = true;
  return page;
}
function needed(data) {
  if (data?.password || data?.card || data?.download || data?.signin || data?.seed) return true;
  const { gift, remote, secret } = signals(data?.text);
  return gift || remote || secret;
}
function webPage({ page, url }) {
  if (!page || !parse(url) && !strange(url)) return null;
  return pageData(url, page.title, page.lines?.slice(0, 500).flatMap((line) => line.p?.slice(0, 40) || []) || [], !!page.password);
}
function ordinary(w) {
  return w?.id && w.front !== false && !w.bubble && !w.minimized && isBrowser(w) && !isProtected(w.id) && !isPrivate(w.title);
}

/** Do not write an automatic scan into the outline cache that another job might use.
 * Verify the window and address again after the slow UIA read. */
async function scan(ctx, wanted = () => true) {
  const { input, uia } = ctx, w = front(ctx), since = version();
  if (!ordinary(w) || !wanted()) return null;
  const info = input.windowInfo?.(w.id);
  if (!info || !uia?.address || !uia.surroundings) return null;
  const current = () => {
    const now = front(ctx);
    return wanted() && ordinary(now) && now.id === w.id && now.title === w.title && !isProtected(w.id, since);
  };
  const first = await uia.address(w.id, info, { privacy: true });
  if (first?.hidden !== false || !parse(first.address) && !strange(first.address) || !current()) return null;
  const outline = await uia.surroundings(w.id, { patience: 1800, most: 360, privacy: true });
  if (!Array.isArray(outline?.items) || !current()) return null;
  const last = await uia.address(w.id, info, { privacy: true });
  if (last?.hidden !== false || first.address !== last.address || !current()) return null;
  return { ...pageData(first.address, w.title, outline.items), windowId: w.id };
}

// A mail can show a familiar name over a completely different link. Do not render
// HTML or load any of its resources. Ignore attributes such as "data-href".
function destinations(html) {
  const links = [];
  for (const a of field(html, 200000).matchAll(/<a\b([^>]{0,4096})>/gi)) {
    const href = /(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+))/i.exec(a[1]);
    if (!href) continue;
    const target = fromHtml(href[1] || href[2] || href[3] || '').trim();
    if (!parse(target)) continue;
    const label = a.input.slice(a.index + a[0].length, a.index + a[0].length + 512).split(/<\/a\s*>/i)[0];
    links.push({ href: target, text: fromHtml(label).trim() });
    if (links.length === 30) break;
  }
  return links;
}
function message(m, links = []) {
  const text = field(m.text, 12000), replyTo = m.reply || [];
  const all = links.slice(0, 30);
  for (const url of text.matchAll(/https?:\/\/[^\s<>"']+/gi)) {
    if (all.length >= 30) break;
    all.push({ href: url[0].replace(/[),.;!?]+$/, '') });
  }
  return { from: m.from, replyTo, subject: m.subject, text, links: all };
}
module.exports = { scan, needed, webPage, destinations, message, ordinary, front };
