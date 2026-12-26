// Keep the card, draft and previews inside the protected page. In particular,
// no file, website, label or answer belongs in Home's history, search or toasts.
import { ICONS } from '../icons.js';

const count = (n, one, many = one + 's') => n + ' ' + (n === 1 ? one : many);
const textInput = { class: 'input', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false' };
const reserved = 'Signatures, declarations and sending are always yours.';

export async function mount(el, { call, on, ui }) {
  const { h, head, icon, button, labelled, dialog, acts } = ui;
  const state = await call('enter');
  const { session, labels, hints, maximum } = state;
  let gone = false, version = 0, closeBox;
  const shell = h('div', { class: 'paperwork-home' });
  const status = h('div', { class: 'pw-status', role: 'status', tabindex: '-1' });
  const note = (s) => h('p', { class: 'pw-note' }, s);
  const line = (...children) => h('div', { class: 'pw-line' }, ...children);
  const mark = (id, title) => h('span', { class: 'pw-mark' }, icon(...ICONS[id]), title);
  const report = (message) => {
    if (gone) return;
    status.textContent = message;
    status.scrollIntoView({ block: 'nearest' });
  };
  const stale = new Error();
  const request = async (method, data = {}) => {
    const now = version;
    let result;
    try { result = await call(method, { session, ...data }); }
    finally { if (gone || now !== version) throw stale; }
    return result;
  };
  function act(name, fn, kind = '') {
    return button(name, async (event) => {
      const b = event.currentTarget;
      if (gone || b.disabled || b.hasAttribute('aria-busy')) return;
      try { await ui.busy(b, fn); }
      catch (e) { if (!gone && e !== stale) report(e.message); }
    }, kind);
  }
  function show(heading, ...body) {
    version++;
    closeBox?.();
    closeBox = null;
    status.textContent = '';
    shell.replaceChildren(heading, status, ...body.filter(Boolean));
    if (shell.isConnected) {
      shell.querySelector('h1').focus({ preventScroll: true });
      shell.closest('#page')?.scrollTo({ top: 0 });
    }
  }
  async function stop(message) {
    version++; // invalidate a late picker, reader or model result before the round trip
    await request('discard');
    home(message);
  }
  function working(message, cancel = stop) {
    show(head('Paperwork'), h('section', { class: 'card pw-block' },
      h('h2', { role: 'status' }, message), ui.bones(2), line(act('Cancel', cancel))));
  }
  async function choose(web) {
    working(web ? 'Looking for boxes in your browser…' : 'Reading the form on this PC…');
    try {
      const form = await request(web ? 'web' : 'choose');
      if (form) editForm(form);
      else home();
    } catch (e) { if (e !== stale) { home(); report(e.message); } }
  }
  function home(message) {
    const option = (sign, title, text, action) => h('section', { class: 'card pw-block pw-option' },
      mark(sign, title), note(text), action);
    show(head('Paperwork', 'Match details on this PC, check each answer and choose what to fill.'),
      h('div', { class: 'pw-options' },
        option('page', 'PDF or scan', 'Pick a PDF with fields, a scanned PDF, or a PNG, JPEG or WebP image. Save a filled PDF copy.',
          act('Choose a file', () => choose(false), 'main')),
        option('globe', 'Web form', 'Bring the HTTPS form to the front, then open Paperwork. Keep that tab in place.',
          act('Read web form', () => choose(true)))),
      h('section', { class: 'card pw-block pw-details' },
        h('div', {}, mark('shield', 'My details'),
          note(state.available ? 'Only details you save here are kept, encrypted for your Windows account. You can also type an answer just once.' :
            'Encryption is unavailable. I can’t save any details.')),
        (state.available || state.hasCard) && act(state.hasCard ? 'Manage details' : 'Set up my details', openCard)),
      h('div', { class: 'pw-foot' }, note('You decide whether to ask OpenAI about unclear labels. Answers stay out of that request. ' + reserved)));
    if (message) report(message);
  }
  function modal({ title, text, body, first, yes, danger, run, cancel }) {
    const error = h('p', { class: 'pw-error', role: 'alert' });
    let apply, closed = false;
    closeBox = dialog({
      title, text, body: [body, error].filter(Boolean), first, immediate: true,
      onclose: (done) => { closed = true; closeBox = null; if (!done) cancel?.(); },
      acts: (close) => {
        apply = act(yes, async () => {
          try { await run(() => close(true)); }
          catch (e) {
            if (e === stale) return;
            if (closed) report(e.message);
            else error.textContent = e.message;
          }
        }, danger ? 'danger' : 'main');
        return acts({ away: button('Cancel', () => close()), main: apply });
      },
    });
    return apply;
  }
  async function openCard() {
    try { card(await request('details')); }
    catch (e) { if (e !== stale) card(null, e.message); }
  }
  const excludes = 'Leave out ID, card and account numbers, passwords and secrets.';
  function card(values, error) {
    const fields = Object.keys(labels);
    const keys = fields.filter((key) => values?.[key]);
    if (values) state.hasCard = !!keys.length;
    function change(key) {
      const input = h('input', { ...textInput, maxlength: maximum, value: values[key] || '' });
      const type = h('select', { class: 'input' }, fields.filter((k) => !values[k]).map((k) => h('option', { value: k }, labels[k])));
      const hint = h('p', { class: 'pw-note' });
      const update = () => { hint.textContent = hints[key || type.value] || ''; };
      type.addEventListener('change', update);
      update();
      const save = modal({
        title: key ? 'Edit ' + labels[key].toLowerCase() : 'Add a detail', text: excludes, first: key ? input : type,
        body: h('div', { class: 'pw-stack' }, !key && labelled('Detail', type), labelled(key ? labels[key] : 'Value', input), hint),
        yes: 'Save detail',
        run: async (close) => {
          const next = await request('change', { key: key || type.value, value: input.value, confirmed: true });
          close();
          card(next);
        },
      });
      input.addEventListener('input', () => { save.disabled = !input.value.trim(); });
      save.disabled = !input.value.trim();
    }
    function remove(key) {
      modal({
        title: key ? 'Remove ' + labels[key].toLowerCase() + '?' : 'Clear My details?',
        text: key ? 'This entry will be deleted from your encrypted card.' : 'This deletes every entry. Copies you already saved will stay as they are.',
        yes: key ? 'Remove detail' : 'Delete all details', danger: true,
        run: async (close) => {
          const next = await request(key ? 'change' : 'clear', { key, value: null, confirmed: true });
          close();
          card(next);
        },
      });
    }
    const add = values && state.available && keys.length < fields.length && button('Add detail', () => change(), 'main');
    show(head('My details', 'Only you can add or change entries here. Each form has its own temporary edits.', button('Done', () => home())),
      h('section', { class: 'card pw-block' }, line(mark('shield', state.available ? 'Encrypted on this PC' : 'Encryption unavailable'), add),
        error ? h('p', { role: 'alert' }, error) : keys.length ?
          h('div', {}, keys.map((key) => ui.row({ title: labels[key], sub: values[key], acts: [
            button('Edit', () => change(key)), button('Remove', () => remove(key), 'quiet'),
          ] }))) : note('Your card is empty. Start with a name, email address or phone number.'),
        note(excludes),
        state.hasCard && line(button('Clear card', () => remove(), 'danger'))));
  }

  // Both panes share one scroll position and one scale. The field list is the
  // keyboard interface, so moving through it also locates boxes in long scans.
  function comparison(form, entries, final, turn) {
    const at = form.page;
    const page = form.pages[at], fields = form.fields.filter((f) => f.page === at);
    const selected = new Map(), original = new Map();
    const title = form.site || form.name;
    const tools = line(h('b', { dir: 'auto' }, title));
    if (form.pages.length > 1) {
      const mover = (by) => {
        const b = button(by < 0 ? 'Previous page' : 'Next page', () => turn(at + by));
        b.disabled = !form.pages[at + by];
        return b;
      };
      tools.append(mover(-1), h('span', {}, 'Page ' + (at + 1) + ' of ' + form.pages.length), mover(1));
    }
    const draft = final ? 'Confirmed' : 'Draft';
    const header = h('div', { class: 'pw-pair pw-head' }, h('b', {}, 'Original'), h('b', {}, draft));
    const spread = h('div', { class: 'pw-pair pw-spread' });
    const panes = [];
    const position = (n, size) => 100 * n / size + '%';
    const goTo = (id) => {
      const row = shell.querySelector('[data-row="' + id + '"]');
      if (!row) return;
      (row.querySelector('select, input') || row).focus({ preventScroll: true });
      row.scrollIntoView({ block: 'nearest' });
    };
    if (form.web) {
      spread.classList.add('pw-web');
      for (const field of fields) {
        for (const filled of [false, true]) {
          const edit = filled && entries.has(field.id);
          const text = h('span', { id: 'pw-web-' + (filled ? 'right-' : 'left-') + field.id });
          const cell = h(edit ? 'button' : 'div', { class: 'pw-cell', ...(edit && {
            'aria-label': draft + ' box ' + field.id + ', ' + field.label,
            'aria-describedby': text.id, onclick: () => goTo(field.id),
          }) },
            h('b', {}, field.id + ' · ' + field.label), text);
          (filled ? selected : original).set(field.id, { cell, text });
          spread.append(cell);
        }
      }
    } else {
      for (const filled of [false, true]) {
        const image = h('img', { src: page.image, alt: '', draggable: 'false' });
        const sheet = h('div', { class: 'pw-sheet' }, image);
        sheet.style.aspectRatio = page.width + ' / ' + page.height;
        const pane = h('div', { class: 'pw-pane', tabindex: '0', role: 'region', 'aria-label': (filled ? draft : 'Original') + ' page ' + (at + 1) }, sheet);
        panes.push(pane);
        pane.addEventListener('scroll', () => {
          const other = panes[filled ? 0 : 1];
          other.scrollTop = pane.scrollTop;
          other.scrollLeft = pane.scrollLeft;
        });
        for (const field of fields) {
          if (field.blocked || (final && !entries.has(field.id))) continue;
          const text = h('span');
          // These regions can be far smaller than a click target. The actual
          // interactive controls are the full-size, labelled rows below.
          const cell = h('span', { class: 'pw-box', 'aria-hidden': 'true', onclick: () => goTo(field.id) }, text);
          const { x, y, w, h: height } = field;
          Object.assign(cell.style, { left: position(x, page.width), top: position(y, page.height),
            width: position(w, page.width), height: position(height, page.height) });
          (filled ? selected : original).set(field.id, { cell, text });
          sheet.append(cell);
        }
        spread.append(pane);
      }
      const zoom = button('Zoom in', () => {
        const large = zoom.textContent === 'Zoom in';
        zoom.textContent = large ? 'Fit width' : 'Zoom in';
        for (const pane of panes) pane.firstChild.style.width = large ? '220%' : '100%';
      });
      tools.append(zoom);
    }
    const measure = !form.web && document.createElement('canvas').getContext('2d');
    if (measure) measure.font = '100px Arial';
    function refresh(field) {
      const entry = entries.get(field.id);
      const { cell, text } = selected.get(field.id) || {};
      if (!cell) return;
      const value = entry?.value === true ? '✓' : entry?.value;
      text.textContent = value || (form.web ? (field.blocked ? 'Yours to complete' : 'Blank') : '');
      const left = original.get(field.id);
      left.text.textContent = form.web ? (field.blocked ? 'Yours to complete' : 'Blank') : '';
      cell.classList.toggle('pw-filled', !!value);
      cell.classList.toggle('pw-guessed', !!(entry?.guess && value));
      cell.classList.toggle('pw-checked', !!entry?.confirmed);
      if (!form.web && value) {
        const size = Math.min(field.h * 0.64, field.w * 94 / measure.measureText(value).width);
        cell.style.fontSize = 100 * size / page.width + 'cqi';
      }
    }
    fields.forEach(refresh);
    let active;
    function focus(id) {
      for (const map of [original, selected]) {
        map.get(active)?.cell.classList.remove('pw-current');
        map.get(id)?.cell.classList.add('pw-current');
      }
      active = id;
      const cell = original.get(id)?.cell;
      if (!cell) return;
      const pane = panes[0] || spread;
      const box = cell.getBoundingClientRect(), port = pane.getBoundingClientRect();
      if (box.top < port.top || box.bottom > port.bottom) pane.scrollTop += box.top - port.top - (port.height - box.height) / 2;
      if (box.left < port.left || box.right > port.right) pane.scrollLeft += box.left - port.left - (port.width - box.width) / 2;
    }
    const box = h('section', { class: 'card pw-compare' }, tools, header, spread,
      line(h('span', { class: 'pw-guess' }, 'Yellow · Guess'), h('span', {}, final ? 'Only confirmed boxes are shown.' : 'The draft includes suggestions.'),
        form.web && h('span', {}, 'Reconstructed from visible labels.')));
    return { box, fields, refresh, focus };
  }

  function editForm(form) {
    const { id, fields, values, web } = form;
    form.page = fields[0]?.page || 0;
    const entries = new Map();
    for (const field of fields) {
      if (!field.blocked) entries.set(field.id, {
        key: field.key, value: values[field.key] || '', guess: field.guess, confirmed: false,
      });
    }
    const confirmed = () => [...entries].filter(([, v]) => v.confirmed);
    const cancel = (token) => call('cancel', { session, token }).catch(() => {});
    const siteNote = 'Websites can read changes as soon as a box is filled, even before you submit.';
    let helped = false;
    function closeForm() {
      if (![...entries.values()].some((v) => v.edited || v.confirmed)) return stop();
      modal({
        title: 'Discard this draft?', text: 'Your edits and confirmations will be lost. My details will stay as it is.',
        yes: 'Discard draft', danger: true, run: async (close) => { close(); await stop(); },
      });
    }
    async function help() {
      const omit = [...entries].filter(([, entry]) => entry.edited || entry.confirmed).map(([id]) => id);
      const preview = await request('labels', { id, omit });
      const boxes = preview.labels.map(() => h('input', { type: 'checkbox', checked: true }));
      const selected = () => boxes.flatMap((b, i) => b.checked ? [i] : []);
      const send = modal({
        title: 'Ask OpenAI about these labels?',
        text: 'Only the selected labels below go to OpenAI. No answers, document images or web addresses are included. This uses your API credit.',
        body: h('div', { class: 'pw-labels' }, preview.labels.map((s, i) => h('label', { class: 'pw-check' }, boxes[i], s))),
        yes: 'Send selected labels', cancel: () => cancel(preview.token),
        run: async (close) => {
          const chosen = selected();
          close();
          working('Checking the selected labels…', async () => {
            version++;
            await request('cancel', { token: preview.token });
            draft(form.page);
          });
          try {
            const results = await request('ask', { id, token: preview.token, selected: chosen });
            helped = true;
            let guesses = 0;
            for (const update of results) {
              const entry = entries.get(update.id);
              if (!entry || entry.edited || entry.confirmed) continue;
              Object.assign(entry, { key: update.key, value: values[update.key] || '', guess: true, model: true });
              guesses++;
            }
            draft(form.page);
            report(guesses ? count(guesses, 'suggestion') + ' from OpenAI. Check each yellow guess.' : 'No matches. Choose the details yourself.');
          } catch (e) { if (e !== stale) { draft(form.page); report(e.message); } }
        },
      });
      for (const box of boxes) box.addEventListener('change', () => { send.disabled = !selected().length; });
    }
    function draft(at) {
      form.page = at;
      const pane = comparison(form, entries, false, draft);
      const total = h('b', { role: 'status' });
      const tools = form.unclear && !helped ? (state.canAsk ? act('Review unclear labels', help) :
        note('Choose unclear labels yourself, or add an OpenAI key in Settings for optional help.')) : null;
      const review = act('Review answers', async () => {
        const picks = confirmed().map(([id, { key, value }]) => ({ id, key, value, confirmed: true }));
        const result = await request('review', { id, picks });
        final(result);
      }, 'main');
      function ready() {
        const n = confirmed().length;
        total.textContent = n + ' of ' + entries.size + ' confirmed';
        review.disabled = !n;
        if (tools) tools.hidden = !fields.some((f) => f.kind === 'text' && !f.blocked && !f.key && !entries.get(f.id).edited);
      }
      function row(field) {
        const entry = entries.get(field.id);
        const name = field.id + ' · ' + field.label;
        const badge = h('small');
        const caption = h('div', { class: 'pw-caption' }, h('b', { dir: 'auto' }, name), badge);
        const line = h('div', { class: 'pw-row', 'data-row': field.id, tabindex: '-1', onfocusin: () => pane.focus(field.id) }, caption);
        if (!entry) {
          line.classList.add('pw-locked');
          line.append(note(field.blocked));
          return line;
        }
        const check = h('input', { type: 'checkbox', checked: entry.confirmed, 'aria-label': 'Confirm ' + name });
        const choice = h('label', { class: 'pw-check' }, check, field.kind === 'checkbox' ? 'Add check mark' : 'Confirm');
        function update(initial = false) {
          check.checked = entry.confirmed;
          check.disabled = field.kind === 'text' && (!entry.key || !entry.value.trim());
          badge.textContent = entry.model ? 'OpenAI guess' : entry.guess ? 'Guess' : entry.edited ? 'Your choice' :
            entry.value ? 'My details' : field.kind === 'checkbox' ? 'Your choice' : 'Choose or type';
          badge.className = entry.guess ? 'pw-guess' : '';
          line.classList.toggle('pw-confirmed', entry.confirmed);
          if (!initial) { pane.refresh(field); ready(); }
        }
        check.addEventListener('change', () => {
          entry.confirmed = check.checked;
          if (field.kind === 'checkbox') entry.value = check.checked;
          update();
        });
        if (field.kind === 'text') {
          const keys = Object.keys(labels);
          const group = (saved) => {
            const list = keys.filter((key) => !!values[key] === saved);
            return list.length && h('optgroup', { label: saved ? 'My details' : 'Type once' },
              list.map((key) => h('option', { value: key }, labels[key])));
          };
          const type = h('select', { class: 'input', 'aria-label': 'Detail for ' + name },
            h('option', { value: '' }, 'Leave blank'), group(true) || null, group(false) || null);
          type.value = entry.key;
          const input = h('input', { ...textInput, value: entry.value, maxlength: maximum, 'aria-label': 'Answer for ' + name, disabled: !entry.key });
          const hint = h('small', { class: 'pw-note' });
          const explain = () => {
            input.placeholder = entry.key ? 'Type once' : 'Choose a detail first';
            hint.textContent = hints[entry.key] || '';
          };
          function changed() {
            entry.key = type.value;
            entry.value = input.value;
            entry.edited = true;
            entry.confirmed = false;
            entry.model = false;
            entry.guess = field.guess || form.derived.includes(entry.key);
            update();
          }
          type.addEventListener('change', () => {
            input.disabled = !type.value;
            input.value = values[type.value] || '';
            changed();
            explain();
          });
          input.addEventListener('input', changed);
          explain();
          line.append(type, h('div', { class: 'pw-value' }, input, hint));
        }
        line.append(choice);
        update(true);
        return line;
      }
      const list = h('section', { class: 'pw-fields', 'aria-label': 'Choose boxes' }, pane.fields.map(row));
      ready();
      show(head('Choose your answers', 'Check each answer to include it. Edits here apply to this form only.', act('Close form', closeForm)),
        pane.box, entries.size && acts({ away: total, other: tools, main: review }),
        !entries.size && note(fields.length ? 'These boxes are yours to complete. No changes have been made.' :
          'No boxes found. Try a sharper scan or a PDF with form fields.'),
        !pane.fields.length && fields.length && note('There are no boxes on this page.'),
        list, note((web ? siteNote + ' ' : '') + excludes + ' ' + reserved));
    }
    function final({ token, rows }) {
      const selected = new Map(rows.map(({ id, value }) => [id, { value, confirmed: true, guess: entries.get(id).guess }]));
      const back = () => { cancel(token); draft(form.page); };
      const apply = async () => {
        working(web ? 'Filling confirmed boxes…' : 'Saving a PDF copy…',
          () => stop(web ? 'Stopped. A box may have changed. Check the page before trying again.' : 'Stopped. Check your destination for a copy.'));
        try {
          const done = await request(web ? 'fill' : 'save', { id, token });
          if (!done) return draft(form.page);
          if (done.error) return home(done.error);
          if (web) {
            const result = done.filled ? 'Filled ' + count(done.filled, 'box', 'boxes') + '. ' : '';
            const advice = done.uncertain ? 'A box may have changed. Check the page before trying again.' :
              done.skipped ? 'Skipped ' + done.skipped + '. Check every box before trying again.' : 'Check the page before you send it.';
            return home(result + advice + ' Bob did not submit it.');
          }
          await request('discard');
          home((done.reused ? 'An identical copy already exists. ' : 'Saved a PDF copy. ') + done.name);
        } catch (e) {
          if (e === stale) return;
          draft(form.page);
          report(e.message);
        }
      };
      function draw(at) {
        form.page = at;
        const pane = comparison(form, selected, true, draw);
        const list = h('section', { class: 'pw-fields', 'aria-label': 'Confirmed answers' }, rows.map(({ id, value }) => {
          const field = fields[id - 1];
          const jump = () => {
            if (field.page !== form.page) draw(field.page);
            shell.querySelector('[data-row="' + id + '"]')?.focus({ preventScroll: true });
          };
          return h('button', { class: 'pw-summary', 'data-row': id, 'aria-label': 'Show box ' + id + ', ' + field.label + ', page ' + (field.page + 1),
            'aria-describedby': 'pw-review-' + id, onclick: jump, onfocus: () => pane.focus(id) },
            h('span', {}, field.id + ' · ' + field.label, form.pages.length > 1 && h('small', {}, 'Page ' + (field.page + 1))),
            h('b', { id: 'pw-review-' + id, class: selected.get(id).guess ? 'pw-guess' : '', dir: 'auto' }, value === true ? '✓' : value));
        }));
        show(head('Review answers', count(rows.length, 'confirmed box', 'confirmed boxes') + '. Every other box stays as it is.'),
          pane.box, list, h('div', { class: 'pw-finish' },
            note((web ? siteNote : 'The PDF copy will contain these answers in plain view. Existing files won’t be overwritten.') + ' ' + reserved),
            acts({ away: button('Back to choices', back), main: act(web ? 'Fill page' : 'Save a copy', apply, 'main') })));
      }
      draw(fields[rows[0].id - 1].page);
    }
    draft(form.page);
  }

  on((event) => {
    if (event.stopped && !gone) home('Stopped. Check the form for any changes already made.');
  });
  home();
  el.append(shell);
  function leave() {
    if (gone) return;
    gone = true;
    closeBox?.();
    shell.replaceChildren();
    window.removeEventListener('pagehide', leave);
    call('leave', session).catch(() => {});
  }
  window.addEventListener('pagehide', leave);
  return leave;
}
