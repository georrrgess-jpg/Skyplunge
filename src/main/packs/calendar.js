'use strict';
// Commands for the calendars, without the screen: the connected ones, and the one that Bob keeps on this PC.
const { label } = require('../connect/selection');
const { span, dayName, stamp, dayKey } = require('../connect/days');
const { content, cut } = require('../connect/mail');
const { readWhen, readGuests, range, lines } = require('../connect/calendar');
const { KIND } = require('../calendar/voice');
const shared = require('./connections');
const { said } = require('../calendar/leave');
const put = new WeakMap(); // agent -> { wish, names }

const ABOUT = /\b(?:(?:job )?interviews?|(?:put|write|add|enter|note) (?:that|it|this|them|those) (?:in|down|on)(?= (?:my|the|there|for)\b|\s*[,.!?]|$)|(?:move|shift|push|cancel|call off|postpone) (?:the |my |our |that )?(?:\w+ ){0,3}(?:thing|one|appointment|lesson|class|party|trip)|dentist|haircut|(?:dinner|lunch|breakfast|brunch|coffee|drinks) with|calendars?|schedule|agenda|diary|meetings?|appointments?|events?|invit\w+|reschedule|free (?:time|slot)|(?:am|are|is) (?:i|we) (?:free|busy|available)|when (?:am|are) (?:i|we)|what'?s on|book (?:a |an )?(?:slot|time|hour|call)|(?:i|we) have time|my (?:day|week|month|weekend) look|(?:put|add|block|move|cancel|shift) .{2,50} (?:(?:on|to|for|at|until|from) (?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|tomorrow|\d{1,2}(?::\d\d)?(?: ?[ap]m)?$)|tomorrow|o['’ ]?clock))\b/i;

// A day or an hour together with what people do then: “parents’ evening is Thursday at six, put it in”, “she comes later on Tuesday”.
const DAY = /\b(?:today|tonight|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|next (?:week|month|weekend)|this weekend|the \d{1,2}(?:st|nd|rd|th)|\d{1,2}(?:st|nd|rd|th)? (?:of )?(?:january|february|march|april|may|june|july|august|september|october|november|december)|(?:january|february|march|april|may|june|july|august|september|october|november|december) \d{1,2}|at (?:\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|noon)|o['’]?clock|half past|quarter (?:past|to)|same time)\b/i;
const THEN = /\b(?:parents['’]? evening|babysit\w*|plans|(?:put|pop|pencil|stick|write|note|jot|get) (?:it|that|this|them|those|her|him|us) (?:in|down)|save the date|com(?:es?|ing)|arriv\w+|visit\w*|leav(?:es?|ing)|fly(?:ing)?|(?:pick|picking|drop|dropping) (?:\w+ )?(?:up|off)|seeing|moved? (?:it|that|them|to)|at (?:the )?same time)\b/i;
const SCREEN = /^(?:(?:please|can you|could you|bob)[, ]+)*(?:open|click|press|type|scroll|close|search|google|play|pause|mute|minimi[sz]e|maximi[sz]e|download|print|screenshot|write (?:an? )?(?:mail|email|letter))\b/i;
const sometime = (text) => DAY.test(text) && (THEN.test(text) || KIND.test(text)) && !SCREEN.test(text);

/** Whether there is a calendar of Bob’s own to work with. */
const ownBook = () => !!shared.link?.whole?.book;

const days = (text) => {
  const got = span(text);
  if (!got) throw new Error(`"${cut(text, 40)}" is not a day I know; write 2026-12-24, or 2026-12-24 to 2026-12-27, or this week`);
  return got;
};
/** "2026-12-24 15:00 for 45, every 2 weeks until 2027-03-01" */
const timing = (text) => {
  const m = /^(.+?),? (?:every|each) (?:(\d{1,2}|other|second|third|fourth) )?(day|weekday|week|month|year)s?(?:,? until (\d{4}-\d\d-\d\d))?$/i.exec(text.trim());
  if (!m) return readWhen(text);
  const every = { other: 2, second: 2, third: 3, fourth: 4 }[m[2]?.toLowerCase()] || Number(m[2]) || 1;
  return { ...readWhen(m[1]), repeat: { day: 'daily', weekday: 'weekdays', week: 'weekly', month: 'monthly', year: 'yearly' }[m[3].toLowerCase()], ...(every > 1 && { every }), ...(m[4] && { until: m[4] }) };
};
const number = (s) => {
  const m = /^#?(\d+)$/.exec(s.trim());
  if (!m) throw new Error('it needs the number of an event from calendar list');
  return Number(m[1]);
};
const some = (list) => `${list.slice(0, 6).join(', ')}${list.length > 6 ? ` and ${list.length - 6} more` : ''}`;
const named = (s) => `“${cut((s || 'no title').replace(/\s+/g, ' ').replace(/[“”]/g, '"'), 80)}”`;
const FROM_FRONT = /\b(?:put|add|save|enter|copy|note|get|write) (?:it|this|that|these|those|them|all of (?:it|them)|the (?:\S+ ){1,3}?)\s*(?:in|into|to|on|onto)\b.*\b(?:calendar|schedule|agenda|diary)\b/i;
const WHEN_IT_IS = /\d|\b(?:today|tonight|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day|next (?:week|month)|noon|midnight|(?:at|from|until) (?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|half|quarter))\b/i;

module.exports = {
  order: 69,
  when: { test: (text) => (shared.link?.has('calendar') || ownBook()) && (ABOUT.test(text) || sometime(text) || !!shared.link?.entries?.(text)) },
  // "Put the meeting in my calendar", with the mail about it in front: when it is stands there, and nowhere in what they said.
  noScreen: { test: (text) => /\b(?:calendar|schedule|agenda|diary|appointments?)\b/i.test(text) && !(FROM_FRONT.test(text) && !WHEN_IT_IS.test(text)) },
  get section() { return `${shared.link?.has('calendar') ? 'Their calendar is connected' : 'You keep their calendar on this PC'}. Use these lines instead of the screen; end the call to see the result:
calendar list DAYS    numbered. DAYS: today, this week, 2026-12-24, or 2026-12-24 to 2026-12-27
calendar free DAYS 60    free hours
calendar add WHEN | TITLE | PLACE | GUESTS | NOTES    WHEN: 2026-12-24 15:00 for 45, or 2026-12-24; on this PC also with ", every 2 weeks until 2027-03-01" or every day, weekday, month, year. PLACE, GUESTS (addresses) and NOTES optional
calendar change N | when WHEN | title TITLE | place PLACE | invite ADDRESS    only changes
calendar delete N    of a series only this date
After list, free or add put in:ACCOUNT to choose an account; if unclear, ask. Changes ask for approval automatically and have Undo.`; },
  ops: {
    calendar: {
      quiet: true,
      words: true,
      lasting: ({ act }) => !['list', 'free'].includes(act),
      parse(rest, unescapeText) {
        const [, act = '', input = ''] = /^\s*(\S+)\s*([^]*)$/.exec(rest) || [];
        const selected = /^(?:add|create|list|free)$/i.test(act) && /^in:(?:"([^"]+)"|(\S+))\s+/i.exec(input);
        const more = selected ? input.slice(selected[0].length) : input;
        const account = selected ? { account: selected[1] || selected[2] } : {};
        const fields = more.split('|').map((s) => unescapeText(s).trim());
        switch (act.toLowerCase()) {
          case 'list':
            return { act: 'list', ...account, ...days(more) };
          case 'free': {
            const m = /^([^]*?)(?:\s+(?:for\s+)?(\d{1,3})(?:\s*min\w*)?)?$/.exec(more.trim());
            return { act: 'free', ...account, ...days(m[1]), least: Number(m[2]) || 30 };
          }
          case 'create':
          case 'add':
            if (!fields[1]) throw new Error('calendar add needs WHEN | TITLE');
            return { act: 'add', ...account, event: { ...timing(fields[0]), title: fields[1].slice(0, 200), place: fields[2] || '', guests: readGuests(fields[3]), text: fields.slice(4).join(' | ') } };
          case 'move':
          case 'change': {
            if (/^move$/i.test(act) && fields[1] && !/^when\b/i.test(fields[1])) fields[1] = 'when ' + fields[1];
            const cmd = { act: 'change', n: number(fields[0]), what: {} };
            for (const f of fields.slice(1)) {
              const m = /^(when|title|place|notes|invite)[:\s]\s*([^]+)$/i.exec(f);
              if (!m) throw new Error('calendar change N | then when, title, place, notes or invite and the new one');
              cmd.what[m[1].toLowerCase()] = m[2].trim();
            }
            if (!Object.keys(cmd.what).length) throw new Error('calendar change needs what is to change');
            if (cmd.what.when) readWhen(cmd.what.when); // to say so at once when it makes no sense
            if (cmd.what.invite) readGuests(cmd.what.invite);
            return cmd;
          }
          case 'delete':
            return { act: 'delete', n: number(more) };
          default:
            throw new Error('calendar knows: list DAYS, free DAYS MINUTES, add WHEN | TITLE | PLACE | GUESTS | NOTES, change N | when WHEN, delete N');
        }
      },
      describe: (cmd) => ({ list: 'Looking at your calendar', free: 'Looking for free time', add: `Adding ${named(cmd.event?.title)}`, change: 'Changing the event', delete: 'Deleting the event' })[cmd.act],
      async run(agent, cmd, { batch, signal }) {
        const calendars = shared.link?.whole || shared.link?.calendars, { until } = shared;
        // What only stands on this PC is put in without a question, and changed when they said so: nobody is told, and it can be
        // taken back. Who wants to be asked before every step is asked.
        const wish = agent.goal?.words?.() || agent.wish || '', free = agent.settings?.get?.('approval') !== 'always';
        const agree = (question, account, leave) => (account?.local && leave && free ? true : shared.agreed(agent, batch, signal, question, { calendar: true }));
        const own = put.get(agent)?.wish === wish ? put.get(agent).names : new Set(); // what he has put in himself for this
        const options = { account: cmd.account, interactive: true, separate: cmd.act === 'list' };
        if (!shared.link?.has('calendar') && !ownBook()) throw new Error('no calendar is connected, so use their calendar on the screen');
        const say = (text) => batch.notes.push(text);
        const partly = ({ failed, old }) => (failed.length ? ` Not everything could be asked: ${failed.join(' ')}` : Number.isFinite(old) ? ` The calendar could not be reached; this is from ${stamp(old)}.` : '');
        if (cmd.act === 'list') {
          const got = await until(signal, calendars.list(cmd.from, cmd.to, options)), shown = got.events.slice(0, 60);
          return void say(`${shown.length ? `${got.events.length > 60 ? `The first 60 of ${got.events.length} events` : 'Events'} ${cmd.label}. ${content(lines(shown, calendars.accounts().length > 1))}` : `Nothing is on the calendar for ${cmd.label}.`}${partly(got)}`);
        }
        if (cmd.act === 'free') {
          const got = await until(signal, calendars.free(cmd.from, cmd.to, { ...options, least: cmd.least }));
          const each = got.days.slice(0, 31).map((d) => `${dayName(d.day)} ${dayKey(new Date(d.day))}: ${d.over ? 'over' : d.gaps.map((g) => `${stamp(g.start).slice(11)}-${stamp(g.end).slice(11)}`).join(', ') || 'nothing'}${d.allDay.length ? ` (all day: ${d.allDay.map((e) => cut(e.title, 40)).join(', ')})` : ''}`);
          return void say(`Free for at least ${cmd.least} minutes, 9:00 to 18:00. ${content(each.join('\n'))}${partly(got)}`);
        }
        if (cmd.act === 'add') {
          const e = cmd.event;
          const account = calendars.target(e, cmd.account);
          if (e.repeat && !account.local) throw new Error('only the calendar on this PC takes a series from here; put in:here, or make it in their calendar on the screen');
          if (!(await agree(`Put ${named(e.title)}, ${range(e)}, in ${label(account)}${e.guests.length ? ` and invite ${e.guests.join(', ')}` : ''}?`, account, true))) return;
          const clash = await until(signal, calendars.clashes(e));
          await calendars.add(e, account);
          put.set(agent, { wish, names: own.add(`${e.title} ${+e.start}`) });
          return void say(`Added ${named(e.title)}, ${range(e)}${e.repeat ? `, ${e.repeat}${e.every ? `, every ${e.every}` : ''}` : ''}${e.guests.length ? `, and invited ${e.guests.length}` : ''}.${clash.length ? ` It overlaps with ${clash.slice(0, 3).map((c) => `${named(c.title)} (${range(c)})`).join(' and ')}: tell the user.` : ''}`);
        }
        const old = calendars.get(cmd.n);
        calendars.changeable(old);
        const once = old.recurring ? ' Only this one time, not the others of the series.' : '';
        const others = old.others?.length ? some(old.others) : '';
        if (cmd.act === 'delete') {
          if (!(await agree(`Delete ${named(old.title)}, ${range(old)}, from ${label(old.account)}${others ? `, and let ${others} know` : ''}?${once} Undo restores one copy without guests.`))) return;
          await calendars.remove(old);
          return void say(`Deleted ${named(old.title)}.${once}`);
        }
        const { when, title, place, notes, invite } = cmd.what, lasts = old.allDay ? 60 : Math.max(5, Math.round((old.end - old.start) / 60e3));
        const time = when ? readWhen(when, lasts) : {}, guests = invite ? readGuests(invite) : [];
        const what = [when && `to ${range(time)}`, title && `called ${named(title)}`, place && `at ${named(place)}`, notes && 'with new notes', guests.length && `inviting ${guests.join(', ')}`].filter(Boolean).join(', ');
        if (!(await agree(`Change ${named(old.title)} in ${label(old.account)}, ${range(old)}, ${what}${others ? `, and let ${others} know` : ''}?${once}`, old.account, own.has(`${old.title} ${+old.start}`) || said(wish, old, cmd.what)))) return;
        const clash = when ? await until(signal, calendars.clashes(time, old.n)) : [];
        await calendars.change(old, { ...time, ...(title && { title }), ...(place && { place }), ...(notes && { text: notes }), ...(guests.length && { guests }) });
        say(`Changed ${named(old.title)} ${what}.${once}${clash.length ? ` It now overlaps with ${named(clash[0].title)} (${range(clash[0])}): tell the user.` : ''}`);
      },
    },
  },
};
