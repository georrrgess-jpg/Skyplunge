'use strict';
// The timers, reminders, alarms, lists, notes, scores and countdowns that stand somewhere, as things on hand: what
// each is called, how it is just now, and what can be done with it. Everything is done by the skill it belongs to, so
// that it is remembered for "undo" and shown on its card as ever.
const { pull, spanText, repeats, shift, cap, inline, whenText } = require('../tasks/when');
const { kindOf } = require('../tasks/list');
const { isShopping } = require('../widgets/shopping');
const { isAlarm, yours, lower, aloud } = require('../tasks/words');
const { bare } = require('./hand');
const { rhythm } = require('./words');

const MINUTE = 60e3;
const small = (s) => (/^(?:\p{Lu}{2}|I\b)/u.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
const listed = (all) => (all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`);
/** "14 minutes", "about 5 minutes": seconds only count when it is nearly over. */
function about(ms) {
  if (ms < 2 * MINUTE) return spanText(Math.max(1000, Math.round(ms / 1000) * 1000));
  const whole = Math.round(ms / MINUTE) * MINUTE;
  return spanText(whole);
}

/**
 * @param tasks () => { list, skill } or undefined  @param cards () => { store, skill } or undefined
 */
function things({ tasks = () => undefined, cards = () => undefined, now = Date.now }) {
  const left = (t) => (t.when.ends ? t.when.ends - now() : t.when.left);

  function task(t) {
    const { list, skill } = tasks(), kind = isAlarm(t) ? 'alarm' : kindOf(t), ids = [t.id], act = (r) => skill.act({ ids, ...r }), here = () => list.get(t.id);
    // A step of a goal has put itself on the list. Nobody spoke of it, so “it” is something else until they do.
    const e = { kind, id: t.id, name: t.title, on: t.on, ms: t.when?.type === 'timer' ? t.when.ms : 0, at: t.goal ? 0 : t.made, set: t.made, rhythm: rhythm(t.when), made: !!skill.touched?.made?.includes(t.id), words: kind === 'alarm' || kind === 'reminder' ? said(t) : '', time: kind === 'timer' ? t.when.ends || now() + (t.when.left || 0) : list.next(t) || undefined };
    const plain = () => (/^timer$/i.test(t.title) ? '' : cap(bare(t.title, 'timer')));
    if (kind === 'timer') {
      const told = () => { const x = here(); return x ? `${plain() ? `${plain()}: ` : ''}${plain() ? about(left(x)) : cap(about(left(x)))} left${x.when.ends ? '' : ', and it is paused'}.` : 'It’s over.'; };
      e.state = () => (here() ? `${about(left(here()))} left${here().when.ends ? '' : ', paused'}` : 'over');
      e.can = {
        ask: () => (skill.touch(ids), told()),
        add: (ms) => (left(here()) + ms <= 0 ? `It only has ${about(left(here()))} left.` : (act({ act: 'shift', ms }), told())),
        set: (ms) => {
          // Set just now: the new length counts from the same start. Later on they mean from here.
          const { when } = here(), gone = when.ms - left(here()), keep = gone < MINUTE ? Math.max(0, gone) : 0, wait = !when.ends;
          skill.track(() => list.edit(t.id, { when: { type: 'timer', ms, ends: wait ? null : now() + ms - keep, left: wait ? ms : null } }));
          skill.touch(ids);
          return `${plain() ? `${plain()}: ` : ''}${plain() ? spanText(ms) : cap(spanText(ms))}${wait ? ', still paused' : ''}.`;
        },
        /** "Minutes, not hours" */
        unit: (from, to) => { const size = { second: 1e3, minute: MINUTE, hour: 60 * MINUTE }, n = here().when.ms / size[from]; return Number.isInteger(n) && n < 1000 ? e.can.set(n * size[to]) : null; },
        pause: () => (here().when.ends ? (act({ act: 'turn', on: false }), `${plain() || 'It'}${plain() ? ':' : ' is'} paused with ${about(left(here()))} left.`) : `${plain() || 'It'} is paused already.`),
        go: () => (here().when.ends ? told() : (act({ act: 'turn', on: true }), `${plain() ? `${plain()} is going` : 'Going'} again, ${about(left(here()))} left.`)),
        again: () => (act({ act: 'again' }), `${plain() ? `${plain()}: ` : ''}${plain() ? spanText(t.when.ms) : cap(spanText(t.when.ms))}, from the start.`),
        remove: () => (act({ act: 'remove' }), plain() ? `The ${small(plain())} timer is off.` : 'Timer canceled.'),
        rename: (title) => act({ act: 'rename', title: /\btimer$/i.test(title) ? title : `${title} timer` })?.answer,
      };
      return e;
    }
    e.state = () => (here()?.when ? `${inline(whenText(here().when, { now: now(), h12: !skill.h24, long: true }))}${here().on ? '' : ', off'}` : 'no time');
    e.can = {
      ask: () => act({ act: 'whenIs' }).answer,
      reads: (value) => !!timeIn(value, t, skill),
      /** @param value "11 o'clock", "Monday" */
      set: (value) => {
        const spec = timeIn(value, t, skill);
        return spec && act({ act: 'when', spec })?.answer?.replace(/^Okay, /, kind === 'alarm' ? 'Your alarm is now ' : `${cap(short(t))}: `);
      },
      add: (ms) => (t.when && shift(t.when, ms, now()) ? act({ act: 'shift', ms }).answer.replace(/^Okay, /, kind === 'alarm' ? 'Your alarm is now ' : `${cap(short(t))}: `) : null),
      remove: () => act({ act: 'remove' }).answer,
      done: () => (repeats(t.when) ? null : act({ act: 'tick', done: true }).answer),
      pause: () => act({ act: 'turn', on: false }).answer,
      go: () => act({ act: 'turn', on: true }).answer,
      rename: (title) => act({ act: 'rename', title: cap(title) })?.answer,
      also: (title) => (skill.track(() => skill.touch([list.add({ title: cap(title), prompt: '', when: t.when, on: t.on }).id])), `${cap(yours(small(title)))} too, ${e.state()}.`),
    };
    return e;
  }
  const short = (t) => aloud(yours(lower(t.title)), 44);
  /** What tells it from the others beside its name: "weekday", "tomorrow", "seven". */
  function said(t) {
    if (!t.when) return '';
    const w = whenText(t.when, { now: now(), h12: true, long: true });
    return `${w} ${repeats(t.when) ? 'every daily repeating' : 'once'} ${/weekday/i.test(w) ? 'weekdays week work' : ''}`;
  }
  function timeIn(value, t, skill) {
    const got = pull(String(value), { now: now(), h24: skill.h24, monthFirst: skill.monthFirst, terse: true, wake: isAlarm(t), near: t.when });
    return got.found && !got.rest.trim() ? got.spec : null;
  }

  function card(w) {
    const { store, skill } = cards(), { id, kind } = w, e = { id, name: w.title, at: 0, open: w.open, first: w.used };
    const act = (r) => { const told = skill.act({ id, ...r }); return Promise.resolve(told).then((x) => x?.answer ?? null); };
    const of = (text) => store.get(id)?.data.items.filter((i) => i.text === text).map((i) => i.id) || [];
    if (kind === 'list') {
      const open = w.data.items.filter((i) => !i.done).map((i) => i.text), whose = () => skill.name(store.get(id));
      // The one list for the shop is meant by each of its names, see ../widgets/shopping.js.
      const words = isShopping(w.title) && store.items.filter((x) => x.kind === 'list' && isShopping(x.title)).length === 1 ? 'shopping grocery groceries food supermarket' : '';
      return { ...e, kind, words, items: w.data.items.map((i) => i.text), open: w.open, state: () => `${open.length} of ${w.data.items.length} to do`, ticked: (text) => w.data.items.some((i) => i.text === text && i.done),
        can: {
          ask: () => act({ act: 'read' }),
          more: (texts) => act({ act: 'put', texts }),
          drop: (text) => act({ act: 'drop', items: of(text) }).then((x) => x?.replace(/^Took (.+) off the list\.$/, (_, what) => `Took ${small(what)} off ${whose()}.`)),
          done: (text) => act({ act: 'tick', items: of(text), done: true }),
          rename: (text, to) => (text ? act({ act: 'word', item: of(text)[0], text: cap(to) }) : act({ act: 'name', title: cap(to) })),
          remove: () => act({ act: 'remove', ids: [id] }),
        } };
    }
    if (kind === 'note') return { ...e, kind, name: w.data.text.slice(0, 120) || w.title, state: () => 'on their screen', text: () => w.data.text, can: {
      set: async (text) => { if (!store.get(id).open) store.edit(id, { open: true }); await act({ act: 'jot', text: cap(text), anew: true }); return 'Changed on your note.'; },
      change: async (from, to) => { const { text } = w.data, at = text.toLowerCase().indexOf(from.toLowerCase()); if (at < 0) return null; await act({ act: 'jot', text: text.slice(0, at) + to + text.slice(at + from.length), anew: true }); return `Changed to “${aloud(store.get(id).data.text.split('\n').at(-1), 60)}”.`; },
      more: (texts) => act({ act: 'jot', text: cap(texts.join(', ')) }),
      remove: () => act({ act: 'remove', ids: [id] }),
      ask: async () => (skill.touch(id), `It says: ${w.data.text.replace(/\s*\n\s*/g, ', ')}.`.replace(/([.!?])\.$/, '$1')),
    } };
    if (kind === 'counter') return { ...e, kind, items: w.data.rows.map((r) => r.name).filter(Boolean), state: () => w.data.rows.map((r) => `${r.name || 'count'} ${r.n}`).join(', '), rows: w.data.rows, can: {
      count: (row, by) => act({ act: 'count', row, by }),
      ask: async () => {
        skill.touch(id);
        const { rows, goal, unit } = w.data, [a, b] = [...rows].sort((x, y) => y.n - x.n);
        if (rows.length < 2) return `${rows[0].n}${goal ? ` of ${goal}` : ''}${unit ? ` ${unit}` : ''}.`;
        return `${listed(rows.map((r) => `${r.name} ${r.n}`))}. ${a.n === b.n ? 'It’s even.' : `${a.name} is ahead.`}`;
      },
      remove: () => act({ act: 'remove', ids: [id] }),
    } };
    if (kind === 'habits') return { ...e, kind, items: w.data.rows.map((r) => r.name), can: { done: (name) => act({ act: 'habit', row: w.data.rows.find((r) => r.name === name)?.id }) } };
    if (kind === 'countdown') return { ...e, kind, state: () => `on ${new Date(w.data.at).toDateString()}`, can: {
      ask: async () => {
        skill.touch(id);
        const at = new Date(w.data.at), days = Math.round((new Date(at).setHours(12, 0, 0, 0) - new Date(now()).setHours(12, 0, 0, 0)) / 864e5), what = small(w.title);
        if (w.data.at < now() && days <= 0) return `${cap(what)}: ${days === 0 ? 'that’s today' : 'that is over'}.`;
        return days < 1 ? `${cap(about(w.data.at - now()))} until ${what}.` : `${days} ${days === 1 ? 'day' : 'days'} until ${what}.`;
      },
      remove: () => act({ act: 'remove', ids: [id] }),
    } };
    return null;
  }

  return () => [
    ...(tasks()?.list.open() || []).map(task),
    ...(cards()?.store.items || []).map(card).filter(Boolean),
  ];
}

module.exports = { things, about };
