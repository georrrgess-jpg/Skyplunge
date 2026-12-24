// The start page: Bob and a box to tell him something, the job he is on, what is still to come today, what he did
// lately, how the week went, and things to try. What has no figures yet is left out.
import { Bob } from '../bob.js';
import { ICONS } from '../icons.js';
import { clockText, priceText } from '../bar.js';

// Things to try. Those that need a part of him that is not there are left out.
const IDEAS = [
  ['day', 'sun', 'Start my day', 'widgets'],
  ['list', 'tasks', 'Make a checklist for a weekend trip', 'widgets'],
  ['focus', 'clock', 'Help me focus for 25 minutes', 'widgets'],
  ['weather', 'sun', 'What’s the weather this weekend?'],
  ['screen', 'eye', 'What’s on my screen?'],
  ['flow', 'flow', 'Draw how a bill becomes a law'],
  ['remind', 'bell', 'Remind me to stretch in an hour'],
  ['files', 'folder', 'What do my files say about rent?', 'files'],
  ['web', 'globe', 'Compare three good laptops for me', 'web'],
  ['chart', 'chart', 'Chart the ten tallest mountains'],
  ['mail', 'mail', 'Which of my mails need an answer?', 'connections'],
  ['tidy', 'folder', 'Tidy my Downloads folder by kind'],
  ['guide', 'teach', 'Show me how to split my screen'],
  ['draw', 'brush', 'Draw a lighthouse at sunset'],
  ['open', 'open', 'Open YouTube and find lo-fi music'],
];
const LIGHT = { sun: 'files', eye: 'web', flow: 'skills', bell: 'memory', folder: 'files', globe: 'web', chart: 'connections', mail: 'connections', teach: 'skills', brush: 'memory', open: 'web', mic: 'memory', tasks: 'widgets', clock: 'widgets' }; // whose colour a sign wears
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

const hour = () => new Date().getHours();
const greeting = () => (hour() < 5 ? 'Still up?' : hour() < 12 ? 'Good morning' : hour() < 18 ? 'Good afternoon' : 'Good evening');
export function ago(at, now = Date.now()) {
  const min = Math.round((now - at) / 60e3);
  if (min < 1) return 'Just now';
  if (min < 60) return `${min} min ago`;
  const that = new Date(at), day = new Date(now).setHours(0, 0, 0, 0);
  const time = that.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return at >= day ? time : at >= day - 864e5 ? `Yesterday, ${time}` : that.toLocaleDateString([], { day: 'numeric', month: 'short' });
}

export async function mount(el, { call, on, ui, go }) {
  const { h, icon, say, button, tile, group, empty, keys, toast } = ui;
  const mark = (name) => icon(...ICONS[name]);
  const lit = (el, name) => ((el.dataset.area = LIGHT[name]), el);
  const act = (name, data) => call(name, data).catch((e) => toast(e.message));
  let v = await call('view');

  // --- Bob, and a box to tell him something ---
  const canvas = h('canvas', { 'aria-hidden': 'true' }), bob = new Bob(canvas, { size: 212, body: 0.7 });
  const lead = h('p', { class: 'lead-in', role: 'status' }), wake = button('', () => act('wake', v.state === 'off'));
  const box = h('input', { class: 'input', type: 'text', 'aria-label': 'Tell Bob what to do', placeholder: 'Ask me, or tell me what to do', autocomplete: 'off', maxlength: '4000' });
  const send = h('button', { class: 'btn flow', 'aria-label': 'Send' }, mark('up'));
  const run = (text) => text.trim() && act('run', text.trim());
  const how = h('span', {});
  const hero = h('section', { class: 'hero sky-line rim' }, h('i', { class: 'rays' }), canvas, h('div', {},
    h('h1', {}, greeting()), lead,
    h('form', { class: 'ask', onsubmit: (e) => (e.preventDefault(), run(box.value), (box.value = '')) }, box, send),
    h('div', { class: 'facts' }, how, wake)));
  canvas.onclick = () => bob.poke();
  const look = (e) => {
    const at = canvas.getBoundingClientRect();
    if (at.width) bob.lookAt((e.clientX - at.x - at.width / 2) / 420, (e.clientY - at.y - at.height / 2) / 320);
  };
  addEventListener('mousemove', look);

  // --- everything below him ---
  const ideas = h('div', { class: 'says' }), hints = h('div', { class: 'tiles' }), hinted = h('section', { class: 'group' }, h('h2', {}, 'Get more out of me'), hints);
  const day = h('section', { class: 'group' }), done = h('section', { class: 'group' });
  const present = h('section', { class: 'present', 'aria-label': 'Right now' }), figures = h('div', { class: 'columns' });
  const tries = h('section', { class: 'group' }, h('h2', {}, 'Try one', button('More ideas', () => shuffle(), 'quiet')), ideas), lists = h('div', { class: 'columns' }, day, done);
  // Whoever has nothing on the list yet is better off with things to try.
  el.append(hero, present, ...(v.tasks.length || v.jobs.length ? [lists, figures, tries] : [tries, lists, figures]), hinted);

  let from = 0;
  function shuffle() {
    const fit = IDEAS.filter(([, , , page]) => !page || v.pages.includes(page));
    ideas.replaceChildren(...[0, 1, 2, 3, 4, 5].map((i) => fit[(from + i) % fit.length]).map(([, name, text]) => lit(say(mark(name), text, () => run(text)), name)));
    from = (from + 6) % fit.length;
  }

  const taskRow = (t) => {
    const tick = h('button', { class: 'tick', role: 'checkbox', 'aria-checked': 'false', 'aria-label': `Done: ${t.title}`, onclick: () => (tick.setAttribute('aria-checked', 'true'), act('tick', t.id)) }, icon('M5.5 12.5l4.3 4.3L18.5 8'));
    const own = ['todo', 'reminder'].includes(t.kind);
    return h('div', { class: 'row' }, own ? tick : h('span', { class: 'kind' }, mark(t.kind === 'timer' ? 'clock' : 'spark')), h('div', { class: 'grow' }, h('div', { class: 'title' }, t.title), t.when && h('div', { class: 'sub' }, t.when)));
  };
  const jobRow = (j) => h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', { class: 'title', title: j.text }, j.text), h('div', { class: 'sub', title: j.said }, [j.running ? 'Going on now' : ago(j.at), j.said].filter(Boolean).join('  ·  '))),
    j.undo && h('div', { class: 'acts' }, button('Undo', async (e) => {
      const b = e.currentTarget;
      b.disabled = true;
      toast((await act('undo', j.id)) || 'That could not be undone.');
      b.disabled = false;
    })));

  // --- the job that is going on ---
  const time = h('b', {});
  let ticking = null, drawn = '';
  const tick = () => v.now?.since && (time.textContent = clockText(Date.now() - v.now.since));
  function showNow() {
    const { now } = v, on = !!now && v.state !== 'off';
    present.hidden = !on;
    clearInterval(ticking);
    if (!on) return void (drawn = '');
    ticking = now.since && setInterval(tick, 1000);
    tick();
    const { plan } = now, stage = plan?.steps[plan.at - 1], doing = v.state === 'acting' && v.detail;
    const key = JSON.stringify([now.title, plan, doing, now.usd, now.others]);
    if (key === drawn) return;
    drawn = key;
    const cost = priceText(now.usd);
    present.replaceChildren(...[
      now.title && h('div', { class: 'top' }, h('i', { class: 'lamp lit' }), h('div', { class: 'grow' }, h('div', { class: 'over' }, plan ? `Right now, step ${plan.at} of ${plan.steps.length}` : 'Right now'), h('h2', {}, now.title), (stage || doing) && h('div', { class: 'stage' }, [stage, doing].filter(Boolean).join('  ·  '))),
        h('div', { class: 'figure' }, time, cost && `${cost} so far`)),
      plan && ui.path(plan),
      now.others.length > 0 && h('ul', {}, ...now.others.slice(0, 5).map((j) => h('li', {}, h('i', { class: 'lamp hollow' }), h('span', {}, j.title), h('small', {}, LATER[j.state])))),
    ].filter(Boolean));
  }

  /** The same money by what it went on, once the books hold most of the week that way. */
  function where(usd) {
    const list = (v.where || []).filter((x) => WENT[x.kind]), sum = list.reduce((n, x) => n + x.usd, 0);
    if (!list.length || sum < usd * 0.5) return null;
    return h('section', { class: 'group wide' }, h('h2', {}, 'What it went on'), h('div', { class: 'card went' }, ...list.map((x) => {
      const bar = h('i', {});
      bar.style.width = `${Math.max(2, (x.usd / list[0].usd) * 100)}%`;
      return h('div', {}, h('span', {}, WENT[x.kind]), h('span', { class: 'share', 'aria-hidden': 'true' }, bar), h('b', {}, priceText(x.usd)));
    }), v.easy && h('p', {}, 'I’m going the cheapest way until midnight. Where that begins is up to you, under Settings, Pace and cost.')));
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

  function show() {
    bob.setState(v.state === 'soon' ? 'ready' : v.state);
    lead.textContent = v.state === 'acting' && v.now?.title ? 'I’m on it. You can watch, or carry on with something else.' : SAYS[v.state] || SAYS.ready;
    wake.textContent = v.state === 'off' ? 'Wake me' : 'Let me rest';
    how.replaceChildren(...(v.state === 'off' ? [...(v.wakeWord ? ['Say “Hey Bob” or press '] : ['Call me with ']), keys(v.shortcut)] : [h('kbd', {}, 'Esc'), ' ', h('kbd', {}, 'Esc'), ' stops me at once']));
    showNow();
  }
  function showRest() {
    hints.replaceChildren(...v.hints.map((k) => {
      const { icon: name, title, text, act: word } = HINTS[k];
      return lit(tile({ mark: mark(name), title, text, act: button(word, () => (k === 'wake' ? go('settings', 's-wake') : go(k))), onhide: async () => (await act('hide', k), (v.hints = v.hints.filter((x) => x !== k)), showRest()) }), name);
    }));
    hinted.hidden = !v.hints.length;
    const jobs = v.jobs.filter((j) => !(j.running && v.now)), tasks = v.tasks.slice(0, 5), more = v.tasks.length - tasks.length;
    day.replaceChildren(h('h2', {}, 'Today', button(more > 0 ? `All ${v.tasks.length}` : 'My tasks', () => act('tasks'), 'quiet')), h('div', { class: 'card' }, ...(tasks.length ? tasks.map(taskRow) : [empty('Nothing planned', 'Say “remind me to call Ana at five” and it will be here.', { mark: mark('tasks') })])));
    done.replaceChildren(h('h2', {}, 'Lately', v.pages.includes('history') && button('History', () => go('history'), 'quiet')), h('div', { class: 'card' }, ...(jobs.length ? jobs.map(jobRow) : [empty('Nothing yet', 'What I do for you is listed here, so that you can look it up.', { mark: mark('clock') })])));
    showWeek();
  }
  shuffle();
  show();
  showRest();
  on(async (s) => {
    if (s.state) return;
    const fresh = await call('view').catch(() => null);
    if (fresh) (v = fresh), show(), showRest();
  });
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
    bob.stop();
    removeEventListener('mousemove', look);
    document.removeEventListener('settings', dressed);
    document.removeEventListener('mood', mood);
    document.removeEventListener('doing', busy);
  };
}
