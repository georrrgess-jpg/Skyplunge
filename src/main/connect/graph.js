'use strict';
// Outlook mail and calendar through Microsoft Graph, once the user has signed in there.
const { call, joined } = require('./google');
const mime = require('./mime');
const { dayKey, dayOf } = require('./days');

const ME = 'https://graph.microsoft.com/v1.0/me';
const person = (r) => ({ name: r?.emailAddress?.name || '', address: r?.emailAddress?.address || '' });
const people = (list) => (list || []).map(person).filter((p) => p.address);

class Outlook {
  constructor(pass) {
    this.pass = pass;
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
    const { value = [] } = await call(this.pass, `${ME}${box}/messages?${how}&$select=id,from,toRecipients,ccRecipients,replyTo,subject,receivedDateTime,isRead,internetMessageId`);
    return value.map((m) => ({
      ref: { id: m.id }, from: person(m.from), reply: people(m.replyTo), to: people(m.toRecipients), cc: people(m.ccRecipients), subject: m.subject || '',
      date: Date.parse(m.receivedDateTime), unread: !m.isRead, id: m.internetMessageId || '',
    })).filter((m) => !search || ((!q.unread || m.unread) && (!q.since || m.date >= q.since) && (!q.before || m.date < q.before))).sort((a, b) => b.date - a.date).slice(0, count);
  }

  async read({ id }, inspectHtml) {
    const m = await call(this.pass, `${ME}/messages/${id}?$select=body,hasAttachments,internetMessageHeaders`);
    const files = m.hasAttachments ? (await call(this.pass, `${ME}/messages/${id}/attachments?$select=name,isInline`)).value || [] : [];
    if (m.body?.contentType === 'html') inspectHtml?.(m.body.content || '');
    const text = m.body?.contentType === 'html' ? mime.fromHtml(m.body.content || '') : m.body?.content || '';
    return { text: mime.tidy(text), files: files.filter((f) => !f.isInline).map((f) => f.name), references: (m.internetMessageHeaders || []).find((h) => /^references$/i.test(h.name))?.value || '' };
  }

  post(path, raw) {
    return this.pass.request(`${ME}${path}`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: Buffer.from(raw).toString('base64') }).then(async (r) => {
      if (!r.ok) await call({ about: this.pass.about, request: async () => r }, ''); // puts it into words
    });
  }

  send({ raw, bcc }) {
    return this.post('/sendMail', bcc.length ? `Bcc: ${bcc.join(', ')}\r\n${raw}` : raw);
  }

  draft({ raw }) {
    return this.post('/messages', raw);
  }

  async archive(refs) {
    for (const r of refs) await call(this.pass, `${ME}/messages/${r.id}/move`, { method: 'POST', body: { destinationId: 'archive' } });
  }

  close() {}
}

class OutlookCalendar {
  constructor(pass) {
    Object.assign(this, { pass, writable: true });
  }

  async events(from, to) {
    const out = [];
    let next = `${ME}/calendarView?startDateTime=${new Date(from).toISOString()}&endDateTime=${new Date(to).toISOString()}&$top=200&$select=id,iCalUId,subject,location,bodyPreview,start,end,isAllDay,isCancelled,showAs,attendees,organizer,isOrganizer,type,responseStatus,onlineMeeting`;
    for (let n = 0; next && n < 8; n++) {
      const r = await call(this.pass, next); // times come in UTC unless asked otherwise
      out.push(...(r.value || []).filter((e) => !e.isCancelled).map(fromGraph));
      next = /^https:\/\/graph\.microsoft\.com\//.test(r['@odata.nextLink'] || '') ? r['@odata.nextLink'] : '';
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

  add(e) {
    return call(this.pass, `${ME}/events`, { method: 'POST', body: this.body(e) });
  }

  async change(old, e) {
    const body = this.body(e);
    if (e.guests?.length) body.attendees = joined((await call(this.pass, `${ME}/events/${old.ref.id}?$select=attendees`)).attendees, body.attendees, (a) => a.emailAddress?.address);
    return call(this.pass, `${ME}/events/${old.ref.id}`, { method: 'PATCH', body });
  }

  remove(old) {
    return call(this.pass, `${ME}/events/${old.ref.id}`, { method: 'DELETE' });
  }
}

function fromGraph(e) {
  const utc = (t) => Date.parse(`${t.dateTime.slice(0, 19)}Z`), allDay = !!e.isAllDay;
  const mine = e.isOrganizer !== false, organizer = person(e.organizer);
  return {
    uid: e.iCalUId || e.id, title: e.subject || '', place: e.location?.displayName || '', link: e.onlineMeeting?.joinUrl || '', text: e.bodyPreview || '', recurring: e.type && e.type !== 'singleInstance',
    allDay, ...(allDay ? { day: e.start.dateTime.slice(0, 10), lastDay: dayKey(dayOf(e.end.dateTime.slice(0, 10), -1)), start: dayOf(e.start.dateTime.slice(0, 10)).getTime(), end: dayOf(e.end.dateTime.slice(0, 10)).getTime() } : { start: utc(e.start), end: utc(e.end) }),
    busy: e.showAs !== 'free' && e.responseStatus?.response !== 'declined', declined: e.responseStatus?.response === 'declined',
    // The guests of the user's own event are told of a change. In somebody else's it is that person's business.
    others: mine ? people(e.attendees).map((p) => p.address).filter((a) => a !== organizer.address) : [organizer.address].filter(Boolean), theirs: mine ? '' : organizer.name || organizer.address, calendar: '',
    ref: { id: e.id }, fixed: false,
  };
}

module.exports = { Outlook, OutlookCalendar };
