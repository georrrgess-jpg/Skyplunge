// The start page: Bob and a box to tell him something, what needs you, the job he is on, your day beside what he did lately,
// what would fit now, how the week went, and last a line on a newer Bob. What there is nothing of is left out or takes one
// line. What fits is worked out in main/day.js.
import { Bob } from '../bob.js';
import { ICONS } from '../icons.js';
import { clockText, priceText, costLine } from '../bar.js';
import { commandIndex } from './start-commands.js';
import { composer } from './start-composer.js';
import { capabilities } from './capabilities.js';
import { styleOf } from '../appearance.js';
import { ago } from './kit.js';

const LIGHT = { sun: 'files', eye: 'web', flow: 'skills', bell: 'memory', folder: 'files', globe: 'web', chart: 'connections', mail: 'connections', teach: 'skills', brush: 'memory', open: 'web', mic: 'memory', tasks: 'widgets', clock: 'widgets', check: 'history', text: 'learned', layout: 'spaces', key: 'files', spark: 'learned', bolt: 'rules', plug: 'connections', cards: 'study', gift: 'news' }; // whose colour a sign wears
const HINTS = {
  connections: { icon: 'plug', title: 'Mail and calendar', text: 'Let me read what came in, draft answers and look after your day.', act: 'Connect' },
  skills: { icon: 'skill', title: 'Teach me something', text: 'Do a job once while I watch. From then on I do it for you.', act: 'Teach a skill' },
  widgets: { icon: 'widgets', title: 'Lists and clocks on your screen', text: 'Checklists, timers, a stopwatch, notes. In the colour and font you like.', act: 'View widgets' },
  wake: { icon: 'mic', title: 'Call me by name', text: 'Say “Hey Bob” from across the room, with your hands full.', act: 'Set up' },
};
const SAYS = {
  off: 'Type a request here to get started.', ready: 'What can I help you with?', thinking: 'I’m thinking it through.', acting: 'I’m working on your request.', drawing: 'I’m drawing for you.',
  watching: 'I’m watching you do it.', yielding: 'Go ahead, I’ll wait.', asking: 'I have a question for you, up on my bar.', soon: 'I’m about to start on something.', error: 'Something went wrong. Try again.',
};
const WENT = { think: 'Thinking and looking', listen: 'Hearing you', speak: 'Talking to you', search: 'Searching the web', picture: 'Pictures', call: 'Natural conversation' }; // what the money went on
const LATER = { waiting: 'Queued', background: 'Running' };
const FEW = 3; // ideas at a time

const hour = () => new Date().getHours();
const greeting = (at = hour()) => (at < 5 ? 'Hello' : at < 12 ? 'Good morning' : at < 18 ? 'Good afternoon' : 'Good evening');
const clock = (at) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export async function mount(el, { call, on, ui, go: navigate, ask, appearance, state = {}, recent }) {
  const { h, icon, button, tile, row, toast } = ui;
  const mark = (name) => icon(...(ICONS[name] || ICONS.spark));
  const lit = (el, name) => ((el.dataset.area = LIGHT[name] || 'start'), el);
  let left = false;
  const go = (...args) => !left && navigate(...args);
  const act = (name, data) => left ? Promise.resolve() : call(name, data).catch((e) => { if (!left) toast(e.message); });
  let v = await call('view');

  // --- Bob, and a box to tell him something ---
  const canvas = h('canvas', { 'aria-hidden': 'true' }), bob = new Bob(canvas, { size: 212, body: 0.7 });
  const lead = h('p', { class: 'lead-in' });
  const index = commandIndex(v.pages);
  const askBox = composer({ ui, index, mark, go, act, reply: showReply, state, typed: v.typed, recent });
  const { form, box, draft, run } = askBox;
  const hello = h('h1', {}, greeting()), date = h('time', {});
  const tasks = h('span', {}), usage = h('span', {});
  const coach = v.pages.includes('coach');
  const cost = h('button', { onclick: () => coach ? go('coach') : go('settings', 's-cost') }, mark('chart'), usage);
  const saver = h('span', { class: 'start-saver', hidden: true });
  const shortcuts = h('div', { class: 'start-shortcuts ideas', role: 'group', 'aria-label': 'Quick drafts and tools' });
  const portrait = h('button', { class: 'portrait', 'aria-label': 'Play with Bob', onclick: () => bob.poke() },
    h('i', { class: 'orbit', 'aria-hidden': 'true' }), h('i', { class: 'stars', 'aria-hidden': 'true' }, mark('spark'), mark('spark'), mark('spark')), canvas);
  // A static landscape behind the portrait. Only the hills stretch with the
  // window, so Bob keeps his proportions even at the smallest window size.
  const horizon = icon(
    'M0 196Q58 126 122 154T244 138T337 108T426 82T520 54V260H0Z',
    'M0 183Q66 160 126 186T256 168T376 150T520 100V260H0Z',
    'M0 218C113 158 178 229 247 202S326 167 379 176S468 147 520 141V260H0Z',
    'M0 241C74 208 157 241 221 230S315 196 391 204S474 187 520 180V260H0Z');
  horizon.setAttribute('class', 'horizon-art');
  horizon.setAttribute('viewBox', '0 0 518 258');
  horizon.setAttribute('preserveAspectRatio', 'none');
  const hero = h('section', { class: 'hero sky-line rim' }, horizon,
    h('div', { class: 'greeting' },
      h('div', { class: 'start-today' }, date,
        h('div', { class: 'brief' }, h('button', { onclick: () => act('tasks') }, mark('tasks'), tasks), cost)),
      hello, lead, form, askBox.times, shortcuts), portrait);
  cost.append(saver);
  const catalogue = capabilities({ index, ui, go, state, draft });
  const look = (e) => {
    const at = canvas.getBoundingClientRect();
    if (at.width) bob.lookAt((e.clientX - at.x - at.width / 2) / 420, (e.clientY - at.y - at.height / 2) / 320);
  };
  // Whoever simply begins to type means the box.
  const typed = (e) => !e.defaultPrevented && !e.isComposing && e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.altKey && !e.metaKey &&
    !document.activeElement?.isContentEditable && !document.querySelector('dialog[open], [role=menu]') &&
    !/^(?:INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) && box.focus();
  addEventListener('mousemove', look);
  addEventListener('keydown', typed);

  // --- everything below him ---
  const section = (cls, ...kids) => h('section', { class: cls, hidden: true }, ...kids);
  const news = section('tell'), reply = section('reply'), waits = section('group needs'), present = h('section', { class: 'present', 'aria-label': 'Right now' });
  const day = h('section', { class: 'group' }), done = h('section', { class: 'group' }), figures = h('div', { class: 'columns' });
  const ideas = h('div', { class: 'says three' }), hints = h('div', { class: 'tiles' }), hinted = h('section', { class: 'group' }, h('h2', {}, 'Worth setting up'), hints);
  const more = button('More ideas', () => ((from += FEW), showIdeas()), 'quiet'), tries = h('section', { class: 'group' }, h('h2', {}, 'Suggestions', more), ideas), lists = h('div', { class: 'columns' }, day, done);
  // Whoever has nothing on the list yet is better off with things to try.
  const hasDay = v.tasks.length || v.jobs.length || v.events?.length;
  el.append(hero, reply, waits, present, catalogue, ...(hasDay ? [lists, tries, hinted, figures] : [tries, hinted, lists, figures]), news);
  lists.classList.add('daily-recap');
  tries.classList.add('ideas');
  hinted.classList.add('ideas');
  figures.classList.add('weekly');
  // Match tab order to the visible layout. A request for approval always comes first.
  const below = hasDay ? catalogue : hinted;
  let above = false;
  const arrange = ({ detail: style }) => {
    catalogue.arrange(style);
    if (above === style.todayFirst) return;
    above = style.todayFirst;
    if (above) catalogue.before(lists);
    else below.after(lists);
  };
  document.addEventListener('arrange-start', arrange);

  /** The answer to what was asked here, right below the box. The bar has it too, but the eyes are here. */
  function showReply(a) {
    const shut = h('button', { class: 'icon-btn', 'aria-label': 'Close the answer', title: 'Close the answer', onclick: () => {
      if (reply.contains(document.activeElement)) box.focus({ preventScroll: true });
      ui.leave(reply, () => (reply.hidden = true));
    } }, icon(...ICONS.close));
    const copy = a.text && !a.failed && button('Copy', async () => {
      if (left) return;
      try { await navigator.clipboard.writeText(a.text); if (!left) toast('Copied.'); }
      catch { if (!left) toast('I couldn’t copy this answer. Select the text and press Ctrl+C.'); }
    }, 'quiet');
    const fresh = reply.hidden;
    reply.className = `reply${a.failed ? ' failed' : ''}${a.text ? '' : ' waiting'}`;
    reply.replaceChildren(h('div', { class: 'grow' }, h('small', {}, a.asked), h('p', {}, a.text || 'One moment')), h('div', { class: 'acts' }, copy, shut));
    reply.leaving = null;
    reply.hidden = false;
    ui.arrive(reply, { y: fresh ? -6 : 3 });
  }

  /** Draws a part only when it says something else, so that nothing moves under the hand and no focus is lost. */
  const drawn = new Map();
  const once = (name, what, draw) => {
    const key = JSON.stringify(what);
    if (drawn.get(name) !== key) drawn.set(name, key), draw();
  };

  // Keep the first two shortcuts in a predictable place. The third leads to
  // the work at hand, without inserting anything from a calendar or task.
  function shortcut(icon, label, text, destination) {
    const title = text ? 'Draft a request' : 'Open';
    return h('button', { title: title + ' · ' + label, 'aria-label': label + (text ? ', insert draft' : ', open'),
      onclick: () => text ? draft(text) : destination() }, mark(icon), label, !text && mark('chevron'));
  }
  shortcuts.append(shortcut('bell', 'Remind me', 'Remind me to '), shortcut('clock', 'Set a timer', 'Set a timer for '));
  function suggestNext() {
    const has = (name) => v.pages.includes(name);
    const now = Date.now(), hourNow = hour();
    const meeting = v.events?.some((e) => !e.allDay && e.start < now + 25 * 60e3 && e.end > now);
    const next = v.needs?.length ? ['check', 'Needs you', '', () => {
      const heading = waits.querySelector('h2');
      heading.tabIndex = -1;
      heading.focus();
      waits.scrollIntoView({ block: 'start' });
    }]
      : v.now && has('crew') ? ['flow', 'Workshop', '', () => go('crew')]
      : meeting && has('widgets') ? ['calendar', 'Meeting notes', 'Start a meeting']
      : hourNow >= 5 && hourNow < 11 && has('paper') ? ['paper', 'Morning paper', '', () => go('paper')]
      : hourNow >= 15 && hourNow < 21 && has('dinner') ? ['dinner', 'Plan dinner', '', () => go('dinner')]
      : has('widgets') ? ['page', 'Sticky note', 'Make a sticky note that says ']
      : ['eye', 'Explain screen', 'What’s on my screen?'];
    once('next', next[1], () => {
      const old = shortcuts.children[2], fresh = shortcut(...next), focused = old === document.activeElement;
      if (old) old.replaceWith(fresh);
      else shortcuts.append(fresh);
      if (focused) fresh.focus({ preventScroll: true });
    });
  }

  let from = 0;
  function showIdeas() {
    const all = v.ideas || [];
    tries.hidden = !all.length;
    more.hidden = all.length <= FEW;
    ideas.replaceChildren(...all.slice(0, FEW).map((_, i) => all[(from + i) % all.length]).map((x) => {
      const edit = () => draft(x.text);
      // A habit or named skill can contain arbitrary text. Only fixed examples
      // have a Run button. Display the full command alongside that action.
      const label = (word) => [word, h('span', { class: 'only-read' }, ' ' + x.text)];
      const pick = button(label(x.draft ? 'Use draft' : 'Run'), x.draft ? edit : (e) => ui.busy(e.currentTarget, () => run(x.text)), 'say');
      const change = !x.draft && button(label('Edit first'), edit, 'quiet start-edit');
      return lit(h('div', { class: 'start-example' },
        h('span', { class: 'mark' }, mark(x.icon)), h('div', {}, h('b', {}, x.text), x.why && h('small', {}, x.why)),
        h('div', { class: 'acts' }, change, pick)), x.icon);
    }));
  }

  // A different question arriving must not re-enable a decision that is
  // still in flight. Track each pending row across redraws by its own id.
  const deciding = new Set(), decisions = new Map();
  function lock(id, busy) {
    if (busy) deciding.add(id);
    else deciding.delete(id);
    for (const b of decisions.get(id) || []) b.disabled = busy;
  }
  const press = (a, key, id) => button(a.label, async (e) => {
    if (left || deciding.has(id) || !e.currentTarget.isConnected) return;
    if (a.go) return go(a.go, a.part);
    lock(id, true);
    try {
      const told = await ask(...a.call);
      if (!left && (a.done || typeof told === 'string')) toast(a.done || told);
      await refresh();
    } catch (err) {
      if (!left) toast(err.message);
    } finally {
      lock(id, false);
    }
  }, !a.main ? 'quiet' : key ? 'main' : '');
  function showNeeds() {
    const all = v.needs || [], remaining = all.at(-1)?.more;
    waits.hidden = !all.length;
    decisions.clear();
    const rows = all.map((x, i) => {
      const acts = [...x.acts].sort((a, b) => !!a.main - !!b.main).map((a) => press(a, i === 0, x.id));
      decisions.set(x.id, acts);
      if (deciding.has(x.id)) lock(x.id, true);
      return lit(row({ mark: mark(x.icon), title: x.title, sub: x.sub, acts }), x.icon);
    });
    waits.replaceChildren(h('h2', {}, 'Needs you', remaining && h('small', {}, `and ${remaining} more`)), h('div', { class: 'card' }, ...rows));
  }

  /** A newer Bob, or that he has just become one. Told once. */
  function showNews() {
    const n = v.news;
    news.hidden = !n;
    if (!n) return;
    const away = async () => {
      if (left) return;
      await ask('news', 'away').catch(() => {});
      if (!left) (v.news = null), showNews();
    };
    const line = (title, text, ...acts) => [h('span', { class: 'mark' }, mark('gift')), h('div', { class: 'grow' }, h('b', {}, title), ' ', h('span', {}, text)), ...acts];
    const update = button(n.trouble ? 'Try again' : 'Update now', async () => {
      if (left || update.disabled) return;
      update.disabled = true;
      await ask('news', 'install').catch((e) => { if (!left) toast(e.message), (update.disabled = false); });
    });
    news.replaceChildren(...(n.kind === 'fresh' ? line(`I’m Bob ${n.version} now`, 'There are a few new things I can do for you.', button('Later', away, 'quiet'), button('View what’s new', () => go('news')))
      : n.doing ? line(n.doing === 'starting' ? 'Starting the update' : `Fetching Bob ${n.version}`, n.doing === 'starting' ? 'I’ll be back in a moment.' : `${Math.round(n.part * 100)} %. You can go on working.`)
        : line(`Bob ${n.version} is ready to install`, n.trouble || 'It takes about a minute, and I keep everything I know.', button('Later', away, 'quiet'), update)));
  }

  // --- the day ---
  /** A list with nothing in it takes one line, not the room of a full one. */
  const none = (title, text) => h('p', { class: 'none' }, h('b', {}, title), ' ', text);
  const kind = (name) => h('span', { class: 'kind' }, mark(name));
  // A list update can arrive before the click's promise resolves. Keep only
  // this short list in place until the confirmed checks have been seen.
  let checking = 0;
  const updateDay = () => !checking && once('day', [v.events, v.tasks], showDay);
  async function check(t, button) {
    if (left || button.hasAttribute('aria-busy') || button.getAttribute('aria-checked') === 'true') return;
    button.setAttribute('aria-busy', 'true');
    checking++;
    try {
      await call('tick', t.id);
      if (left) return;
      button.setAttribute('aria-checked', 'true');
      ui.tell(`${t.title}, done`);
      await Promise.all([refresh(), ui.play(button, [
        { transform: 'scale(0.85)' }, { transform: 'scale(1.12)', offset: 0.4 }, { transform: 'scale(1)' },
      ], { time: 440 })]);
    } catch (e) {
      if (!left) toast(e.message);
    } finally {
      button.removeAttribute('aria-busy');
      checking--;
      if (!left) updateDay();
    }
  }
  const taskRow = (t) => {
    const tick = h('button', { class: 'tick', role: 'checkbox', 'data-task': t.id, 'aria-checked': 'false', 'aria-label': `Done: ${t.title}`, onclick: () => check(t, tick) }, mark('check'));
    const own = ['todo', 'reminder'].includes(t.kind);
    return h('div', { class: 'row' }, own ? tick : kind(t.kind === 'timer' ? 'clock' : 'spark'), h('div', { class: 'grow' }, h('div', { class: 'title' }, t.title), t.when && h('div', { class: 'sub' }, t.when)));
  };
  const eventRow = (e) => h('div', { class: `row event${e.now ? ' now' : ''}` }, kind('calendar'), h('div', { class: 'grow' }, h('div', { class: 'title' }, e.title), h('div', { class: 'sub' }, [e.allDay ? 'All day' : e.now ? `Now, until ${clock(e.end)}` : `${clock(e.start)} to ${clock(e.end)}`, e.place].filter(Boolean).join('  ·  '))));
  function showDay() {
    const whenOf = (x) => (x.allDay ? 0 : x.start || x.next || Infinity);
    const all = [...(v.events || []), ...v.tasks].sort((a, b) => whenOf(a) - whenOf(b));
    const more = all.length - 6, few = state.wholeDay ? all : all.slice(0, 6);
    const focus = document.activeElement, inside = day.contains(focus), at = [...day.querySelectorAll('.tick')].indexOf(focus);
    const view = button('View tasks', () => act('tasks'), 'quiet');
    // The Tasks panel has no calendar entries. Expand the merged agenda here.
    const expand = more > 0 && h('button', { class: 'btn quiet whole-day', 'aria-expanded': String(!!state.wholeDay),
      onclick: () => { state.wholeDay = !state.wholeDay; showDay(); } }, state.wholeDay ? 'Show fewer' : `Show ${more} more`);
    day.replaceChildren(h('h2', {}, 'Today', view), h('div', { class: 'card day-list' }, ...(few.length ? few.map((x) => ('start' in x ? eventRow(x) : taskRow(x))) : [none('Nothing planned', 'Say “remind me to call Ana at five”.')]), expand));
    if (inside) {
      const next = [...day.querySelectorAll('.tick')];
      if (expand && focus.classList.contains('whole-day')) expand.focus();
      else (next.find((b) => b.dataset.task === focus.dataset.task) || next[at] || next[at - 1] || view).focus({ preventScroll: true });
    }
  }

  // Keep the short preview, with the full local summary available to keyboard
  // and pointer users. Expanding history can never run the original request.
  function jobRow(j, opened) {
    const id = String(j.id ?? j.at);
    const title = h('span', { class: 'title' }, j.text || 'A recent request');
    const sub = h('span', { class: 'sub' }, h('time', {}), j.said && h('span', { class: 'start-preview', 'aria-hidden': 'true' }, '  ·  ' + j.said));
    const info = j.said ? h('details', { class: 'grow start-history', open: opened.has(id) },
      h('summary', {}, title, sub, mark('chevron')), h('p', {}, j.said)) : h('div', { class: 'grow' }, title, sub);
    const undo = j.undo && button('Undo', async (e) => {
      if (e.currentTarget.hasAttribute('aria-busy')) return;
      const got = await ui.busy(e.currentTarget, () => act('undo', j.id));
      if (!left) toast(got?.text || (typeof got === 'string' && got) || 'That could not be undone.');
    });
    if (undo) undo.setAttribute('aria-label', 'Undo ' + j.text);
    return h('div', { class: 'row', 'data-recent': id }, kind(j.running ? 'flow' : 'history'), info, undo && h('div', { class: 'acts' }, undo));
  }
  function showRecent(jobs) {
    const opened = new Set([...done.querySelectorAll('details[open]')].map((d) => d.parentNode.dataset.recent));
    const focus = document.activeElement, active = done.contains(focus), id = focus?.closest('[data-recent]')?.dataset.recent;
    const view = v.pages.includes('history') && button('View history', () => go('history'), 'quiet');
    done.replaceChildren(h('h2', {}, 'Lately', view), h('div', { class: 'card' }, ...(jobs.length ?
      jobs.map((j) => jobRow(j, opened)) : [none('No recent work', 'You can review saved requests here.')])));
    if (active) {
      const same = [...done.querySelectorAll('[data-recent]')].find((r) => r.dataset.recent === id);
      (same?.querySelector(focus.localName) || view || box).focus({ preventScroll: true });
    }
  }

  // --- the job that is going on ---
  const time = h('b', {});
  let ticking = null, showing = '';
  const tick = () => {
    const text = v.now?.since ? clockText(Math.max(0, Date.now() - v.now.since)) : '';
    if (time.textContent !== text) time.textContent = text;
  };
  const other = (job) => {
    const watch = v.pages.includes('crew');
    const words = h('span', { class: 'job-words' }, h('b', {}, job.title), job.detail && h('span', {}, job.detail));
    return h('li', { class: job.state },
      h(watch ? 'button' : 'div', { class: 'job-link', ...(watch && { onclick: () => go('crew', { open: job.id }), title: 'Watch this job in the Workshop' }) },
        kind(({ web: 'globe', think: 'page', hands: 'window' })[job.kind] || 'flow'), words, h('small', {}, LATER[job.state])));
  };
  function showNow() {
    const { now } = v, on = !!now && v.state !== 'off';
    present.hidden = !on;
    if (!on || !now.since) clearInterval(ticking), (ticking = null);
    if (!on) return void (showing = '');
    if (now.since && !ticking) ticking = setInterval(tick, 1000);
    tick();
    const { plan } = now, stage = plan?.steps[plan.at - 1], doing = v.state === 'acting' && v.detail;
    const key = JSON.stringify([now.title, plan, doing, v.state, priceText(now.usd), now.others]);
    if (key === showing) return;
    showing = key;
    const cost = priceText(now.usd);
    present.replaceChildren(...[
      now.title && h('div', { class: 'top' }, h('i', { class: 'lamp lit' }), h('div', { class: 'grow' }, h('div', { class: 'over' }, plan ? `Right now, step ${plan.at} of ${plan.steps.length}` : 'Right now'), h('h2', {}, now.title), (stage || doing) && h('div', { class: 'stage' }, [...new Set([stage, doing].filter(Boolean))].join('  ·  '))),
        h('div', { class: 'figure' }, time, cost && `${cost} so far`)),
      plan && ui.path(plan),
      plan && plan.steps.length > 1 && h('div', { class: 'next-stage' },
        plan.at > 1 && h('span', {}, mark(plan.left?.includes(plan.at - 1) ? 'close' : 'check'), h('b', {}, plan.left?.includes(plan.at - 1) ? 'Left out' : 'Previous'), plan.steps[plan.at - 2]),
        plan.at < plan.steps.length && h('span', {}, mark('forward'), h('b', {}, 'Next'), plan.steps[plan.at])),
      now.others.length > 0 && h('ul', { 'aria-label': 'Other jobs' }, ...now.others.slice(0, 5).map(other)),
      v.pages.includes('crew') && now.others.length > 0 && h('div', { class: 'foot' }, button(now.others.length > 5 ? `View all ${now.others.length} in Workshop` : 'Open Workshop', () => go('crew'), 'quiet')),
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
    bob.setState(v.state, v.now?.others?.some((j) => j.state === 'background'));
    const calm = ['off', 'ready'].includes(v.state) && !v.now?.title;
    lead.textContent = v.state === 'acting' && v.now?.title ? 'I’m on it. You can watch, or carry on with something else.' : (calm && v.headline) || SAYS[v.state] || SAYS.ready;
    hello.textContent = greeting();
    showSaver();
    suggestNext();
    showNow();
  }
  function showSaver() {
    saver.textContent = saver.hidden ? '' : v.state === 'off' ? 'Session Saver on next wake' : 'Session Saver on';
  }
  function showRest() {
    date.textContent = new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
    tasks.textContent = v.tasks.length ? `${v.tasks.length} task${v.tasks.length === 1 ? '' : 's'} today` : 'View tasks';
    const line = costLine(v.spent.session, v.spent);
    usage.textContent = line.cost || (coach ? 'Cost coach' : 'Pace and cost');
    cost.title = [line.cost, line.saved, coach ? 'Open Cost coach' : 'Manage pace and cost'].filter(Boolean).join(' · ');
    once('news', v.news, showNews);
    once('needs', v.needs, showNeeds);
    once('ideas', v.ideas, showIdeas);
    once('hints', v.hints, showHints);
    updateDay();
    const jobs = v.jobs.filter((j) => !(j.running && v.now));
    once('done', jobs, () => showRecent(jobs));
    done.querySelectorAll('time').forEach((stamp, i) => {
      const text = jobs[i].running ? 'Going on now' : ago(jobs[i].at);
      if (stamp.textContent !== text) stamp.textContent = text;
    });
    once('week', [v.week, v.where, v.spent, v.easy], showWeek);
  }
  // Several jobs often report progress together. Read their latest state once,
  // and never restart the clock after the user has left this page.
  let reading = null, again = false;
  function refresh() {
    if (left || document.hidden) return;
    if (reading) {
      again = true;
      return reading;
    }
    return reading = readLatest().finally(() => (reading = null));
  }
  async function readLatest() {
    do {
      again = false;
      const fresh = await call('view').catch(() => null);
      if (left || document.hidden) break;
      if (fresh) (v = fresh), show(), showRest();
    } while (again);
  }
  show();
  // He is there from the first picture on, with the face he has now, instead of falling asleep before everybody's eyes.
  Object.assign(bob.now, bob.target());
  bob.draw(performance.now() / 1000);
  showRest();
  on((s) => (s.answer ? askBox.receive(s.answer) : s.state || refresh()));
  // What comes next changes by itself, and with a window that was left open over night the whole day.
  const minute = setInterval(() => document.hidden || refresh(), 60e3), seen = () => document.hidden || refresh();
  document.addEventListener('visibilitychange', seen);
  const mood = (e) => ((v = { ...v, ...e.detail }), show());
  const working = (e) => { v.now = e.detail; show(); };
  document.addEventListener('work-update', working);
  const busy = (e) => bob.setDoing(e.detail);
  let hadKey;
  const wear = (s) => {
    if (hadKey === false && s.hasKey) askBox.setup();
    if (typeof s.hasKey === 'boolean') hadKey = s.hasKey;
    bob.accent = s.accent;
    saver.hidden = !s.sessionSaver;
    showSaver();
  };
  const dressed = (e) => wear(e.detail);
  (appearance ? appearance() : window.bobApi.invoke('settings:get')).then((s) => {
    if (!left && s) wear(s), arrange({ detail: styleOf(s.styleKit) });
  }, () => {});
  document.addEventListener('settings', dressed);
  document.addEventListener('mood', mood);
  document.addEventListener('doing', busy);
  return (forget = false) => {
    left = true;
    askBox.destroy(forget);
    clearInterval(ticking);
    clearInterval(minute);
    bob.stop();
    removeEventListener('mousemove', look);
    removeEventListener('keydown', typed);
    document.removeEventListener('visibilitychange', seen);
    document.removeEventListener('settings', dressed);
    document.removeEventListener('arrange-start', arrange);
    document.removeEventListener('mood', mood);
    document.removeEventListener('work-update', working);
    document.removeEventListener('doing', busy);
  };
}
