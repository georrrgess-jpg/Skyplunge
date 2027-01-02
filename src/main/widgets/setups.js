'use strict';
// Five things people do on most days, each started with one sentence and made of widgets:
//
//   "Start my day"          the weather, the calendar, what is to do, a morning list that is new every day
//   "Start a meeting"       a quiet clock, an agenda, notes and action items; "wrap up the meeting" files them
//   "Help me focus on ..."  work and breaks in turn, with the one thing it is for
//   "Let's cook"            ingredients, steps and a timer for each pot (the model knows the recipes)
//   "Wrap up my day"        what got done, what is left over goes on tomorrow's list
//
// All of it is the user's: whatever they change in a list is there the next time.
const { cap, dayKey, spanText, clockText } = require('../tasks/when');
const { say, small } = require('./skill');

const MORNING = ['Drink a glass of water', 'Look at today’s calendar', 'Pick the one thing that matters most'];
const EVENING = ['Look at tomorrow’s calendar', 'Answer what can’t wait', 'Clear the desk'];
const MEETING_MS = 30 * 60e3;

const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const hourly = (at, h12) => clockText(new Date(at).getHours() * 60 + new Date(at).getMinutes(), h12);

/**
 * @param deps { store, now, h12, touch(id), ask(id): the answer goes on that list, day: async (offset) => ({ events, tasks, weather }), calendar: () => whether one is connected,
 *   score: async () => puts up the game their team plays today and says a sentence about it, copy(text), toTasks(titles), note(text), tell(text, voice), chime(kind) }
 */
function makeSetups(deps) {
  const { store, now = Date.now, touch } = deps;
  const keyed = (key) => store.items.find((w) => w.key === key);
  /** The one of last time if it is still there, else a new one. */
  const open = (key, make, patch = {}) => {
    const there = keyed(key);
    return there ? store.edit(there.id, { open: true, folded: false, ...patch }) : store.add({ key, ...make });
  };
  const within = (promise, ms, otherwise) => Promise.race([Promise.resolve(promise).catch(() => otherwise), new Promise((r) => setTimeout(r, ms, otherwise).unref?.())]);

  async function morning() {
    const day = open('day', { kind: 'day', title: 'Today', data: {} });
    // What was left over last night is today's now.
    const later = keyed('tomorrow'), today = dayKey(new Date(now()));
    if (later && later.data.made !== today) {
      const old = keyed('today');
      if (old && old !== later) store.edit(old.id, { open: false }), (old.key = '');
      later.key = 'today';
      store.edit(later.id, { title: 'Today’s list', open: true });
    }
    open('morning', { kind: 'list', title: 'Morning', data: { items: MORNING, daily: true } });
    touch(day.id);
    // With a calendar or mail at hand the day is told as a whole: what clashes, what is tight, who waits. All of it is fetched at once.
    const list = keyed('today')?.data.items.filter((i) => !i.done).map((i) => ({ title: i.text })) || [], score = within(deps.score?.(), 2000, '');
    const whole = deps.brief?.({ list, more: score });
    const [d, game, told] = await Promise.all([within(deps.day(0), 2500, null), score, whole && within(whole, 5000, null)]);
    const goals = deps.goals?.() || ''; // one line at most, and none when nothing is for today
    if (told) return goals && told.answer ? { ...told, answer: `${told.answer} ${goals}`, ...(typeof told.voice === 'string' && told.voice && { voice: `${told.voice} ${goals}` }) } : told;
    const lines = [];
    if (d?.weather) lines.push(d.weather.answer.split('. ')[0].replace(/\.?$/, '.'));
    const events = d?.events?.filter((e) => !e.allDay && e.end > now()) || [];
    if (events.length) lines.push(`${plural(events.length, 'thing')} on your calendar, ${events[0].start > now() ? 'first' : 'now'} ${events[0].title} at ${hourly(events[0].start, deps.h12)}.`);
    else if (deps.calendar()) lines.push('Nothing on your calendar today.');
    const open1 = [...(d?.tasks || []).map((t) => t.title), ...(keyed('today')?.data.items.filter((i) => !i.done).map((i) => i.text) || [])];
    if (open1.length) lines.push(`To do: ${say(open1.map(small), 3)}.`);
    if (game) lines.push(game);
    if (goals) lines.push(goals);
    const hour = new Date(now()).getHours();
    return { answer: [hour < 12 ? 'Good morning.' : hour < 18 ? 'Good afternoon.' : 'Good evening.', ...lines, lines.length ? '' : 'Your board is up.'].filter(Boolean).join(' ') };
  }

  /** The event that is on just now, or about to be. */
  async function current() {
    if (!deps.calendar()) return null;
    const d = await within(deps.day(0), 1500, null);
    return d?.events?.find((e) => !e.allDay && e.start - 10 * 60e3 < now() && e.end > now()) || null;
  }

  async function meeting({ ms = 0, title = '' }) {
    const event = title ? null : await current();
    const name = title || event?.title || 'Meeting', long = ms || (event ? Math.max(5 * 60e3, event.end - now()) : MEETING_MS);
    const old = keyed('meeting-notes');
    // Notes of the meeting before are kept under its own name.
    for (const key of ['meeting-clock', 'meeting-agenda', 'meeting-notes', 'meeting-actions']) {
      const w = keyed(key);
      if (!w) continue;
      w.key = '';
      const empty = w.kind === 'timer' || (w.kind === 'note' ? !w.data.text.trim() : !w.data.items.length);
      if (empty) store.remove(w.id);
      else store.edit(w.id, { open: false });
    }
    store.add({ key: 'meeting-clock', kind: 'timer', title: name, data: { ms: long, ends: now() + long, left: null, quiet: true } });
    const agenda = store.add({ key: 'meeting-agenda', kind: 'list', title: 'Agenda', data: { items: [] } });
    store.add({ key: 'meeting-notes', kind: 'note', title: 'Notes', data: { text: '' } });
    store.add({ key: 'meeting-actions', kind: 'list', title: 'Action items', data: { items: [] } });
    touch(agenda.id);
    return { answer: `${name === 'Meeting' ? 'Your meeting board is up' : `Ready for ${name}`}, ${spanText(Math.round(long / 60e3) * 60e3)} on the clock${old?.data.text ? '. The last notes are put away' : ''}. I’ll stay quiet; say “add … to the agenda” or “… to the action items”.`, voice: `Ready. ${cap(spanText(Math.round(long / 60e3) * 60e3))} on the clock.` };
  }

  async function meetingEnd() {
    const [clock, agenda, notes, actions] = ['clock', 'agenda', 'notes', 'actions'].map((k) => keyed(`meeting-${k}`));
    const name = clock?.title || 'Meeting', todo = actions?.data.items.filter((i) => !i.done).map((i) => i.text) || [];
    const text = [
      `${name}, ${new Date(now()).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}`,
      agenda?.data.items.length && `Agenda\n${agenda.data.items.map((i) => `${i.done ? '[x]' : '[ ]'} ${i.text}`).join('\n')}`,
      notes?.data.text.trim() && `Notes\n${notes.data.text.trim()}`,
      actions?.data.items.length && `Action items\n${actions.data.items.map((i) => `${i.done ? '[x]' : '[ ]'} ${i.text}`).join('\n')}`,
    ].filter(Boolean);
    if (clock) store.remove(clock.id);
    for (const w of [agenda, notes, actions]) if (w) store.edit(w.id, { open: false });
    if (text.length < 2) return 'Meeting over. There was nothing written down.';
    await deps.copy(text.join('\n\n'));
    if (todo.length) deps.toTasks(todo.map((t) => (name === 'Meeting' ? t : `${t} (${name})`.slice(0, 140))));
    return { answer: `The summary is on your clipboard, ready to paste.${todo.length ? ` ${todo.length === 1 ? 'The action item is' : `The ${todo.length} action items are`} on your task list.` : ''}` };
  }

  // --- work and breaks in turn ---------------------------------------------------------------
  const LONG = 15; // minutes, for the break after every fourth round
  /**
   * @param o { ms or work, rest, long: minutes; rounds; total: ms for all of it with its breaks; goal; mode: 'interval', name; wait: only put it up }
   */
  function focus({ ms = 0, goal = '', work = 0, rest = 5, long = 0, rounds = 0, total = 0, mode = '', name = '', wait = false }) {
    // Several of sport, or a repeating one beside a study session, do not get in each other's way.
    const there = store.items.find((w) => w.kind === 'focus' && w.data.mode === mode);
    work ||= ms ? Math.max(1, Math.round(ms / 60e3)) : 25;
    if (total) rounds = Math.max(1, Math.round((total / 60e3 + rest) / (work + rest)));
    // One long stretch is what they asked for; without a length it is four times twenty-five minutes.
    rounds ||= ms && work > 30 ? 1 : 4;
    const data = { goal, work, rest, long: mode ? 0 : long, rounds, round: 1, phase: 'work', mode, ends: wait ? 0 : now() + work * 60e3, left: wait ? work * 60e3 : 0 };
    const title = name || (mode ? 'Intervals' : 'Focus');
    const w = there ? store.edit(there.id, { open: true, folded: false, title, data }) : store.add({ kind: 'focus', title, data });
    touch(w.id);
    const start = wait ? 'Say “start” when you’re ready.' : 'Starting now.';
    if (mode && rounds >= 99 && !rest) return { answer: `Every ${every(work)}, until you stop it. ${start}` };
    if (mode) return { answer: `${cap(length(work))} on${rest ? `, ${length(rest)} off` : ''}, ${plural(rounds, 'round')}. ${start}` };
    if (wait) return { answer: `${goal ? `${goal}. ` : ''}${work} minutes, ${plural(rounds, 'round')}. ${start}` };
    return { answer: `${goal ? `${goal}. ` : ''}${length(work)}, starting now.${rounds > 1 ? ` ${total || rounds !== 4 ? `${cap(plural(rounds, 'round'))} with ${rest}-minute breaks.` : 'I’ll tell you when it’s time for a break.'}` : ''}` };
  }
  const length = (minutes) => spanText(Math.round(minutes * 60) * 1000);
  const every = (minutes) => length(minutes).replace(/^1 (?=\w+$)/, '');
  const restAfter = (d) => (d.long && d.round % 4 === 0 ? d.long : d.rest);
  function credit(w, ms) {
    const day = dayKey(new Date(now())), minutes = { ...w.data.minutes };
    if (w.data.mode) return minutes; // sport is no work at the desk
    minutes[day] = (minutes[day] || 0) + ms / 60e3;
    return minutes;
  }
  const spentIn = ({ work, ends, left }) => work * 60e3 - (ends ? Math.max(0, ends - now()) : left);

  /** One part is over, by the clock or because they said so. */
  function next(w, { early = false } = {}) {
    const d = w.data;
    if (d.phase === 'work') {
      const minutes = credit(w, spentIn(d));
      if (d.round >= d.rounds) return store.edit(w.id, { data: { minutes, phase: 'done', ends: 0, left: 0 } });
      return store.edit(w.id, { data: { minutes, phase: d.rest ? 'rest' : 'work', round: d.rest ? d.round : d.round + 1, ends: from(d, early) + (restAfter(d) || d.work) * 60e3, left: 0 } });
    }
    if (d.phase === 'rest') return store.edit(w.id, { data: { phase: 'work', round: d.round + 1, ends: from(d, early) + d.work * 60e3, left: 0 } });
    return early ? store.edit(w.id, { data: { phase: 'work', round: 1, ends: now() + d.work * 60e3, left: 0 } }) : w;
  }
  /** The next part begins when this one ended, not when somebody looked, or thirty rounds of sport would be off by half a minute. */
  const from = (d, early) => (!early && d.ends && now() - d.ends < 3000 ? d.ends : now());
  const today = (w) => Math.round(w.data.minutes[dayKey(new Date(now()))] || 0);
  /** Called every second while one is on: is a part over? */
  function look() {
    for (const w of store.of('focus')) {
      if (!w.data.ends || w.data.ends > now()) continue;
      // The PC slept through it: that was no work, and nobody wants to hear of it now.
      if (now() - w.data.ends > 10 * 60e3) {
        store.edit(w.id, { data: { phase: 'done', ends: 0, left: 0 } });
        continue;
      }
      const was = w.data.phase;
      next(w);
      deps.chime(was === 'work' ? 'timer' : 'reminder');
      const { phase, rest, round, rounds, mode } = w.data;
      if (mode) {
        // Every half minute: a word at most, and the chime does the rest.
        const over = phase === 'done' ? `That’s it, ${plural(rounds, 'round')} done.` : was === 'work' && phase === 'work' ? `${cap(length(w.data.work))} are up. Round ${round}.`.replace(/^1 (\w+) are/, '1 $1 is') : '';
        if (over) deps.tell(over, phase === 'done' ? over : w.data.work >= 1 ? 'Time.' : '');
        continue;
      }
      const line = phase === 'done' ? `That was the last round. ${today(w)} minutes of focus today.` : phase === 'rest' ? `Time for a ${w.data.long && round % 4 === 0 ? 'long ' : ''}break, ${length(restAfter(w.data) || rest)}.` : `Back to it. Round ${round} of ${rounds}.`;
      deps.tell(line, line);
    }
  }
  function focused(how, id = '') {
    const on = store.items.filter((x) => x.kind === 'focus' && x.open), w = on.find((x) => x.id === id) || on.at(-1);
    if (!w) return 'There’s no focus session on.';
    const d = w.data;
    touch(w.id);
    if (how === 'left') {
      const more = d.rounds - d.round;
      if (d.rounds >= 99) return `This is round ${d.round}. It goes on until you stop it.`;
      return d.phase === 'rest' ? `${cap(plural(more, 'round'))} to go, after this break.` : more > 0 ? `${cap(plural(more, 'more round'))} after this one. This is round ${d.round} of ${d.rounds}.` : 'This is the last one.';
    }
    if (how === 'pause') return d.ends ? (store.edit(w.id, { data: { left: d.ends - now(), ends: 0 } }), 'Paused.') : 'It’s paused already.';
    if (how === 'resume') return !d.ends && d.left ? (store.edit(w.id, { data: { ends: now() + d.left, left: 0 } }), 'Back to it.') : 'It’s running.';
    if (how === 'again') return store.edit(w.id, { data: { minutes: d.phase === 'work' ? credit(w, spentIn(d)) : d.minutes, phase: 'work', round: 1, ends: now() + d.work * 60e3, left: 0 } }), 'From the start.';
    if (how === 'skip') {
      next(w, { early: true });
      return w.data.phase === 'rest' ? `Break time, ${length(restAfter(w.data))}.` : w.data.phase === 'done' ? 'That was the last round.' : 'Back to it.';
    }
    const minutes = d.phase === 'work' && (d.ends || d.left) ? credit(w, spentIn(d)) : d.minutes;
    store.edit(w.id, { open: false, data: { minutes, phase: 'done', ends: 0, left: 0 } });
    return !d.mode && today(w) ? `Well done. ${plural(today(w), 'minute')} of focus today.` : 'Okay, stopped.';
  }
  /** "Make it 50 minutes", "ten minute breaks", "six rounds": what has run already counts. */
  function reshape(id, { work, rest, rounds }) {
    const w = store.get(id), d = w.data, data = { ...(rounds ? { rounds: Math.max(d.round, rounds) } : {}), ...(work ? { work } : {}), ...(rest !== undefined ? { rest } : {}) };
    const by = d.phase === 'work' && work ? (work - d.work) * 60e3 : d.phase === 'rest' && rest !== undefined ? (rest - d.rest) * 60e3 : 0;
    if (by && d.ends) data.ends = Math.max(now() + 1000, d.ends + by);
    else if (by && d.left) data.left = Math.max(1000, d.left + by);
    if (d.phase === 'done') Object.assign(data, { phase: 'work', round: 1, ends: now() + (work || d.work) * 60e3, left: 0 });
    store.edit(id, { data });
    touch(id);
    return work ? `Okay, ${length(work)}.` : rounds ? `Okay, ${plural(data.rounds, 'round')}.` : `Okay, breaks of ${length(rest)}.`;
  }

  // --- cooking ------------------------------------------------------------------------------------
  function cook(meal) {
    if (Array.isArray(meal?.items) && Array.isArray(meal.steps)) {
      const ingredients = meal.items.map((i) => i.quantity + ' · ' + i.name);
      const steps = ['Read labels and check for cross-contact. Wash produce.', ...meal.steps];
      for (const [key, title, items] of [['cook-items', 'Ingredients', ingredients], ['cook-steps', 'Steps', steps]]) {
        const name = title + ' · ' + meal.name;
        open(key, { kind: 'list', title: name, data: { items } }, { title: name, data: { items } });
      }
      return 'Ingredients and steps are on the desktop.';
    }
    deps.note('They want to cook with your help. Once they name a dish, put up `widget list Ingredients`, `widget list Steps` with short steps in order, for the servings they want, and say which step needs a timer; set one when they get there.');
    return 'What are we making, and for how many?';
  }

  // --- the end of the day ----------------------------------------------------------------------------
  async function evening() {
    const midnight = new Date(now()).setHours(0, 0, 0, 0), today = dayKey(new Date(now()));
    const lists = store.items.filter((w) => w.kind === 'list' && w.key !== 'tomorrow');
    const ticked = lists.flatMap((w) => w.data.items).filter((i) => i.done >= midnight).length + (deps.doneToday?.() || 0);
    const minutes = store.of('focus').reduce((n, w) => n + today1(w, today), 0);
    // Only what was meant for today: lists for shopping or packing keep what is on them.
    const over = [...(keyed('today')?.data.items || []).filter((i) => !i.done).map((i) => i.text)];
    const list = open('tomorrow', { kind: 'list', title: 'Tomorrow', data: { items: [] } });
    store.put(list.id, over);
    list.data.made = today;
    const old = keyed('today');
    if (old) store.edit(old.id, { open: false });
    open('evening', { kind: 'list', title: 'Wrap up', data: { items: EVENING, daily: true } });
    touch(list.id);
    deps.ask?.(list.id);
    const d = await within(deps.day(1), 1500, null), first = d?.events?.find((e) => !e.allDay);
    const did = [ticked && `ticked off ${plural(ticked, 'thing')}`, minutes && `focused for ${plural(Math.round(minutes), 'minute')}`].filter(Boolean);
    return { answer: [
      did.length ? `Today you ${did.join(' and ')}.` : 'Let’s close the day.',
      over.length ? `${cap(plural(over.length, 'thing'))} moved to tomorrow.` : '',
      first ? `Tomorrow starts with ${first.title} at ${hourly(first.start, deps.h12)}.` : '',
      'What should be on tomorrow’s list?',
    ].filter(Boolean).join(' ') };
  }
  const today1 = (w, day) => w.data.minutes[day] || 0;

  return { morning, meeting, 'meeting-end': meetingEnd, focus, focused, reshape, look, next, cook, evening };
}

module.exports = { makeSetups, MORNING, EVENING };
