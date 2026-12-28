'use strict';
// A private Home session owns one form. A review grants exactly one operation
// on that form. Nothing from a form or a card is recorded in talk or history.
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { protect } = require('../private-view');
const { assertLocalPath, safeParent, safeStat, UnsafeFile } = require('../evidence/local');
const { saveNew } = require('../save-once');
const { Card } = require('../paperwork/card');
const { labels, hints, maximum } = require('../paperwork/labels');
const { form, review } = require('../paperwork/form');
const match = require('../paperwork/match');
const { manyOf } = require('../routes/many');

// Check before ordinary conversation, history and tools. Avoid the language
// cache here. Someone may have included a phone number or other details.
const OPEN = /^(?:(?:open|show|start|use|bring up|help me with) (?:me )?(?:the |my )?)?(?:paper ?work(?: helper)?|my details(?: card)?)$/;
const CARD = /\b(?:my (?:saved |personal |private |contact |encrypted )?details|paper ?work (?:card|details))\b/;
const FILL = /\b(?:auto ?fill(?:ing)?|fill(?:ing)?|populat(?:e|ing)|complet(?:e|ing)|pre ?fill(?:ing)?)\b/;
const FORMS = /\b(?:forms?|webforms?|pdfs?|scans?|paper ?work)\b/;
const ACTION = /\b(?:open|show|start|launch|use|bring up|go to|help me with|add|save|change|update|clear|manage)\b/;
function requested(text) {
  if (typeof text !== 'string' || manyOf(text)) return false; // a list that they have copied is not about their own details, see many.js
  const words = text.normalize('NFKC').toLowerCase().replace(/\p{Cf}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim()
    .replace(/^(?:(?:hey|hi|bob|please|kindly|could you|would you|will you|can you|just) )+/, '')
    .replace(/ (?:for me|please|thanks)$/, '');
  if (OPEN.test(words) || CARD.test(words)) return true;
  if (FILL.test(words) && (FORMS.test(words) || /\b(?:fill|populate) (?:in |out )?(?:(?:this|that|my|the|an) )?application\b/.test(words))) return true;
  return (ACTION.test(words) && /\bpaper ?work\b/.test(words)) ||
    (/\b(?:enter|put|type|write|insert|use|add|sign)\b/.test(words) && /\b(?:web)?forms?\b(?! letters?\b)/.test(words));
}
const WAIT = 3 * 60 * 1000;
const close = (source) => {
  try { source?.close?.()?.catch?.(() => {}); } catch {} // never strand a protected window
};
const visibleError = (e, fallback) => e?.shown || e instanceof UnsafeFile ? e : new Error(fallback);

module.exports = (ctx) => {
  const { home, app, talk } = ctx;
  const electron = () => ctx.electron || require('electron');
  const documents = () => ctx.paperwork?.documents || require('../paperwork/documents');
  const website = () => ctx.paperwork?.web || require('../paperwork/web');
  let page, storage;
  const card = () => storage ||= new Card({ file: path.join(app.getPath('userData'), 'paperwork.json'), safe: electron().safeStorage });
  function current(session, front = true) {
    if (!page || session !== page.session || home.window() !== page.win ||
        (front && !(page.win?.isVisible() && page.win?.isFocused()))) throw new Error('Bring Paperwork to the front and try again.');
    return page;
  }
  function forgetPreview(p) {
    clearTimeout(p.timer);
    p.ticket = null;
  }
  function discard(p) {
    forgetPreview(p);
    p.work?.abort();
    close(p.form?.source);
    p.form = null;
  }
  function leave(session) {
    if (!page || session !== page.session) return;
    const p = page;
    page = null;
    discard(p);
    p.win?.removeListener?.('closed', p.closed);
    if (p.win && !p.win.isDestroyed()) p.win.webContents?.removeListener?.('render-process-gone', p.closed);
    p.release();
  }
  talk.on('stopped', () => {
    if (!page) return;
    discard(page);
    home.tell('paperwork', { stopped: true });
  });
  ctx.onQuit?.(() => leave(page?.session));
  function available(session, id) {
    const p = current(session);
    if (p.work) throw new Error('Finish or stop the current step first.');
    if (id !== p.form?.view.id) throw new Error('Close the current form or open it again.');
    return p;
  }
  function opened(data) {
    const p = available(data.session, data.id);
    if (!p.form) throw new Error('Open a form first.');
    return p;
  }
  async function run(p, action) {
    const work = p.work = new AbortController();
    const { signal } = work;
    const check = () => { signal.throwIfAborted(); current(p.session); };
    try { return await action(signal, check); }
    finally { if (p.work === work) p.work = null; }
  }
  async function open(session, web) {
    const p = available(session);
    return run(p, async (signal, check) => {
      let source, name = 'Web form';
      try {
        if (web) source = await website().openWeb(ctx, { signal });
        else {
          const { extensions, openDocument } = documents();
          const { canceled, filePaths } = await electron().dialog.showOpenDialog(p.win, {
            title: 'Choose a PDF or a scan', properties: ['openFile', 'dontAddToRecent'], filters: [{ name: 'Forms and scans', extensions }],
          });
          if (canceled || !filePaths?.length) return null;
          check();
          const [file] = filePaths;
          assertLocalPath(file);
          if (filePaths.length !== 1 || !extensions.includes(path.extname(file).slice(1).toLowerCase())) throw new UnsafeFile('Choose one PDF, PNG, JPEG or WebP file.');
          name = path.basename(file);
          source = await openDocument(file, { signal, ctx });
        }
        check();
      } catch (e) {
        close(source);
        signal.throwIfAborted();
        throw visibleError(e, web ? 'I couldn’t read this page. Bring the HTTPS form to the front, then open Paperwork again.' :
          'I couldn’t open this form. Choose a readable file on this PC.');
      }
      try {
        p.form = form(source, name, card().read(), web);
        return p.form.view;
      } catch (e) { close(source); throw e; }
    });
  }
  function preview(p, kind, data) {
    forgetPreview(p);
    const token = randomUUID();
    p.ticket = { kind, token, data, until: Date.now() + WAIT };
    p.timer = setTimeout(() => forgetPreview(p), WAIT);
    p.timer.unref?.();
    return token;
  }
  function take(p, kind, token) {
    const ticket = p.ticket;
    forgetPreview(p);
    if (!ticket || ticket.token !== token || ticket.kind !== kind || Date.now() >= ticket.until) {
      throw new Error('Review your choices again before continuing.');
    }
    return ticket.data;
  }
  async function save(data) {
    const p = opened(data);
    const values = take(p, 'save', data.token);
    const { source, view } = p.form;
    return run(p, async (signal, check) => {
      try {
        const { canceled, filePath } = await electron().dialog.showSaveDialog(p.win, {
          title: 'Save a filled PDF copy', filters: [{ name: 'PDF document', extensions: ['pdf'] }],
          defaultPath: path.parse(view.name).name + '-filled.pdf', properties: ['dontAddToRecent'],
        });
        if (canceled || !filePath) return null;
        check();
        const file = /\.pdf$/i.test(filePath) ? filePath : filePath + '.pdf';
        const checkDestination = async (at, existing) => {
          if (existing) await safeStat(at, signal);
          else await safeParent(at, signal);
          check();
        };
        await checkDestination(file);
        const bytes = await source.render(values, { signal });
        check();
        if (!(bytes instanceof Uint8Array) || !bytes.length) throw new Error();
        const result = await saveNew(file, bytes, { check, checkDestination });
        return { name: path.basename(result.file), reused: result.reused };
      } catch (e) {
        signal.throwIfAborted();
        throw visibleError(e, 'I couldn’t save the PDF copy. Check the destination and try again.');
      }
    });
  }
  async function fill(data) {
    const p = opened(data);
    const values = take(p, 'fill', data.token);
    const { source } = p.form;
    return run(p, async (signal) => {
      try {
        const { filled, skipped, uncertain } = await source.fill(values, { signal });
        return { filled, skipped, ...(uncertain === true && { uncertain: true }) };
      } catch (e) {
        return { error: visibleError(e, 'I couldn’t finish filling the page. Check the tab for any changes before trying again.').message };
      } finally {
        // A page can change on the first keystroke. Never retry stale controls.
        if (p.form?.source === source) { p.form = null; close(source); }
      }
    });
  }
  home.page('paperwork', {
    enter() {
      const win = home.window(), session = randomUUID(), closed = () => leave(session);
      const state = { session, labels, hints, maximum, hasCard: card().exists(), available: card().available(), canAsk: !!ctx.settings?.key?.() };
      const release = protect(win);
      if (page) leave(page.session);
      page = { session, win, closed, release };
      win?.once?.('closed', closed);
      win?.webContents?.once?.('render-process-gone', closed);
      return state;
    },
    leave,
    details({ session }) { available(session); return card().read(); },
    change({ session, key, value, confirmed }) {
      available(session);
      if (confirmed !== true) throw new Error('Confirm this change to My details first.');
      return card().change(key, value);
    },
    clear({ session, confirmed }) {
      available(session);
      if (confirmed !== true) throw new Error('Confirm clearing My details first.');
      return card().clear();
    },
    choose: ({ session }) => open(session, false),
    web: ({ session }) => open(session, true),
    discard({ session }) { discard(current(session, false)); },
    labels(data) {
      const p = opened(data), { fields, values } = p.form.view;
      // Edits can rule a box out, never add user-provided words to the packet.
      const omit = new Set(Array.isArray(data.omit) ? data.omit.slice(0, fields.length) : []);
      const packet = !omit.size && p.form.packet ? p.form.packet : match.prepare(fields.filter((field) => !omit.has(field.id)), values);
      if (!packet.labels.length) throw new Error('There are no unclear labels to send.');
      const token = preview(p, 'labels', packet);
      return { token, labels: packet.labels };
    },
    async ask(data) {
      const p = opened(data);
      const packet = take(p, 'labels', data.token);
      p.form.packet = null;
      p.sending = data.token;
      try {
        return await run(p, async (signal, check) => {
          const updates = await match.ask(ctx, packet, data.selected, signal);
          check();
          return updates;
        });
      } finally { p.sending = null; }
    },
    cancel({ session, token }) {
      const p = current(session, false);
      if (p.ticket?.token === token) forgetPreview(p);
      if (token && p.sending === token) p.work?.abort();
    },
    review(data) {
      const p = opened(data);
      forgetPreview(p);
      const { rows, values } = review(p.form, data.picks);
      const token = preview(p, p.form.view.web ? 'fill' : 'save', values);
      return { token, rows };
    },
    save, fill,
  });
  function present() {
    if (page?.win) { page.win.show(); page.win.focus(); }
    else if (ctx.parts?.quick?.show) ctx.parts.quick.show('paperwork');
    else home.open('paperwork');
    return true;
  }
  talk.paperwork = { match: (text) => requested(text) ? { run: present } : null };
  talk.use({
    order: 8.16,
    match(text, info = {}) {
      if (info.wasAsked || info.practice || !requested(text)) return null;
      return { care: 'soon', run: () => {
        present();
        return { answer: 'Open My details or choose a form in Paperwork. You’ll review each answer first.' };
      } };
    },
  });
  // For "type my address": only what they filled in themselves, and only while it can be unlocked.
  return { known: () => (card().exists() ? card().read() : {}) };
};
