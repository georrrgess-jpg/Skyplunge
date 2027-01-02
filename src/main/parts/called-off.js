'use strict';
// "The party is off" and "cancel the garden party": the event, the reminders for it and what was to be bought for it go together,
// after one question that names it all. Without anything that belongs to it, the calendar does it as ever, see calendar.js.
const { voice } = require('../daily/common');
const { calledOff, eventOf, isFor } = require('../sense/belongs');
const { clockText } = require('../tasks/when');

const WEEKS = 26 * 7 * 86400e3, AFTER = 86400e3;
const cut = (s, n = 44) => (s.length > n ? `${s.slice(0, n - 1).trim()}…` : s);
const join = (all) => (all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`);

module.exports = (ctx) => {
  const { talk, agent } = ctx, calendar = () => ctx.parts?.calendar, list = () => ctx.parts?.tasks?.inside?.list, cards = () => ctx.parts?.widgets?.inside?.store;
  const events = () => { try { return (calendar()?.between?.(Date.now(), Date.now() + WEEKS) || []).filter((e, i, all) => all.findIndex((x) => x.id === e.id) === i); } catch { return []; } };

  function find(text) {
    const said = calledOff(text);
    if (!said || !calendar()?.drop) return null;
    const all = events(), event = eventOf(said.name, all), item = event && calendar().items().find((x) => x.id === event.id);
    if (!item || (item.repeat && item.repeat !== 'once')) return null; // of a whole series only one day may be off: that is asked elsewhere
    const until = event.start + AFTER;
    const tasks = (list()?.open() || []).filter((t) => t.when?.type !== 'timer' && !(list().next(t) > until) && isFor(t.title, event, all));
    const things = (cards()?.items || []).filter((w) => w.kind === 'list').map((w) => ({ w, items: w.data.items.filter((i) => !i.done && isFor(i.text, event, all)) })).filter((x) => x.items.length);
    return said.told || tasks.length || things.length ? { event, tasks, things } : null;
  }
  const at = (e) => { const d = new Date(e.start), today = new Date().toDateString() === d.toDateString(); return `${today ? 'today' : d.toLocaleDateString('en-US', d - Date.now() < 6 * 86400e3 ? { weekday: 'long' } : { weekday: 'long', month: 'long', day: 'numeric' })}${e.allDay ? '' : ` at ${clockText(d.getHours() * 60 + d.getMinutes())}`}`; };
  const named = ({ w, items }) => `${items.length === 1 ? `“${cut(items[0].text)}”` : `${items.length} things (${join([...items.slice(0, 3).map((i) => cut(i.text.replace(/^[^:]{2,20}: /, ''), 24)), ...(items.length > 3 ? [`${items.length - 3} more`] : [])])})`} from the list ${w.title || 'of yours'}`;

  async function ask({ event, tasks, things }) {
    const more = [...(tasks.length ? [`the reminder${tasks.length > 1 ? 's' : ''} ${join(tasks.slice(0, 5).map((t) => `“${cut(t.title)}”`))}${tasks.length > 5 ? ` and ${tasks.length - 5} more` : ''}`] : []), ...things.map(named)];
    const question = `Delete ${cut(event.title, 60)}, ${at(event)}, from your calendar${more.length ? `, and what belongs to it: ${join(more)}` : ''}?`;
    const face = JSON.stringify([calendar().items().find((x) => x.id === event.id), tasks.map((t) => t.title), things.map((x) => x.items.map((i) => i.text))]);
    const reply = await agent.askApproval(question, { local: true });
    if (!reply?.yes) return { answer: 'I left it all as it is.' };
    const now = JSON.stringify([calendar().items().find((x) => x.id === event.id), tasks.map((t) => list().get(t.id)?.title), things.map((x) => x.items.map((i) => cards().get(x.w.id)?.data.items.find((y) => y.id === i.id)?.text))]);
    if (now !== face) return { answer: 'Something changed there in the meantime, so I deleted nothing. Say it again if you still want it.' };
    const item = structuredClone(calendar().items().find((x) => x.id === event.id)), what = cut(event.title, 50);
    calendar().drop(event.id);
    if (tasks.length) list().remove(...tasks.map((t) => t.id));
    for (const { w, items } of things) cards().drop(w.id, items.map((i) => i.id));
    // One deed, and one "undo that".
    ctx.parts?.last?.note?.({ label: `put ${what} back${tasks.length + things.length ? ', with all that belongs to it' : ' in your calendar'}`, back: async () => {
      if (!calendar().add({ ...item, id: undefined })) return `I couldn’t put ${what} back.`;
      if (tasks.length) list().undo(tasks[0].id, true);
      for (const { w, items } of things) cards().put(w.id, items.map((i) => i.text));
      return `${what} is back${tasks.length + things.length ? ', with all that belongs to it' : ' in your calendar'}.`;
    } });
    const gone = [...(tasks.length ? [tasks.length === 1 ? 'the reminder' : `${tasks.length} reminders`] : []), ...(things.length ? [`what was on your list${things.length > 1 ? 's' : ''} for it`] : [])];
    return { answer: `${cut(event.title, 60)} is out of your calendar${gone.length ? `, and so ${tasks.length === 1 && !things.length ? 'is' : 'are'} ${join(gone)}` : ''}.` };
  }

  voice(talk, 'called-off', {
    order: 6.913, brief: 'take out what was planned, with the reminders and things for it',
    match(text, info = {}) {
      if (info.wasAsked || info.practice || info.running || agent.running || agent.approval) return null;
      const found = find(text);
      return found && { care: 'certain', run: () => ask(found) };
    },
  });
  return { find };
};
