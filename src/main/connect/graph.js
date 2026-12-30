'use strict';
// Outlook mail and calendar through Microsoft Graph, once the user has signed in there.
const { call, joined, match } = require('./google');
const { Trouble } = require('./net');
const mime = require('./mime');
const { DAY, dayKey, dayOf } = require('./days');

const ME = 'https://graph.microsoft.com/v1.0/me';
const nextPage = (r) => /^https:\/\/graph\.microsoft\.com\/v1\.0\//.test(r['@odata.nextLink'] || '') ? r['@odata.nextLink'] : '';
const person = (r) => ({ name: r?.emailAddress?.name || '', address: r?.emailAddress?.address || '' });
// Without this an answer may come in the zone of the mailbox, or in the one that was last sent.
const IN_UTC = { Prefer: 'outlook.timezone="UTC"' };
const people = (list) => (list || []).map(person).filter((p) => p.address);

class Outlook {
  constructor(pass) {
    this.pass = pass;
    this.listRight = 'mailList';
    this.singleMove = true;
  }

  async address() {
    const me = await call(this.pass, `${ME}?$select=mail,userPrincipalName`);
    return me.mail || me.userPrincipalName;
  }

  async list(q, count) {
    const said = (s) => s.replace(/["\\]/g, ' ').trim();
    const search = [q.from && `from:${said(q.from)}`, q.to && `to:${said(q.to)}`, q.subject && `subject:${said(q.subject)}`, q.words && said(q.words)].filter(Boolean).join(' ');
    const iso = (ms) => new Date(ms).toISOString(), box = q.folder === 'sent' ? '/mailFolders/sentitems' : search ? '' : '/mailFolders/inbox';
    const limits = [q.since || !search ? `receivedDateTime ge ${iso(q.since || 0)}` : '', q.before && `receivedDateTime lt ${iso(q.before)}`, q.unread && 'isRead eq false'].filter(Boolean);
    // Searching and filtering do not go together there, so what a search finds is sifted here.
    const how = search ? `$search=${encodeURIComponent(`"${search}"`)}&$top=${Math.min(100, count * 4)}` : `$filter=${encodeURIComponent(limits.join(' and '))}&$orderby=receivedDateTime desc&$top=${count}`;
    let next = `${ME}${box}/messages?${how}&$select=id,from,toRecipients,ccRecipients,replyTo,subject,receivedDateTime,isRead,internetMessageId`;
    const out = [];
    for (let n = 0; next && n < 10 && out.length < count; n++) {
      const r = await call(this.pass, next, { right: 'mailList' });
      out.push(...(r.value || []).map((m) => ({
        ref: { id: m.id }, from: person(m.from), reply: people(m.replyTo), to: people(m.toRecipients), cc: people(m.ccRecipients), subject: m.subject || '',
        date: Date.parse(m.receivedDateTime), unread: !m.isRead, id: m.internetMessageId || '',
      })).filter((m) => !search || ((!q.unread || m.unread) && (!q.since || m.date >= q.since) && (!q.before || m.date < q.before))));
      next = nextPage(r);
    }
    return out.sort((a, b) => b.date - a.date).slice(0, count);
  }

  async read({ id }, inspectHtml) {
    const url = `${ME}/messages/${encodeURIComponent(id)}`;
    const m = await call(this.pass, `${url}?$select=body,hasAttachments,internetMessageHeaders`, { right: 'mailRead' });
    const files = [];
    let next = m.hasAttachments && `${url}/attachments?$select=name,isInline`;
    for (let n = 0; next && n < 10; n++) {
      const page = await call(this.pass, next, { right: 'mailRead' });
      files.push(...(page.value || []));
      next = nextPage(page);
    }
    if (/^html$/i.test(m.body?.contentType)) inspectHtml?.(m.body.content || '');
    const text = /^html$/i.test(m.body?.contentType) ? mime.fromHtml(m.body.content || '', { strict: true }) : m.body?.content || '';
    return { text: mime.tidy(text), files: files.filter((f) => !f.isInline).map((f) => f.name), references: (m.internetMessageHeaders || []).find((h) => /^references$/i.test(h.name))?.value || '' };
  }

  post(path, raw, right) {
    return this.pass.request(`${ME}${path}`, { right, redirect: 'error', method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: Buffer.from(raw).toString('base64') }).then(async (r) => {
      if (!r.ok) await call({ about: this.pass.about, request: async () => r }, ''); // puts it into words
    });
  }

  send({ raw, bcc }) {
    return this.post('/sendMail', bcc.length ? `Bcc: ${bcc.join(', ')}\r\n${raw}` : raw, 'mailSend');
  }

  draft({ raw }) {
    return this.post('/messages', raw, 'mailDraft');
  }

  async archive(refs) {
    for (const r of refs) await call(this.pass, `${ME}/messages/${encodeURIComponent(r.id)}/move`, { right: 'mailModify', method: 'POST', body: { destinationId: 'archive' } });
  }

  close() {}
}

class OutlookCalendar {
  constructor(pass) {
    Object.assign(this, { pass, writable: true });
  }

  async events(from, to) {
    const out = [];
    let next = `${ME}/calendarView?startDateTime=${new Date(from).toISOString()}&endDateTime=${new Date(to).toISOString()}&$top=200&$select=id,iCalUId,subject,location,bodyPreview,changeKey,start,end,originalStartTimeZone,originalEndTimeZone,isAllDay,isCancelled,showAs,attendees,organizer,isOrganizer,type,responseStatus,onlineMeeting`;
    for (let n = 0; next && n < 8; n++) {
      const r = await call(this.pass, next, { right: 'calendarRead', headers: IN_UTC });
      // Asked for by the hour in UTC, a whole day of yesterday or tomorrow comes along for everybody who does not live there.
      out.push(...(r.value || []).filter((e) => !e.isCancelled).map(fromGraph).filter((e) => !e.allDay || (e.start < to && e.end > from)));
      next = nextPage(r);
    }
    return out;
  }

  body(e) {
    const at = (ms) => ({ dateTime: new Date(ms).toISOString().slice(0, 19), timeZone: 'UTC' });
    const day = (key, more = 0) => ({ dateTime: `${dayKey(dayOf(key, more))}T00:00:00`, timeZone: 'UTC' });
    return {
      ...(e.title !== undefined && { subject: e.title }), ...(e.place !== undefined && { location: { displayName: e.place } }), ...(e.text !== undefined && { body: { contentType: 'text', content: e.text } }),
      ...(e.start !== undefined && (e.allDay ? { isAllDay: true, start: day(e.day), end: day(e.lastDay, 1) } : { isAllDay: false, start: at(e.start), end: at(e.end) })),
      ...(e.guests?.length && { attendees: e.guests.map((address) => ({ type: 'required', emailAddress: { address } })) }),
    };
  }

  async inspect(ref) {
    const raw = await call(this.pass, `${ME}/events/${encodeURIComponent(ref.id)}`, { right: 'calendarWrite', headers: IN_UTC });
    if (raw.isCancelled) return null;
    return { ...this.saved(raw), attendees: raw.attendees || [], original: {
      body: raw.body, showAs: raw.showAs, sensitivity: raw.sensitivity, isReminderOn: raw.isReminderOn, reminderMinutesBeforeStart: raw.reminderMinutesBeforeStart,
    } };
  }

  saved(raw) {
    if (!raw?.id || !raw.start || !raw.end) throw new Trouble('Outlook did not confirm the event details. Check the calendar before trying again.');
    return fromGraph(raw);
  }

  add(e) {
    return call(this.pass, `${ME}/events`, { right: 'calendarWrite', headers: IN_UTC, method: 'POST', body: { ...this.body(e), ...e.restore, ...(e.retryId && { transactionId: e.retryId }) } });
  }

  async change(old, e) {
    if (e.text !== undefined && old.online) throw new Trouble('Edit those notes in Outlook to keep the meeting link intact.', 'refused');
    const body = this.body(e);
    if (e.guests?.length) body.attendees = joined(old.attendees || (await call(this.pass, `${ME}/events/${encodeURIComponent(old.ref.id)}?$select=attendees`, { right: 'calendarWrite' })).attendees, body.attendees, (a) => a.emailAddress?.address);
    Object.assign(body, e.restore);
    return call(this.pass, `${ME}/events/${encodeURIComponent(old.ref.id)}`, { right: 'calendarWrite', headers: { ...IN_UTC, ...match(old) }, method: 'PATCH', body });
  }

  remove(old) {
    return call(this.pass, `${ME}/events/${encodeURIComponent(old.ref.id)}`, { right: 'calendarWrite', headers: match(old), method: 'DELETE' });
  }
}

/** The moment that { dateTime, timeZone } means. The time is one on the wall there, and UTC only when it says so or says nothing. */
function momentOf(t) {
  const wall = Date.parse(`${t.dateTime.slice(0, 19)}Z`), name = t.timeZone;
  if (!name || /^(?:UTC|tzone:\/\/Microsoft\/Utc)$/i.test(name)) return wall;
  const { namedZone, toUtc } = require('./ical'), zone = namedZone(name);
  return zone ? toUtc(wall, zone) : wall;
}

/**
 * The day that a whole day begins or ends on. It is a date and belongs to no zone, so it is not to be converted.
 * When Outlook has done so all the same, the time is no longer midnight, and the day is the one that it was where it was made.
 */
function dateOf(t, made) {
  const wall = Date.parse(`${t.dateTime.slice(0, 19)}Z`), key = (ms) => new Date(ms).toISOString().slice(0, 10);
  if (wall % DAY === 0) return key(wall);
  const zone = made && require('./ical').namedZone(made), at = momentOf(t), there = zone ? at + zone.offset(at) : NaN;
  return key(there % DAY === 0 ? there : Math.round(at / DAY) * DAY);
}

function fromGraph(e) {
  const allDay = !!e.isAllDay, day = allDay && dateOf(e.start, e.originalStartTimeZone), next = allDay && dateOf(e.end, e.originalEndTimeZone || e.originalStartTimeZone);
  const mine = e.isOrganizer !== false, organizer = person(e.organizer);
  return {
    uid: e.iCalUId || e.id, title: e.subject || '', place: e.location?.displayName || '', link: e.onlineMeeting?.joinUrl || '', text: e.bodyPreview || '', recurring: e.type && e.type !== 'singleInstance',
    allDay, ...(allDay ? { day, lastDay: dayKey(dayOf(next, -1)), start: dayOf(day).getTime(), end: dayOf(next).getTime() } : { start: momentOf(e.start), end: momentOf(e.end) }),
    busy: e.showAs !== 'free' && e.responseStatus?.response !== 'declined', declined: e.responseStatus?.response === 'declined',
    // The guests of the user's own event are told of a change. In somebody else's it is that person's business.
    others: mine ? people(e.attendees).map((p) => p.address).filter((a) => a !== organizer.address) : [organizer.address].filter(Boolean), theirs: mine ? '' : organizer.name || organizer.address, calendar: '',
    online: !!(e.isOnlineMeeting || e.onlineMeeting?.joinUrl),
    ref: { id: e.id, etag: e['@odata.etag'], changeKey: e.changeKey }, fixed: false,
  };
}

module.exports = { Outlook, OutlookCalendar };
