'use strict';
// What a browser calls its private windows, in many languages, and where it says so. Rewind, tutorials, the marks and the
// worker that asks Windows all read it from here. A page may well be called "Inkognito" too: only what the browser says of
// its own window counts, which is what stands beside its name in the title, or what a part of the frame around the page says.
const LETTER = '[\\p{L}\\p{N}]', END = `(?!${LETTER})`;

// More than one word, or a word that means nothing else.
const PHRASES = [
  'in(?:c|k)ognit[oóa]\\p{L}*', 'inc[oóò]gnit\\p{L}*', 'inprivate', // these are in compounds as well: "Inkognitofenster"
  `(?:private (?:browsing|window|tab|mode|session)|guest (?:mode|window))${END}`,
  `(?:private[sr]? (?:fenster|modus|surfen|browsen|browser-?modus|tab)|privatmodus)${END}`,
  `(?:(?:navigation|fenêtre|session) privée?|(?:onglet|mode) privé)${END}`,
  `(?:(?:navegación|ventana|pestaña) privada|modo privado)${END}`,
  `(?:(?:navegação|janela|guia|separador) (?:privad[ao]|privativ[ao]|an[ôó]nim[ao]))${END}`,
  `(?:(?:navigazione|finestra|scheda) (?:anonima|privata))${END}`,
  `(?:priv[ée]-?(?:navigatie|venster|tabblad|modus)|priv[ée] (?:navigatie|venster|tabblad|modus|browsen))${END}`,
  '(?:tryb prywatny|okno prywatne|prywatne okno|przeglądanie prywatne|prywatne przeglądanie)',
  `(?:privat[at]? (?:surfning|fönster|läge|browsing|vindue|tilstand|nettlesing|vindu|modus|flik|fane))${END}`,
  '(?:yksityi\\p{L}+ (?:selau|ikkuna|välileh)\\p{L}*)', '(?:privát (?:böngészés|ablak|lap)\\p{L}*)',
  '(?:anonymn[íéý] (?:režim|okn|prohlíž|panel|prehliad|kart)\\p{L}*|(?:soukrom|súkromn)[éý] (?:prohlíž|okn|prehliad|panel|režim)\\p{L}*)',
  '(?:navigare privată|fereastră privată)', `(?:gizli (?:gezinti|pencere|sekme|mod|göz atma))\\p{L}*`,
  '(?:(?:ανώνυμη|ιδιωτική) περιήγηση|ιδιωτικό παράθυρο|(?:κατάσταση|παράθυρο|καρτέλα) ανώνυμης περιήγησης)',
  'инкогнито', '(?:приватн\\p{L}+ (?:просмотр|окн|режим|вкладк|перегляд|вікн)\\p{L}*)', '(?:анонімн\\p{L}+ (?:перегляд|вікн|режим|вкладк)\\p{L}*)', 'поверително сърфиране',
  '(?:التصفح المتخفي|التصفح الخاص|نافذة خاصة|وضع التخفي)', '(?:גלישה בסתר|גלישה פרטית|חלון פרטי)',
  '(?:ẩn danh|duyệt web riêng tư|cửa sổ riêng tư)', '(?:jendela|tab|mode|penjelajahan) (?:samaran|penyamaran|pribadi)',
];
// Written without spaces between words, so that nothing can be asked of what stands before and after them.
const SIGNS = ['シークレット', 'プライベート(?:ブラウジング|ウィンドウ|ウインドウ|タブ|モード)', '시크릿', '사생활 보호', '无痕', '無痕', '隐身', '隐私(?:浏览|窗口)', '隱私(?:瀏覽|視窗)', 'ไม่ระบุตัวตน', 'การเรียกดูแบบส่วนตัว', 'गुप्त (?:मोड|विंडो|टैब)', 'निजी ब्राउज़िंग'];
const MARK = `(?:(?<!${LETTER})(?:${PHRASES.join('|')})|${SIGNS.join('|')})`;
// By itself such a word is a mark only where nothing else stands: on the sign of the window, or in brackets.
const ALONE = '(?:private|privat|privé|privée|privado|privada|privato|privata|prywatne|gizli|приватный|приватне|anonymní|samaran|गुप्त|tor)';

const HAS = new RegExp(MARK, 'iu');
const ONLY = new RegExp(`^[^\\p{L}\\p{N}]*${ALONE}[^\\p{L}\\p{N}]*\\d*[^\\p{L}\\p{N}]*$`, 'iu');
const BRACKETS = new RegExp(`[(\\[（]\\s*${ALONE}\\s*[)\\]）]`, 'iu');
// The page of a new tab says it as well, in the words of the browser: "Neuer Inkognito-Tab".
const NEW = new RegExp(`^(?:(?:new|neue[rs]?|nouve(?:l|lle|au)|nuev[oa]|nuov[oa]|nov[oaáéý]|nieuwe?|now[aey]|nytt?|uusi|új|yeni|нов\\p{L}+|thẻ)(?!${LETTER})|新しい|新增|新|打开新的|새)[^]{0,18}?${MARK}[^]{0,10}$`, 'iu');
const BROWSER = /(?<!\p{L})(?:google chrome|chromium|microsoft\s*edge|mozilla firefox|firefox|brave|vivaldi|opera|tor browser|mullvad browser)(?!\p{L})/iu;
const ALWAYS = /(?<!\p{L})(?:tor|mullvad) browser(?!\p{L})/iu; // each of their windows is one

const plain = (s) => String(s ?? '').normalize('NFC').replace(/[\u200b-\u200f\u2060\ufeff]/g, '').replace(/\s+/g, ' ').trim();

/**
 * Whether the browser says in the title of its window that it is a private one. What the page is called does not count.
 * Chrome says it only to those who ask Windows, as "Page - Google Chrome (Inkognito)"; Edge writes it before its name, Firefox behind.
 */
function ownMark(title) {
  const all = plain(title), parts = all.split(/\s[-–—]\s/), at = parts.findLastIndex((p) => BROWSER.test(p));
  if (NEW.test(at > 0 ? parts[0] : all)) return true;
  // Behind the browser's name there is at most a profile. "Firefox.docx - Word" is no window of Firefox.
  if (at < 0 || at < parts.length - 2 || (at === 0 && parts.length > 1)) return false;
  const own = parts.slice(at).join(' - ');
  if (ALWAYS.test(own) || HAS.test(own) || BRACKETS.test(own)) return true;
  if (!/edge/i.test(parts[at])) return false;
  // "Page - [InPrivate] - Microsoft Edge", where a profile can stand as well.
  return parts.slice(Math.max(0, at - 1), at).some((p) => /^\[?\s*inprivate\s*\]?$/i.test(p));
}

/** Whether a part of the frame around the page, such as the sign of the profile, says that the window is private. */
const signMark = (name) => {
  const s = plain(name);
  return HAS.test(s) || ONLY.test(s);
};

const TAB = 50019, WINDOW = 50032, FIREFOX_SIGN = /^private-browsing-indicator/i;
/**
 * The same for one thing in a window as UI Automation tells of it. @param r { type, name, id, cls, w, bottom: whether it lies above the page }
 * A tab and a bookmark carry the name of a page, which may be about anything.
 */
function saysPrivate({ type, name = '', id = '', cls = '', w = 1, above = true }) {
  if (type === WINDOW) return ownMark(name);
  if (type === TAB) return ownMark(name);
  if (!above || !(w > 0) || /bookmark/i.test(cls)) return false;
  return FIREFOX_SIGN.test(id) || signMark(name);
}

module.exports = { ownMark, signMark, saysPrivate };
