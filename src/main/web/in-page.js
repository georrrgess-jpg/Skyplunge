'use strict';
// The eyes and hands of the background browser. This function is sent into the
// page as text and runs there in a world of its own, so that the page can
// neither see nor change it. It turns the page into short lines, and does what
// a line with a number stands for. Nothing in it decides anything: what may be
// pressed is settled in guard.js, with the facts that about() gives.
//
// look() gives lines { h: heading level, z: 'nav' | 'dialog' | '', p: parts },
// a part being words or a thing { i, kind, label, ... } whose `i` counts for that look only.

/* global document, window, getComputedStyle, Node, MutationObserver, HTMLInputElement, HTMLTextAreaElement, HTMLSelectElement, InputEvent, Event, PointerEvent, MouseEvent */
function inPage() {
  if (globalThis.__bobPage) return;
  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'HEAD', 'LINK', 'META', 'OBJECT', 'EMBED', 'AUDIO', 'DATALIST', 'MAP']);
  const TYPED = new Set(['text', 'search', 'email', 'tel', 'url', 'number', 'password', 'date', 'time', 'datetime-local', 'month', 'week', 'color', 'range', 'file']);
  const PRESSED = new Set(['button', 'tab', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'option', 'treeitem']);
  const BLOCKS = 'p,div,h1,h2,h3,h4,h5,h6,ul,ol,li,table,section,article';
  const REAL = 'a[href],button,input:not([type=hidden]),select,textarea,[contenteditable=""],[contenteditable=true],[role=button],[role=link],[role=textbox]';
  const ROBOT = /recaptcha|hcaptcha|turnstile|challenges\.cloudflare|arkoselabs|funcaptcha|geetest|captcha-delivery/i;
  const ROBOT_WORDS = /\b(?:verify (?:that )?you(?:'re| are) (?:a )?human|are you a robot|not a robot|unusual traffic|press (?:&|and) hold|complete the (?:captcha|security check))\b/i;
  const CARD = /\b(?:card ?(?:number|no\b)|credit ?card|debit ?card|cvv|cvc|cv2|security code|iban|sort code|account number|routing number)\b/i;
  const CODE = /\b(?:one[- ]time|verification|security|authentication|confirmation|2fa|sms) ?(?:pass)?(?:code|pin)\b|\botp\b/i;
  const clean = (s) => String(s || '').replace(/[\s\u200b-\u200f\u2028-\u202e\ufeff]+/g, ' ').trim();
  let refs = [], last = performance.now(), left = -Infinity; // when the page last changed, and when it began to leave for another
  globalThis.navigation?.addEventListener('navigate', (e) => { if (!e.destination.sameDocument && e.downloadRequest === null) left = performance.now(); });
  new MutationObserver(() => (last = performance.now())).observe(document, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden', 'open', 'aria-expanded', 'disabled'] });

  // --- what can be seen -----------------------------------------------------------
  const visible = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  /** For screen readers only, or hidden from everybody: nothing that the user would see may be missed, and nothing else be read. */
  function tucked(el, cs) {
    if (cs.position !== 'absolute' && cs.position !== 'fixed') return parseFloat(cs.fontSize) < 2 && !el.children.length;
    const r = el.getBoundingClientRect();
    return (r.width <= 1 || r.height <= 1) ? cs.overflow !== 'visible' : r.right + window.scrollX < 0 || r.bottom + window.scrollY < 0;
  }
  const inside = (el) => (el.shadowRoot ? el.shadowRoot.childNodes : el.tagName === 'SLOT' && el.assignedNodes().length ? el.assignedNodes() : el.childNodes);

  // --- names ------------------------------------------------------------------------
  const byId = (el, ids) => clean((ids || '').split(/\s+/).map((id) => el.getRootNode().getElementById?.(id)?.innerText || '').join(' '));
  function words(el) {
    if (el.tagName === 'INPUT') return clean(el.value || (el.type === 'submit' ? 'Submit' : '') || el.alt);
    const text = clean(el.innerText);
    if (text) return text;
    const pic = [...el.querySelectorAll('img[alt],svg title,[aria-label]')].map((x) => clean(x.alt || x.getAttribute('aria-label') || x.textContent)).find(Boolean);
    return pic || '';
  }
  const nameOf = (el) => byId(el, el.getAttribute('aria-labelledby')) || clean(el.getAttribute('aria-label')) || words(el) || clean(el.title);
  function fieldName(el) {
    const own = byId(el, el.getAttribute('aria-labelledby')) || clean(el.getAttribute('aria-label'));
    if (own) return own;
    const label = el.labels?.[0];
    if (label) {
      const copy = label.cloneNode(true); // without what the box itself holds
      copy.querySelectorAll('select,input,textarea,script,style').forEach((x) => x.remove());
      const text = clean(copy.textContent);
      if (text) return text;
    }
    return clean(el.placeholder || el.getAttribute('data-placeholder') || el.title || el.name || el.id).replace(/[_-]+/g, ' ');
  }

  // --- what a thing is ----------------------------------------------------------------
  function kindOf(el, cs) {
    const tag = el.tagName, role = (el.getAttribute('role') || '').toLowerCase();
    if (tag === 'INPUT') {
      const type = el.type;
      if (type === 'hidden') return '';
      if (type === 'checkbox') return 'box';
      if (type === 'radio') return 'choice';
      return TYPED.has(type) ? 'field' : 'button';
    }
    if (tag === 'TEXTAREA') return 'field';
    if (tag === 'SELECT') return 'list';
    if (role === 'checkbox' || role === 'switch') return 'box';
    if (role === 'radio') return 'choice';
    if (el.isContentEditable && !el.parentElement?.isContentEditable) return 'field';
    if (['textbox', 'searchbox'].includes(role)) return 'field';
    if (tag === 'BUTTON' || tag === 'SUMMARY' || PRESSED.has(role)) return 'button';
    if (tag === 'A' && el.hasAttribute('href')) return 'link';
    if (role === 'link') return 'link';
    // Many pages make buttons out of anything. Only a hand as the pointer gives those away.
    if (cs.cursor === 'pointer' && tag !== 'LABEL' && el.parentElement && getComputedStyle(el.parentElement).cursor !== 'pointer' && !el.querySelector(REAL) && !el.closest('a[href],button,label') && clean(el.innerText)) return 'button';
    return '';
  }
  const isOn = (el) => (el.checked !== undefined ? !!el.checked : el.getAttribute('aria-checked') === 'true');
  const dead = (el) => !!el.disabled || el.getAttribute('aria-disabled') === 'true';
  const chosen = (el) => ['aria-selected', 'aria-pressed', 'aria-current'].some((a) => !['', 'false', null].includes(el.getAttribute(a)));

  function thing(el, kind) {
    const it = { i: refs.push(el) - 1, kind };
    if (dead(el)) it.off = true;
    if (kind === 'link') {
      it.label = nameOf(el);
      if (el.href && typeof el.href === 'string') it.href = el.href;
      if (chosen(el)) it.on = true;
    } else if (kind === 'button') {
      it.label = nameOf(el);
      if (chosen(el)) it.on = true;
      if (el.getAttribute('aria-expanded') === 'false') it.shut = true;
    } else if (kind === 'box' || kind === 'choice') {
      it.label = fieldName(el) || nameOf(el);
      it.on = isOn(el);
    } else if (kind === 'list') {
      it.label = fieldName(el);
      it.value = clean(el.selectedOptions[0]?.label);
      it.options = [...el.options].filter((o) => !o.disabled).slice(0, 80).map((o) => clean(o.label));
      if (el.required) it.req = true;
    } else {
      it.label = fieldName(el);
      it.type = el.type || 'text';
      it.value = it.type === 'password' ? (el.value ? '•••' : '') : clean(el.value ?? el.innerText).slice(0, 300);
      if (el.required || el.getAttribute('aria-required') === 'true') it.req = true;
      if (el.getAttribute('aria-invalid') === 'true') it.bad = true;
    }
    return it;
  }

  // --- the lines ------------------------------------------------------------------------
  let lines, line, zone, heading;
  const flush = () => {
    while (typeof line.at(-1) === 'string' && /^\s*[|·]?\s*$/.test(line.at(-1))) line.pop();
    if (line.some((p) => typeof p !== 'string' || p.trim())) lines.push({ ...(heading ? { h: heading } : {}), ...(zone ? { z: zone } : {}), p: line });
    line = [];
  };
  const put = (s) => {
    if (typeof line.at(-1) === 'string') line[line.length - 1] += s;
    else line.push(s);
  };
  /** Between two things of a row that is kept on one line. */
  const gap = (sep) => {
    const before = line.at(-1);
    if (before !== undefined && !(typeof before === 'string' && /[|·]\s*$/.test(before))) put(sep);
  };

  function walk(el, flat) {
    for (const c of inside(el)) {
      if (c.nodeType === 3) {
        const s = c.nodeValue.replace(/[\s\u200b-\u200f\u2028-\u202e\ufeff]+/g, ' ');
        if (s === ' ' ? line.length : s) put(s);
      } else if (c.nodeType === 1 && !SKIP.has(c.tagName)) element(c, flat);
    }
  }

  function element(el, flat) {
    const tag = el.tagName;
    if (tag === 'BR') return flat ? put(' ') : flush();
    const cs = getComputedStyle(el);
    if (cs.display === 'contents') return walk(el, flat);
    if (cs.display === 'none') return;
    if (!visible(el) || tucked(el, cs)) {
      // A box drawn by the page itself often hides the real one next to its label.
      if (tag === 'INPUT' && ['checkbox', 'radio'].includes(el.type) && [...(el.labels || [])].some(visible)) line.push(thing(el, kindOf(el, cs)), ' ');
      return;
    }
    if (tag === 'svg' || tag === 'SVG') return;
    if (tag === 'IMG' || tag === 'VIDEO' || tag === 'CANVAS') {
      const r = el.getBoundingClientRect(), alt = clean(el.alt || el.getAttribute('aria-label'));
      if (alt.length > 3 && r.width >= 120 && r.height >= 80 && !el.closest('a,button')) put(` (picture: ${alt.slice(0, 80)}) `);
      return;
    }
    if (tag === 'IFRAME') return void line.push({ frame: true, src: el.src || '' });
    if (tag === 'LABEL' && el.control) return void el.querySelectorAll('input,select,textarea').forEach((x) => element(x, flat));
    const kind = kindOf(el, cs);
    const block = !/^(?:inline|ruby|contents)/.test(cs.display) || cs.float !== 'none';
    const start = () => (flat ? gap(' · ') : block && flush());

    const outer = zone, role = el.getAttribute('role');
    if (['dialog', 'alertdialog'].includes(role) || el.getAttribute('aria-modal') === 'true' || (tag === 'DIALOG' && el.open) || covers(el, cs)) {
      if (!flat) flush();
      zone = 'dialog';
    } else if (!zone && (tag === 'NAV' || role === 'navigation' || tag === 'FOOTER' && !el.closest('article,main') || role === 'contentinfo')) {
      if (!flat) flush();
      zone = 'nav';
    }

    if (kind) {
      if (block || kind === 'field' || kind === 'list') start();
      const it = thing(el, kind);
      const wraps = (kind === 'link' || kind === 'button') && it.label.length > 60 && el.querySelector(BLOCKS);
      if (wraps) {
        // A whole card that can be pressed: its number first, then its lines as usual.
        line.push({ ...it, label: '', name: it.label.slice(0, 120), open: true }, ' ');
        walk(el, flat);
      } else {
        const h = !heading && el.querySelector('h1,h2,h3,h4');
        if (h && !line.length) heading = Number(h.tagName[1]);
        line.push(it);
        put(' ');
      }
      if (block && !flat) flush();
      else if (flat && block) put(' ');
      if (wraps || !flat) heading = /^H[1-6]$/.test(tag) ? heading : undefined;
      zone = outer;
      return;
    }

    if (/^H[1-6]$/.test(tag) || role === 'heading') {
      start();
      const was = heading;
      heading = Number(tag[1]) || Number(el.getAttribute('aria-level')) || 3;
      walk(el, true);
      if (!flat) flush();
      heading = was;
      zone = outer;
      return;
    }

    if (tag === 'TR' && el.cells?.length > 1 && !el.querySelector('table') && el.innerText.length < 600) {
      flush();
      [...el.cells].forEach((cell, n) => {
        if (n) put(' | ');
        walk(cell, true);
      });
      flush();
      zone = outer;
      return;
    }

    // What stands side by side in one low row reads as one line.
    const row = !flat && block && /flex|grid/.test(cs.display) && el.children.length > 1 && el.getBoundingClientRect().height <= 56 && el.innerText.length < 200;
    start();
    walk(el, flat || row);
    if (block && !flat) flush();
    zone = outer;
  }

  /** Something laid over the page, such as a cookie wall. */
  function covers(el, cs) {
    if (cs.position !== 'fixed' && !(cs.position === 'absolute' && Number(cs.zIndex) > 90)) return false;
    const r = el.getBoundingClientRect(), all = window.innerWidth * window.innerHeight;
    return all > 0 && (r.width * r.height) / all > 0.12 && r.height > 90 && r.bottom > 0 && r.top < window.innerHeight;
  }

  const robot = () => [...document.querySelectorAll('iframe')].some((f) => {
    const r = f.getBoundingClientRect();
    return ROBOT.test(f.src) && r.width > 100 && r.height > 50 && visible(f) && !f.closest('.grecaptcha-badge');
  });
  const secret = () => [...document.querySelectorAll('input[type=password]')].some(visible);

  function look() {
    refs = [];
    lines = [];
    line = [];
    zone = '';
    heading = undefined;
    if (document.body) walk(document.body, false);
    flush();
    // A picture that links to the same place as the words under it says nothing new.
    const told = new Set(lines.flatMap((l) => l.p).filter((p) => p.href && p.label).map((p) => p.href));
    for (const l of lines) l.p = l.p.filter((p) => !(p.kind === 'link' && !p.label && !p.open && (!p.href || told.has(p.href))));
    const root = document.scrollingElement || document.documentElement;
    const text = document.body?.innerText.slice(0, 3000) || '';
    return {
      url: location.href, title: clean(document.title), lines: lines.filter((l) => l.p.some((p) => (typeof p === 'string' ? /[^\s|·]/.test(p) : true))),
      y: Math.round(root.scrollTop), high: root.scrollHeight, room: window.innerHeight,
      password: secret(), robot: robot() || (text.length < 1500 && ROBOT_WORDS.test(text)),
      drawn: [...document.querySelectorAll('canvas,img,video')].some((x) => x.clientWidth * x.clientHeight > 120000),
    };
  }

  // --- doing things ------------------------------------------------------------------------
  const at = (i) => {
    const el = refs[i];
    if (!el?.isConnected) throw new Error('gone');
    return el;
  };
  const deepest = (x, y) => {
    let el = document.elementFromPoint(x, y);
    while (el?.shadowRoot) {
      const next = el.shadowRoot.elementFromPoint(x, y);
      if (!next || next === el) break;
      el = next;
    }
    return el;
  };
  const holds = (a, b) => {
    for (let n = b; n; n = n.parentNode || n.host) if (n === a) return true;
    return false;
  };

  /** What pressing or filling this would mean, as far as the page tells. */
  function about(i) {
    const el = at(i), form = el.form || el.closest('form');
    const isLink = el.tagName === 'A' && /^https?:/.test(el.href);
    const submits = !!form && ((el.tagName === 'BUTTON' && el.type === 'submit') || (el.tagName === 'INPUT' && ['submit', 'image'].includes(el.type)));
    const fields = form ? [...form.elements] : [];
    const typed = fields.filter((f) => ['INPUT', 'TEXTAREA'].includes(f.tagName) && (f.tagName === 'TEXTAREA' || ['text', 'email', 'tel', 'url', 'number', 'date', 'time'].includes(f.type)));
    const box = form || el.closest('section,article,[role=dialog],dialog') || el.parentElement;
    const near = clean(box?.innerText).slice(0, 1500);
    const names = clean([fieldName(el), el.name, el.id, el.autocomplete, el.placeholder].join(' '));
    return {
      seen: words(el), label: clean(el.getAttribute('aria-label')), value: clean(el.title), kind: kindOf(el, getComputedStyle(el)), type: el.type || '',
      href: isLink ? el.href : '', plain: isLink && !el.getAttribute('onclick') && new URL(el.href).href.replace(/#.*/, '') !== location.href.replace(/#.*/, ''),
      submits, off: dead(el),
      form: form ? { method: (form.getAttribute('method') || 'get').toLowerCase(), search: form.getAttribute('role') === 'search' || /search/i.test(`${form.id} ${form.className} ${form.action}`), secret: fields.some((f) => f.type === 'password'), card: fields.some((f) => /^cc-/.test(f.autocomplete || '') || CARD.test(`${f.name} ${f.labels ? fieldName(f) : ''}`)), typed: typed.filter((f) => f.value.trim()).length, boxes: typed.length } : null,
      searches: el.type === 'search' || el.getAttribute('role') === 'searchbox' || /^(?:q|query|search|s|keywords?|k|field-keywords|term)$/i.test(el.name || '') || /\bsearch\b/i.test(names),
      card: /^cc-/.test(el.autocomplete || '') || CARD.test(names.replace(/[_-]+/g, ' ')), code: el.autocomplete === 'one-time-code' || CODE.test(names.replace(/[_-]+/g, ' ')),
      secret: secret(), near,
    };
  }

  /** Brings it into view and says where to press, or that something lies over it. */
  function point(i) {
    const el = at(i);
    el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    const r = [...el.getClientRects()].find((q) => q.width > 1 && q.height > 1) || el.getBoundingClientRect();
    const x = r.x + r.width / 2, y = r.y + r.height / 2, hit = deepest(x, y);
    return { x, y, wide: window.innerWidth, high: window.innerHeight, clear: !!hit && x >= 0 && y >= 0 && x < window.innerWidth && y < window.innerHeight && (holds(el, hit) || holds(hit, el) && hit.contains(el) && hit.children.length === 1) };
  }

  function press(i) {
    const el = at(i), r = el.getBoundingClientRect(), all = { bubbles: true, cancelable: true, composed: true, view: window, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, button: 0 };
    el.dispatchEvent(new PointerEvent('pointerdown', { ...all, pointerId: 1, isPrimary: true, buttons: 1 }));
    el.dispatchEvent(new MouseEvent('mousedown', { ...all, buttons: 1 }));
    el.focus?.({ preventScroll: true });
    el.dispatchEvent(new PointerEvent('pointerup', { ...all, pointerId: 1, isPrimary: true }));
    el.dispatchEvent(new MouseEvent('mouseup', all));
    el.click ? el.click() : el.dispatchEvent(new MouseEvent('click', all));
    return true;
  }
  /** What a browser would tell in a little bubble that no text shows. */
  const amiss = (i) => {
    const form = refs[i]?.form || refs[i]?.closest?.('form');
    if (!form || form.noValidate || form.checkValidity()) return [];
    return [...form.elements].filter((f) => f.willValidate && !f.validity.valid).slice(0, 6).map((f) => `${fieldName(f)}: ${clean(f.validationMessage)}`);
  };

  /** Puts the cursor in, with all that is there selected. @returns whether typing will do; otherwise use set() */
  function enter(i) {
    const el = at(i);
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    el.focus({ preventScroll: true });
    if (el.isContentEditable) {
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      return true;
    }
    if (!['text', 'search', 'email', 'tel', 'url', 'number', 'textarea'].includes(el.type)) return false;
    el.select?.();
    return deepestFocus() === el;
  }
  const deepestFocus = () => {
    let a = document.activeElement;
    while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
    return a;
  };
  const holdsNow = (i) => clean(at(i).value ?? at(i).innerText);
  const tell = (el, ...events) => events.forEach((e) => el.dispatchEvent(new Event(e, { bubbles: true, composed: true })));

  function set(i, value) {
    const el = at(i);
    if (el.isContentEditable) el.textContent = value;
    else {
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement : HTMLInputElement;
      const setter = Object.getOwnPropertyDescriptor(proto.prototype, 'value')?.set;
      setter && (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') ? setter.call(el, value) : (el.value = value);
    }
    el.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, data: value, inputType: 'insertText' }));
    tell(el, 'change');
    return holdsNow(i);
  }

  const bare = (s) => clean(s).toLowerCase();
  /** @returns what is chosen now */
  function choose(i, wanted) {
    const el = at(i), want = bare(wanted);
    if (el.tagName !== 'SELECT') {
      const on = isOn(el), will = /^(?:on|yes|true|x|tick(?:ed)?|check(?:ed)?)$/.test(want) ? true : /^(?:off|no|false|untick(?:ed)?|uncheck(?:ed)?)$/.test(want) ? false : null;
      if (will === null) throw new Error('say on or off for this one');
      if (on !== will) (visible(el) ? el : [...(el.labels || [])].find(visible) || el).click();
      return isOn(el) ? 'on' : 'off';
    }
    const all = [...el.options].filter((o) => !o.disabled);
    const hit = all.find((o) => bare(o.label) === want || bare(o.value) === want) || all.find((o) => bare(o.label).startsWith(want)) || (() => {
      const some = all.filter((o) => bare(o.label).includes(want));
      return some.length === 1 ? some[0] : null;
    })();
    if (!hit) throw new Error(`there is no such choice; there are ${all.slice(0, 30).map((o) => clean(o.label)).join(', ')}`);
    if (!el.multiple) Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, hit.value);
    hit.selected = true;
    tell(el, 'input', 'change');
    return clean(hit.label);
  }

  /** Down to the end, so that lists that go on load more, or one screen up. Long lists often scroll inside a box of their own. */
  function scroll(up) {
    const root = document.scrollingElement || document.documentElement;
    const boxes = [root, ...[...document.querySelectorAll('main,div,section,ul')].filter((x) => x.scrollHeight > x.clientHeight + 200 && x.clientHeight > 250 && /auto|scroll/.test(getComputedStyle(x).overflowY))].slice(0, 4);
    for (const b of boxes) b.scrollTo({ top: up ? Math.max(0, b.scrollTop - b.clientHeight * 0.9) : b.scrollHeight, behavior: 'instant' });
    window.dispatchEvent(new Event('scroll'));
    return root.scrollHeight;
  }

  /** The words of the main part, for reading. */
  function read() {
    const main = [...document.querySelectorAll('article,main,[role=main]')].filter(visible).sort((a, b) => b.innerText.length - a.innerText.length)[0];
    const all = document.body?.innerText || '';
    const text = main && main.innerText.length > 400 && main.innerText.length > all.length * 0.25 ? main.innerText : all;
    return text.replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{2,}/g, '\n').trim().slice(0, 200000);
  }

  // --- tables and lists ---------------------------------------------------------------------
  const cellsOf = (row) => [...row.cells].map((c) => clean(c.innerText).slice(0, 300) || clean(c.querySelector('img')?.alt));
  const linkOf = (el) => {
    const a = el.matches?.('a[href]') ? el : [...el.querySelectorAll('a[href]')].sort((x, y) => clean(y.innerText).length - clean(x.innerText).length)[0];
    return a && /^https?:/.test(a.href) ? a.href : '';
  };
  function tableOf(t) {
    const rows = [...t.rows].filter((r) => visible(r) && r.cells.length > 1);
    if (rows.length < 2) return null;
    const first = rows[0], titled = [...first.cells].every((c) => c.tagName === 'TH') || !!first.closest('thead');
    const wide = Math.max(...rows.map((r) => r.cells.length));
    const names = titled ? cellsOf(first) : [];
    return { keys: Array.from({ length: wide }, (_, n) => `col ${names[n] || n}`), names, rows: (titled ? rows.slice(1) : rows).map((r) => ({ cells: cellsOf(r), href: linkOf(r) })) };
  }
  const looks = (el) => `${el.tagName}.${[...el.classList].filter((c) => !/\d|active|selected|first|last|odd|even|hover/i.test(c)).sort().slice(0, 3).join('.')}`;

  /** The pieces of words in one card, each by its way there, so that the prices of all cards end up under each other. */
  function pieces(item) {
    const out = new Map(), count = {};
    const go = (el, way) => {
      for (const c of inside(el)) {
        if (c.nodeType === 3) {
          const s = clean(c.nodeValue);
          if (!s) continue;
          const key = way;
          if (out.has(key) && c.parentElement === out.get(key).from) out.get(key).text += ` ${s}`;
          else {
            const n = (count[key] = (count[key] || 0) + 1);
            out.set(n > 1 ? `${key}#${n}` : key, { text: s, from: c.parentElement });
          }
        } else if (c.nodeType === 1 && !SKIP.has(c.tagName) && visible(c)) {
          if (c.tagName === 'IMG' || c.tagName === 'svg' || ['INPUT', 'SELECT', 'TEXTAREA'].includes(c.tagName)) continue;
          const role = c.getAttribute('role') === 'img' || (!clean(c.innerText) && c.getAttribute('aria-label'));
          if (role) out.set(`${way}>${looks(c)}!`, { text: clean(c.getAttribute('aria-label')), from: c });
          else if (/^(?:B|I|EM|STRONG|SPAN|SUP|SUB|SMALL)$/.test(c.tagName) && !c.className && !c.children.length && out.get(way)?.from === el) out.get(way).text += clean(c.innerText).replace(/^(?=\w)/, ' ');
          else if (/^(?:B|I|EM|STRONG|SPAN|SUP|SUB)$/.test(c.tagName) && !c.className) go(c, way);
          else go(c, `${way}>${looks(c)}`);
        }
      }
    };
    go(item, '');
    return out;
  }
  function groupAround(el) {
    let best = null;
    for (let n = el; n && n !== document.body && n.parentElement; n = n.parentElement) {
      const like = [...n.parentElement.children].filter((x) => looks(x) === looks(n) && visible(x) && clean(x.innerText));
      // The biggest number of them wins; going up further only pays when nothing repeats below.
      if (like.length >= 3 && (!best || like.length > best.length * 1.5 || clean(best[0].innerText).length < 12)) best = like;
    }
    return best;
  }
  function listOf(items) {
    const all = items.map((el) => ({ el, p: pieces(el) }));
    const often = new Map();
    for (const { p } of all) for (const k of p.keys()) often.set(k, (often.get(k) || 0) + 1);
    const keys = [...often].filter(([, n]) => n >= Math.max(1, all.length * 0.3)).map(([k]) => k);
    const order = keys.filter((k) => new Set(all.map(({ p }) => p.get(k)?.text || '')).size > 1 || all.length < 3); // "Add to basket" on each says nothing
    return { keys: order.slice(0, 12), names: [], rows: all.map(({ el, p }) => ({ cells: order.slice(0, 12).map((k) => (p.get(k)?.text || '').slice(0, 300)), href: linkOf(el) })) };
  }

  /** Everything on the page that repeats, the biggest first. */
  function groups() {
    const all = [];
    for (const box of document.querySelectorAll('ul,ol,div,section,main,tbody')) {
      const first = box.children[1] || box.firstElementChild;
      if (!first || box.children.length < 3 || box.closest('nav,footer,header')) continue;
      const like = [...box.children].filter((x) => looks(x) === looks(first) && visible(x));
      if (like.length >= 3) all.push([like, Math.min(clean(box.innerText).length, like.length * 400)]);
    }
    return all.sort((a, b) => b[1] - a[1]);
  }

  /**
   * The table, or the list of cards, that has these words in it; without words the biggest.
   * @param like the ways to the pieces of one that was taken before: then the one that is built the same
   */
  function extract(wanted, like = []) {
    const kin = (t) => (t ? t.keys.filter((k) => like.includes(k)).length : 0);
    const want = bare(wanted), tables = [...document.querySelectorAll('table')].filter((t) => visible(t) && !t.querySelector('table'));
    const size = (t) => t.rows.length * (t.rows[0]?.cells.length || 0);
    const mine = tables.filter((t) => !want || bare(t.innerText).includes(want)).sort((a, b) => size(b) - size(a))[0];
    if (like.length) {
      const all = [...tables.map(tableOf), ...groups().slice(0, 14).map(([g]) => listOf(g))].filter(Boolean).sort((a, b) => kin(b) - kin(a));
      if (!all.length || kin(all[0]) < like.length * 0.4) throw new Error('no list like the one before is here');
      return all[0];
    }
    if (mine && size(mine) >= 4) {
      const t = tableOf(mine);
      if (t) return t;
    }
    if (want) {
      let found = null;
      const seek = (el, deep) => {
        const on = [...inside(el)].filter((c) => c.nodeType === 1 && !SKIP.has(c.tagName) && bare(c.innerText).includes(want) && visible(c)).slice(0, 40);
        if (on.length && deep < 60) return on.forEach((c) => seek(c, deep + 1));
        const g = groupAround(el);
        if (g && (!found || g.length > found.length)) found = g;
      };
      seek(document.body, 0);
      if (found) return listOf(found);
      throw new Error(`no table or list here has “${wanted}” in it`);
    }
    const [best] = groups()[0] || [];
    if (!best) throw new Error('there is no table or list here');
    return listOf(best);
  }

  // --- cookie walls ------------------------------------------------------------------------------
  const REFUSE = /^(?:reject|decline|refuse|deny|disagree)(?: (?:all|everything|non-essential|optional|cookies|all cookies|additional cookies|optional cookies|and close))*$|^(?:only|use|accept|allow|continue with) ?(?:only )?(?:strictly )?(?:necessary|essential|required)(?: cookies)?(?: only)?$|^(?:necessary|essential) (?:cookies )?only$|^(?:continue|proceed) without (?:accepting|agreeing|consent)$|^(?:do not|don['’]t) (?:accept|consent|allow)$|^(?:alle ablehnen|ablehnen|nur (?:notwendige|erforderliche)(?: cookies)?|tout refuser|refuser(?: tout)?|continuer sans accepter|rechazar(?: todo| todas)?|rifiuta(?: tutto)?|alles afwijzen)$/i;
  /** Turns cookies down where there is a plain button for that. @returns what was pressed, or '' */
  function refuse() {
    if (!/\bcookies?\b|consent|privacy|datenschutz|confidentialit/i.test(document.body?.innerText.slice(0, 200000) || '')) return '';
    const all = [];
    const seek = (root) => {
      for (const el of root.querySelectorAll('*')) {
        if (el.shadowRoot) seek(el.shadowRoot);
        if (/^(?:BUTTON|A)$/.test(el.tagName) || el.getAttribute('role') === 'button' || (el.tagName === 'INPUT' && /button|submit/.test(el.type))) all.push(el);
      }
    };
    seek(document);
    const hit = all.find((el) => REFUSE.test(words(el).replace(/[.!→>\s]+$/, '')) && visible(el));
    if (!hit) return '';
    const said = words(hit);
    hit.click();
    return said;
  }

  globalThis.__bobPage = { look, about, point, press, amiss, enter, set, choose, scroll, read, extract, refuse, holds: holdsNow, still: () => ({ quiet: performance.now() - last, ready: document.readyState, leaving: performance.now() - left < 2500 }) };
}

/** The text that puts it into a page and calls one of its functions, with a failure told as a value: errors lose their words on the way out. */
const call = (name, ...args) => `(${inPage})();(() => { try { return { ok: globalThis.__bobPage[${JSON.stringify(name)}](...${JSON.stringify(args)}) }; } catch (e) { return { error: String(e.message || e) }; } })()`;

module.exports = { call, inPage };
