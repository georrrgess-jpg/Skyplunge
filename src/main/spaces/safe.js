'use strict';
// What a setup never keeps: private windows, password managers and the pages of
// banks. And what is taken out of an address before it is written down.
const { isPrivate } = require('../hearing');
const { isSecret } = require('../memory/secrets');

const VAULTS = /^(?:1password|agilebits|bitwarden|keepass|keepassxc|keepass2|lastpass|dashlane|nordpass|enpass|roboform|proton ?pass|keeper(?:passwordmanager)?|passwordsafe|pwsafe|padloc|buttercup|sticky ?password|authy(?: desktop)?|ledger live|exodus|electrum)\b/i;
const VAULT_PAGES = /(?:^|\.)(?:1password|bitwarden|lastpass|dashlane|nordpass|enpass|roboform|keepersecurity|passbolt|authy)\.\w+$|^(?:passwords|myaccount|accounts)\.google\.\w+$|^account\.(?:live|microsoft)\.com$|^login\./i;
const VAULT_TITLE = /\b(?:password manager|passwords? vault|my vault|1password|bitwarden|lastpass|dashlane|nordpass|keepass)\b/i;

// Banks by what is in their names, and those whose names do not say it.
const BANK_HOST = /bank(?:ing|ofamerica)?(?:[.-]|$)|(?:^|[.-])(?:e?bank|onlinebanking|netbanking|sparkasse|volksbank|raiffeisen|creditunion|bnp|bnpparibas|banque|banco|banca)|(?:^|\.)(?:chase|wellsfargo|citi|capitalone|americanexpress|discover|schwab|fidelity|vanguard|etrade|robinhood|usaa|pnc|truist|ally|sofi|paypal|venmo|cash|wise|revolut|monzo|n26|hsbc|barclays|barclaycard|lloyds|natwest|santander|nationwide|halifax|tsb|bunq|ing|abnamro|rabobank|ubs|commerzbank|td|rbc|bmo|scotiabank|cibc|desjardins|tangerine|wealthsimple|questrade|anz|commbank|westpac|nab|coinbase|binance|kraken|klarna|stripe|plaid|interactivebrokers)\.(?:com?(?:\.\w\w)?|ca|de|fr|es|nl|uk|au|ch|eu|net|org|app|bank)$/i;
const BANK_TITLE = /\b(?:(?:online|internet|mobile) banking|net ?banking|(?:chase|wells fargo|bank of america|citi|capital one|paypal|revolut|barclays|hsbc|natwest|santander|rbc|scotiabank)\b.{0,30}\b(?:account|sign in|log ?in|balance|summary|banking))\b/i;
// Where an address carries a key of its own, which lets in whoever has it.
const KEYS = /^(?:.*(?:token|secret|password|passwd|signature|credential|api_?key|session).*|auth|code|key|sig|sid|otp|pin|ticket|jwt|hash|x-amz-.*)$/i;

const hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
};
const forbiddenHost = (host) => VAULT_PAGES.test(host) || BANK_HOST.test(host);

/** An address as it may be kept, or '' when it is nobody's business. Only pages of the web. */
function cleanUrl(url) {
  let u;
  try {
    u = new URL(String(url));
  } catch {
    return '';
  }
  if (!/^https?:$/.test(u.protocol) || !u.hostname || forbiddenHost(hostOf(u.href))) return '';
  u.username = u.password = '';
  for (const name of [...u.searchParams.keys()]) if (KEYS.test(name)) u.searchParams.delete(name);
  if (/(?:token|code|session|password)=/i.test(u.hash)) u.hash = '';
  return u.href.length > 2000 || isSecret(decodeSafe(u.href).replace(/\d{12,}/g, '')) ? `${u.origin}/` : u.href;
}
const decodeSafe = (s) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/** Whether a page may be named at all, by its title. */
const openTitle = (title = '') => !isPrivate(title) && !VAULT_TITLE.test(title) && !BANK_TITLE.test(title);
/** Whether a window is none of Bob's business. */
const forbidden = (w) => isPrivate(w.title) || VAULTS.test(w.exe || '') || (/^applicationframehost$/i.test(w.exe || '') && VAULTS.test(w.title));

module.exports = { cleanUrl, hostOf, openTitle, forbidden, forbiddenHost };
