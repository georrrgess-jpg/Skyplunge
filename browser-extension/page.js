// Injected only into an approved top-level document, in the extension's isolated world.
// Its only persistent state is the short-lived list of actual nodes for the last read.
'use strict';

function inPage(request) {
  const { op, origin, url, doc, ref, direction } = request;
  const stale = { code: 'STALE', error: 'The page changed. Ask Bob to read it again.' };
  const denied = { code: 'BLOCKED', error: 'That control is private or unavailable.' };
  const { hand, wide, value: filling } = request; // a private site added by hand; "All sites" is on
  if (window !== window.top || origin !== location.origin || url !== location.href || !doc ||
      location.protocol !== 'https:' || !document.body || document.contentType !== 'text/html') return stale;

  const key = Symbol.for('bob.browser.current');
  const prior = globalThis[key];
  const runtime = globalThis.browser?.runtime || globalThis.chrome?.runtime;
  function visibleFrame(el) {
    if (!el?.isConnected || getComputedStyle(el).opacity !== '1') return false;
    const { right, bottom } = el.getBoundingClientRect();
    return document.elementFromPoint(1, 1) === el && document.elementFromPoint(right - 2, bottom - 2) === el;
  }
  // `lines`: the ends of lines stay, so that one fact of a page can be asked for without the rest of it.
  const clean = (s, max = 180, lines = false) => String(s || '').slice(0, max * 2)
    .replace(/[\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, '')
    .replace(lines ? /[^\S\n]+|[^\P{Cc}\n]+/gu : /[\s\p{Cc}]+/gu, ' ').replace(/ *\n[\n ]*/g, '\n').trim().replace(/<<</g, '‹‹‹').replace(/>>>/g, '›››')
    .replace(/\b(?:\d[ \n-]?){13,19}\b/g, '[private]')
    .replace(/\b(password|passcode|verification code|one.time code|api key|access token)\s*[:=]\s*\S+/gi, '$1 [private]')
    .slice(0, max);

  // Skip entire subtrees before looking for words. In particular, even the initial
  // text inside a textarea or a rich editor is not part of the page report.
  const skip = 'script,style,template,noscript,iframe,object,embed,svg,canvas,video,audio,option,[hidden],[inert],[aria-hidden="true"]';
  const edit = 'input,select,textarea,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="searchbox"]';
  const roots = [document];
  let count = 0;
  for (const root of roots) {
    for (const node of root.querySelectorAll('*')) {
      if (++count > 50000 || roots.length > 500) return denied;
      if (node.shadowRoot && !node.closest(skip + ',' + edit)) roots.push(node.shadowRoot);
    }
  }
  const all = (selector) => roots.flatMap((root) => Array.from(root.querySelectorAll(selector)));
  function visible(el) {
    if (!el?.isConnected || el.closest(skip) || el.parentElement?.closest(edit)) return false;
    if (el.checkVisibility && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && r.right + scrollX > 0 && r.bottom + scrollY > 0;
  }

  // Which piece of the page a text stands in. Two of them are two lines, two cells of a row are one with a dot between.
  const boxes = new Map();
  function boxOf(el) {
    const known = boxes.get(el);
    if (known) return known;
    let at = el;
    while (at.parentElement && /^(?:inline|contents|ruby)/.test(getComputedStyle(at).display)) at = at.parentElement;
    const cell = at.closest('td,th,[role=cell],[role=gridcell]'), box = { at, row: cell?.closest('tr,[role=row]') };
    boxes.set(el, box);
    return box;
  }
  function words(el, max = 180, lines = false) {
    if (!el || el.closest?.(skip + ',' + edit)) return '';
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (node.nodeType === Node.TEXT_NODE) return NodeFilter.FILTER_ACCEPT;
        if (node.matches(skip + ',' + edit)) return NodeFilter.FILTER_REJECT;
        return visible(node) || getComputedStyle(node).display === 'contents' ? NodeFilter.FILTER_SKIP : NodeFilter.FILTER_REJECT;
      },
    });
    let node, text = '', seen = 0, last = null;
    while ((node = walker.nextNode()) && seen++ < 12000 && text.length < max * 2) {
      if (!node.nodeValue.trim()) continue;
      const box = lines && boxOf(node.parentElement);
      text += (!box || !last || box.at === last.at ? ' ' : box.row && box.row === last.row ? ' · ' : '\n') + node.nodeValue.slice(0, max * 2);
      last = box;
    }
    return clean(text, max, lines);
  }

  const sensitive = /pass(?:word|wd|code|phrase|key)|(?:^|[^a-z])(?:pwd|otp|pin|cvv\d?|cvc\d?|cv2|ssn|iban|2fa|mfa|cc|pan)(?:$|[^a-z])|one[- _]?time|(?:security|auth(?:entication)?|verification|confirmation|access|sms|backup|recovery)[- _]?(?:code|token|key)|secret|credential|credit[- _]?card|debit[- _]?card|(?:card|account|routing|social[- _]?security)[- _]?(?:num|no)|sort[- _]?code|captcha|sign[- _]?in|log[- _]?in/i;
  const privatePage = [
    /\b(?:bank|banking|credit union|debit card|checking account|savings account|bank statement|wire transfer|routing (?:no|number)|account (?:no|number|balance)|available balance|transaction history|direct deposit|iban|swift code)\b/i,
    /\b(?:checkout|pay now|pay by|make a payment|payment (?:method|information|details|card|options|amount|portal)|credit card|card (?:holder|number|no|expiry)|billing (?:address|details)|cvv\d?|cvc\d?|stripe|paypal|venmo)\b/i,
    /\b(?:health(?:care)?|patient|medical|clinical|hospital|diagnos(?:is|es)|prescriptions?|medications?|pharmacy|insurance claim|lab (?:tests?|results?)|mychart|blood pressure|treatment plan|date of birth)\b/i,
    /\b(?:passwords?|passkeys?|passphrase|security code|verification code|one.time (?:code|pin)|recovery (?:code|key)|private key|secret key|vault|password manager|credentials?|authenticator|bitwarden|dashlane|lastpass|1password)\b/i,
    /(?:^|[^\p{L}])(?:gesundheit(?:sakte)?|krankenakte|befund|diagnose|rezept|salud|historial cl[ií]nico|paciente|medicamentos|receta|diagn[oó]stico|dossier m[eé]dical|sant[eé]|ordonnance|sa[uú]de|prontu[aá]rio|cartella clinica)(?!\p{L})/iu,
    /(?:^|[^\p{L}])(?:zahlung|bezahlen|kreditkarte|kontostand|[uü]berweisung|pago|pagar|tarjeta de cr[eé]dito|paiement|carte bancaire|solde du compte|pagamento|cart[aã]o de cr[eé]dito|betaling|wachtwoord|kennwort|passwort|contrase[nñ]a|mot de passe|senha)(?!\p{L})/iu,
    /病历|病歷|医疗|醫療|診断|診療|健康|处方|處方|银行卡|銀行|银行|支付|付款|支払い|信用卡|密码|密碼|パスワード|парол[ья]|плат[её]ж|история болезни|كلمة المرور|الدفع|السجل الطبي/i,
  ];
  const foreign = privatePage.slice(4);
  // Words that private pages use for what they hold or do. One word like "health" or "bank" stands in the menu of any
  // newspaper, and "PayPal" at the foot of any shop, so on a page with much else on it these decide.
  const telling = /\b(?:account (?:number|no|balance|statement|details|summary)|(?:available|current|closing|opening) balance|bank(?:ing)? (?:statement|transfer|account|details)|online banking|(?:transaction|payment) history|recent transactions|wire transfer|routing (?:number|no)|sort code|(?:savings|checking|current) account|direct deposit|iban|swift code|credit (?:card|limit)|debit card|card (?:number|no|holder|details|expiry)|expiry date|cvv\d?|cvc\d?|pay now|payment (?:method|information|details|card|options|amount|portal)s?|make a payment|billing (?:address|details|information)|checkout|medical (?:records?|history)|patient (?:portal|id|name|record|number)|lab (?:tests?|results?)|test results|prescriptions?|medications?|diagnos(?:is|es)|blood pressure|treatment plan|date of birth|insurance claim|health records?|passwords?|passkeys?|passphrase|security code|verification code|one time (?:code|pin)|recovery (?:code|key)|private key|secret key|vault|social security number|passport (?:number|no)|(?:driving|driver.?s?) licen[cs]e number|national insurance number|national id|tax (?:return|id))\b/gi;
  // The same with the thing itself beside it.
  const value = '(?: ?[:#.]| is)? ?(?=[a-z]*\\d)[a-z\\d*•x]{3,}';
  const holding = new RegExp('\\b(?:' + [
    '(?:account|routing|card|member|policy|patient|claim|passport|licen[cs]e|record) (?:number|num|no|id)' + value,
    '(?:account|available|current|closing|opening|outstanding|statement) balance.{0,40}?\\d[\\d,. ]*',
    'date of birth.{0,12}\\d', 'iban ?:? ?[a-z]{2}\\d{2}', '(?:kontostand|kontonummer|saldo|solde).{0,24}\\d',
    '(?:verification|security|one time|recovery|backup) codes?(?: ?:| is) ?[a-z\\d]{4,}',
    '(?:diagnosis|prescribed|medication|dosage) ?: ?\\S',
  ].join('|') + ')', 'i');
  const normal = (s) => String(s || '').normalize('NFKC').replace(/[\p{Cf}]/gu, '').replace(/[\s_-]+/g, ' ');
  const privateWords = (s) => privatePage.some((pattern) => pattern.test(s));
  const tells = (s) => s.search(telling) >= 0 || foreign.some((pattern) => pattern.test(s));
  function privateControl(el) {
    if (el.matches('input[type=password],input[type=hidden],input[type=file]')) return true;
    const info = ['id', 'name', 'autocomplete', 'aria-label', 'title', 'placeholder', 'data-placeholder', 'data-testid']
      .map((k) => el.getAttribute(k)).join(' ');
    return sensitive.test(normal(info)) || /^(?:disc|circle|square)$/.test(getComputedStyle(el).webkitTextSecurity);
  }

  // Fields count when a person could see them. Many pages carry a sign-in box that is not open.
  function shown(el, wide = 1, high = 1) {
    if (!el.isConnected || (el.checkVisibility && !el.checkVisibility({ checkVisibilityCSS: true }))) return false;
    const r = el.getBoundingClientRect();
    return r.width > wide && r.height > high && r.right + scrollX > 0 && r.bottom + scrollY > 0;
  }

  // An approved host can show an account statement or a sign-in view under an
  // ordinary address. Test the live document before every read AND every action.
  // No private field value or report is read in order to decide this.
  // Returns 'field' for a page where a password, a card or a code is typed, 'words' for one that is private otherwise.
  function restricted() {
    let verdict = '';
    if (all('input[type=password i],[autocomplete~="one-time-code" i],[autocomplete*="password" i],[autocomplete*="cc-" i]').some((el) => shown(el))) return 'field';
    const texts = roots.map((root) => (root === document ? document.title + ' ' + document.body.innerText : root.textContent));
    if (texts.some((text) => text.length > 1000000)) return 'field';
    const text = normal(texts.join(' ')), small = text.length < 700;
    for (const el of all(edit)) {
      if (el.matches('input[type=hidden],input[type=file],input[type=button],input[type=submit],input[type=reset]') || !shown(el)) continue;
      const fields = normal([el.id, el.getAttribute('name'), el.getAttribute('aria-label'), el.getAttribute('placeholder')].join(' '));
      if (privateControl(el) || sensitive.test(words(el.labels?.[0]))) return 'field';
      if (tells(fields) || (small && privateWords(fields))) verdict = 'words';
    }
    // What stands in a frame cannot be looked at, so its name and its address have to do. Badges against robots are no such frame.
    const badge = /^https:\/\/(?:accounts\.google\.com\/gsi\/|(?:www\.)?(?:google\.com|recaptcha\.net)\/recaptcha\/|challenges\.cloudflare\.com\/|[a-z0-9.-]*hcaptcha\.com\/)/i;
    // Card boxes and bank sign-ins of other companies. Their addresses do not always say what is typed there.
    const pays = /(?:^|\.)(?:squarecdn\.com|squareup\.com|squareupsandbox\.com|braintreegateway\.com|braintree-api\.com|authorize\.net|plaid\.com|spreedly\.com|adyen\.com|worldpay\.com|cybersource\.com)$/i;
    for (const el of all('iframe,form')) {
      const inner = el.matches('iframe'), src = inner ? el.src : el.getAttribute('action') || '';
      if (!shown(el, inner ? 40 : 1, inner ? 20 : 1) || badge.test(src)) continue;
      const place = URL.canParse(src, location.href) ? new URL(src, location.href) : null;
      if (inner && place && pays.test(place.hostname)) return 'field';
      const details = normal([el.id, el.getAttribute('name'), el.getAttribute('title'), el.getAttribute('aria-label'),
        place && (place.host === location.host ? '' : place.host) + place.pathname].join(' '));
      if (sensitive.test(details) || tells(details) || /checkout|billing|payment|banking/i.test(details)) {
        if (inner) return 'field';
        verdict = 'words';
      }
    }
    if (verdict) return verdict;
    if (small ? privateWords(text) : holding.test(text)) return 'words';
    // Menus and the foot of a page say what else there is, not what this page is.
    const beside = all('nav,header,footer,aside,[role=navigation],[role=banner],[role=contentinfo],[role=complementary]')
      .filter((el) => !el.parentElement?.closest('nav,header,footer,aside,main,article,form,dialog,[role=main],[role=dialog]'));
    const aside = (el) => beside.some((part) => part.contains(el));
    let main = text;
    for (const part of beside) {
      const said = normal(part.innerText).trim();
      if (said) main = main.replace(said, () => ' ');
    }
    for (const el of all('h1,h2,h3,legend,caption,th,[role=heading],[role=columnheader]').slice(0, 400)) {
      if (aside(el) || !shown(el)) continue;
      const said = normal(el.innerText || el.textContent).trim();
      if (!said || said.split(' ').length > 6) continue;
      if (tells(said) || /^patients?$/i.test(said) || (el.matches('h1,legend,caption') && privateWords(said))) return 'words';
    }
    const found = new Set([telling, ...foreign.map((p) => new RegExp(p.source, 'g' + p.flags))]
      .flatMap((pattern) => main.match(pattern) || []).map((s) => s.toLowerCase().trim().replace(/s$/, '')));
    return found.size >= (main.length > 8000 ? 5 : 3) ? 'words' : '';
  }
  const verdict = restricted();
  if (verdict === 'field' || (verdict && !hand)) {
    prior?.close();
    return { ...denied, why: verdict };
  }

  // Where a link leads can do something by being opened. Long addresses are headlines, and "order=price" sorts a list.
  const acting = /(?:^|[^a-z])(?:delete|remove|pay|order|checkout|buy|send|submit|publish|log-?out|unsubscribe)(?:[^a-z]|$)/i;
  // Words that stand in many headlines and sections count only as a whole piece: /vote?id=3, ?action=cancel, /friends/accept.
  const deeds = new RegExp('^(?:' + [
    '(?:up|down|un)?vote|(?:un|dis)?like|(?:un)?follow|(?:un)?subscribe|accept|decline|reject|approve|confirm|verify|(?:de)?activate|enable|disable|cancel|revoke|reset|renew|refund|withdraw',
    'join|leave|rsvp|sign[-_]?out|log[-_]?off|(?:un)?block|(?:un)?mute|flag|(?:un)?star|(?:un)?favou?rite|(?:un)?bookmark|donate|claim|redeem|bid|purchase|transfer|book[-_]?now|reserve',
    'trash|spam|unarchive|restore|clear|empty|destroy|drop|kill|erase|wipe|purge|deploy|execute|restart|reboot|shutdown|merge|mark[-_]?(?:all[-_]?)?(?:as[-_]?)?read|(?:add|remove)[-_]?friend',
    'loeschen|l%C3%B6schen|abmelden|kuendigen|bestellen|kaufen|bestaetigen|supprimer|deconnexion|acheter|commander|confirmer|eliminar|borrar|comprar|cerrar-sesion|confirmar|elimina|acquista|esci|verwijderen|bestel|uitloggen|excluir|sair',
  ].join('|') + ')$', 'i');
  const does = (dest) => (dest.pathname + '/' + dest.search.replace(/\b(?:sort_?)?order(?:_?by)?=[a-z_.-]+/gi, '') + dest.hash.replace(/^#!?\//, '/')).split(/[/?&=]+/)
    .some((piece) => deeds.test(piece) || (acting.test(piece) && piece.split(/[^\p{L}\p{N}]+/u).length < 5));
  // What the page's own framework sends when such a thing is pressed, whatever it looks like.
  const SENDS = '[data-method]:not([data-method=get i]),[data-turbo-method]:not([data-turbo-method=get i]),[data-confirm],[data-turbo-confirm],[hx-post],[hx-put],[hx-patch],[hx-delete],[hx-confirm]';
  /** Links that lead nowhere are buttons in disguise: what they do is up to the page. */
  function leads(el) {
    if (!el.matches('a[href]')) return false;
    const to = el.getAttribute('href').trim();
    if (!to || to === '#' || to === location.href) return false;
    if (!to.startsWith('#') || /^#!?\//.test(to)) return true;
    let id = to.slice(1);
    try { id = decodeURIComponent(id); } catch { /* as it stands */ }
    return id === 'top' || !!el.getRootNode().getElementById(id) || document.getElementsByName(id).length > 0;
  }
  const LOOKS = 'input[type=search],[role=searchbox],input[name=q],input[name=query],input[name=search],input[name=keyword],input[name=keywords],input[name=search_query]';
  /** A box that only looks something up: Enter in it or its button changes nothing for anybody. */
  function searches(form, el) {
    if (!form) return el.matches(LOOKS);
    const boxes = [...form.elements].filter((box) => box.matches('input,textarea,select') && !box.matches('input[type=hidden],input[type=submit],input[type=button],input[type=reset]') && shown(box));
    return boxes.length <= 3 && !boxes.some((box) => box.matches('textarea,input[type=email],input[type=tel],input[type=file]')) &&
      form.getAttribute('method')?.toLowerCase() !== 'post' && !form.matches(SENDS) && !(URL.canParse(form.action) && does(new URL(form.action))) && boxes.some((box) => box.matches(LOOKS));
  }

  function describe(el) {
    if (!visible(el) || privateControl(el) || el.matches(':disabled,[readonly]') ||
        el.closest('[aria-disabled=true],[aria-readonly=true]')) return null;
    const form = el.form || el.closest('form');
    if (form && [...form.elements].some((box) => box.type !== 'hidden' && privateControl(box))) return null;
    const aria = el.getAttribute('role');
    const type = el.type;
    let role = 'button';
    if (el.matches('a[href],[role=link]')) role = leads(el) ? 'link' : 'button';
    else if (el.matches('input[type=checkbox],[role=checkbox],[role=switch]')) role = 'checkbox';
    else if (el.matches('input[type=radio],[role=radio]')) role = 'radio';
    else if (el.matches('select')) role = 'combobox';
    else if (el.matches('input[type=range]')) role = 'textbox';
    else if (el.matches('textarea') || el.isContentEditable ||
        (el.matches('input') && /^(text|search|email|tel|url|number|date|time|month|week|datetime-local)$/.test(type))) role = 'textbox';
    else if (el.matches('input') && !/^(button|submit)$/.test(type)) return null;
    const labeled = (el.getAttribute('aria-labelledby') || '').split(/\s+/).slice(0, 6)
      .map((id) => id && words(el.getRootNode().getElementById(id))).join(' ').trim();
    const seen = words(el);
    let name = clean(labeled || el.getAttribute('aria-label') || words(el.labels?.[0]) || seen ||
      el.getAttribute('placeholder') || el.getAttribute('title') || el.querySelector('img[alt]')?.alt ||
      (el.matches('input[type=button],input[type=submit]') && el.getAttribute('value')) || el.getAttribute('name') ||
      (type === 'submit' && 'Submit'));
    if (seen && name !== seen && !/^[›»→>]$/.test(seen)) name = clean(seen + ' (' + name + ')');
    if (!name || sensitive.test(name)) return null;
    const link = el.closest('a[href]');
    const action = form && (el.hasAttribute('formaction') ? el.formAction : form.action);
    const href = link?.href || action || '';
    // Do not open another site, launch an app, download or switch the user's tab.
    // A link meant for a new tab opens in this one, see the press below. Only "All sites" lets a link lead to another site.
    if (link?.hasAttribute('download') || link?.hasAttribute('ping') ||
        (!link && [form?.target, el.formTarget, document.querySelector('base[target]')?.target].some((target) => target && target !== '_self'))) return null;
    let to = '', act = '';
    if (href) {
      const dest = URL.canParse(href) && new URL(href);
      if (!dest || dest.protocol !== 'https:' || dest.username || dest.password ||
          /password|checkout|payment|billing|sign[-_]?in|log[-_]?in|oauth/i.test(dest.pathname)) return null;
      if (dest.origin !== origin) {
        if (!wide || !link || dest.port) return null;
        to = dest.origin;
      }
      if (link && does(dest)) act = 'address';
    }
    if (el.closest(SENDS)) act = link ? 'address' : 'submit';
    // Bob asks before he presses these, whatever they are called.
    if (el.matches('[role=switch]') || el.closest('[role=switch]')) act = 'switch';
    else if (role === 'button' && form && /^(?:submit|image)$/.test(type) && !searches(form, el)) act = 'submit';
    else if (role === 'textbox' && !el.isContentEditable && el.matches('input') && searches(form, el)) act = 'search';
    // The page says of these that they only open something in it, or that they look something up.
    const opens = role === 'button' && !act && (el.matches('summary,[role=tab],[aria-expanded],[aria-haspopup]:not([aria-haspopup=false])') ||
      (!!form && /^(?:submit|image)$/.test(type)));
    // Keep full addresses and form details inside the isolated world. A changed
    // node, destination, label or kind invalidates even an approved reference.
    const identity = JSON.stringify([role, name, type, aria, el.id, el.getAttribute('name'), href, el.getAttribute('aria-controls'),
      el.getAttribute('formmethod'), form?.method, el.checked, el.getAttribute('aria-checked'), seen, act, opens]);
    return { el, role, name, identity, act, to, link, opens };
  }
  // ------------------------------------------------ what helps to tell one control from another, and to fill it well ---
  const CHOICES = '[role=option],[role=treeitem],[role=menuitemradio],[role=menuitemcheckbox],[role=gridcell]';
  const tells01 = (el, ...names) => names.map((n) => el.getAttribute(n)).find((v) => v === 'true' || v === 'false');
  const filled = (el) => !!(el.isContentEditable ? el.textContent.trim() : el.value);
  /** What Bob may know of a control beside its name. Never what is written in it, only that something is. */
  function facts({ el, role, act }) {
    const out = {}, on = 'checked' in el && /^(?:checkbox|radio)$/.test(el.type) ? String(el.checked) : tells01(el, 'aria-checked');
    if (['checkbox', 'radio'].includes(role) || el.matches('[role=menuitemradio],[role=menuitemcheckbox]')) out.on = on === 'true';
    else if (tells01(el, 'aria-selected', 'aria-pressed') === 'true') out.on = true;
    if (el.hasAttribute('aria-expanded')) out.open = el.getAttribute('aria-expanded') === 'true';
    if (el.matches(CHOICES)) out.pick = true;
    if (role === 'button' && el.matches('[role=combobox],[aria-haspopup=listbox]')) out.picks = true;
    if (role !== 'textbox') return out;
    if (el.matches('input') && /^(?:number|date|time|month|week|datetime-local|range)$/.test(el.type)) out.kind = el.type;
    else if (el.matches('textarea') || (el.isContentEditable && el.getAttribute('aria-multiline') !== 'false')) out.lines = true;
    const form = [el.placeholder, el.getAttribute('aria-placeholder')].find((t) => /^[dmyjat]{1,4}([./ -])[dmyjat]{1,4}\1 ?[dmyjat]{1,4}\.?$/i.test(t || ''));
    if (form) out.form = form.toLowerCase();
    if (el.matches('[role=combobox],[aria-autocomplete=list],[aria-autocomplete=both],[aria-haspopup=listbox],[list]')) out.suggests = true;
    if (filled(el) && el.type !== 'range') out.full = act === 'search' || mine.has(el) ? 'own' : true;
    return out;
  }
  const HEADS = 'h1,h2,h3,h4,h5,h6,legend,caption,summary,[role=heading],[role=rowheader],th[scope=row]';
  const short = (t) => clean(t.split('\n')[0], 60);
  /** What a piece of the page is called: by its heading, its first words, or the heading right above it. */
  function called(box, el) {
    const head = [...box.querySelectorAll(HEADS)].find((h) => !h.contains(el) && !el.contains(h) && words(h));
    if (head) return short(words(head));
    const said = box.getAttribute('aria-label') || (box.getAttribute('aria-labelledby') && words(box.getRootNode().getElementById(box.getAttribute('aria-labelledby').trim().split(/\s+/)[0])));
    if (said) return short(clean(said));
    const above = box.previousElementSibling;
    if (above && (above.matches(HEADS) || above.querySelector(HEADS))) return short(words(above));
    const own = words(el);
    for (const line of words(box, 400, true).split(/\n| · /)) if (line && line !== own && /[\p{L}\p{N}]/u.test(line)) return short(line);
    return '';
  }
  /** The largest piece around this control that holds none of the others with its name. */
  function alone(el, others) {
    let box = el;
    for (let up = el.parentElement || el.getRootNode().host; up && up !== document.body; up = up.parentElement || up.getRootNode().host) {
      if (others.some((o) => o !== el && up.contains(o))) break;
      box = up;
    }
    return box;
  }
  function places(items) {
    const groups = new Map();
    for (const item of items) groups.set(item.name, [...(groups.get(item.name) || []), item]);
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      const others = group.map((g) => g.el);
      for (const item of group) {
        item.box = alone(item.el, others);
        item.near = item.box === item.el ? '' : called(item.box, item.el);
      }
    }
  }
  const mine = prior?.mine || new WeakSet(); // boxes that Bob himself has filled: he may put his own words right

  // A Next label is not enough. Require an unambiguous association with this
  // particular table, both when reporting the pager and when pressing it.
  const pagerLabel = /^(?:go to )?(?:next|weiter|suivant|siguiente|avanti)(?: page)?\s*[›»→>]?$/i;
  function pager(el, grid) {
    if (!visible(grid) || !el.matches('button,a[href],[role=button]') || el.form || el.closest('form') ||
        el.matches('[type=submit],[form],[formaction],[aria-disabled=true]') || el.getRootNode() !== grid.getRootNode()) return false;
    if (el.href && /delete|remove|pay|order|checkout|buy|send|submit|publish|logout|unsubscribe/i.test(el.href)) return false;
    if (el.hasAttribute('aria-controls')) {
      return !!grid.id && el.getAttribute('aria-controls') === grid.id && grid.getRootNode().getElementById(grid.id) === grid;
    }
    const sibling = grid.nextElementSibling;
    return sibling === el || (sibling?.matches('nav,[role=navigation],.pagination,.pager') && sibling.contains(el));
  }

  if (op !== 'read') {
    if (!prior || prior.doc !== doc || prior.url !== url || !prior.refs ||
        Date.now() >= prior.until || !visibleFrame(prior.frame)) return stale;
    const refs = prior.refs;
    prior.refs = null;
    if (op === 'scroll' && ['up', 'down'].includes(direction)) {
      const by = (box, high) => {
        const before = box.scrollTop;
        box.scrollBy({ top: (direction === 'down' ? 1 : -1) * high * 0.8, behavior: 'instant' });
        return Math.abs(box.scrollTop - before) > 1;
      };
      if (by(document.scrollingElement || document.documentElement, innerHeight)) return { ok: true, moved: true };
      // The page itself stands still: many programs scroll in a box of their own. The largest one is what is meant.
      const inner = all('*').filter((el) => el.scrollHeight > el.clientHeight + 40 && el.clientHeight > 120 && /auto|scroll|overlay/.test(getComputedStyle(el).overflowY) && shown(el))
        .sort((a, b) => b.clientHeight * b.clientWidth - a.clientHeight * a.clientWidth).slice(0, 3);
      return { ok: true, moved: inner.some((box) => by(box, box.clientHeight)) };
    }
    if (!['click', 'fill', 'enter'].includes(op) || ![true, 'rule'].includes(request.approved) || !Number.isInteger(ref) || ref < 1) return denied;
    const was = refs[ref - 1], now = was && describe(was.el);
    if (now?.identity !== was?.identity || !now || (was.grid && !pager(was.el, was.grid)) ||
        (was.near && (!was.box.isConnected || called(was.box, was.el) !== was.near))) return stale; // a row that shows something else by now
    const { el, role, name, act, link } = now;
    // Nobody was asked about this step, so it must not be one that sends or switches something, on any page.
    if (request.approved === 'rule' && (verdict || (act && act !== 'search'))) return denied;
    if (op === 'click') {
      if (role === 'textbox' || role === 'combobox' || typeof el.click !== 'function') return denied;
      const aim = link?.getAttribute('target');
      if (link) link.target = '_self'; // Bob stays in the tab they gave him
      press(el);
      if (link && aim === null) link.removeAttribute('target');
      else if (link) link.target = aim;
      return { ok: true, name };
    }
    if (op === 'enter') {
      if (act !== 'search' || !el.value) return denied;
      if (el.form) el.form.requestSubmit();
      else for (const type of ['keydown', 'keypress', 'keyup']) {
        el.dispatchEvent(new KeyboardEvent(type, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true, composed: true }));
      }
      return { ok: true, name };
    }
    if (typeof filling !== 'string' || !filling || filling.length > 4000 || /[^\P{Cc}\n]/u.test(filling)) return denied;
    if (filling.includes('\n') && !facts(now).lines) return denied;
    // Something else stands in it. It goes only when a person said so for this very box, or when it is Bob's own.
    if (role === 'textbox' && facts(now).full === true && !(request.over === true && request.approved === true)) return { code: 'FULL', error: 'Something is written there already.' };
    const refused = { code: 'VALUE', error: 'The page did not take that.' };
    if (el.getBoundingClientRect().bottom < 0 || el.getBoundingClientRect().top > innerHeight) el.scrollIntoView({ block: 'center', behavior: 'instant' });
    if (el.type !== 'range' && !el.isContentEditable) entered(el);
    if (role === 'combobox') {
      const loose = (t) => clean(t).toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), want = loose(filling);
      const open = [...el.options].filter((o) => !o.matches(':disabled')), names = open.map((o) => loose(o.label));
      const fits = [(n, i) => clean(open[i].label) === filling, (n) => n === want, (n) => want && n.startsWith(want + ' '), (n) => want.length > 2 && (' ' + n + ' ').includes(' ' + want + ' ')]
        .map((test) => open.filter((_, i) => test(names[i], i))).find((list) => list.length);
      if (el.multiple) return denied;
      if (fits?.length !== 1) return { code: 'CHOICE', error: fits ? 'Several choices are like that.' : 'There is no such choice.' };
      el.selectedIndex = fits[0].index;
    } else if (role === 'textbox' && el.isContentEditable) {
      if (el.querySelector('input,textarea,select,[contenteditable]:not([contenteditable=false])')) return denied;
      return edits(el, filling, () => ({ ok: true, name }), refused);
    } else if (role === 'textbox' && el.matches('input,textarea')) {
      if (el.maxLength >= 0 && el.maxLength < filling.length) return refused;
      const proto = el.matches('input') ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
      const set = Object.getOwnPropertyDescriptor(proto, 'value').set, before = el.value;
      set.call(el, filling);
      if (el.value.replace(/\r\n?/g, '\n') !== filling) return set.call(el, before), refused;
      mine.add(el);
    } else return denied;
    el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return { ok: true, name };
  }

  /** Tells the page that somebody has gone into a control. The cursor itself stays where the person has it. */
  function entered(el) {
    el.dispatchEvent(new FocusEvent('focus', { composed: true }));
    el.dispatchEvent(new FocusEvent('focusin', { bubbles: true, composed: true }));
  }
  /** The way a mouse does it. Menus and lists of the large libraries open when the button goes down, not with a bare click. */
  function press(el) {
    if (el.getBoundingClientRect().bottom < 0 || el.getBoundingClientRect().top > innerHeight) el.scrollIntoView({ block: 'center', behavior: 'instant' });
    const r = el.getBoundingClientRect(), root = el.getRootNode();
    const at = { bubbles: true, cancelable: true, composed: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0 };
    const mouse = (type, more) => el.dispatchEvent(new MouseEvent(type, { ...at, detail: 1, ...more }));
    const pointer = (type, more) => el.dispatchEvent(new PointerEvent(type, { ...at, pointerId: 1, pointerType: 'mouse', isPrimary: true, ...more }));
    for (const [kind, over] of [['pointer', pointer], ['mouse', mouse]]) {
      over(kind + 'over');
      over(kind + 'enter', { bubbles: false });
      over(kind + 'move');
    }
    const goesOn = pointer('pointerdown', { buttons: 1 });
    if (goesOn && mouse('mousedown', { buttons: 1 }) && root.activeElement !== el && el.isConnected) entered(el);
    pointer('pointerup');
    if (goesOn) mouse('mouseup');
    if (el.isConnected) el.click();
  }
  /** Writes into an editor by the browser's own hand, so that the editor hears of it and keeps it. */
  async function edits(el, value, good, refused) {
    const plainly = (t) => t.replace(/[\s\u200b\ufeff]+/g, ''), there = () => plainly(el.textContent) === plainly(value), before = plainly(el.textContent);
    const all = () => {
      const range = document.createRange(), marked = getSelection();
      range.selectNodeContents(el);
      marked.removeAllRanges();
      marked.addRange(range);
    };
    const given = (text) => { const d = new DataTransfer(); d.setData('text/plain', text); return d; };
    const asEvent = (type, inputType, data) => new InputEvent(type, { inputType, data, dataTransfer: inputType === 'insertText' ? null : given(value), bubbles: true, cancelable: true, composed: true });
    // Editors keep their text elsewhere and draw it. Which of these one listens to differs, so each is tried and looked at.
    const ways = [
      () => value.split('\n').forEach((line, i) => {
        if (i) document.execCommand('insertParagraph');
        if (line) document.execCommand('insertText', false, line);
      }),
      () => value.split('\n').forEach((line, i) => {
        if (i) el.dispatchEvent(asEvent('beforeinput', 'insertParagraph', null));
        if (line) el.dispatchEvent(asEvent('beforeinput', 'insertText', line));
      }),
      () => el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: given(value), bubbles: true, cancelable: true, composed: true })),
    ];
    // An editor writes where its selection is, so for a moment it has to be there. What was marked before is put back.
    const held = getSelection(), kept = held.rangeCount && !el.contains(held.anchorNode) ? held.getRangeAt(0).cloneRange() : null;
    const back = (r) => { if (kept?.startContainer.isConnected) { held.removeAllRanges(); held.addRange(kept); } return r; };
    mine.add(el);
    for (const way of ways) {
      all();
      await new Promise((resolve) => setTimeout(resolve, 20)); // they hear of the selection a moment later
      way();
      await new Promise((resolve) => setTimeout(resolve, 80));
      if (there()) return back(good());
      if (plainly(el.textContent) !== before) break; // half of it: not to be made worse
    }
    return back(refused);
  }

  prior?.close();
  const refs = [], elements = [], tables = [];
  const selectors = 'a[href],button,summary,input,textarea,select,[contenteditable=true],[contenteditable=""],[role=link],[role=button],[role=tab],[role=menuitem],[role=checkbox],[role=switch],[role=radio],[role=combobox],[role=option],[role=menuitemradio],[role=menuitemcheckbox],[role=treeitem],[role=gridcell][tabindex],[role=gridcell][aria-selected]';
  let found = [];
  for (const el of all(selectors).slice(0, 3000)) {
    // A cell or an entry around a real control is the same thing twice, and the control is the one to press.
    if (el.matches('[role=gridcell],[role=treeitem],[role=option]') && el.querySelector('a[href],button,input,[role=button]')) continue;
    const item = describe(el);
    if (item) found.push(item);
  }
  if (found.length > 250) {
    // What is on top comes first, then what can be done, and of the links those in view.
    const rank = ({ el, role }) => {
      if (el.closest('dialog,[role=dialog],[role=menu],[role=listbox]')) return 0;
      const r = el.getBoundingClientRect(), near = r.bottom > -innerHeight / 2 && r.top < innerHeight * 1.5;
      return (role === 'link' ? 2 : 1) + (near ? 0 : 2);
    };
    const keep = new Set(found.map((item, i) => [rank(item), i, item]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, 250).map((v) => v[2]));
    found = found.filter((item) => keep.has(item));
  }
  places(found);
  // For a control that has its name alone: the row or the heading it stands under, so that "X in Y" can be checked there too.
  const heads = all(HEADS).filter((h) => visible(h) && words(h)).slice(0, 400);
  const under = (el) => {
    const row = el.closest('tr,[role=row]'), first = row && !row.querySelector('th[scope=col]') && [...row.querySelectorAll('td,th,[role=cell],[role=gridcell],[role=rowheader]')].find((c) => !c.contains(el) && words(c));
    if (first) return short(words(first));
    let near = null;
    for (const h of heads) if (h !== el && !h.contains(el) && h.getRootNode() === el.getRootNode() && h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) near = h;
    return near ? short(words(near)) : '';
  };
  for (const item of found) if (!item.near) item.area = under(item.el);
  for (const item of found) {
    elements.push({ ref: refs.push(item), role: item.role, name: item.name, ...(item.act && { act: item.act }), ...(item.opens && { opens: true }), ...(item.to && { to: item.to }),
      ...(item.near && { near: item.near }), ...(item.area && { area: item.area }), ...facts(item) });
  }
  // Greyed out by the page. Worth knowing, so that nobody looks for them anywhere else.
  const off = [...new Set(all('button:disabled,[role=button][aria-disabled=true],[role=menuitem][aria-disabled=true]').slice(0, 200)
    .filter((el) => visible(el) && !privateControl(el)).map((el) => words(el) || clean(el.getAttribute('aria-label'))).filter((n) => n && !sensitive.test(n)))].slice(0, 20);
  const candidates = refs.filter(({ role, name }) => ['link', 'button'].includes(role) && pagerLabel.test(name));
  const grids = all('table,[role=table],[role=grid]').filter(visible);
  let budget = 24000;
  for (const grid of grids.slice(0, 5)) {
    if (budget <= 0) break;
    const rows = [];
    let header = false, truncated = false;
    for (const row of grid.querySelectorAll('tr,[role=row]')) {
      if (!visible(row) || row.closest('table,[role=table],[role=grid]') !== grid) continue;
      if (rows.length === 120 || budget <= 0) {
        truncated = true;
        break;
      }
      const columns = Array.from(row.querySelectorAll('td,th,[role=cell],[role=gridcell],[role=columnheader],[role=rowheader]'))
        .filter(visible);
      const cells = columns.slice(0, 30).map((cell) => words(cell, 301));
      if (cells.length) {
        if (!rows.length) {
          const column = (cell) => cell.matches('[role=columnheader],th[scope=col],th[scope=colgroup]');
          const rowHeading = columns.some((cell) => cell.matches('[role=rowheader],th[scope=row],th[scope=rowgroup]'));
          header = !rowHeading && (columns.some(column) || columns.every((cell) => cell.matches('th')));
        }
        if (columns.length > 30 || cells.some((cell) => cell.length > 300)) truncated = true;
        rows.push(cells.map((cell) => cell.slice(0, 300)));
        budget -= cells.join(' ').length + 1;
      }
    }
    const near = candidates.filter(({ el }) => pager(el, grid));
    const next = near.length === 1 ? near[0] : null;
    const ambiguous = !next && candidates.some(({ el }) =>
      !el.hasAttribute('aria-controls') || el.getAttribute('aria-controls') === grid.id);
    if (next) next.grid = grid;
    if (rows.length) tables.push({ rows, header, truncated,
      ...(ambiguous && { ambiguous: true }), ...(next && { next: refs.indexOf(next) + 1 }) });
  }

  // The edges themselves and the Stop button are clickable. No page-wide layer
  // catches the user's other clicks. The page cannot see the capability.
  const frame = document.createElement('div');
  frame.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;pointer-events:none!important;z-index:2147483647!important';
  const shadow = frame.attachShadow({ mode: 'closed' });
  const state = { doc, url, refs, frame, mine, close, until: Date.now() + 300000 };
  globalThis[key] = state;
  const timer = setTimeout(stop, 300000);
  function close() {
    clearTimeout(timer);
    frame.remove();
    window.removeEventListener('pagehide', close);
    runtime?.onMessage?.removeListener(dismiss);
    if (globalThis[key] === state) delete globalThis[key];
  }
  function dismiss(msg) {
    if (msg?.type === 'end' && msg.doc === doc) close();
  }
  function stop() {
    close();
    runtime?.sendMessage({ type: 'stop', doc })?.catch(() => {});
  }
  // A light around the page and a small label with Bob on it. Everything is set on the parts themselves, so that
  // neither the page's styles nor its rules about styles have a say in it.
  const make = (tag, css, into = shadow) => {
    const part = document.createElement(tag);
    part.style.cssText = css;
    into.append(part);
    return part;
  };
  make('div', 'position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 26px rgba(23,108,218,.42)');
  for (const edge of ['top', 'bottom', 'left', 'right', 'button']) {
    const chip = edge === 'button', flat = ['top', 'bottom'].includes(edge);
    const part = make(chip ? 'button' : 'div', 'position:absolute;pointer-events:auto;cursor:pointer;border:0;margin:0;padding:0;' +
      (chip ? 'all:initial;position:absolute;pointer-events:auto;cursor:pointer;box-sizing:border-box;top:0;right:18px;height:32px;' +
        'display:flex;align-items:center;gap:8px;padding:0 14px 1px 9px;border-radius:0 0 13px 13px;background:#176cda;color:#fff;' +
        'font:600 13px/1 "Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;letter-spacing:.01em;white-space:nowrap;' +
        'box-shadow:0 5px 18px rgba(6,28,66,.34),inset 0 -1px 0 rgba(255,255,255,.22);transition:background-color .18s' :
        'background:linear-gradient(' + (flat ? '90deg' : '180deg') + ',#176cda,#4b9bff 50%,#176cda);' +
        edge + ':0;' + (flat ? 'left:0;width:100%;height:3px' : 'top:0;height:100%;width:3px')));
    part.title = 'Stop Bob';
    if (chip) {
      const dot = make('span', 'position:relative;flex:none;width:17px;height:17px;border-radius:50%;box-shadow:0 0 0 1.5px rgba(255,255,255,.5);' +
        'background:radial-gradient(circle at 34% 24%,rgba(255,255,255,.95),rgba(255,255,255,0) 26%),radial-gradient(circle at 30% 24%,#ffb020,#ff6a4d 54%,#ff3d9a)', part);
      for (const left of ['5px', '9.6px']) make('span', 'position:absolute;top:6px;left:' + left + ';width:2.4px;height:4.6px;border-radius:2px;background:#fff', dot);
      part.append('Stop Bob');
      part.addEventListener('pointerenter', () => { part.style.backgroundColor = '#0f56b3'; });
      part.addEventListener('pointerleave', () => { part.style.backgroundColor = '#176cda'; });
    }
    if (!prior && part.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      part.animate(chip ? [{ transform: 'translateY(-100%)' }, { transform: 'none' }] : [{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'cubic-bezier(0.22,1,0.36,1)' });
    }
    part.addEventListener('click', (event) => {
      event.stopPropagation();
      if (event.isTrusted) stop();
    });
  }
  // Over an open dialog nothing else can lie or be pressed, so there the frame goes into it.
  const dialogs = all('dialog[open]').filter((d) => d.matches(':modal')), over = dialogs.at(-1);
  (over || document.documentElement).append(frame);
  if (over && !visibleFrame(frame) && frame.showPopover) {
    frame.popover = 'manual';
    frame.showPopover();
  }
  window.addEventListener('pagehide', close, { once: true });
  runtime?.onMessage?.addListener(dismiss);
  if (!visibleFrame(frame)) {
    close();
    return denied;
  }
  let text = words(document.body, 32000, true);
  for (const root of roots.slice(1)) {
    if (text.length >= 32000) break;
    const extra = words(root, 32000 - text.length, true);
    if (extra) text += '\n' + extra;
  }
  if (globalThis[key] !== state || !visibleFrame(frame) || location.href !== url) {
    close();
    return stale;
  }
  return { title: clean(document.title), text: text.slice(0, 32000), elements, tables, able: true, ...(off.length && { off }), ...(verdict && { careful: true }) };
}

// Waits in the page until it has done what a step set off: something changes, and then nothing for a moment. It reads
// nothing out and touches nothing. A page that says it is loading gets longer.
function calmPage({ first = 350, quiet = 120, most = 2500, busy = 5000 }) {
  return new Promise((resolve) => {
    const began = performance.now(), waits = /^\W*(?:loading|searching|please wait|one moment|just a (?:moment|second)|wird geladen|laden|l[aä]dt|suche|bitte warten|einen moment|chargement|veuillez patienter|cargando|espere|caricamento|attendere|carregando|aguarde|even geduld)\b[^\n]{0,40}$/i;
    let last = 0, look = 0;
    const seen = (list) => {
      if (list.some((m) => m.type !== 'attributes' || m.oldValue !== m.target.getAttribute(m.attributeName))) last = performance.now();
    };
    const watch = new MutationObserver(seen);
    watch.observe(document, { childList: true, subtree: true, characterData: true, attributes: true, attributeOldValue: true, attributeFilter: ['aria-expanded', 'aria-hidden', 'aria-busy', 'hidden', 'open', 'disabled', 'value', 'class'] });
    const loading = () => document.readyState === 'loading' || [...document.querySelectorAll('[aria-busy=true],[role=progressbar]:not([aria-valuenow])')].slice(0, 30).some((el) => el.checkVisibility?.()) ||
      [...document.querySelectorAll('p,span,div,h1,h2,li,button,[role=status]')].slice(0, 4000).some((el) => el.childElementCount === 0 && el.textContent.length < 60 && waits.test(el.textContent.trim()) && el.checkVisibility?.());
    const check = () => {
      seen(watch.takeRecords());
      const now = performance.now(), still = now - Math.max(last, began), so = now - began;
      const over = last ? still >= quiet : so >= first;
      if (!over && so < most) return;
      if (so < busy && last && loading()) return;
      clearInterval(look);
      watch.disconnect();
      resolve({ ok: true, changed: last > 0 });
    };
    look = setInterval(check, 30);
  });
}
inPage.calm = calmPage;

if (typeof module !== 'undefined') module.exports = { inPage, calmPage };
