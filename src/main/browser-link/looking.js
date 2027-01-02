'use strict';
// What the name of a control in a page tells about it: whether it only shows, turns or narrows something
// (`looks`, `turns`), or whether it sends, buys, gives away, agrees, joins, saves or removes (`decides`).
// `looks` knows a few languages and says no to everything else, so a name in any other language is asked
// about. `decides` is for the things that mostly do no harm, links and ticks, and knows more languages.
const { Opened } = require('../opening');

const whole = (list) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${list.join('|')})(?![\\p{L}\\p{N}])`, 'iu');
const all = (list) => new Opened(`^(?:${list.join('|')})$`, 'iu');

// Never harmless, wherever it stands in a name.
const HARD = [
  'buy\\w*|pay\\w*|purchas\\w*|re-?order|pre-?order|check ?out|check-(?:in|out)|check in|rent|hire|bid|bet|stake|sell|swap|redeem|claim|donat\\w*|pledge|tip|top[- ]?up|cash ?out|withdraw|deposit|transfer|convert|1-click|one[- ]click',
  'send|submit|publish|unpublish|tweet|retweet|repost|crosspost|broadcast|go live|invite|e-?mail (?:me|this)|text me|notify me|call(?: now| us)?|hang up|dial|poke',
  'apply|appl(?:y|ied) now|enrol+|register|sign(?: ?(?:in|up|out|off))?|e-?sign|log ?(?:in|out|on|off)|join|leave|quit|exit|resign|follow|unfollow|subscribe|unsubscribe|unfriend|(?:add|remove) (?:friend|contact)|rsvp|attend|become a member|go (?:pro|premium)|try (?:\\w+ )?(?:free|prime)|(?:start|begin) (?:\\w+ )*trial|upgrade|downgrade|renew',
  'upvote|downvote|vote|like|unlike|dislike|react|boost|flag|block|unblock|report (?:this|abuse|user|post|ad)|mute (?:user|account)|ban|unban|kick|suspend|snooze|rate',
  'accept|agree|consent|confirm|certify|approve|authori[sz]e|allow|grant|revoke|decline|refuse|deny|reject|i understand|understood',
  'delete|remove|erase|clear|reset|archive|unarchive|discard|trash|bin it|purge|wipe|flush|prune|destroy|terminate|drop|empty|cancel (?:my|the|your|this|order|booking|subscription|membership|account|plan|appointment)',
  'upload|attach|import|export|download|install|uninstall|sync|back ?up|restore|replace|overwrite|rename|move|save|update|change|edit|create|generate|regenerate|rotate key|new|add|set|assign|merge|squash|rebase|revert|roll ?back|fork|star|unstar|pin|unpin|resolve|reopen|mark(?: \\w+)? as|schedule|reschedule',
  'deploy|run|re-?run|execute|restart|reboot|start|stop|shut ?down|launch|activate|deactivate|enable|disable|turn (?:on|off)|unlock|lock|connect|disconnect|link account|unlink|pair|unpair|request',
];
// The same words as names of things: "View order" and "Show comments" are harmless, "Order" is not.
const THINGS = ['order|book|reserve|post|share|reply|comment|message|report|request|schedule|quote|offer|support|gift|give|trade|exchange|save the date|watch|love|heart|fund|get|issue|call|sign|review|star|download|update|edit|new|change|start|move|set'];
const ABROAD = [
  // German
  '(?:ver)?kauf(?:en|e)|bestell(?:en|ung aufgeben)|bezahlen|zahlen|überweisen|buchen|reservieren|(?:ab|ver)?senden|(?:ab|ver)schicken|(?:end\\S* )?löschen|entfernen|anwenden|übernehmen|hochladen|herunterladen|zurücksetzen|archivieren|(?:verbindung )?trennen|verbinden|bestätigen|(?:zur )?kasse|bewerben|teilen|gefällt mir|folgen|entfolgen|abonnieren|kündigen|beitreten|verlassen|abmelden|anmelden|ausloggen|einloggen|registrieren|speichern|kommentieren|blockieren|melden|einladen|annehmen|ablehnen|spenden|freigeben|aktivieren|deaktivieren|leeren|zustimmen|einverstanden|akzeptieren|veröffentlichen|posten|widerrufen|stornieren|erstellen|anlegen|hinzufügen|ändern|verstanden|abstimmen|anrufen|starten|stoppen|installieren|unterschreiben|unterzeichnen|absagen|zusagen|beantragen|anfordern|einlösen|verlängern',
  // French
  'acheter|payer|commander|passer (?:la )?commande|réserver|envoyer|supprimer|effacer|vider|appliquer|téléverser|télécharger|importer|réinitialiser|archiver|(?:se )?(?:dé)?connecter|(?:dé)?connexion|confirmer|valider|postuler|partager|j[\'’]aime|suivre|ne plus suivre|s[\'’](?:abonner|inscrire|enregistrer)|se désabonner|rejoindre|quitter|enregistrer|sauvegarder|commenter|bloquer|signaler|inviter|faire un don|donner|activer|désactiver|autoriser|accepter|j[\'’]accepte|refuser|publier|résilier|annuler (?:la|ma|mon|le)|signer|voter|appeler|créer|ajouter|modifier|installer',
  // Spanish
  'comprar|pagar|pedir|(?:realizar|tramitar|hacer) (?:el )?pedido|finalizar(?: (?:la )?compra)?|reservar|enviar|eliminar|borrar|vaciar|aplicar|subir|descargar|restablecer|archivar|(?:des)?conectar|cerrar sesión|iniciar sesión|confirmar|compartir|me gusta|seguir|dejar de seguir|suscribir(?:se|me)|suscríbete|unirse|unirme|salir|guardar|comentar|bloquear|denunciar|invitar|donar|activar|desactivar|permitir|aceptar|acepto|rechazar|inscribirse|solicitar|publicar|cancelar (?:la|mi|el)|firmar|votar|llamar|crear|añadir|agregar|modificar|registrarse|instalar|transferir',
  // Italian
  'acquista|compra|paga|ordina ora|procedi(?: \\S+){0,2}|prenota|invia|elimina|cancella|rimuovi|svuota|applica|carica|scarica|reimposta|ripristina|archivia|(?:dis)?connetti(?:ti)?|esci|conferma|condividi|mi piace|segui|smetti di seguire|iscriviti|unisciti|salva|commenta|blocca|segnala|invita|dona|attiva|disattiva|consenti|accetta|accetto|rifiuta|candidati|pubblica|disdici|annulla (?:il|la|l)|firma|vota|chiama|crea|aggiungi|modifica|accedi|registrati|installa|trasferisci',
  // Dutch
  '(?:ver)?kopen|koop|bestel(?:len)?|betalen|betaal|afrekenen|reserveren|boeken|verzenden|versturen|verstuur|verwijder(?:en)?|wissen|toepassen|uploaden|downloaden|resetten|archiveren|verbinden|verbreken|bevestig(?:en)?|delen|vind ik leuk|volgen|abonneren|opzeggen|lid worden|deelnemen|verlaten|afmelden|aanmelden|uitloggen|inloggen|registreren|opslaan|blokkeren|rapporteren|uitnodigen|doneren|activeren|toestaan|accepteren|akkoord|weigeren|plaatsen|publiceren|annuleren|ondertekenen|stemmen|bellen|aanmaken|toevoegen|wijzigen|installeren|solliciteren|overmaken',
  // Portuguese
  'finalizar|excluir|apagar|remover|carregar|baixar|redefinir|arquivar|sair|entrar|compartilhar|partilhar|curtir|gosto|inscrever(?:-se)?|participar|salvar|denunciar|convidar|doar|ativar|desativar|aceitar|aceito|concordo|recusar|assinar|ligar|adicionar|alterar|cadastrar(?:-se)?|transferir|candidatar(?:-se)?',
  // Polish, Czech and Slovak, Hungarian, Romanian
  'kup(?: teraz|uję)?|zamów|zamawiam|zapłać|wyślij|prześlij|usuń|potwierdź|zatwierdź|wyloguj(?: się)?|zaloguj(?: się)?|udostępnij|zapisz(?: się)?|akceptuję|zgadzam się|subskrybuj|obserwuj|dołącz|zarezerwuj|opublikuj|zastosuj|zarejestruj(?: się)?',
  'koupit|kúpiť|objednat|objednať|zaplatit|zaplatiť|odeslat|odoslať|smazat|zmazať|odstranit|potvrdit|potvrdiť|přihlásit(?: se)?|prihlásiť(?: sa)?|odhlásit(?: se)?|uložit|uložiť|souhlasím|súhlasím|sdílet|zdieľať|odebírat|rezervovat|zveřejnit',
  'vásárlás|megveszem|megrendel\\S*|fizetés|küldés|elküld\\S*|törlés|megerősít\\S*|mentés|belépés|bejelentkezés|kijelentkezés|elfogadom|feliratkoz\\S*|megosztás|foglalás|csatlakoz\\S*',
  'cumpără|comandă|plătește|trimite|șterge|confirmă|salvează|acceptă|sunt de acord|autentificare|deconectare|abonează-te|distribuie|rezervă|publică',
  // Turkish, Swedish, Danish and Norwegian, Finnish
  'satın al|sipariş ver|öde|gönder|sil|onayla|onaylıyorum|kaydet|paylaş|kabul (?:et|ediyorum)|giriş yap|çıkış yap|abone ol|takip et|beğen|rezervasyon yap|yükle|uygula|katıl|kayıt ol',
  'köp|beställ|betala|skicka|ta bort|radera|bekräfta|spara|dela|godkänn|acceptera|logga (?:in|ut)|prenumerera|följ|gilla|boka|gå med|publicera|avsluta',
  'køb|kjøp|bestil|bestill|betal|send inn|slet|slett|bekræft|bekreft|gem|lagre|del|accepter|godkend|godta|log(?:g)? (?:ind|inn|ud|ut)|abonner|følg|synes godt om|lik|bestil|udgiv|publiser|tilmeld|meld deg på',
  'osta|tilaa|maksa|lähetä|poista|vahvista|tallenna|jaa|hyväksy|kirjaudu(?: \\S+)?|seuraa|tykkää|varaa|liity|julkaise|rekisteröidy',
  // Russian and Ukrainian, Greek
  'купить|заказать|оплатить|отправить|удалить|подтвердить|сохранить|поделиться|применить|загрузить|сбросить|подписаться|отписаться|войти|выйти|принять|принимаю|согласен|согласна|вступить|пожертвовать|зарегистрироваться|опубликовать|голосовать|нравится|забронировать|отменить',
  'купити|замовити|сплатити|надіслати|видалити|підтвердити|зберегти|поділитися|підписатися|увійти|вийти|прийняти|зареєструватися|опублікувати|забронювати',
  'αγορά|παραγγελία|πληρωμή|αποστολή|διαγραφή|επιβεβαίωση|αποθήκευση|κοινοποίηση|αποδοχή|συμφωνώ|σύνδεση|αποσύνδεση|εγγραφή|κράτηση|δημοσίευση',
  // Arabic and Hebrew, Vietnamese and Indonesian
  'حذف|إرسال|ارسال|أرسل|شراء|اشتر|دفع|ادفع|تأكيد|حفظ|مشاركة|موافق|أوافق|قبول|تسجيل (?:الدخول|الخروج)|اشتراك|اشترك|متابعة|طلب|احجز|حجز|نشر|رفع|انضم',
  'מחק|מחיקה|שלח|שליחה|קנה|קנייה|רכישה|אשר|אישור|אני מסכים|שלם|תשלום|לתשלום|שמור|שתף|הרשם|הרשמה|התחבר|התנתק|הזמן|הזמנה|פרסם|הצטרף|עקוב',
  'gửi|xóa|xoá|mua(?: ngay)?|xác nhận|thanh toán|lưu|chia sẻ|đồng ý|đăng (?:nhập|xuất|ký|bài)|đặt (?:hàng|vé|chỗ)|theo dõi|tải lên|áp dụng|chấp nhận|tham gia',
  'kirim|hapus|beli(?: sekarang)?|konfirmasi|bayar|simpan|bagikan|setuju|masuk|keluar|daftar|pesan(?: sekarang)?|langganan|berlangganan|ikuti|unggah|terapkan|terima|gabung',
];
// Written without spaces between the words, so a part of a short name is enough.
const FAR = new RegExp([
  '送信|削除|購入|買う|支払|注文|確定|確認する|^確認$|同意|投稿|アップロード|ログアウト|ログイン|保存|適用|登録|予約|申し?込|シェア|共有|フォロー|いいね|退会|解約|承認|公開|寄付|参加',
  '发送|發送|删除|刪除|购买|購買|付款|支付|确认|確認|确定|提交|上传|上傳|发布|發佈|退出|登录|登入|登出|分享|关注|關注|儲存|适用|套用|接受|预订|預訂|下单|下單|结账|結帳|注销|订阅|訂閱|点赞|點讚|收藏|申请|申請|投票|捐款|加入',
  '삭제|보내기|전송|구매|결제|^확인$|확정|제출|업로드|로그인|로그아웃|공유|저장|동의|예약|주문|가입|탈퇴|구독|팔로우|좋아요|게시|신청|적용|투표',
  'ส่ง|ลบ|ซื้อ|ยืนยัน|ชำระ|บันทึก|แชร์|สั่งซื้อ|ยอมรับ|ตกลง|เข้าสู่ระบบ|ออกจากระบบ|สมัคร|จอง|ติดตาม',
  'भेजें|हटाएं|हटाएँ|खरीदें|ख़रीदें|पुष्टि|भुगतान|सहेजें|साझा|स्वीकार|सहमत|लॉग ?(?:इन|आउट)|सदस्यता|बुक करें',
].join('|'), 'u');

const HARD_RE = whole(HARD), THINGS_RE = whole(THINGS), ABROAD_RE = whole(ABROAD);

// The words that only show something. After one of them the rest of the name says what.
const SHOW = {
  en: '(?:show|view|see|read|browse|explore|open|compare|preview|expand|collapse|search|find|sort|filter|zoom|scroll|jump to|go (?:to|back|forward)|back to|skip|watch (?:the |this )?(?:video|trailer|clip|now|again|episode)|play|pause|learn|load|continue (?:reading|watching|browsing|shopping)|discover|look (?:up|inside)|switch to|refine|calculate|check (?:availability|prices?|dates?|stock|delivery))',
  fr: '(?:voir|afficher|montrer|lire|parcourir|découvrir|ouvrir|comparer|rechercher|chercher|trier|filtrer|en savoir|aller à|retour(?:ner)? à)',
  es: '(?:ver|mostrar|leer|explorar|descubrir|abrir|buscar|ordenar por|filtrar|ir a|volver a|más información)',
  it: '(?:vedi|visualizza|mostra|leggi|esplora|scopri|apri|confronta|cerca|ordina per|filtra|vai a|torna a)',
  nl: '(?:toon|bekijk|lees|ontdek|open|vergelijk|zoek(?:en)?|sorteer|filter|ga naar|terug naar|laat)',
  pt: '(?:ver|mostrar|exibir|ler|explorar|descobrir|abrir|comparar|buscar|pesquisar|ordenar por|filtrar|ir para|voltar para|saiba)',
  de: '(?:zeige?|mehr|zurück zu[rm]?|filtern nach|sortieren nach|suche nach)',
};
const SHOWS = new RegExp(`^(?:${Object.values(SHOW).join('|')})(?![\\p{L}\\p{N}])`, 'iu');
// In German the word that says it stands at the end.
const SHOWN = /(?:^|\s)(?:anzeigen|ansehen|anschauen|einblenden|ausblenden|aufklappen|zuklappen|ausklappen|einklappen|öffnen|vergrößern|verkleinern|vergleichen|lesen|laden|suchen|filtern|sortieren|erfahren|tonen|bekijken|lezen|weergeven|verbergen)$/iu;
// Opening one of these begins something, and an app of its own is out of Bob's sight.
// So does showing something to others.
const BEGINS = /\bbrowse(?: \w+)? (?:files?|computer|device|folders?)\b|\b(?:open|play|find|see|switch to|go to) (?:an? |my |the |your |new )*(?:\w+ )?(?:account|position|trade|ticket|dispute|case|claim|gate|door|garage|valve|app|application|file|files|camera|microphone|plan|user|money|bet|issue|pull request|discussion|thread|poll)\b|\bload (?:money|credits?|funds|balance)\b|\bswitch to .*\b(?:billing|plan|annual|yearly|monthly|business|personal|pro|premium)\b|^open to\b|\bto (?:everyone|everybody|anyone|the public|followers|friends|all users)\b|\bshow my (?:e-?mail|location|profile|name|phone|number|address|status|activity|picture)\b|\b(?:earn|on|off)$|(?:conto|cuenta|compte|konto|conta|rekening)(?!\p{L})/iu;
// "See and pay": what comes after such a word is a second thing.
const JOINS = /[,;&+|/]|\s[-–—·]\s|(?<!\p{L})(?:and|then|und|et|y|e|en|ou|or|oder)(?!\p{L})/iu;

const CLOSED = '(?: (?:the |this )?(?:dialog(?:ue)?|menu|window|pop-?up|banner|panel|search|modal|message|notification|notice|alert|ad|advert|video|player|sidebar|side ?bar|drawer|navigation|filters?|map|gallery|image|preview|tooltip|overlay|box|toast|tour|cookie \\w+))?';
const LEAF = '(?: (?:page|slide|image|photo|picture|month|week|day|year|decade|results?|articles?|chapter|tab|episode|item|items|track|song|video|match|section|row|set|view|\\d+))?';
const PLAIN = all([
  `close${CLOSED}|dismiss${CLOSED}|hide (?:the )?(?:details?|menu|filters?|comments?|replies|answers?|side ?bar|map|preview|less|more|options|description|results|images|captions|subtitles|chat|navigation|table of contents|contents)`,
  'no thanks|not now|maybe later|later|remind me later|skip|got it',
  '(?:show |see |view |load |read )?(?:more|less|all|fewer)|more (?:info|information|details|options|results|like this|about .{1,40})|search|find|sort|filters?|menu|main menu|home|options|overview|play|pause|replay|(?:un)?mute (?:the )?(?:video|sound|audio|ad)|(?:enter |exit )?full ?screen|captions|subtitles|zoom (?:in|out)|reset zoom|today|refresh|reload|(?:list|grid|map|table|day|week|month|year|gallery|compact|satellite|street|agenda|dark|light)(?: view| mode)?',
  '(?:apply|clear|reset|remove|update|save)(?: all| the| my| these)?(?: selected| active)? (?:filters?|search(?: (?:text|terms?|box|field))?|sort(?:ing)?|zoom)|clear(?: the)? search|update (?:the )?results',
  '(?:add|move)(?: \\d+)?(?: \\w+){0,2} to(?: my| your| the| shopping){0,2} (?:cart|basket|bag|trolley|compare|comparison)|(?:increase|decrease)(?: \\w+){0,2} quantity|(?:in|zu) (?:den|die|meinen) (?:warenkorb|einkaufswagen)|ajouter au panier|añadir (?:al carrito|a la cesta)|aggiungi al carrello|in (?:de )?winkel(?:wagen|mandje)|adicionar ao carrinho',
  'schließen|menü|suche|details|mehr|weniger|nicht jetzt|später|überspringen|abspielen|vollbild|filter(?:n| zurücksetzen| anwenden)?|sortieren|weiterlesen|optionen|übersicht|heute',
  'fermer|menu|recherche|détails|plus|moins|plus tard|pas maintenant|ignorer|lire la suite|filtres|(?:appliquer|effacer|réinitialiser) les filtres|masquer(?: les)? (?:détails|filtres|commentaires)|aujourd[\'’]hui|options|lecture|plein écran|accueil',
  'cerrar|menú|búsqueda|detalles|más|menos|ahora no|más tarde|omitir|filtros|(?:aplicar|borrar|limpiar) filtros|ocultar (?:detalles|filtros|comentarios)|hoy|opciones|reproducir|pantalla completa|inicio',
  'chiudi|menù|ricerca|dettagli|altro|meno|non ora|più tardi|salta|filtri|(?:applica|cancella|rimuovi) (?:i )?filtri|nascondi (?:dettagli|filtri|commenti)|oggi|opzioni|riproduci|schermo intero',
  'sluit(?:en)?|zoeken|details|meer|minder|niet nu|overslaan|filters|filters (?:toepassen|wissen)|verberg (?:details|filters|reacties)|vandaag|opties|afspelen|volledig scherm',
  'fechar|pesquisa|detalhes|mais|agora não|mais tarde|pular|filtros|(?:aplicar|limpar) filtros|ocultar (?:detalhes|filtros|comentários)|hoje|opções|reproduzir|tela cheia',
  'x{0,3}[sml]|x{1,3}l|\\d{1,4}(?:[.,]\\d{1,2})?(?: ?(?:cm|mm|in|gb|tb|ml|kg|g|l|inch|zoll))?',
]);
// What stands on the tabs and the headings that open: the last word says what is behind it.
const NAMES = new RegExp(`^(?:\\S+ ){0,5}(?:${[
  'reviews?|ratings|comments|photos?|pictures|images|gallery|videos|map|details?|descriptions?|overview|summary|specs|specifications|features|prices?|pricing|history|results?|info|information|faqs?|questions|answers|help|contents|chapters?|sections?|options|settings|preferences|filters?|sizes?|size guide|colou?rs?|shipping|returns|ingredients|directions|instructions|schedule|timetable|agenda|calendar|statistics|stats|charts?|table|sources|references|related|news|articles|categories|brands|products|departments|menu|navigation|languages?|region|country|hours|nutrition|popular|latest|trending|featured|recommended',
  'bewertungen|kommentare|fotos|bilder|karte|beschreibung|eigenschaften|preise?|verlauf|ergebnisse|fragen|antworten|hilfe|einstellungen|größen?|farben?|versand|kategorien|avis|commentaires|carte|description|caractéristiques|prix|résultats|aide|paramètres|tailles?|couleurs?|catégories|reseñas|comentarios|mapa|descripción|características|precios?|resultados|ayuda|ajustes|tallas?|colores|categorías|recensioni|commenti|mappa|descrizione|prezzi|risultati|aiuto|impostazioni|taglie|categorie|beoordelingen|reacties|kaart|omschrijving|prijzen|resultaten|instellingen|maten|avaliações|comentários|descrição|preços|ajuda|configurações|tamanhos|categorias',
].join('|')})$`, 'iu');

const TURNS = all([
  `(?:go to )?(?:the )?(?:next|previous|prev|first|last)${LEAF}|(?:go to )?page \\d+|next step|next question|previous (?:step|question)|(?:show |load )?next \\d+(?: \\w+)?|forward|back(?:ward)?|go back`,
  '(?:nächste|vorherige|erste|letzte)(?:[rs])?(?: (?:seite|bild|woche|tag|monat|jahr))?|weiter|zurück|(?:page |diapositive |image )?(?:suivante?|précédente?)|retour|(?:página |imagen )?(?:siguiente|anterior)|volver|atrás|(?:pagina )?(?:successiv[ao]|precedente)|avanti|indietro|(?:volgende|vorige)(?: (?:pagina|week|dag|maand))?|terug|verder|(?:próxim[ao]|seguinte)(?: página)?|avançar|voltar',
]);

/** The name as it is judged: without marks at the end, the count behind it, and fixed pairs that only sound like a deed. */
const bare = (name) => String(name || '').normalize('NFC').replace(/[\s›»→>⟩▸▾▼▲‹«←<…]+$/u, '').replace(/^[\s›»→>⟩▸▾▼▲‹«←<…]+/u, '').replace(/\.{3}$/, '')
  .replace(/\b(?:share|stock) (?=prices?\b)/i, '').replace(/\bbid (?=history\b)/i, '').replace(/\bfollowing\b/i, '').replace(/\s*[([]?\d[\d.,]*k?[)\]]?$/iu, (n) => (/^\s*\d/.test(n) ? n : '')).replace(/\s+/g, ' ').trim();
/** A name can be what is seen and what is told to a screen reader: "›  (Next page)". Each has to be harmless. */
function parts(name) {
  const m = /^(.*?)\s*\(([^()]+)\)$/u.exec(String(name || '').trim());
  if (!m || /^[\d.,\s]+k?$/i.test(m[2])) return [bare(name)];
  return [bare(m[1]), bare(m[2])].filter(Boolean);
}

/** Whether it only goes on to what comes next or back. Harmless, but not where going on decides something. */
const turns = (name) => {
  const all = parts(name);
  return all.length > 0 && all.some((p) => TURNS.test(p)) && all.every((p) => TURNS.test(p) || looksOne(p));
};
function looksOne(p) {
  if (PLAIN.test(p)) return true;
  if (HARD_RE.test(p) || FAR.test(p) || BEGINS.test(p)) return false;
  const joined = JOINS.test(p);
  if (SHOWS.test(p) || SHOWN.test(p)) {
    const rest = p.replace(SHOWS, '').replace(SHOWN, '');
    // "Show comments" and "Antworten anzeigen", but not "Show and comment" or "Ansehen und bestellen".
    return !(joined && (THINGS_RE.test(rest) || ABROAD_RE.test(rest))) && !(ABROAD_RE.test(rest) && !/^\s*(?:antworten|bestellen)?\s*$/iu.test(rest));
  }
  return p.split(/ (?:&|and|und|et|y|e|en) /i).every((one) => NAMES.test(one) && !THINGS_RE.test(one.replace(/\S+$/, ''))) && !ABROAD_RE.test(p);
}
const looks = (name) => {
  const all = parts(name);
  return all.length > 0 && all.every(looksOne);
};

/**
 * Whether the words say that it does something for good or for others.
 * @param link a headline can hold any of these words, so of a link only a short name counts
 */
function decides(name, link = false) {
  const p = bare(name), short = p.split(' ').length;
  if (!/[\p{L}\p{N}]/u.test(p)) return !!p; // a heart, a thumb, a bin; arrows are gone from it already
  if (link && (short > 3 || NOUN_LINK.test(p))) return p.length < 16 && FAR.test(p);
  return HARD_RE.test(p) || ABROAD_RE.test(p) || (p.length < 16 && FAR.test(p)) || (!link && all(THINGS).test(p));
}
// Links that are called like a deed and only lead to a page.
const NOUN_LINK = /^(?:the )?(?:archives?|start|new|new in|what['’]?s new|downloads?|updates?|help|exit|bin|report|changes|import|export|(?:.* )?(?:archives?|news|page|guide|history|policy|terms|settings)|home|flag|drop|star|run|set|move|rate|tip|deposit|like new)$/i;

/** Ticks that many pages save at once: who sees it, who is told, what is paid along with it. */
const sets = (name) => /\b(?:public|private|visible|notif\w*|newsletter|marketing|e-?mails?|sms|auto\w*|two[- ]?(?:factor|step)|2fa|remember|track\w*|personali[sz]\w*|terms|conditions|insurance|protection|warranty|gift|round up|permission\w*|access|location|sync|share|admin|owner)\b|(?<!\p{L})(?:öffentlich|sichtbar|benachrichtig\w*|agb|nutzungsbedingungen|versicherung|conditions générales|términos|condiciones|termini|condizioni|voorwaarden|termos)(?!\p{L})/iu.test(name);

module.exports = { looks, turns, decides, sets };
