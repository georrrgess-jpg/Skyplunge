'use strict';
// Quiet until an hour: Windows shows no pop-ups, and he says nothing of his own accord, until the time is over; then all is as it was before.
// What they have set for that time still rings, and he says at once which that is. It outlives a restart, so that nothing stays off.
const { voice } = require('../daily/common');
const { wanted } = require('../pc/hush');
const { clockText } = require('../tasks/when');
const { Day } = require('../crew/day');

const IDLE_MS = 2500, TRY_MS = 4000, LONG_MS = 20 * 60e3; // a page of Windows does not open under somebody's typing

module.exports = (ctx, { times = {} } = {}) => {
  const { talk, agent, settings, isWin } = ctx, day = new Day(ctx.parts || {});
  let timer = null, held = 0;
  const now = () => Date.now(), state = () => settings.get('quietUntil') || {}, on = () => state().until > now();
  const clock = (t) => clockText(new Date(t).getHours() * 60 + new Date(t).getMinutes(), !ctx.parts?.tasks?.inside?.skill?.h24);
  const windows = () => ctx.parts?.pc?.inside?.settings || null;
  const flip = (to) => Promise.resolve(isWin ? windows()?.flip?.('quiet', to) : null).catch(() => null);
  talk.hushed = () => on() && !state().talk;

  /** What they have set themselves for that time, in their own words. Others at the screen read no titles. */
  async function rings(until) {
    const from = now(), seen = ctx.parts?.company?.now?.().seen;
    const events = (await day.events(from, until).catch(() => [])).filter((e) => !e.allDay && e.start > from && e.start < until).map((e) => ({ title: e.title, at: e.start }));
    const all = [...events, ...day.due().filter((t) => t.at < until)].sort((a, b) => a.at - b.at);
    if (!all.length) return '';
    const some = all.slice(0, 3).map((x) => (seen ? clock(x.at) : `“${String(x.title).slice(0, 40)}” at ${clock(x.at)}`)), more = all.length - some.length;
    return ` ${seen ? `Your reminder${all.length > 1 ? 's' : ''} at ` : ''}${some.slice(0, -1).join(', ')}${some.length > 1 ? ' and ' : ''}${some.at(-1)}${more ? `, and ${more} more,` : ''} still come${all.length > 1 ? '' : 's'} through.`;
  }

  async function begin({ until, talk: mine }) {
    const before = on() ? state() : {}, keep = { until, ...(mine ? { talk: true } : {}) };
    let line = '';
    if (mine) {
      const was = before.voice || settings.get('voice') || 'natural';
      if (was !== 'off') keep.voice = was;
      talk.emit('prefer', { voice: 'off' });
      line = `I’ll only write until ${clock(until)}, then I talk again.`;
      settings.set({ quietUntil: keep });
      plan();
      return { answer: line, voice: '' };
    }
    const r = before.windows ? { was: false, now: true } : await flip(true), done = r?.now === true;
    if (done && !r.was) keep.windows = true;
    held = 0;
    settings.set({ quietUntil: keep });
    plan();
    line = done ? `Quiet until ${clock(until)}: no pop-ups from Windows, and nothing from me unless you ask.` : `I’ll be quiet until ${clock(until)}. Windows’ own pop-ups I couldn’t switch off${r?.open ? '; the page for it is open, press “Do not disturb” there' : ''}.`;
    return { answer: `${line}${await rings(until)}` };
  }

  async function end({ said = false } = {}) {
    const was = state();
    if (!was.until) return null;
    clearTimeout(timer);
    if (was.voice) talk.emit('prefer', { voice: was.voice });
    const r = was.windows ? await flip(false) : null, stuck = was.windows && r?.now !== false;
    settings.set({ quietUntil: {} });
    const n = held;
    held = 0;
    const text = `${said ? 'Okay, the quiet is over.' : `It’s ${clock(was.until)}, the quiet is over.`}${stuck ? ' Do not disturb in Windows I couldn’t switch off; please do that in its settings, under Notifications.' : ''}${n ? ` Meanwhile ${n === 1 ? 'one thing was finished' : `${n} things were finished`}. ${n === 1 ? 'It stands' : 'They stand'} in the Workshop.` : ''}`;
    return { answer: text };
  }

  function plan() {
    clearTimeout(timer);
    const { until } = state();
    if (!until) return;
    const from = now();
    const due = async () => {
      const late = now() - Math.max(until, from);
      if (now() < until) return plan();
      if (state().windows && late < LONG_MS && ((agent.input?.userIdleFor?.() ?? 1e9) < IDLE_MS || agent.running)) return void (timer = setTimeout(due, times.again ?? TRY_MS)).unref?.();
      const r = await end();
      if (r && talk.active) talk.emit('caption', { kind: 'say', text: r.answer, ...(talk.jobs?.inCall?.() ? { voice: '' } : {}) });
      else if (r && /couldn’t/.test(r.answer)) talk.emit('local-caption', { kind: 'say', text: r.answer });
    };
    (timer = setTimeout(due, Math.max(times.least ?? 0, Math.min(until - now(), 3600e3)))).unref?.();
  }
  talk.on?.('caption', (c) => { if (talk.hushed() && c.kind === 'done' && c.voice === '') held++; });
  setTimeout(plan, times.start ?? 5000).unref?.(); // it was closed in between
  ctx.onQuit?.(() => clearTimeout(timer));

  voice(talk, 'hush', {
    order: 0.523, brief: 'be quiet until an hour and keep the pop-ups of Windows away',
    match(text, info = {}) {
      if (info.wasAsked || agent.approval) return null;
      const w = wanted(text, { h24: !!ctx.parts?.tasks?.inside?.skill?.h24, on: !!state().until });
      if (!w) return null;
      if (w.left) return { care: 'certain', run: () => ({ answer: `Quiet until ${clock(state().until)}.` }) };
      return { care: 'certain', run: () => (w.over ? end({ said: true }) : begin(w)) };
    },
  });
  return { on, begin, end, state };
};
