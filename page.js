// Injected only into an approved top-level document, in the extension's isolated world.
// Its only persistent state is the short-lived list of actual nodes for the last read.
'use strict';

function inPage(request) {
  const { op, origin, url, doc, ref, value, direction } = request;
  const stale = { code: 'STALE', error: 'The page changed. Ask Bob to read it again.' };
  const denied = { code: 'BLOCKED', error: 'That control is private or unavailable.' };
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
  const clean = (s, max = 180) => String(s || '').slice(0, max * 2)
    .replace(/[\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, '')
    .replace(/[\s\p{Cc}]+/gu, ' ').trim().replace(/<<</g, '‹‹‹').replace(/>>>/g, '›››')
    .replace(/\b(?:\d[ -]?){13,19}\b/g, '[private]')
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

  function words(el, max = 180) {
    if (!el || el.closest?.(skip + ',' + edit)) return '';
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (node.nodeType === Node.TEXT_NODE) return NodeFilter.FILTER_ACCEPT;
        if (node.matches(skip + ',' + edit)) return NodeFilter.FILTER_REJECT;
        return visible(node) || getComputedStyle(node).display === 'contents' ? NodeFilter.FILTER_SKIP : NodeFilter.FILTER_REJECT;
      },
    });
    let node, text = '', seen = 0;
    while ((node = walker.nextNode()) && seen++ < 12000 && text.length < max * 2) {
      if (node.nodeValue.trim()) text += ' ' + node.nodeValue.slice(0, max * 2);
    }
    return clean(text, max);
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
  const normal = (s) => String(s || '').normalize('NFKC').replace(/[\p{Cf}]/gu, '').replace(/[\s_-]+/g, ' ');
  const privateWords = (s) => privatePage.some((pattern) => pattern.test(s));
  function privateControl(el) {
    if (el.matches('input[type=password],input[type=hidden],input[type=file]')) return true;
    const info = ['id', 'name', 'autocomplete', 'aria-label', 'title', 'placeholder', 'data-placeholder', 'data-testid']
      .map((k) => el.getAttribute(k)).join(' ');
    return sensitive.test(normal(info)) || /^(?:disc|circle|square)$/.test(getComputedStyle(el).webkitTextSecurity);
  }

  // An approved host can show an account statement or a sign-in view under an
  // ordinary address. Test the live document before every read AND every action.
  // No private field value or report is read in order to decide this.
  function restricted() {
    if (all('input[type=password i],[autocomplete~="one-time-code" i],[autocomplete*="password" i],[autocomplete*="cc-" i]').length) return true;
    for (const el of all(edit)) {
      if (el.matches('input[type=hidden],input[type=file],input[type=button],input[type=submit],input[type=reset]')) continue;
      const fields = [el.id, el.getAttribute('name'), el.getAttribute('aria-label'), el.getAttribute('placeholder')];
      if (privateControl(el) || privateWords(normal(fields.join(' '))) || sensitive.test(words(el.labels?.[0]))) return true;
    }
    for (const el of all('iframe,form')) {
      const details = [el.id, el.getAttribute('name'), el.getAttribute('title'), el.getAttribute('aria-label'),
        el.getAttribute('src'), el.getAttribute('action')].join(' ');
      if (sensitive.test(details) || privateWords(normal(details)) || /checkout|billing|payment|banking/i.test(details)) return true;
    }
    for (const root of roots) {
      const rendered = root === document ? document.title + ' ' + document.body.innerText : root.textContent;
      if (rendered.length > 1000000 || privateWords(normal(rendered))) return true;
    }
    return false;
  }
  if (restricted()) {
    prior?.close();
    return denied;
  }

  function describe(el) {
    if (!visible(el) || privateControl(el) || el.matches(':disabled,[readonly]') ||
        el.closest('[aria-disabled=true],[aria-readonly=true]')) return null;
    const form = el.form || el.closest('form');
    if (form && [...form.elements].some((box) => box.type !== 'hidden' && privateControl(box))) return null;
    const aria = el.getAttribute('role');
    const type = el.type;
    let role = 'button';
    if (el.matches('a[href],[role=link]')) role = 'link';
    else if (el.matches('input[type=checkbox],[role=checkbox],[role=switch]')) role = 'checkbox';
    else if (el.matches('input[type=radio],[role=radio]')) role = 'radio';
    else if (el.matches('select')) role = 'combobox';
    else if (el.matches('textarea') || el.isContentEditable ||
        (el.matches('input') && /^(text|search|email|tel|url|number|date|time)$/.test(type))) role = 'textbox';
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
    if (link?.hasAttribute('download') || link?.hasAttribute('ping') ||
        [link?.target, form?.target, el.formTarget, document.querySelector('base[target]')?.target]
          .some((target) => target && target !== '_self')) return null;
    if (href) {
      const dest = URL.canParse(href) && new URL(href);
      if (!dest || dest.origin !== origin || dest.protocol !== 'https:' || dest.username || dest.password ||
          /password|checkout|payment|billing|sign[-_]?in|log[-_]?in|oauth/i.test(dest.pathname)) return null;
    }
    // Keep full addresses and form details inside the isolated world. A changed
    // node, destination, label or kind invalidates even an approved reference.
    const identity = JSON.stringify([role, name, type, aria, el.id, el.getAttribute('name'), href, el.getAttribute('aria-controls'),
      el.getAttribute('formmethod'), form?.method, el.checked, el.getAttribute('aria-checked'), seen]);
    return { el, role, name, identity };
  }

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
      const before = scrollY;
      window.scrollBy({ top: (direction === 'down' ? 1 : -1) * innerHeight * 0.8, behavior: 'instant' });
      return { ok: true, moved: scrollY !== before };
    }
    if (!['click', 'fill'].includes(op) || request.approved !== true || !Number.isInteger(ref) || ref < 1) return denied;
    const was = refs[ref - 1];
    if (!was || describe(was.el)?.identity !== was.identity || (was.grid && !pager(was.el, was.grid))) return stale;
    const { el, role } = was;
    if (op === 'click') {
      if (role === 'textbox' || role === 'combobox' || typeof el.click !== 'function') return denied;
      el.click();
      return { ok: true };
    }
    if (typeof value !== 'string' || !value || value.length > 4000 || /\p{Cc}/u.test(value)) return denied;
    if (role === 'combobox') {
      const matches = [...el.options].filter((o) => !o.matches(':disabled') && clean(o.label) === value);
      if (matches.length !== 1 || el.multiple) return denied;
      el.selectedIndex = matches[0].index;
    } else if (role === 'textbox' && el.isContentEditable) {
      if (el.textContent.trim() || el.querySelector('input,textarea,select,[contenteditable]')) return denied;
      el.textContent = value;
    } else if (role === 'textbox' && el.matches('input,textarea')) {
      if (el.value || (el.maxLength >= 0 && el.maxLength < value.length)) return denied;
      const proto = el.matches('input') ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
      if (el.value !== value) return denied;
    } else return denied;
    el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return { ok: true };
  }

  prior?.close();
  const refs = [], elements = [], tables = [];
  const selectors = 'a[href],button,summary,input,textarea,select,[contenteditable=true],[contenteditable=""],[role=link],[role=button],[role=tab],[role=menuitem],[role=checkbox],[role=switch],[role=radio]';
  for (const el of all(selectors).slice(0, 1600)) {
    const item = describe(el);
    if (item) elements.push({ ref: refs.push(item), role: item.role, name: item.name });
    if (refs.length === 250) break;
  }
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
  const state = { doc, url, refs, frame, close, until: Date.now() + 300000 };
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
  for (const edge of ['top', 'bottom', 'left', 'right', 'button']) {
    const chip = edge === 'button';
    const part = document.createElement(chip ? 'button' : 'div');
    part.style.cssText = 'position:absolute;pointer-events:auto;cursor:pointer;background:#176cda;border:0;padding:0;' +
      (chip ? 'top:0;right:18px;padding:5px 11px;border-radius:0 0 8px 8px;font:bold 13px system-ui;color:white' :
        edge + ':0;' + (['top', 'bottom'].includes(edge) ? 'left:0;width:100%;height:3px' : 'top:0;height:100%;width:3px'));
    part.title = 'Stop Bob';
    if (chip) part.textContent = 'Stop Bob';
    part.addEventListener('click', (event) => {
      event.stopPropagation();
      if (event.isTrusted) stop();
    });
    shadow.append(part);
  }
  document.documentElement.append(frame);
  window.addEventListener('pagehide', close, { once: true });
  runtime?.onMessage?.addListener(dismiss);
  if (!visibleFrame(frame)) {
    close();
    return denied;
  }
  let text = words(document.body, 32000);
  for (const root of roots.slice(1)) {
    if (text.length >= 32000) break;
    const extra = words(root, 32000 - text.length);
    if (extra) text += '\n' + extra;
  }
  if (globalThis[key] !== state || !visibleFrame(frame) || location.href !== url) {
    close();
    return stale;
  }
  return { title: clean(document.title), text: text.slice(0, 32000), elements, tables };
}

if (typeof module !== 'undefined') module.exports = { inPage };
