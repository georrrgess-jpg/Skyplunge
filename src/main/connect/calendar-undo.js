'use strict';
// The journal keeps only an encrypted inverse, with no credentials or live account objects.
// Undo previews never talk to a provider or cause a permissions prompt.
const { randomUUID } = require('node:crypto');
const { Trouble } = require('./net');
const { label } = require('./selection');

function snapshot(e) {
  const { ref, title, start, end, allDay, day, lastDay, place, text, others, recurring } = e;
  return { ref, title, start, end, allDay, day, lastDay, place, text, others, recurring };
}

function check(expected, actual) {
  const a = expected.ref, b = actual?.ref;
  if (!b || a.id !== b.id || (a.etag ? a.etag !== b.etag : a.changeKey ? a.changeKey !== b.changeKey :
    expected.start !== actual.start || expected.end !== actual.end || expected.title !== actual.title ||
    expected.place !== actual.place || JSON.stringify(expected.others) !== JSON.stringify(actual.others))) {
    throw new Trouble('The event has changed since I last saw it. Please check the calendar.', 'changed');
  }
  return actual;
}

function inverse(before, patch) {
  if (!patch) {
    // A deletion cannot unsend cancellations. Make one copy without sending new invitations.
    return { ...snapshot(before), restore: before.original, retryId: randomUUID().replaceAll('-', '') };
  }
  const { title, place, text, start, end, day, lastDay, allDay, original } = before;
  return {
    ...(patch.start !== undefined && { start, end, day, lastDay, allDay }),
    ...(patch.title !== undefined && { title }), ...(patch.place !== undefined && { place }),
    ...(patch.text !== undefined && { text }),
    restore: {
      ...(patch.text !== undefined && { description: original.description, body: original.body }),
      ...(patch.guests && { attendees: before.attendees || [] }),
    },
  };
}

const summary = { add: 'Added a calendar event', change: 'Changed a calendar event', delete: 'Deleted a calendar event' };

function remember(calendars, account, how, event, back) {
  const history = calendars.undo?.();
  if (!history || !calendars.vault) return;
  try {
    const sealed = calendars.vault.lock({ account: account.id, how, event: snapshot(event), back });
    history.done({ op: 'calendar', how, sealed }, { text: summary[how] });
  } catch {
    throw new Trouble('The calendar changed, but I couldn’t save Undo. Please check the calendar before trying again.');
  }
}

function way(calendars, step, agree, range) {
  const data = calendars.vault?.open(step.sealed);
  if (!data || data.how !== step.how || !data.event?.ref?.id) return { why: 'I can’t open the saved calendar change' };
  const { event, how, back } = data;
  const account = calendars.accounts().find((a) => a.id === data.account && a.cal.writable);
  if (!account) return { why: 'the original calendar is disconnected' };
  const name = String(event.title || 'Untitled').replace(/\s+/g, ' ').slice(0, 90);
  const action = how === 'add' ? 'Delete' : how === 'delete' ? 'Restore a copy of' : 'Undo the changes to';
  const notice = how === 'delete' ? ' This creates one event without sending invitations.' :
    event.others?.length ? ' Guests may be notified.' : '';
  const when = how === 'change' && back.start !== undefined ? ` Return it to ${range(back)}.` : '';
  return { act: async () => {
    const reply = await agree(`${action} “${name}”, ${range(event)}, in ${label(account)}?${when}${notice}`);
    if (!reply?.yes) throw new Trouble('I left the calendar alone', 'refused');
    await calendars.run(account, async (cal) => {
      if (how === 'delete') {
        const still = await cal.inspect(event.ref).catch((e) => {
          if (e.code !== 'gone') throw e;
          return null;
        });
        if (still) throw new Trouble('The original event is already there', 'changed');
        cal.saved(await cal.add(back, event.ref.calendar), event.ref.calendar);
      } else {
        const now = check(event, await cal.inspect(event.ref));
        if (how === 'add') await cal.remove(now);
        else cal.saved(await cal.change(now, back), event.ref.calendar);
      }
      calendars.forget(account, event.ref);
    });
  } };
}

module.exports = { check, inverse, remember, way, summary };
