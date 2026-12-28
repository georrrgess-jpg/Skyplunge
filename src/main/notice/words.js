'use strict';
// What he is waiting for, by his own words: "Please sign in, then I'll go on", "Which file?", "Shall I send it?" These say
// which sign on the screen would show that it is done. Only his words are read here, never those of a page.

const straight = (s) => String(s || '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();

const KINDS = [
  ['check', /\bcaptcha\b|\brobot\b|\b(?:you(?:'re| are)|you're a) human\b|\bhuman check\b|\bsecurity check\b|\bpuzzle\b/i],
  ['paid', /\bpay(?:ment)?\b|\bcheck ?out\b|\bcard (?:number|details)\b|\bcomplete the (?:purchase|order)\b/i],
  ['signin', /\b(?:sign|log)(?:ged)?[ -]?(?:in|on|into)\b|\bpass(?:word|key|code|phrase)\b|\bauthenticat\w+|\b(?:two|2)[ -]?(?:factor|step)\b|\b2fa\b|\bwindows hello\b|\bfingerprint\b|\bverify (?:it'?s you|your)\b|\b(?:verification|security|confirmation|one.?time|sms|login) code\b|\b(?:type|enter|put) (?:in )?(?:the|your|that) (?:\S+ ){0,2}(?:code|pin)\b|\bcode (?:from|on|in|that) (?:your (?:phone|mail|email|app|texts?)|they|was)\b|\bapprove (?:it|the \S+) on your phone\b/i],
  ['plug', /\b(?:plug|connect|insert|attach|pop|put)\b(?:.{0,24}\bin\b)?.{0,40}\b(?:usb|stick|drive|disk|card|camera|phone|charger|power|monitor|screen|display|cable)\b|\bplug (?:it|that|them) in\b/i],
  ['picker', /\b(?:choose|pick|select|save)\b.{0,48}\b(?:box|dialog(?:ue)?|picker|file window)\b|\b(?:file|save|open|folder) (?:box|dialog(?:ue)?|picker)\b/i],
  ['install', /\binstall(?:er|ation)?\b|\bsetup\b|\buser account control\b|\b(?:windows|it) (?:asks|is asking|wants)\b|\bmake changes to (?:your|this) (?:device|pc|computer)\b/i],
  ['close', /\bclose\b/i],
  ['open', /\b(?:open|bring up|switch to|go to|show me)\b/i],
  ['type', /\b(?:type|enter|fill (?:in|out)|write|paste|put)\b/i],
];
const WHICH = /\bwhich (?:one|of (?:these|them|those)|file|document|folder|window|tab|photo|picture|image|page|spreadsheet|workbook|presentation|video|song|app|program|email|mail|message|chat)\b/i;
const NAMED = /["]([^"]{2,60})["]/g;
// "press Allow", "click on the Next button": the name is what he has written with a capital letter or in quotation marks.
const PRESS = /\b(?:[Pp]ress|[Cc]lick|[Tt]ap|[Hh]it|[Cc]hoose|[Ss]elect)(?: on)?(?: the)? (?:"([^"]{1,50})"|([A-Z][\w']*(?: (?:[A-Z][\w']*|in|on|up|to|and|the|it|all|now|&))*))/;

/** The names that he has put in quotation marks. */
const quoted = (text) => [...straight(text).matchAll(NAMED)].map((m) => m[1].trim());

/**
 * @returns { kinds: what would show it, the most telling first; press: the name of a button they are to press, or '';
 *            which: what kind of thing he asks for, or ''; names: what he has quoted }
 */
function wanted(text) {
  const t = straight(text), m = PRESS.exec(t);
  return {
    text: t,
    kinds: KINDS.filter(([, re]) => re.test(t)).map(([k]) => k),
    press: (m?.[1] || m?.[2] || '').trim(),
    which: (WHICH.exec(t)?.[0] || '').toLowerCase().replace(/^which /, ''),
    names: quoted(t),
  };
}

// --- how a page or a window shows that somebody has to prove who they are ----------------------------------------------
const SIGN_TITLE = /\b(?:sign|log)[ -]?(?:in|on)\b|\blogin\b|\bverify (?:it'?s you|your identity|your account)|\b(?:two|2)[ -]?(?:factor|step)\b|\bauthenticat(?:e|ion)\b|\benter (?:your |the )?(?:password|passcode|code|pin)\b|\bsecurity (?:code|key)\b|\bpasskey\b|^password\b|^windows security$|\banmelde\w*|\beinloggen\b|\bpasswort\b|\bconnexion\b|\bse connecter\b|\biniciar sesi[oó]n\b|\bacced(?:i|er)\b|\binloggen\b|\blogowanie\b|\bentrar\b/iu;
const CHECK_TITLE = /\bjust a moment\b|\bare you (?:a )?(?:human|robot)\b|\bi'?m not a robot\b|\bcaptcha\b|\bverify(?:ing)? (?:that )?you(?:'re| are) (?:a )?human\b|\bsecurity (?:check|verification)\b|\battention required\b|\bchecking (?:your browser|if the site)\b/i;
const SIGN_HOST = /^(?:accounts?|login|signin|auth|sso|id|idp|identity|oauth)\.|^appleid\./i;
const SIGN_PATH = /\/(?:[\w-]*(?:sign|log)[-_]?in|login|logon|auth(?:enticate|orize|entication)?|oauth2?|sso|saml|2fa|mfa|otp|verify|challenge|checkpoint|password|passkey|captcha)(?:[/?#._-]|$)/i;
const CODE_FIELD = /\b(?:verification|security|confirmation|one.?time|sms|auth\w*|login|6.?digit) code\b|^(?:code|otp|pin|passcode|password|passwort|mot de passe|contrase(?:ñ|n)a)\b/i;
const PAID = /\bthank(?:s| you) for (?:your |the |shopping|booking|ordering|buying)\W*(?:order|purchase|payment|booking|reservation|donation)?|\b(?:order|booking|payment|purchase|reservation) (?:(?:has been |was |is )?(?:confirmed|placed|received|complete[d]?|successful|accepted)|confirmation)\b|\bpayment went through\b/i;
const CHECKOUT = /\bcheck ?out\b|\bpay(?:ment)?\b|\bplace (?:your |the )?order\b|\bbuy now\b|\b(?:basket|cart|bag)\b|\bcard number\b|\bbilling\b/i;
// Whoever is offered to sign in is not in yet, however the page puts it: "Hello, sign in", "Login | Register".
const SIGN_LINK = /^(?=.{2,60}$)(?!.*\b(?:signed|logged) in\b).*(?:\b(?:sign|log)[ -]?in\b|\blogin\b|(?<!\p{L})(?:anmelden|einloggen|se connecter|connexion|s['’]identifier|identifiez-vous|iniciar (?:sesi[oó]n|sess[aã]o)|inicia sesi[oó]n|acceder|accedi|inloggen|aanmelden|entrar|zaloguj|p[rř]ihl[aá]sit|logga in|log ind|logg inn|kirjaudu|giri[sş] yap|войти|увійти|đăng nhập)(?!\p{L})|登录|登入|ログイン|로그인)/iu;
const INSTALLER = /\bset ?up\b|\binstall(?:er|ation|ing)?\b|\buser account control\b|\bbenutzerkontensteuerung\b/i;

/** Whether an address is one where people sign in. */
function signAddress(address) {
  const m = /^(?:https?:\/\/)?([^/?#\s]+)([^\s]*)$/i.exec(String(address || '').trim());
  return !!m && (SIGN_HOST.test(m[1].replace(/^www\./, '')) || SIGN_PATH.test(m[2]));
}

const hostOf = (address) => (/^(?:[a-z]+:\/\/)?([^/?#\s:]+)/i.exec(String(address || '').trim())?.[1] || '').toLowerCase().replace(/^www\./, '');
/** Whether the page after a sign-in may well be the one it was for: of the same owner, or come to by one of those doors that serve many. */
function sameSite(before, after) {
  const a = hostOf(before), b = hostOf(after), owner = (h) => h.split('.').slice(/\.(?:co|com|org|net|gov|ac|edu)\.\w\w$/.test(h) ? -3 : -2).join('.');
  return !a || !b || owner(a) === owner(b) || SIGN_HOST.test(a);
}

// What a program or browser hangs on behind the name of what is open in it.
const PROGRAM = /\s+[-–—|·]\s+(?:[^-–—|·]*\b(?:google chrome|chrome|microsoft.{0,3} edge|edge|firefox|mozilla firefox|brave|opera|vivaldi|arc|word|excel|powerpoint|notepad|paint|photos|adobe\b.*|acrobat.*|visual studio code|libreoffice.*|outlook|file explorer|explorer|onenote|google docs|google sheets|google slides|google drive))\s*$/i;
const ENDING = /\.(?:docx?|xlsx?|xlsm|csv|pptx?|pdf|txt|rtf|odt|ods|odp|md|png|jpe?g|gif|webp|heic|svg|psd|mp[34]|m4a|wav|mov|mkv|zip)$/i;

/** The document or page that a window title is about: "Budget 2024.xlsx - Excel" is "Budget 2024.xlsx". */
function about(title) {
  let t = straight(title).replace(/^\*+|\s*\*$/g, '');
  for (let was = ''; was !== t; ) (was = t), (t = t.replace(PROGRAM, '').replace(/\s+(?:and \d+ more pages?|- (?:saved|read-only|compatibility mode|personal|profile \d+))$/i, ''));
  return t.trim();
}
const bare = (name) => about(name).replace(ENDING, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Whether his question itself names this thing: "Budget 2023 or Budget 2024?" and there it is. */
function namedIn(question, title) {
  const name = bare(title);
  return name.length >= 4 && ` ${straight(question).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `.includes(` ${name} `);
}

module.exports = { wanted, quoted, straight, signAddress, sameSite, CHECKOUT, SIGN_LINK, about, bare, namedIn, SIGN_TITLE, CHECK_TITLE, CODE_FIELD, PAID, INSTALLER, ENDING };
