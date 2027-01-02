'use strict';
// What someone pastes into the box on the page: a link, a mail address or a whole message. It is read on this PC,
// and the answer is one sentence with the reason. Nothing in the text is ever done.
const { check, parse, strange, beyond, mailbox, site } = require('./check');
const { FAMILIES, PLAIN, belongs } = require('./brands');

const LINK = /(?:https?:\/\/|www\.)[^\s<>"'()[\]]+|(?<![@\w.-])(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:com|net|org|info|biz|co|io|app|dev|me|ly|gd|cc|xyz|top|click|help|shop|site|online|live|store|vip|icu|link|support|pro|us|uk|ca|au|de|ch|at|fr|it|es|nl|be|pl|ru|in|br|eu|gov)(?:\/[^\s<>"'()[\]]*)?(?![\w@])/gi;
const MAIL = /[^\s<>@"',;:()]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const links = (text) => [...new Set((text.replace(MAIL, ' ').match(LINK) || []).map((s) => s.replace(/[),.;:!?]+$/, '')))].filter((s) => parse(s)).slice(0, 20);

const PRESSED = /\b(?:urgent(?:ly)?|immediately|final (?:notice|warning|reminder)|within \d+ ?(?:hours?|hrs?|minutes?|days?)|today|asap|right away|expires?|suspend(?:ed)?|locked|blocked|restricted|on hold|deactivat\w+|terminated|avoid (?:a |the |further )?(?:fee|fine|penalt|charge|suspension|legal)\w*|unusual (?:activity|sign-?in)|unauthori[sz]ed|last chance|act now)\b/i;
const MONEY = /[$£€]\s?\d|\b\d+(?:[.,]\d+)? ?(?:dollars?|euros?|pounds?|usd|eur|gbp|chf|btc)\b|\b(?:pay(?:ment)?|transfer|send money|fee|loan|bank|cash|deposit|bitcoin|crypto)\b/i;
const CALL = /\+?\d[\d ().-]{7,}\d/;
/** What a message wants, as people who were caught by it tell it: how much it weighs, and the reason in one sentence. */
const PUSHES = 'This pushes you to sign in through its link. Open the site yourself instead.';
const TRICKS = [
  [7, /\bsafe account\b|\bmove (?:all )?(?:your|the) (?:money|savings|funds|balance)\b/i, null, 'No bank asks you to move your money to a safe account. Hang up and call the number on your card.'],
  [5, /\b(?:mum|mom|mummy|mama|dad|papa|daddy|grandma|grandpa|nan|granny)\b/i, /\b(?:new|temporary|different|friend'?s) (?:number|phone)|\b(?:phone|mobile|cell) (?:is |was |got )?(?:broken?|lost|stolen|smashed|in the toilet|wet)|\b(?:dropped|broke|lost|smashed) my (?:phone|mobile|cell)/i, 'A new number from your child is how this trick begins. Call the old number before you do anything.'],
  [5, /\b(?:webcam|recorded you|video of you|your camera|adult (?:site|video)s?|pornograph\w+|intimate)\b/i, /\b(?:bitcoin|btc|crypto|wallet|pay|contacts|hacked|\$\d)/i, 'This is blackmail that goes out to thousands of people at once. They have nothing. Do not pay or answer.'],
  [5, /\b(?:(?:you|u)(?:'ve| have| ?r| are)? (?:been )?(?:won(?!'?t)|selected|chosen|awarded)|(?:has|been) (?:won|awarded)|congratulations|you are (?:the |a |our )?(?:lucky )?winner|lottery|unclaimed (?:prize|funds|inheritance)|next of kin|inheritance)\b/i, /\b(?:claim|prize|reward|gift ?card|iphone|voucher|million|bank details|draw|funds|cash)\b|[$£€]\s?\d{3}/i, 'You cannot win a draw you never entered. The prize is there to get your details or a fee.'],
  [4, /\b(?:toll|parking|traffic|speeding|e-?zpass|fastrak|congestion charge|road tax)\b/i, /\b(?:unpaid|outstanding|overdue|fine|penalty|balance|owed?|violation|invoice)\b/i, 'Fines and tolls come by letter, not as a link in a message.', 'link'],
  [4, /\b(?:parcel|package|delivery|shipment|courier|redeliver\w*|customs|usps|royal mail|dhl|fedex|dpd|evri)\b/i, /\b(?:fee|unpaid|customs|reschedul\w+|redeliver\w*|incomplete|(?:confirm|update|wrong|incorrect|missing|invalid)\b.{0,30}\baddress|address\b.{0,30}(?:confirm|update|wrong|incorrect|missing|invalid|incomplete)|held|on hold|could not (?:be )?deliver\w*|failed|missed|unable to deliver)\b/i, 'Parcel services do not ask for a fee or your address through a link in a message.', 'link'],
  [4, /\b(?:tax|irs|hmrc|revenue|social security|stimulus|benefits?|government)\b/i, /\b(?:refund|rebate|owed?|arrest|warrant|eligible|entitled|grant|suspended|claim|legal action)\b/i, 'Tax offices and the government write letters. They do not pay or threaten through a message.', 'way'],
  [4, /\b(?:renew(?:ed|al)?|charged|debited|subscription|invoice|order(?:ed)?|purchase|transaction|payment of)\b[^\n]{0,160}[$£€]\s?\d[\d,.]*|[$£€]\s?\d[\d,.]*[^\n]{0,120}\b(?:charged|debited|renewed|deducted|purchase)\b/i, /\b(?:call|dial|contact|phone)\b[^\n]{0,60}(?:\+?\d[\d ().-]{7,}\d|\b(?:cancel|refund|dispute|help ?desk|toll[- ]free)\b)|\b(?:not you|did ?n[o']t (?:make|authori[sz]e|place)|if this was not)\b[^\n]{0,60}\bcall\b/i, 'A bill you did not expect, with a number to call: the call is the trick. Look in your own account instead.'],
  [4, /\b(?:invoice|payment|pay|remittance|transfer|supplier|payroll|salary|direct deposit|rent|tenant|tuition|deposit|iban)\b/i, /\b(?:changed? (?:our|my|the) (?:bank|account)|(?:new|updated|different) (?:bank(?:ing)?|account) (?:details|information|account|number))\b/i, 'Changed bank details are how payments get stolen. Call the person on a number you already had.'],
  [4, /\b(?:part[- ]?time|remote|online|flexible|home) (?:job|work|role|position)|\bjob (?:offer|opportunity)|\b(?:recruit(?:er|ment)|hiring)\b/i, /(?:\$|£|€)\s?\d[\d,.]*\s?(?:-|–|to|per|a|\/|daily|every)|\b(?:whats ?app|telegram|no experience|per day|daily pay)\b/i, 'Easy work, good money and an answer on WhatsApp or Telegram: in the end you pay them.', 'offer'],
  [4, /\b(?:guaranteed (?:returns?|profits?|income)|double your (?:money|bitcoin|investment)|\d{2,}% (?:daily|weekly|monthly|return|profit)|(?:trading|investment|forex|crypto) (?:platform|group|signals?|expert|mentor|account manager))\b/i, /./, 'Nobody can promise you profit. This kind of offer ends with the money gone.'],
  [3, /\b(?:keep (?:this|it) (?:confidential|secret|between us|quiet)|do ?n[o']t (?:tell|inform|mention (?:this|it) to|speak to) (?:anyone|anybody|the bank|your (?:bank|family|husband|wife))|are you (?:available|at your desk|in the office)\?? ?(?:i need|can you|for a))\b/i, MONEY, 'Somebody who wants money and asks you to keep it quiet is not to be trusted. Ask them in person.'],
  [3, /\b(?:account|card|mailbox|e-?mail|password|profile|wallet|access|membership|subscription|service)\b/i, /\b(?:suspend\w*|locked|blocked|limited|restricted|on hold|deactivat\w+|terminated|expire[sd]?|unusual|unauthori[sz]ed|verify|validate|re-?activate|confirm your|update your)\b/i, PUSHES, 'link'],
];
// The mail that every service sends after "Forgot password?": it says that somebody asked, and that doing nothing is
// fine. Who wants a click does not write that, or adds a threat. Its links are judged all the same.
const RESET = /\b(?:reset|change|choose|new|forg[eo]t(?:ten)?)\b.{0,40}\bpassword\b|\bpassword (?:reset|change|recovery)\b/i;
const NO_HURRY = /\b(?:ignore|disregard|delete) (?:this|the) (?:e-?mail|message)\b|\bno (?:further )?action is (?:needed|required)\b|\bnothing (?:will|has) changed?\b/i;
const THREAT = /\b(?:suspend\w*|locked|blocked|terminated|deactivat\w+|deleted|restricted|limited|on hold|lose access|immediately|final (?:notice|warning))\b/i;
const OFFER = /\b(?:whats ?app|telegram|reply|text|contact|message|wa\.me|t\.me)\b/i;

/** The company a message speaks for: "Netflix: your payment failed", "your PayPal account", "Royal Mail delivery". */
function speaks(text) {
  const low = text.toLowerCase().replace(/\s+/g, ' ').trim();
  for (const g of FAMILIES) {
    const names = [g.brand.toLowerCase(), ...(g.brand === 'Meta' ? ['facebook', 'instagram', 'whatsapp'] : g.brand === 'Microsoft' ? ['outlook', 'office 365', 'microsoft 365'] : g.brand === 'Apple' ? ['icloud', 'apple id'] : [])];
    for (const name of names) {
      if (name === 'x') continue;
      const n = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), plain = PLAIN.has(name);
      const said = [new RegExp(`^\\W*(?:from |dear )?${n}(?: \\w+)?\\s?[:!-]`, 'i'), new RegExp(`\\byour ${n} (?:account|id|parcel|package|order|card|subscription|membership|payment|delivery|wallet|shipment|mailbox|password|profile)\\b`, 'i'), new RegExp(`\\b${n} (?:alert|notice|support|security|team|customer (?:service|care|support)|fraud|billing|delivery|help ?desk)\\b`, 'i')];
      if (said.some((r) => r.test(low)) && (!plain || said[1].test(low) || said[2].test(low))) return g;
    }
  }
  return null;
}
const BANK = /\b(?:your bank|bank(?:ing)? (?:alert|security|team|fraud)|fraud (?:department|team|alert)|(?:debit|credit) card (?:has been|was|is)|unusual (?:payment|transaction)|new payee)\b/i;

/** `kind` is what was pasted: link, address, message, or nothing that can be judged. */
function read(value) {
  const text = typeof value === 'string' ? value.slice(0, 14000).replace(/[\p{Cf}]/gu, '').trim() : '';
  if (!text) return null;
  const alone = !/\s/.test(text);
  if (strange(text) && (alone || /^data:/i.test(text))) return { kind: 'link', data: { url: text, pasted: true } };
  if (alone && (/^https?:\/\//i.test(text) || !MAIL.test(text)) && parse(text)) return { kind: 'link', data: { url: text, pasted: true } };
  MAIL.lastIndex = 0;
  const who = text.length < 340 && !/[\n]/.test(text) && mailbox(text);
  if (who) return { kind: 'address', data: { from: text, pasted: true } };
  if (alone || text.length < 8 || !/\p{L}{2}/u.test(text)) return null;
  const found = links(text);
  const senders = (text.match(MAIL) || []).slice(0, 4);
  return { kind: 'message', data: { text, links: found, senders, pasted: true } };
}
/** The whole judgment of a message: its links as addresses, who it speaks for, and what it wants. */
function message({ text, links: found = [], senders = [] }) {
  const rows = [], add = (weight, reason, address = '') => rows.push({ weight, reason, address });
  const brand = speaks(text), bank = !brand && BANK.test(text), pressed = PRESSED.test(text);
  // The sentences every check of a page knows: gift cards, codes, remote control.
  const said = check({ text, links: [], url: 'message.invalid', pasted: true });
  if (said.level) add(said.level === 2 ? 7 : 3, said.reason);
  for (const url of found) {
    const first = parse(url), dest = beyond(first) || first, its = check({ url, pasted: true });
    const theirs = brand && belongs(dest.host, brand), known = FAMILIES.some((g) => belongs(dest.host, g));
    if (brand && !theirs) add(pressed || MONEY.test(text) || /\b(?:log ?in|sign ?in|verify|confirm|update|click|tap|track)\b/i.test(text) ? 6 : 2, `This says it is ${brand.brand}, but the link belongs to someone else: ${dest.site}.`, dest.address);
    else if (bank && !known && !/bank|credit|card/i.test(dest.site)) add(5, `This says it is your bank, but the link belongs to someone else: ${dest.site}.`, dest.address);
    if (its.level) add(its.level === 2 ? 6 : 3, its.reason, dest.address);
  }
  for (const from of senders) {
    const its = check({ from, pasted: true }), dest = mailbox(from);
    if (its.level) add(its.level === 2 ? 6 : 2, its.reason, its.address);
    else if (brand && !belongs(dest.host, brand)) add(pressed ? 4 : 2, `This says it is ${brand.brand}, but it was sent from ${dest.site}.`, dest.address);
  }
  const foreign = found.filter((url) => { const first = parse(url); return !FAMILIES.some((g) => belongs((beyond(first) || first).host, g)); });
  const reset = !brand && !bank && RESET.test(text) && NO_HURRY.test(text) && !THREAT.test(text);
  for (const [weight, first, second, reason, needs] of TRICKS) {
    if (!first.test(text) || second && !second.test(text)) continue;
    if (reset && reason === PUSHES) continue;
    if (needs === 'link' && !foreign.length) continue;
    if (needs === 'way' && !foreign.length && !CALL.test(text)) continue;
    if (needs === 'offer' && !OFFER.test(text)) continue;
    add(weight, reason);
  }
  if (!rows.length) return { level: 0, reason: 'Nothing found.', address: found.length ? parse(found[0]).address : '' };
  const best = rows.reduce((a, b) => b.weight > a.weight ? b : a);
  const score = best.weight + (rows.length > 1 ? 1 : 0) + (pressed ? 1 : 0);
  return { level: score >= 5 ? 2 : 1, reason: best.reason, address: best.address || rows.find((r) => r.address)?.address || (found.length ? parse(found[0]).address : '') };
}
module.exports = { read, message, links, speaks, site };
