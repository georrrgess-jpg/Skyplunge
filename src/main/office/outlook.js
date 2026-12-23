'use strict';
// What Bob does in classic Outlook, through its object model. Runs in ./worker.js. Whether something may be
// sent or thrown away was asked before it gets here; see ../packs/office.
const { ComError } = require('./com-error');

const MAIL = 0, APPOINTMENT = 1, MEETING = 1, IS_MAIL = 43;
const FOLDERS = { inbox: 6, sent: 5, drafts: 16 };
const LONGEST = 12000, MOST_LOOKED_AT = 60;
const FIELDS = ['urn:schemas:httpmail:subject', 'urn:schemas:httpmail:fromname', 'urn:schemas:httpmail:fromemail', 'urn:schemas:httpmail:textdescription'];

const about = (m) => ({ id: m.get('EntryID'), from: m.get('SenderName') || '', to: m.get('To') || '', subject: m.get('Subject') || '', date: m.get('ReceivedTime')?.date || '', unread: !!m.get('UnRead'), files: m.get('Attachments.Count') });

function item(app, id) {
  try {
    return app.get('Session').get('GetItemFromID', id);
  } catch (e) {
    if (e.code !== 'failed') throw e;
    throw new ComError('nothing', 'that mail is no longer there');
  }
}

function write(m, { to, subject, html }) {
  if (to) m.set('To', to);
  if (subject) m.set('Subject', subject);
  const under = m.get('HTMLBody') || '';
  // In an answer the mail that it answers stays below.
  m.set('HTMLBody', /<body[^>]*>/i.test(under) ? under.replace(/<body[^>]*>/i, (b) => b + html) : html + under);
  const unknown = m.get('Recipients.Count') && !m.get('Recipients').get('ResolveAll');
  m.get('Save');
  return { ...about(m), unknown: !!unknown };
}

const JOBS = {
  /** @param query words that must all be in it, or nothing for the newest */
  list({ app }, { query = '', folder = 'inbox', most = 12 }) {
    let items = app.get('Session').get('GetDefaultFolder', FOLDERS[folder] || FOLDERS.inbox).get('Items');
    const words = query.split(/\s+/).filter(Boolean).slice(0, 6);
    // The words go into a search text, so a quotation mark in them must not end it.
    if (words.length) items = items.get('Restrict', `@SQL=${words.map((w) => `(${FIELDS.map((f) => `"${f}" LIKE '%${w.replace(/'/g, "''").replace(/["%]/g, '')}%'`).join(' OR ')})`).join(' AND ')}`);
    items.get('Sort', '[ReceivedTime]', true);
    const mails = [];
    for (let m = items.get('GetFirst'), i = 0; m && mails.length < most && i < MOST_LOOKED_AT; m = items.get('GetNext'), i++) if (m.get('Class') === IS_MAIL) mails.push(about(m));
    return { mails };
  },

  read({ app }, { id }) {
    const m = id ? item(app, id) : open(app), text = (m.get('Body') || '').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    return { ...about(m), text: text.slice(0, LONGEST), more: text.length > LONGEST };
  },

  /** @param show also opens it, which takes the front */
  draft({ app }, { show, ...mail }) {
    const m = app.get('CreateItem', MAIL), made = write(m, mail);
    if (show) m.get('Display', false);
    return { ...made, undo: { kind: 'draft', id: made.id, changed: m.get('LastModificationTime')?.date } };
  },

  reply({ app }, { id, all, show, html }) {
    const m = (id ? item(app, id) : open(app)).get(all ? 'ReplyAll' : 'Reply'), made = write(m, { html });
    if (show) m.get('Display', false);
    return { ...made, undo: { kind: 'draft', id: made.id, changed: m.get('LastModificationTime')?.date } };
  },

  send({ app }, { id }) {
    const m = item(app, id), told = about(m);
    if (m.get('Sent')) throw new ComError('nothing', 'that one has been sent already');
    if (!m.get('Recipients.Count') || !m.get('Recipients').get('ResolveAll')) throw new ComError('nothing', `Outlook does not know who “${told.to}” is`);
    m.get('Send');
    return told;
  },

  remove({ app }, { id }) {
    const m = item(app, id), told = about(m);
    m.get('Delete');
    return told;
  },

  /** @param start as "2026-01-14T15:00"  @param minutes how long  @param to who is invited, or nobody */
  meeting({ app }, { subject, start, minutes = 30, place = '', to = '' }) {
    const m = app.get('CreateItem', APPOINTMENT);
    m.set('Subject', subject);
    m.set('Start', new Date(start));
    m.set('Duration', minutes);
    if (place) m.set('Location', place);
    if (to) {
      m.set('MeetingStatus', MEETING);
      m.set('RequiredAttendees', to);
      if (!m.get('Recipients').get('ResolveAll')) throw new ComError('nothing', `Outlook does not know all of “${to}”, so nothing was sent`);
      m.get('Send');
      return { sent: true };
    }
    m.get('Save');
    return { undo: { kind: 'draft', id: m.get('EntryID'), changed: m.get('LastModificationTime')?.date } };
  },

  undo({ app }, { step, redo }) {
    if (redo) throw new ComError('nothing', 'that can’t be brought back');
    const m = item(app, step.id);
    if (m.get('LastModificationTime')?.date !== step.changed) throw new ComError('nothing', `“${m.get('Subject')}” has been changed or sent since, so I left it`);
    m.get('Delete');
    return { done: true };
  },
};

/** The mail that is open in a window of its own, or the one that is selected. */
function open(app) {
  const m = app.get('ActiveInspector')?.get('CurrentItem') || (app.get('ActiveExplorer.Selection.Count') ? app.get('ActiveExplorer.Selection').get('Item', 1) : null);
  if (m?.get('Class') !== IS_MAIL) throw new ComError('nothing', 'no mail is selected');
  return m;
}

module.exports = { JOBS };
