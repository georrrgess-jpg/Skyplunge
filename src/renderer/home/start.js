// The start page: Bob and a box to tell him something, what needs you, the job he is on, your day, what he did lately,
// what would fit now, and how the week went. What there is nothing of is left out. What fits is worked out in main/day.js.
import { Bob } from '../bob.js';
import { ICONS } from '../icons.js';
import { clockText, priceText } from '../bar.js';
import { ago } from './kit.js';

const LIGHT = { sun: 'files', eye: 'web', flow: 'skills', bell: 'memory', folder: 'files', globe: 'web', chart: 'connections', mail: 'connections', teach: 'skills', brush: 'memory', open: 'web', mic: 'memory', tasks: 'widgets', clock: 'widgets', check: 'history', text: 'learned', layout: 'spaces', key: 'files', spark: 'learned', bolt: 'rules', plug: 'connections', cards: 'study', gift: 'news' }; // whose colour a sign wears
const HINTS = {
  connections: { icon: 'mail', title: 'Mail and calendar', text: 'Let me read what came in, draft answers and look after your day.', act: 'Connect' },
  skills: { icon: 'teach', title: 'Teach me something', text: 'Do a job once while I watch. From then on I do it for you.', act: 'Show me how' },
  widgets: { icon: 'tasks', title: 'Lists and clocks on your screen', text: 'Checklists, timers, a stopwatch, notes. In the colour and font you like.', act: 'Look at them' },
  wake: { icon: 'mic', title: 'Call me by name', text: 'Say “Hey Bob” from across the room, with your hands full.', act: 'Set up' },
};
const SAYS = {
  off: 'I’m resting until you call me.', ready: 'I’m awake. What would you like done?', thinking: 'One moment, I’m thinking.', acting: 'I’m on it right now.', drawing: 'I’m drawing for you.',
  watching: 'I’m watching you do it.', yielding: 'Go ahead, I’ll wait.', asking: 'I have a question for you, up on my bar.', soon: 'I’m about to start on something.', error: 'Something went wrong. Try me again.',
};
const WENT = { think: 'Thinking and looking', listen: 'Hearing you', speak: 'Talking to you', search: 'Searching the web', picture: 'Pictures', call: 'Natural conversation' }; // what the money went on
const LATER = { waiting: 'Next', background: 'On the side' };
const FEW = 3; // ideas at a time

const hour = () => new Date().getHours();
const greeting = () => (hour() < 5 ? 'Still up?' : hour() < 12 ? 'Good morning' : hour() < 18 ? 'Good afternoon' : 'Good evening');
const clock = (at) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export async function mount(el, { call, on, ui, go, ask }) {
  const { h, icon, say, button, tile, row, empty, keys, toast } = ui;
  const mark = (name) => icon(...(ICONS[name] || ICONS.spark));
  const lit = (el, name) => ((el.dataset.area = LIGHT[name] || 'start'), el);
  const act = (name, data) => call(name, data).catch((e) => toast(e.message));
  let v = await call('view');

  // --- Bob, and a box to tell him something ---
  const canvas = h('canvas', { 'aria-hidden': 'true' }), bob = new Bob(canvas, { size: 212, body: 0.7 });
  const lead = h('p', { class: 'lead-in', role: 'status' }), wake = button('', () => act('wake', v.state === 'off'));
  const box = h('input', { class: 'input', type: 'text', 'aria-label': 'Tell Bob what to do', placeholder: 'Ask me, or tell me what to do', autocomplete: 'off', maxlength: '4000' });
  const send = h('button', { class: 'btn flow', 'aria-label': 'Send' }, mark('up'));
  const run = (text) => text.trim() && act('run', text.trim());
  const how = h('span', {}), hello = h('h1', {}, greeting());
  const hero = h('section', { class: 'hero sky-line rim' }, h('i', { class: 'rays' }), canvas, h('div', {},
    hello, lead,
    h('form', { class: 'ask', onsubmit: (e) => (e.preventDefault(), run(box.value), (box.value = '')) }, box, send),
    h('div', { class: 'facts' }, how, wake)));
  canvas.onclick = () => bob.poke();
  const look = (e) => {
    const at = canvas.getBoundingClientRect();
    if (at.width) bob.lookAt((e.clientX - at.x - at.width / 2) / 420, (e.clientY - at.y - at.height / 2) / 320);
  };
  // Whoever simply begins to type means the box.
  const typed = (e) => e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.altKey && !e.metaKey && !document.querySelector('dialog[open]') && !/^(?:INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) && box.focus();
  addEventListener('mousemove', look);
  addEventListener('keydown', typed);

  // --- everything below him ---
  const section = (cls, ...kids) => h('section', { class: cls, hidden: true }, ...kids);
  const news = section('tell'), waits = section('group needs'), present = h('section', { class: 'present', 'aria-label': 'Right now' });
  const day = h('section', { class: 'group' }), done = h('section', { class: 'group' }), figures = h('div', { class: 'columns' });
  const ideas = h('div', { class: 'says three' }), hints = h('div', { class: 'tiles' }), hinted = h('section', { class: 'group' }, h('h2', {}, 'Get more out of me'), hints);
  const more = button('Other ideas', () => ((from += FEW), showIdeas()), 'quiet'), tries = h('section', { class: 'group' }, h('h2', {}, 'Suggestions', more), ideas), lists = h('div', { class: 'columns' }, day, done);
  // Whoever has nothing on the list yet is better off with things to try.
  el.append(hero, news, waits, present, ...(v.tasks.length || v.jobs.length || v.events?.length ? [lists, tries, hinted, figures] : [tries, hinted, lists, figures]));

  /** Draws a part only when it says something else, so that nothing moves under the hand and no focus is lost. */
  const drawn = new Map();
  const once = (name, what, draw) => {
    const key = JSON.stringify(what);
    if (drawn.get(name) !== key) drawn.set(name, key), draw();
  };

  let from = 0;
  function showIdeas() {
    const all = v.ideas || [];
    tries.hidden = !all.length;
    more.hidden = all.length <= FEW;
    ideas.replaceChildren(...all.slice(0, FEW).map((_, i) => all[(from + i) % all.length]).map((x) => lit(say(mark(x.icon), x.text, () => run(x.text), x.why), x.icon)));
  }

  /** One press on something that waits. */
  const press = (a) => button(a.label, async (e) => {
    const all = [...e.currentTarget.closest('.acts').children];
    if (a.go) return go(a.go, a.part);
    all.forEach((b) => (b.disabled = true));
    try {
      const told = await ask(...a.call);
      if (a.done || typeof told === 'string') toast(a.done || told);
    } catch (err) {
      toast(err.message);
    }
    all.forEach((b) => (b.disabled = false));
    refresh();
  }, a.main ? 'main' : 'quiet');
  function showNeeds() {
    const all = v.needs || [], left = all.at(-1)?.more;
    waits.hidden = !all.length;
    waits.replaceChildren(h('h2', {}, 'Needs you', left && h('small', {}, `and ${left} more`)), h('div', { class: 'card' }, ...all.map((x) => lit(row({ mark: mark(x.icon), title: x.title, sub: x.sub, acts: x.acts.map(press) }), x.icon))));
  }

  /** A newer Bob, or that he has just become one. Told once. */
  function showNews() {
    const n = v.news;
    news.hidden = !n;
    if (!n) return;
    const away = async () => (await ask('news', 'away').catch(() => {}), (v.news = null), showNews());
    const line = (title, text, ...acts) => [h('span', { class: 'mark' }, mark('gift')), h('div', { class: 'grow' }, h('b', {}, title), h('span', {}, text)), ...acts];
    const update = button(n.trouble ? 'Try again' : 'Update now', async () => {
      update.disabled = true;
      await ask('news', 'install').catch((e) => (toast(e.message), (update.disabled = false)));
    }, 'main');
    news.replaceChildren(...(n.kind === 'fresh' ? line(`I’m Bob ${n.version} now`, 'There are a few new things I can do for you.', button('Later', away, 'quiet'), button('What’s new', () => go('news'), 'main'))
      : n.doing ? line(n.doing === 'starting' ? 'Starting the update' : `Fetching Bob ${n.version}`, n.doing === 'starting' ? 'I’ll be back in a moment.' : `${Math.round(n.part * 100)} %. You can go on working.`)
        : line(`Bob ${n.version} is there`, n.trouble || 'It takes about a minute, and I keep everything I know.', button('Later', away, 'quiet'), update)));
  }

  // --- the day ---
  const kind = (name) => h('span', { class: 'kind' }, mark(name));
  const taskRow = (t) => {
    const tick = h('button', { class: 'tick', role: 'checkbox', 'aria-checked': 'false', 'aria-label': `Done: ${t.title}`, onclick: () => (tick.setAttribute('aria-checked', 'true'), act('tick', t.id)) }, icon('M5.5 12.5l4.3 4.3L18.5 8'));
    const own = ['todo', 'reminder'].includes(t.kind);
    return h('div', { class: 'row' }, own ? tick : kind(t.kind === 'timer' ? 'clock' : 'spark'), h('div', { class: 'grow' }, h('div', { class: 'title' }, t.title), t.when && h('div', { class: 'sub' }, t.when)));
  };
  const eventRow = (e) => h('div', { class: `row event${e.now ? ' now' : ''}` }, kind('calendar'), h('div', { class: 'grow' }, h('div', { class: 'title' }, e.title), h('div', { class: 'sub' }, [e.allDay ? 'All day' : e.now ? `Now, until ${clock(e.end)}` : `${clock(e.start)} to ${clock(e.end)}`, e.place].filter(Boolean).join('  ·  '))));
  function showDay() {
    const whenOf = (x) => (x.allDay ? 0 : x.start || x.next || Infinity), all = [...(v.events || []), ...v.tasks].sort((a, b) => whenOf(a) - whenOf(b)), few = all.slice(0, 6), more = all.length - few.length;
    day.replaceChildren(h('h2', {}, 'Today', button(more > 0 ? `${more} more` : 'My tasks', () => act('tasks'), 'quiet')), h('div', { class: 'card' }, ...(few.length ? few.map((x) => ('start' in x ? eventRow(x) : taskRow(x))) : [empty('Nothing planned', 'Say “remind me to call Ana at five” and it will be here.', { mark: mark('tasks') })])));
  }

  const jobRow = (j) => h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', { class: 'title', title: j.text }, j.text), h('div', { class: 'sub', title: j.said }, [j.running ? 'Going on now' : ago(j.at), j.said].filter(Boolean).join('  ·  '))),
    j.undo && h('div', { class: 'acts' }, button('Undo', async (e) => {
      const b = e.currentTarget;
      b.disabled = true;
      toast((await act('undo', j.id)) || 'That could not be undone.');
      b.disabled = false;
    })));

  // --- the job that is going on ---
  const time = h('b', {});
  let ticking = null, showing = '';
  const tick = () => v.now?.since && (time.textContent = clockText(Date.now() - v.now.since));
  function showNow() {
    const { now } = v, on = !!now && v.state !== 'off';
    present.hidden = !on;
    clearInterval(ticking);
    if (!on) return void (showing = '');
    ticking = now.since && setInterval(tick, 1000);
    tick();
    const { plan } = now, stage = plan?.steps[plan.at - 1], doing = v.state === 'acting' && v.detail;
    const key = JSON.stringify([now.title, plan, doing, now.usd, now.others]);
    if (key === showing) return;
    showing = key;
    const cost = priceText(now.usd);
    present.replaceChildren(...[
      now.title && h('div', { class: 'top' }, h('i', { class: 'lamp lit' }), h('div', { class: 'grow' }, h('div', { class: 'over' }, plan ? `Right now, step ${plan.at} of ${plan.steps.length}` : 'Right now'), h('h2', {}, now.title), (stage || doing) && h('div', { class: 'stage' }, [stage, doing].filter(Boolean).join('  ·  '))),
        h('div', { class: 'figure' }, time, cost && `${cost} so far`)),
      plan && ui.path(plan),
      now.others.length > 0 && h('ul', {}, ...now.others.slice(0, 5).map((j) => h('li', {}, h('i', { class: 'lamp hollow' }), h('span', {}, j.title), h('small', {}, LATER[j.state])))),
      v.pages.includes('crew') && now.others.length > 0 && h('div', { class: 'foot' }, button('Watch in the Workshop', () => go('crew'), 'quiet')),
    ].filter(Boolean));
  }

  /** The same money by what it went on, once the books hold most of the week that way. */
  function where(usd) {
    const list = (v.where || []).filter((x) => WENT[x.kind]), sum = list.reduce((n, x) => n + x.usd, 0);
    if (!list.length || sum < usd * 0.5) return null;
    return h('section', { class: 'group wide' }, h('h2', {}, 'What it went on'), h('div', { class: 'card went' }, ...ui.bars(list.map((x) => ({ name: WENT[x.kind], value: x.usd, text: priceText(x.usd) }))), v.easy && h('p', {}, 'I’m going the cheapest way until midnight. Where that begins is up to you, under Settings, Pace and cost.')));
  }

  // --- the week in figures, as far as there are any ---
  function showWeek() {
    const names = v.week.map(({ day: d }) => new Date(`${d}T12:00`)), sum = (key) => v.week.reduce((n, x) => n + x[key], 0);
    const cols = (label, key, text) => ui.columns(label, v.week.map((x, i) => ({ name: i === 6 ? 'Today' : names[i].toLocaleDateString([], { weekday: 'short' }), long: names[i].toLocaleDateString([], { weekday: 'long' }), value: x[key], text: text(x[key]) })));
    const usd = sum('usd'), jobs = v.week[0].jobs === null ? 0 : sum('jobs');
    figures.replaceChildren(...[
      jobs > 0 && h('section', { class: 'group' }, h('h2', {}, 'Done this week'), h('div', { class: 'card figures' }, h('div', { class: 'count' }, h('b', {}, String(jobs)), jobs === 1 ? 'thing in seven days' : 'things in seven days'), cols('Done on each day', 'jobs', String))),
      usd > 0 && h('section', { class: 'group' }, h('h2', {}, 'Spent this week'), h('div', { class: 'card figures' }, h('div', { class: 'count' }, h('b', {}, priceText(usd)), h('span', {}, 'in seven days'), h('span', { title: 'What this PC’s own count says. Your OpenAI account has the exact sum.' }, `${priceText(v.spent.month) || 'Nothing'} this month`)), cols('Spent on each day', 'usd', (n) => priceText(n) || 'Nothing'))),
      usd > 0 && where(usd),
    ].filter(Boolean));
  }

  function showHints() {
    hints.replaceChildren(...v.hints.map((k) => {
      const { icon: name, title, text, act: word } = HINTS[k];
      return lit(tile({ mark: mark(name), title, text, act: button(word, () => (k === 'wake' ? go('settings', 's-wake') : go(k))), onhide: async () => (await act('hide', k), (v.hints = v.hints.filter((x) => x !== k)), showRest()) }), name);
    }));
    hinted.hidden = !v.hints.length;
  }

  function show() {
    bob.setState(v.state === 'soon' ? 'ready' : v.state);
    const calm = ['off', 'ready'].includes(v.state) && !v.now?.title;
    lead.textContent = v.state === 'acting' && v.now?.title ? 'I’m on it. You can watch, or carry on with something else.' : (calm && v.headline) || SAYS[v.state] || SAYS.ready;
    hello.textContent = greeting();
    wake.textContent = v.state === 'off' ? 'Wake me' : 'Let me rest';
    how.replaceChildren(...(v.state === 'off' ? [...(v.wakeWord ? ['Say “Hey Bob” or press '] : ['Call me with ']), keys(v.shortcut)] : [h('kbd', {}, 'Esc'), ' ', h('kbd', {}, 'Esc'), ' stops me at once']));
    showNow();
  }
  function showRest() {
    once('news', v.news, showNews);
    once('needs', v.needs, showNeeds);
    once('ideas', v.ideas, showIdeas);
    once('hints', v.hints, showHints);
    once('day', [v.events, v.tasks], showDay);
    const jobs = v.jobs.filter((j) => !(j.running && v.now));
    once('done', jobs.map((j) => ({ ...j, ago: ago(j.at) })), () => done.replaceChildren(h('h2', {}, 'Lately', v.pages.includes('history') && button('History', () => go('history'), 'quiet')), h('div', { class: 'card' }, ...(jobs.length ? jobs.map(jobRow) : [empty('Nothing yet', 'What I do for you is listed here, so that you can look it up.', { mark: mark('clock') })]))));
    once('week', [v.week, v.where, v.spent, v.easy], showWeek);
  }
  async function refresh() {
    const fresh = await call('view').catch(() => null);
    if (fresh) (v = fresh), show(), showRest();
  }
  show();
  showRest();
  on((s) => s.state || refresh());
  // What comes next changes by itself, and with a window that was left open over night the whole day.
  const minute = setInterval(() => document.hidden || refresh(), 60e3), back = () => document.hidden || refresh();
  document.addEventListener('visibilitychange', back);
  const mood = (e) => ((v = { ...v, ...e.detail }), show());
  const busy = (e) => bob.setDoing(e.detail);
  const wear = (s) => (bob.accent = s.accent); // the colours chosen in the settings
  const dressed = (e) => wear(e.detail);
  window.bobApi.invoke('settings:get').then(wear, () => {});
  document.addEventListener('settings', dressed);
  document.addEventListener('mood', mood);
  document.addEventListener('doing', busy);
  return () => {
    clearInterval(ticking);
    clearInterval(minute);
    bob.stop();
    removeEventListener('mousemove', look);
    removeEventListener('keydown', typed);
    document.removeEventListener('visibilitychange', back);
    document.removeEventListener('settings', dressed);
    document.removeEventListener('mood', mood);
    document.removeEventListener('doing', busy);
  };
}
