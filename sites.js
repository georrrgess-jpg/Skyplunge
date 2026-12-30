// What an address is, whether Bob stays out of it, and what a person means when they type one.
// The background script and the extension's own page share it. It asks nobody and changes nothing.
'use strict';

const bobSites = (() => {
  // Sites that stay out unless a person adds that very site by hand. The words say why, in a sentence.
  // Keep the exclusions in Bob's spaces/safe.js even in a standalone build.
  const KINDS = {
    bank: 'a banking site', payment: 'a payment site', health: 'a health site', password: 'a password manager',
    id: 'a government ID site', signin: 'a sign-in site', tax: 'a tax site', credit: 'a site about your credit',
  };
  const HOSTS = [
    ['bank', /(?:^|[.-])(?:sparkasse|raiffeisen|bnp|banque)/i],
    ['bank', /(?:^|\.)(?:discover|etrade|truist|ally|sofi|cash|monzo|n26|barclaycard|nationwide|halifax|tsb|bunq|ing|abnamro|ubs|td|rbc|bmo|cibc|desjardins|tangerine|wealthsimple|questrade|anz|westpac|nab|kraken|plaid|interactivebrokers)\./i],
    ['bank', /bank|banc|creditunion|chase\.|wellsfargo|capitalone|citigroup|citi\.|barclays|hsbc|santander|lloyds|natwest|td\.com|usaa|schwab|fidelity|vanguard|robinhood|coinbase|binance|crypto/i],
    ['payment', /wallet|payment|checkout|billing|paypal|venmo|cash\.app|stripe|klarna|squareup|adyen|braintree|wise\.|revolut|zelle|affirm\.|afterpay|mastercard|visa\.|amex|americanexpress|discover\.com/i],
    ['health', /health|hospital|clinic|patient|mychart|medical|medicare|medicaid|pharma|doctor|therapy|mycare|teladoc|kaiserpermanente|epic\.com|nhs\.|cvs\.|walgreens|aetna|cigna|bluecross|anthem\.|uhc\./i],
    ['password', /password|bitwarden|lastpass|dashlane|nordpass|keepersecurity|keepass|roboform|enpass|protonpass|pass\.proton|vault|authenticator|(?:^|[.-])(?:passbolt|authy)/i],
    ['id', /(?:^|\.)(?:id\.me|login\.gov|ssa\.gov|irs\.gov|uscis\.gov|dhs\.gov|va\.gov|digid\.nl|mijnoverheid\.nl|bund\.id|elster\.de|digilocker\.gov\.in|uidai\.gov\.in|my\.gov\.au|itsme(?:-id)?\.(?:be|com)|freja\.com|freja[a-z]*\.se)$|(?:^|\.)(?:id|account|passport|tax\.service)\.(?:bund\.de|gov(?:\.[a-z]{2})?|gouv\.fr|gob\.[a-z]{2}|service\.gov\.uk)$|(?:^|[.-])(?:ausweis(?:app)?|personalausweis|franceconnect|ameli|impots|singpass|mygov(?:id)?|spid|cie|clave|e-?ident|e-?passport)[.-]/i],
    // Those whose names do not say it, in the countries where many people have one.
    ['bank', /(?:^|\.)(?:dkb|comdirect|consors|traderepublic|scalable|postfinance|zkb|societegenerale|boursorama|creditmutuel|fortuneo|bbva|intesasanpaolo|unicredit|fineco|knab|itau|bradesco|nubank|pkobp|nordea|dnb|tinkoff|sberbank|icbc|chime|salliemae|navyfederal|penfed|tdameritrade|etoro|trading212|degiro|metamask|blockchain|bitpanda|bitstamp|bitfinex|kucoin|okx|bybit|trezor|ynab|lunchmoney)\./i],
    ['bank', /banque|banco|(?:^|\.)(?:lcl|cic)\.fr$|(?:^|\.)seb\.se$|(?:^|\.)caixa\.gov\.br$|(?:^|\.)mint\.intuit\.com$|^(?:www\.|exchange\.)?gemini\.com$/i],
    ['payment', /(?:^|\.)(?:alipay|paytm|phonepe|kakaopay|mercadopago|mobilepay|vipps|trustly|interac|sofort|mollie|giropay|skrill|neteller|payoneer|westernunion|moneygram|remitly|gocardless|dwolla|hrblock|turbotax)\.|(?:^|\.)ideal\.nl$/i],
    ['health', /apotheke|krankenkasse|krankenhaus|klinik|clinica|h[oô]pital|ospedale|ziekenhuis|farmacia|(?:^|\.)(?:doctolib|zocdoc|barmer|plannedparenthood|betterhelp|talkspace|webmd|questdiagnostics|labcorp|cerner|drchrono|23andme|netdoktor|jameda|docmorris|sante)\.|(?:^|\.)(?:aok|tk|dak)\.de$/i],
    ['password', /(?:^|\.)passwarden\./i],
    ['signin', /(?:^|[.-])(?:myaccount|account\.(?:live|microsoft))/i],
    ['signin', /(?:^|\.)(?:account|konto|kundenkonto|anmelden|anmeldung|connexion|inloggen)\.[^.]+\.|^id\.[^.]+\.[a-z]+$/i],
    // Whole names of their own from here on, so that no ordinary word in an address is taken for one of them.
    ['tax', /(?:^|\.)(?:finanzonline\.bmf\.gv\.at|belastingdienst\.nl|skatteverket\.se|skatteetaten\.no|skat\.dk|vero\.fi|agenziaentrate\.gov\.it|(?:sede\.)?agenciatributaria\.(?:gob\.)?es|portaldasfinancas\.gov\.pt|receita\.fazenda\.gov\.br|incometax\.gov\.in|cra-arc\.gc\.ca|ato\.gov\.au|ird\.govt\.nz|ros\.ie|revenue\.ie|podatki\.gov\.pl|nalog\.(?:ru|gov\.ru)|freetaxusa\.com|taxact\.com|taxslayer\.com|eftps\.gov|wiso-steuer\.de|taxfix\.de|smartsteuer\.de)$/i],
    ['credit', /(?:^|\.)(?:experian|equifax|transunion|creditkarma|annualcreditreport|myfico|clearscore|checkmyfile|noddle|schufa|meineschufa|creditreform|crif|ksv)\.(?:com?(?:\.[a-z]{2})?|de|at|ch|it|ie|es|ca|in)$/i],
    ['bank', /(?:^|\.)(?:regions\.com|53\.com|huntington\.com|mtb\.com|marcus\.com|mercury\.com|brex\.com|synchrony\.com|syf\.com|firstdirect\.com|virginmoney\.com|kbc\.be|belfius\.be|argenta\.be|sbi\.co\.in|kotak\.com|cimb\.com(?:\.my)?|dbs\.com(?:\.sg)?|ocbc\.com|uob\.com\.sg|uobgroup\.com|fnb\.co\.za|absa\.co\.za|banorte\.com|sicredi\.com\.br|sicoob\.com\.br|postepay\.it|swissquote\.(?:ch|com)|viseca\.ch|cembra\.ch|neon-free\.ch|yuh\.com|cler\.ch|bcv\.ch|bcge\.ch|valiant\.ch|migrosbank\.ch|gkb\.ch|sgkb\.ch|lukb\.ch|bekb\.ch|nordnet\.(?:se|no|dk|fi)|avanza\.se)$/i],
    ['payment', /(?:^|\.)(?:twint\.ch|swish\.nu|satispay\.com|lydia-app\.com|bizum\.es|razorpay\.com|authorize\.net|cybersource\.com|worldpay\.com|globalpayments\.com)$/i],
    ['health', /(?:^|\.)(?:monespacesante\.fr|gesundheitsinformation\.de|gematik\.de|elga\.gv\.at|optum\.com|optumrx\.com|express-scripts\.com|humana\.com|onemedical\.com|myuhc\.com|goodrx\.com|forhims\.com|hims\.com|patientslikeme\.com|1177\.se|sundhed\.dk|helsenorge\.no|kanta\.fi|css\.ch|swica\.ch|helsana\.ch|sanitas\.com|visana\.ch|kpt\.ch|assura\.ch|concordia\.ch|groupemutuel\.ch|sympany\.ch|medbase\.ch)$/i],
    ['signin', /(?:^|\.)(?:icloud\.com(?:\.cn)?|(?:appleid|iforgot|idmsa)\.apple\.com)$/i],
    ['payment', /(?:^|[.-])(?:pay|payments?|stripe|credit)[.-]/i],
    ['bank', /(?:^|[.-])(?:pnc|hsa|boa|bofa|financial|finance)[.-]/i],
    ['health', /(?:^|[.-])(?:pharmacy|care|insurance)[.-]/i],
    ['signin', /(?:^|[.-])(?:secure|sso|login|auth|accounts|signin|identity|idp|auth0|okta)[.-]/i],
  ];
  const kindOf = (host) => HOSTS.find(([, pattern]) => pattern.test(host))?.[0] || '';

  // What a page does, in its address or title: these count wherever they stand.
  const DOES = /(?:^|[^a-z])(?:credit[-_ ]?card|checkout|billing|passwords?|passkeys?|password[-_ ]?manager|credentials?|otp|totp|2fa|mfa|sign[-_ ]?in|log[-_ ]?in|oauth\d*|authentication|authorize|auth|api[-_ ]?key|online[-_ ]banking|bank[-_ ]?(?:account|statement)|account[-_ ]balance|medical[-_ ]records?|(?:lab|test)[-_ ]?results|social[-_ ]security[-_ ]number)(?:[^a-z]|$)/i;
  // What a page is about. In a headline of a newspaper they mean no more than that.
  const ABOUT = /(?:^|[^a-z])(?:bank(?:ing)?|payments?|pay|wallet|health(?:care)?|hospital|clinic|patient|mychart|medical|medications?|prescriptions?|pharmacy|secret|vault|token|passport|driver'?s?[-_ ]licen[cs]e|social[-_ ]security|national[-_ ]insurance|identity[-_ ]card|tax[-_ ]return|visa[-_ ]application|digid|ausweis|reisepass)(?:[^a-z]|$)/i;
  const LOCAL = /(?:^|[^\p{L}])(?:gesundheit|krankenakte|salud|paciente|sant[eé]|sa[uú]de|zahlung|kreditkarte|pago|pagar|paiement|pagamento|betaling|passwort|contrase[nñ]a|mot.de.passe|senha|wachtwoord|personalausweis|carte d.identit[eé])(?!\p{L})|病历|健康|支付|密码|密碼|パスワード/iu;
  // The whole of a piece of the address or the title. Such a page often has only a box for a name yet, and its password comes after that.
  const EXACT = new RegExp('^(?:' + [
    'anmelden|einloggen|anmeldung|kundenlogin|zugang|(?:se-)?connecter|connexion|iniciar-sesi[oó]n|inicio-de-sesi[oó]n|acceder|acceso|accedi|accesso|inloggen|aanmelden|entrar|iniciar-sess[aã]o|zaloguj(?:-si[eę])?|logowanie',
    'p[rř]ihl[aá][sš]en[ií]|prihl[aá]si[tť](?:-sa)?|bejelentkez[eé]s|autentificare|conectare|giri[sş](?:-yap)?|logga-in|inloggning|log-ind|logg-inn|kirjaudu(?:-sis[aä][aä]n)?|войти|вход|авторизация|увійти|вхід|σύνδεση|登录|登錄|登入|ログイン|로그인|đăng-nhập|masuk',
    '(?:zur-)?kasse|caisse|cassa|afrekenen|betalen|finalizar-(?:la-)?compra|tramitar-pedido|checkouts',
    'kontostand|ums[aä]e?tze|[uü]e?berweisung(?:en)?|virements?|transferencias?|bonific[io]|medikamente|befunde?|ordonnances?',
    'sso|saml2?|two-(?:factor|step)(?:-[a-z]+)?|2-step(?:-[a-z]+)?|recovery-codes|api-?keys|(?:personal-)?access-tokens|tokens',
  ].join('|') + ')$', 'iu');
  // The same words with others around them, "kunden-einloggen" or "войти-в-кабинет". Only those that nobody uses for
  // anything else, and only in something short: "how to enter history" is a headline in Russian too.
  const PHRASES = /(?:^|-)(?:einloggen|kundenlogin|kundenanmeldung|se-connecter|iniciar-sesi[oó]n|inicio-de-sesi[oó]n|inloggen|iniciar-sess[aã]o|zaloguj-si[eę]|logga-in|logg-inn|log-ind|kirjaudu-sis[aä][aä]n|p[rř]ihl[aá]sit-se|giris-yap|giriş-yap|đăng-nhập|online-?banking|e-?banking)(?:-|$)/iu;
  const LETTERS = /(?:^|-)(?:войти|вход-в|авторизац[а-я]+|личный-кабинет|увійти|особистий-кабінет|банковск[а-я]+|медицинск[а-я]+)(?:-|$)|парол[а-я]?(?:-|$)|登录|登錄|登入|帳號|账户|账号|ログイン|サインイン|会員登録|로그인|비밀번호|결제|تسجيل-الدخول|كلمة-المرور|התחברות|סיסמה|σύνδεση|κωδικός|เข้าสู่ระบบ|รหัสผ่าน|लॉग-?इन|पासवर्ड/iu;
  const within = (s) => {
    const words = s.trim().replace(/\.(?:html?|php|aspx?|jsp|do)$/i, '').replace(/[\s_+-]+/g, '-');
    return words.split('-').length <= 4 && words.length <= 40 && (PHRASES.test(words) || LETTERS.test(words));
  };
  const exactly = (s) => EXACT.test(s.trim().replace(/\.(?:html?|php|aspx?|jsp|do)$/i, '').replace(/[\s_+-]+/g, '-'));
  const HEADLINE = 5; // words; a page of an account is called something shorter
  const counted = (s) => (s.match(/[\p{L}\p{N}]+/gu) || []).length;
  const tells = (s) => DOES.test(s) || exactly(s) || within(s) || LOCAL.test(s) || (ABOUT.test(s) && counted(s) < HEADLINE);

  /** The origin of a page Bob could work on at all, or ''. Only https, only names that are found on the internet. */
  function originOf(address) {
    try {
      const u = new URL(address);
      if (u.protocol !== 'https:' || u.username || u.password || u.port || u.hostname.length > 253 ||
          !/^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,63}$/.test(u.hostname) ||
          /(^|\.)xn--|\.(local|internal|home|lan|localhost|localdomain|intranet|corp|test-local)$/.test(u.hostname)) return '';
      return u.origin;
    } catch { return ''; }
  }

  const usable = (tab) => !!tab && tab.incognito === false && !tab.discarded && !tab.pendingUrl && Number.isInteger(tab.id) && tab.id >= 0;

  /** Why the address or the title of a page keeps Bob out, or ''. */
  function privateAddress(address, title = '') {
    try {
      const u = new URL(address);
      const path = decodeURIComponent(u.pathname + u.search + u.hash).normalize('NFKC');
      if (LOCAL.test(u.hostname)) return 'address';
      if (path.split(/[/?&#=]+/).some((piece) => piece && tells(piece))) return 'address';
      return String(title || '').split(/\s[|·•–—-]\s|\|/).some((piece) => piece && tells(piece)) ? 'title' : '';
    } catch { return 'address'; }
  }

  /** The origin Bob may work on in this tab without a person having added a private site by hand, or ''. */
  function safeOrigin(tab) {
    if (!usable(tab)) return '';
    const origin = originOf(tab.url);
    return origin && !kindOf(new URL(origin).hostname) && !privateAddress(tab.url, tab.title) ? origin : '';
  }

  // ------------------------------------------------- what somebody types ---
  const EXAMPLE = 'such as nytimes.com';
  const no = (why, instead = '') => ({ ok: false, why, ...(instead && { instead }) });
  const COUNTRY = /\.(?:co|com|org|net|gov|ac|edu|or|ne|go|gob|gouv)\.[a-z]{2}$/;
  /** nytimes.com sends everybody to www.nytimes.com, so whoever says one means both. */
  function twins(host) {
    if (host.startsWith('www.')) return [host, host.slice(4)];
    const labels = host.split('.').length - (COUNTRY.test(host) ? 1 : 0);
    return labels === 2 ? [host, 'www.' + host] : [host];
  }

  /**
   * An address, a link or a name, as somebody types or pastes it.
   * @returns { ok, host, origins, also, kind, what } or { ok: false, why, instead }
   */
  function understand(text) {
    let said = String(text || '').normalize('NFKC').replace(/[\p{Cc}\p{Cf}]+/gu, ' ').trim().replace(/^view-source:/i, '');
    if (!said) return no('Type or paste the address of a site, ' + EXAMPLE + '.');
    if (said.length > 4000) return no('That is too long for an address.');
    if (/\s/.test(said)) {
      // A link with its title beside it, or half a sentence: one address in it is what they mean.
      const found = said.split(/\s+/).map((s) => s.replace(/^[<("'“‘]+|[>)"'”’.,;!?]+$/g, '')).filter((s) => /^(?:https?:\/\/)?[^\s@/]+\.[a-z]{2,}(?:[/?#:].*)?$/i.test(s));
      if (new Set(found).size !== 1) return no('That is not one address. Type a site ' + EXAMPLE + '.');
      said = found[0];
    }
    said = said.replace(/^[<("'“‘]+|[>)"'”’.,;!?]+$/g, '');
    const scheme = /^([a-z][a-z\d+.-]*):(?!\d+(?:[/?#]|$))/i.exec(said)?.[1].toLowerCase();
    if (scheme === 'file' || /^[a-z]:[\\/]/i.test(said) || /^[\\/]/.test(said)) return no('That is a file on this PC, not a site.');
    if (/^(?:chrome|edge|about|moz-extension|chrome-extension|brave|devtools|resource)$/.test(scheme || '')) return no('That page belongs to the browser itself. No extension may work there.');
    if (scheme === 'mailto' || (!scheme && /^[^\s@/]+@[^\s@/]+$/.test(said))) return no('That looks like an e-mail address. Type the address of a site, ' + EXAMPLE + '.');
    if (scheme && scheme !== 'http' && scheme !== 'https') return no('Bob only works on sites whose address begins with https.');
    let u;
    try { u = new URL(scheme ? said : 'https://' + said); } catch { return no('That is not an address. Type a site ' + EXAMPLE + '.'); }
    const host = u.hostname.replace(/\.$/, '');
    if (host === 'localhost' || /\.(?:local|internal|home|lan|localhost|localdomain|intranet|corp)$/.test(host) ||
        /^(?:127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.|0\.)/.test(host) || /^\[/.test(host)) {
      return no('That is an address inside your own network. Bob stays out of those.');
    }
    if (/^\d+(?:\.\d+){3}$/.test(host)) return no('That is a number, not the name of a site. Type a name ' + EXAMPLE + '.');
    if (/(?:^|\.)xn--/.test(host)) return no('That name has letters that can pass for other letters, so it cannot be added.');
    if (u.username || u.password) return no('That address has a name or a password in it. Type only the site.', host);
    if (!host.includes('.')) return no('Add the ending as well, ' + EXAMPLE + '.');
    if (u.port) return no('Bob only works on sites at their usual address, without “:' + u.port + '”.');
    if (scheme === 'http') return no('That page is not protected on its way to you (http). Bob only works on https.', host);
    if (!originOf('https://' + host)) return no('That is not the address of a site. Type one ' + EXAMPLE + '.');
    const hosts = twins(host), kind = kindOf(host);
    return { ok: true, host, origins: hosts.map((h) => 'https://' + h), also: hosts[1] || '', kind, what: KINDS[kind] || '' };
  }

  // ---------------------------------------------------- tabs by their name ---
  const LITTLE = new Set('the a an my that this about with on for of to in from and or page tab site website one open'.split(' '));
  const wordsOf = (s) => String(s || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const stem = (w) => (w.length > 3 ? w.replace(/(?:ies|y)$/, 'i').replace(/(?:es|s)$/, '') : w);

  /** Whether every word they say for a tab is in its title or in the name of its site. No words fit every tab. */
  function fits(said, title, host) {
    const asked = wordsOf(said), wanted = asked.filter((w) => !LITTLE.has(w)).map(stem);
    if (!asked.length) return true;
    if (!wanted.length) return false;
    const has = [...wordsOf(title), ...wordsOf(host)].map(stem);
    if (wanted.every((w) => has.some((h) => h === w || (w.length > 3 && h.startsWith(w))))) return true;
    const glued = asked.filter((w) => !LITTLE.has(w)).join(''); // "you tube", "git hub"
    return glued.length > 4 && wordsOf(host).some((label) => label === glued);
  }

  return { KINDS, kindOf, originOf, usable, privateAddress, safeOrigin, understand, twins, fits };
})();

if (typeof module !== 'undefined') module.exports = bobSites;
