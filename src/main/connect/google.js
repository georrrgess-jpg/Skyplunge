'use strict';
// Gmail and Google Calendar through Google's own interfaces, once the user has signed in there.
const { Trouble } = require('./net');
const mime = require('./mime');
const { gmailQuery } = require('./imap');
const { dayKey, dayOf } = require('./days');

const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me', CALENDAR = 'https://www.googleapis.com/calendar/v3';
const JSON_TYPE = { 'Content-Type': 'application/json' };

/** Asks for JSON, and puts what goes wrong into words. */
async function call(pass, url, { body, headers, ...options } = {}) {
  const r = await pass.request(url, { redirect: 'error', ...options, headers: { ...(body ? JSON_TYPE : {}), ...headers }, ...(body ? { body: JSON.stringify(body) } : {}) });
  if (r.ok) return r.text ? r.json() : {};
  let reason = '';
  try {
    const e = JSON.parse(r.text).error;
    reason = e.message || e.code || '';
  } catch {}
  const { who } = pass.about;
  if (r.status === 404 || r.status === 410) throw new Trouble('That is no longer there. It may have been moved or deleted.', 'gone');
  if (r.status === 412 || r.status === 409) throw new Trouble('That changed since I last saw it. Please check it again.', 'changed');
  if (r.status === 429 || (r.status === 403 && /rate|quota|limit/i.test(reason))) throw new Trouble(`${who} asks me to slow down. Try again in a minute.`, 'slow');
  if (r.status === 403) throw new Trouble(`${who} did not give me the right for that. Check this account in Connections.`, 'auth');
  if (r.status >= 500) throw new Trouble(`${who} has a problem of its own right now. Try again later.`, 'offline');
  throw new Trouble(`${who} refused that request.`, 'refused');
}

const mail = (pass, url) => call(pass, url, { right: 'mailRead' });
const calendar = (pass, url) => call(pass, url, { right: 'calendarRead' });
const match = (old) => old.ref.etag ? { 'If-Match': old.ref.etag } : {};

class Gmail {
  constructor(pass) {
    this.pass = pass;
  }

  async address() {
    return (await mail(this.pass, `${GMAIL}/profile`)).emailAddress;
  }

  async list(q, count) {
    const box = q.folder === 'sent' ? 'in:sent' : 'in:inbox';
    const found = await mail(this.pass, `${GMAIL}/messages?maxResults=${count}&q=${encodeURIComponent(`${q.words || q.from || q.to || q.subject ? (q.folder ? box : '') : box} ${gmailQuery(q)}`.trim())}`);
    const want = ['From', 'To', 'Cc', 'Reply-To', 'Subject', 'Message-ID'].map((h) => `&metadataHeaders=${h}`).join('');
    const all = await Promise.all((found.messages || []).map((m) => mail(this.pass, `${GMAIL}/messages/${encodeURIComponent(m.id)}?format=metadata${want}`)));
    return all.map((m) => {
      const h = heads(m.payload);
      return {
        ref: { id: m.id, thread: m.threadId }, from: mime.addresses(h.from)[0] || { name: '', address: '' }, reply: mime.addresses(h['reply-to']), to: mime.addresses(h.to), cc: mime.addresses(h.cc),
        subject: mime.words(h.subject), date: Number(m.internalDate), unread: (m.labelIds || []).includes('UNREAD'), id: h['message-id'] || '',
      };
    }).sort((a, b) => b.date - a.date);
  }

  async read({ id }, inspectHtml) {
    const m = await mail(this.pass, `${GMAIL}/messages/${encodeURIComponent(id)}?format=full`);
    const all = [];
    (function walk(p) {
      if (p.parts) return p.parts.forEach(walk);
      all.push(p);
    })(m.payload || {});
    const texts = all.filter((p) => /^text\//.test(p.mimeType)), nameless = texts.filter((p) => !p.filename);
    // Exchange gives the words of a mail a file name at times. They count as such when there are no others.
    const words = nameless.length ? nameless : texts.filter((p) => /^text\/(?:plain|html)$/.test(p.mimeType) && !/^\s*attachment/i.test(heads(p)['content-disposition'] || '')).slice(0, 2), plain = words.filter((p) => p.mimeType === 'text/plain');
    // Gmail usually supplies both variants. Do not download extra attachments for a check.
    if (inspectHtml && plain.length) for (const p of words.filter((p) => p.mimeType === 'text/html' && p.body?.data).slice(0, 3)) {
      inspectHtml(mime.decode(Buffer.from(p.body.data.slice(0, 300000), 'base64url'), /charset="?([^";]+)/i.exec(heads(p)['content-type'])?.[1] || 'utf-8'));
    }
    const body = await Promise.all((plain.length ? plain : words.filter((p) => p.mimeType === 'text/html')).slice(0, 6).map(async (p) => {
      const data = p.body?.data || (p.body?.attachmentId ? (await mail(this.pass, `${GMAIL}/messages/${encodeURIComponent(id)}/attachments/${encodeURIComponent(p.body.attachmentId)}`)).data : '');
      const s = mime.decode(Buffer.from(data || '', 'base64url'), /charset="?([^";]+)/i.exec(heads(p)['content-type'])?.[1] || 'utf-8');
      if (p.mimeType === 'text/html') inspectHtml?.(s);
      return p.mimeType === 'text/html' ? mime.fromHtml(s, { strict: true }) : s;
    }));
    return { text: mime.tidy(body.join('\n')), files: all.filter((p) => p.filename && !words.includes(p)).map((p) => p.filename), references: heads(m.payload).references || '' };
  }

  send({ raw, answers, bcc }) {
    // Hidden recipients are read from the mail itself here, and taken out by Google.
    return call(this.pass, `${GMAIL}/messages/send`, { right: 'mailSend', method: 'POST', body: { raw: Buffer.from(bcc.length ? withBcc(raw, bcc) : raw).toString('base64url'), ...(answers?.ref?.thread ? { threadId: answers.ref.thread } : {}) } });
  }

  draft({ raw, answers }) {
    return call(this.pass, `${GMAIL}/drafts`, { right: 'mailDraft', method: 'POST', body: { message: { raw: Buffer.from(raw).toString('base64url'), ...(answers?.ref?.thread ? { threadId: answers.ref.thread } : {}) } } });
  }

  archive(refs) {
    return call(this.pass, `${GMAIL}/messages/batchModify`, { right: 'mailModify', method: 'POST', body: { ids: refs.map((r) => r.id), removeLabelIds: ['INBOX'] } });
  }

  close() {}
}

const heads = (payload) => Object.fromEntries((payload?.headers || []).map((h) => [h.name.toLowerCase(), h.value]));
const withBcc = (raw, bcc) => `Bcc: ${bcc.join(', ')}\r\n${raw}`;

class GoogleCalendar {
  constructor(pass) {
    Object.assign(this, { pass, writable: true });
  }

  async calendars() {
    if (!this.known || Date.now() - this.known.at > 3600e3) {
      const { items = [] } = await calendar(this.pass, `${CALENDAR}/users/me/calendarList?minAccessRole=reader&fields=items(id,summary,summaryOverride,selected,primary,accessRole,backgroundColor)`);
      this.known = { at: Date.now(), list: items.filter((c) => c.primary || c.selected) }; // those the user has switched on there
    }
    return this.known.list;
  }

  async events(from, to) {
    const all = await Promise.all((await this.calendars()).map(async (c) => {
      const out = [];
      for (let page = '', n = 0; n < 8; n++) {
        const r = await calendar(this.pass, `${CALENDAR}/calendars/${encodeURIComponent(c.id)}/events?singleEvents=true&orderBy=startTime&maxResults=250&timeMin=${new Date(from).toISOString()}&timeMax=${new Date(to).toISOString()}${page && `&pageToken=${encodeURIComponent(page)}`}`);
        out.push(...(r.items || []).filter((e) => e.status !== 'cancelled' && e.start).map((e) => fromGoogle(e, c)));
        if (!(page = r.nextPageToken || '')) break;
      }
      return out;
    }));
    return all.flat();
  }

  /** @param e { title, start, end, allDay, day, lastDay, place, text, guests: [addresses] }, of which a change holds only what is new */
  body(e) {
    const at = (ms) => ({ dateTime: new Date(ms).toISOString(), date: null });
    const day = (key, more = 0) => ({ date: dayKey(dayOf(key, more)), dateTime: null }); // the end is the day after the last one
    return {
      ...(e.title !== undefined && { summary: e.title }), ...(e.place !== undefined && { location: e.place }), ...(e.text !== undefined && { description: e.text }),
      ...(e.start !== undefined && (e.allDay ? { start: day(e.day), end: day(e.lastDay, 1) } : { start: at(e.start), end: at(e.end) })),
      ...(e.guests?.length && { attendees: e.guests.map((email) => ({ email })) }),
    };
  }

  async inspect(ref) {
    const raw = await call(this.pass, `${CALENDAR}/calendars/${encodeURIComponent(ref.calendar)}/events/${encodeURIComponent(ref.id)}`, { right: 'calendarWrite' });
    if (raw.status === 'cancelled') return null;
    return { ...this.saved(raw, ref.calendar), attendees: raw.attendees || [], original: {
      description: raw.description || '', transparency: raw.transparency, visibility: raw.visibility, reminders: raw.reminders,
    } };
  }

  saved(raw, calendar = 'primary') {
    if (!raw?.id || !raw.start || !raw.end) throw new Trouble('Google did not confirm the event details. Check the calendar before trying again.');
    return fromGoogle(raw, { id: calendar, primary: calendar === 'primary', accessRole: 'owner' });
  }

  add(e, target = 'primary') {
    return call(this.pass, `${CALENDAR}/calendars/${encodeURIComponent(target)}/events?sendUpdates=${e.guests?.length ? 'all' : 'none'}`, { right: 'calendarWrite', method: 'POST', body: { ...this.body(e), ...e.restore, ...(e.retryId && { id: e.retryId }) } });
  }

  async change(old, e) {
    const url = `${CALENDAR}/calendars/${encodeURIComponent(old.ref.calendar)}/events/${encodeURIComponent(old.ref.id)}`, body = this.body(e);
    // The list of guests is replaced as a whole, so those who are on it, and what they answered, go along.
    if (e.guests?.length) body.attendees = joined(old.attendees || (await call(this.pass, `${url}?fields=attendees`, { right: 'calendarWrite' })).attendees, body.attendees, (a) => a.email);
    Object.assign(body, e.restore);
    return call(this.pass, `${url}?sendUpdates=${old.others.length || e.guests?.length ? 'all' : 'none'}`, { right: 'calendarWrite', headers: match(old), method: 'PATCH', body });
  }

  remove(old) {
    return call(this.pass, `${CALENDAR}/calendars/${encodeURIComponent(old.ref.calendar)}/events/${encodeURIComponent(old.ref.id)}?sendUpdates=${old.others.length ? 'all' : 'none'}`, { right: 'calendarWrite', headers: match(old), method: 'DELETE' });
  }
}

/** Those on the list, and the new ones who are not on it yet. */
const joined = (old = [], more, key) => [...old, ...more.filter((m) => !old.some((o) => key(o)?.toLowerCase() === key(m).toLowerCase()))];

function fromGoogle(e, c) {
  const allDay = !!e.start.date, me = (e.attendees || []).find((a) => a.self);
  const others = (e.attendees || []).filter((a) => !a.self && !a.resource).map((a) => a.email);
  return {
    uid: e.iCalUID || e.id, title: e.summary || '', place: e.location || '', link: e.hangoutLink || '', text: e.description ? mime.tidy(mime.fromHtml(e.description)) : '', recurring: !!e.recurringEventId,
    allDay, ...(allDay ? { day: e.start.date, lastDay: dayKey(dayOf(e.end.date, -1)), start: dayOf(e.start.date).getTime(), end: dayOf(e.end.date).getTime() } : { start: Date.parse(e.start.dateTime), end: Date.parse(e.end.dateTime) }),
    busy: e.transparency !== 'transparent' && me?.responseStatus !== 'declined', declined: me?.responseStatus === 'declined',
    others, theirs: e.organizer && !e.organizer.self ? e.organizer.displayName || e.organizer.email : '', calendar: c.primary ? '' : c.summaryOverride || c.summary, color: c.backgroundColor || '',
    ref: { calendar: c.primary ? 'primary' : c.id, id: e.id, etag: e.etag }, fixed: !/^(?:owner|writer)$/.test(c.accessRole),
  };
}

module.exports = { Gmail, GoogleCalendar, call, joined, match };
