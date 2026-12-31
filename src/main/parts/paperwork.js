'use strict';
// "Fill in a form". A private Home session owns one form. A review grants exactly one operation
// on that form. Nothing from a form or a card is recorded in talk or history.
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { protect } = require('../private-view');
const { assertLocalPath, safeParent, safeStat, UnsafeFile } = require('../evidence/local');
const { saveNew } = require('../save-once');
const { Card } = require('../paperwork/card');
const { labels, hints, maximum, own } = require('../paperwork/labels');
const { form, review, ANSWER } = require('../paperwork/form');
const match = require('../paperwork/match');
const { manyOf } = require('../routes/many');
const { understand: carriesOver } = require('../carry-over/phrases');

// Check before ordinary conversation, history and tools. Avoid the language
// cache here. Someone may have included a phone number or other details.
const OPEN = /^(?:(?:open|show|start|use|bring up|help me with) (?:me )?(?:the |my )?)?(?:paper ?work(?: helper)?|my details(?: card)?)$/;
const CARD = /\b(?:my (?:saved |personal |private |contact |encrypted )?details|paper ?work (?:card|details))\b/;
const FILL = /\b(?:auto ?fill(?:ing)?|fill(?:ing)?|populat(?:e|ing)|complet(?:e|ing)|pre ?fill(?:ing)?)\b/;
const FORMS = /\b(?:forms?|webforms?|pdfs?|scans?|paper ?work)\b/;
const ACTION = /\b(?:open|show|start|launch|use|bring up|go to|help me with|add|save|change|update|clear|manage)\b/;
function requested(text) {
  if (typeof text !== 'string' || manyOf(text)) return false; // a list that they have copied is not about their own details, see many.js
  if (/\b(?:put|enter|add|copy|transfer|take|get|move|type|fill|use)\b/i.test(text) && carriesOver(text)) return false; // out of another paper, and not out of their own details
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
  let page, storage, given = null;
  const card = () => storage ||= new Card({ file: path.join(app.getPath('userData'), 'paperwork.json'), safe: electron().safeStorage });
  function current(session, front = true) {
    if (!page || session !== page.session || home.window() !== page.win ||
        (front && !(page.win?.isVisible() && page.win?.isFocused()))) throw new Error('Bring my window to the front and try again.');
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
    p.form = p.fresh = null;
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
    if (p.work) throw new Error('Let me finish this first, or stop it.');
    if (id !== p.form?.view.id) throw new Error('That form was closed. Open it again.');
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
  /** @param from 'web', 'given' for the file from the door of Documents, or nothing for Windows' own chooser */
  async function open(session, from) {
    const web = from === 'web';
    const p = available(session);
    return run(p, async (signal, check) => {
      let source, name = 'Web form';
      try {
        if (web) source = await website().openWeb(ctx, { signal });
        else {
          const { extensions, openDocument } = documents();
          const waiting = from === 'given' && given;
          given = null;
          const { canceled, filePaths } = waiting ? { filePaths: [waiting] } : await electron().dialog.showOpenDialog(p.win, {
            title: 'Choose a form: a PDF, a scan or a photo', properties: ['openFile', 'dontAddToRecent'], filters: [{ name: 'Forms and scans', extensions }],
          });
          if (canceled || !filePaths?.length) return null;
          check();
          const [file] = filePaths;
          assertLocalPath(file);
          if (filePaths.length !== 1 || !extensions.includes(path.extname(file).slice(1).toLowerCase())) throw new UnsafeFile('Choose one PDF, PNG, JPEG or WebP file.');
          name = path.basename(file);
          source = await openDocument(file, { signal, ctx });
          ctx.parts?.documents?.used?.({ tool: 'paperwork', name, files: [file] });
        }
        check();
      } catch (e) {
        close(source);
        signal.throwIfAborted();
        throw visibleError(e, web ? 'I couldn’t find a form in your browser. Open the page with the form, then try again.' :
          'I couldn’t read this file. Try another copy, or a sharper scan.');
      }
      try {
        p.form = form(source, name, card().read(), web);
        return p.form.view;
      } catch (e) { close(source); throw e; }
    });
  }
  /** The answers of the last form that are new. They wait here for a yes, and go with the visit. */
  const fresh = (p) => card().available() ? (p.fresh || []).map(({ key, title, value, was }) => ({ key, title, value, was })) : [];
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
      throw new Error('Look at your answers once more before you go on.');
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
          title: 'Save the filled form', filters: [{ name: 'PDF document', extensions: ['pdf'] }],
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
        return { name: path.basename(result.file), reused: result.reused, fresh: fresh(p) };
      } catch (e) {
        signal.throwIfAborted();
        throw visibleError(e, 'I couldn’t save the filled form there. Try another folder.');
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
        return { filled, skipped, ...(uncertain === true && { uncertain: true }), fresh: filled > 0 ? fresh(p) : [] };
      } catch (e) {
        return { error: visibleError(e, 'I didn’t get to the end. Look at the page in your browser before you try again.').message };
      } finally {
        // A page can change on the first keystroke. Never retry stale controls.
        if (p.form?.source === source) { p.form = null; close(source); }
      }
    });
  }
  home.page('paperwork', {
    enter() {
      const win = home.window(), session = randomUUID(), closed = () => leave(session);
      const state = { session, labels, hints, maximum, hasCard: card().exists(), available: card().available(), canAsk: !!ctx.settings?.key?.(), given: !!given };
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
      if (confirmed !== true) throw new Error('Confirm this change to “About me” first.');
      return card().change(key, value);
    },
    clear({ session, confirmed }) {
      available(session);
      if (confirmed !== true) throw new Error('Confirm first that everything about you should be deleted.');
      return card().clear();
    },
    /** "About me" as one form: what it holds now, all of it or nothing. A value of null takes a field out. */
    about({ session, values, confirmed }) {
      available(session);
      if (confirmed !== true || !values || typeof values !== 'object' || Array.isArray(values)) throw new Error('Confirm this change to “About me” first.');
      const entries = Object.entries(values);
      if (entries.length > 120) throw new Error('That is as much as I can keep about you.');
      try { return { values: entries.length ? card().put(entries) : card().read() }; }
      catch (e) { if (e.key) return { wrong: { key: e.key, message: e.message } }; throw e; }
    },
    /** The key for a field that they name themselves. */
    name({ session, name }) {
      available(session);
      const key = own(name);
      if (!key || key === ANSWER) throw new Error('Use a short name in letters, like “Emergency contact”. Private numbers and passwords can’t be kept here.');
      return key;
    },
    /** "Keep these 3 new answers for next time?" */
    keep({ session, keys, confirmed }) {
      const p = available(session, page?.form?.view.id), want = new Set(Array.isArray(keys) ? keys : []);
      const list = (p.fresh || []).filter((x) => want.has(x.key));
      if (confirmed !== true || !list.length) throw new Error('Choose what I should keep first.');
      p.fresh = null;
      card().put(list.map((x) => [x.key, x.value]));
      return { kept: list.length };
    },
    choose: ({ session }) => open(session),
    given: ({ session }) => open(session, 'given'),
    web: ({ session }) => open(session, 'web'),
    discard({ session }) { discard(current(session, false)); },
    labels(data) {
      const p = opened(data), { fields, values } = p.form.view;
      // Edits can rule a box out, never add user-provided words to the packet.
      const omit = new Set(Array.isArray(data.omit) ? data.omit.slice(0, fields.length) : []);
      const packet = !omit.size && p.form.packet ? p.form.packet : match.prepare(fields.filter((field) => !omit.has(field.id)), values);
      if (!packet.labels.length) throw new Error('There is nothing unclear to ask about.');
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
      const { rows, values, fresh: found } = review(p.form, data.picks);
      p.fresh = found;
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
        return { answer: 'Open the form, and I’ll put in what I know about you. You look at every answer first.' };
      } };
    },
  });
  // For "type my address": only what they filled in themselves, and only while it can be unlocked.
  return { known: () => (card().exists() ? card().read() : {}),
    /** A form from the door of Documents. The page finds it when it opens. */
    give(files) { given = files[0]; } };
};
