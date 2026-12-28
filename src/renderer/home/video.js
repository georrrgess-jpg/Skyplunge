// The page "Videos": the video in front with a line of its times, questions and what it answered, the main points, and the
// steps of a tutorial that Bob is to do. All words come from outside or from the user: they go in as text, never as HTML.
import { ICONS } from '../icons.js';

const two = (n) => String(n).padStart(2, '0');
/** 754 -> "12:34" */
const clock = (s) => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`; };
const spoken = (s) => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, r = s % 60, of = (n, w) => n && `${n} ${w}${n === 1 ? '' : 's'}`; return [of(h, 'hour'), of(m, 'minute'), of(r, 'second')].filter(Boolean).join(' ') || 'the start'; };
const cents = (usd) => (usd <= 0 ? '' : usd < 0.01 ? 'less than a cent so far' : `about ${Math.ceil(usd * 100)} ${Math.ceil(usd * 100) === 1 ? 'cent' : 'cents'} so far`);
const many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const VERB = { do: 'Doing it', search: 'Looking for it in the menus', check: 'Checking the screen' };

export async function mount(el, { call, on, ui, go }) {
  const { h, icon, head, section, group, card, row, button, note, field, input, acts, toast, empty, say, meter, tell } = ui;
  let state = await call('list'), told = '', tolds = 0, folded = false, typing = '', url = '', gone = false;
  const page = h('div', { class: 'vid' });
  const sign = (name) => icon(...ICONS[name]);

  /** Something is asked of him: the button shows that it is under way, and what he says stands on the page. */
  async function ask(name, data, from) {
    from?.setAttribute('aria-busy', 'true');
    try {
      const r = await call(name, data);
      if (gone) return null;
      if (r?.view) state = r.view;
      if (r?.answer !== undefined) { told = r.answer; tolds++; if (told) tell(told); }
      draw();
      return r;
    } catch (e) {
      if (!gone) toast(e.message);
      return null;
    } finally {
      from?.removeAttribute('aria-busy');
    }
  }
  const act = (text, name, data, kind) => { const b = button(text, () => ask(name, typeof data === 'function' ? data() : data, b), kind); return b; };
  /** A time in the video: pressing it plays from there. */
  const at = (s, back = 0, label = '') => { const b = h('button', { class: 'vid-time', type: 'button', 'aria-label': `Play from ${spoken(s)}${label ? `: ${label}` : ''}`, onclick: () => ask('at', Math.max(0, s - back), b) }, sign('play'), clock(s)); return b; };

  // --- the video ----------------------------------------------------------------------------------------------------
  /** The line of its times: chapters as parts of it, and on it the places that answered. */
  function tape(film, places, now) {
    const { length, chapters } = film;
    if (!length) return null;
    const parts = chapters.length > 1 ? chapters.map((c, i) => ({ ...c, to: chapters[i + 1]?.at ?? length })) : [{ at: 0, to: length, title: '' }];
    // A short chapter is too narrow a thing to press, so the line is for the mouse, and the list below it for everybody.
    const line = h('div', { class: 'vid-line', 'aria-hidden': 'true' }, ...parts.map((c) => {
      const part = h('span', { class: `vid-part${c.title ? ' named' : ''}`, title: c.title && `${clock(c.at)} ${c.title}`, onclick: c.title ? () => ask('at', c.at) : null }, c.title && h('span', {}, c.title));
      part.style.width = `${Math.max(0.4, ((c.to - c.at) / length) * 100)}%`;
      return part;
    }));
    const pins = places.length > 0 && h('div', { class: 'vid-pins', 'aria-hidden': 'true' }, ...places.map((s) => { const i = h('i', { class: s === now ? 'now' : null }); i.style.left = `${Math.min(100, (s / length) * 100)}%`; return i; }));
    return h('div', { class: 'vid-tape' }, line, pins, h('div', { class: 'vid-ends', 'aria-hidden': 'true' }, h('span', {}, '0:00'), h('span', {}, clock(length))),
      chapters.length > 1 && Object.assign(ui.fold(many(chapters.length, 'chapter'), h('ol', { class: 'vid-points' }, ...chapters.map((c) => h('li', {}, at(c.at, 0, c.title), h('span', {}, c.title))))), { open: folded, ontoggle: (e) => (folded = e.target.open) }));
  }

  function filmCard() {
    const { session: s, lesson } = state, film = s?.film;
    if (!film) return null;
    const how = film.live ? 'Live' : film.listened ? 'I listened to it' : film.captions ? 'Captions read' : 'No captions';
    const places = s.points ? s.points.points.map((p) => p.at) : s.last?.places || [];
    const body = [h('div', { class: 'vid-film' }, h('span', { class: 'vid-art', 'aria-hidden': 'true' }, sign('play')), h('div', { class: 'grow' }, h('h2', {}, film.title || 'A video'), h('p', {}, [film.by, film.name, film.length ? clock(film.length) : '', how].filter(Boolean).join(' · ')))), tape(film, places, s.place)];
    if (s.hearing) { const m = meter('Listening to the video', s.hearing.part); body.push(h('div', { class: 'vid-far' }, m, h('p', {}, `I’m listening. ${Math.round(s.hearing.part * 100)}% done.`), act('Stop', 'stop', undefined, 'quiet'))); }
    if (s.offer && !s.hearing) body.push(h('div', { class: 'vid-ask' }, h('p', {}, `This video offers no captions. I can listen to it once in the background, without a sound here. That takes ${many(s.offer.minutes, 'minute')} and costs ${s.offer.usd < 0.01 ? 'less than a cent' : `about ${Math.max(1, Math.round(s.offer.usd * 100))} cents`}. The sound goes to OpenAI and isn’t kept.`), acts({ quiet: act('No, thanks', 'nolisten', undefined, 'quiet'), main: act('Listen to it', 'listen', undefined, 'main') })));
    if (s.alert) body.push(h('div', { class: 'vid-bell' }, sign('bell'), h('span', { class: 'grow' }, `I’ll tell you when it gets to “${s.alert.what}”, at ${clock(s.alert.at)}.`), act('Don’t', 'noalert', undefined, 'quiet')));
    return h('section', { class: `card vid-card${lesson && lesson.phase !== 'idle' ? ' small' : ''}`, 'aria-label': 'The video' }, ...body.filter(Boolean));
  }

  // --- asking -------------------------------------------------------------------------------------------------------
  const question = input({ class: 'vid-q', placeholder: 'Ask something about the video', 'aria-label': 'Your question about the video', maxlength: '300', oninput: (e) => (typing = e.target.value), onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); askIt(); } } });
  const askButton = button('Ask', () => askIt(), 'main');
  async function askIt() {
    if (!typing.trim()) return question.focus();
    const r = await ask('ask', { q: typing, url }, askButton);
    if (r) { typing = question.value = ''; }
  }
  const address = input({ class: 'vid-url', type: 'url', placeholder: 'Link of a video, or leave it empty for the one in front', 'aria-label': 'Link of a video', maxlength: '1000', spellcheck: 'false', oninput: (e) => (url = e.target.value.trim()), onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); ask('open', { url }, openButton); } } });
  const openButton = button('Read it', () => ask('open', { url }, openButton));
  const pointsButton = button('Main points', () => ask('points', { url }, pointsButton)), followButton = button('Do what it shows', () => ask('follow', { url }, followButton));

  function answerCard() {
    const { last, points } = state.session || {};
    const out = [];
    if (last) {
      const more = (last.places || []).slice(1);
      out.push(h('div', { class: 'vid-answer', role: 'group', 'aria-label': 'The answer' }, h('p', { class: 'vid-asked' }, last.q), h('p', { class: 'vid-text' }, last.text),
        last.found && h('div', { class: 'vid-row' }, at(last.at, 5), last.said && h('q', {}, last.said)),
        last.check?.differs && note(`The picture shows ${last.check.differs} there, and not what is said.`, 'bad'), last.check?.same && note('The picture in the video shows the same.', 'good'),
        more.length > 0 && h('div', { class: 'vid-row' }, h('span', { class: 'vid-label' }, 'Other places'), ...more.map((s) => at(s, 5)))));
    }
    if (points) out.push(h('div', { class: 'vid-answer' }, h('p', { class: 'vid-asked' }, 'The main points'), points.about && h('p', { class: 'vid-text' }, points.about), h('ol', { class: 'vid-points' }, ...points.points.map((p) => h('li', {}, at(p.at, 0, p.text), h('span', {}, p.text))))));
    return out;
  }

  // --- the steps ----------------------------------------------------------------------------------------------------
  /** The time of a step. With the video at hand it plays from there. */
  function when(s, name) {
    if (!state.session?.film || state.lesson.phase === 'running') return h('span', { class: 'vid-when' }, clock(s.at));
    const b = h('button', { class: 'vid-when', type: 'button', title: 'See it in the video', 'aria-label': `${name}: see it in the video, at ${spoken(s.at)}`, onclick: () => ask('at', Math.max(0, s.at - 2), b) }, clock(s.at));
    return b;
  }

  function stepRow(l, s, n) {
    const open = l.phase === 'list', value = s.value !== null, name = `Step ${n}`;
    const mark = s.out ? String(n) : s.state === 'done' ? sign('check') : s.state === 'skipped' ? sign('forward') : String(n);
    const box = open && s.taste && value && input({ class: 'vid-value', value: s.value, placeholder: 'I’ll stop here', 'aria-label': `${name}: your value`, maxlength: '120', onchange: (e) => ask('value', { id: s.id, value: e.target.value }), onkeydown: (e) => e.key === 'Enter' && e.target.blur() });
    const now = l.phase === 'running' && VERB[s.state];
    return h('li', { class: `vid-step${s.out ? ' out' : ''}${now ? ' now' : ''}${s.state === 'done' ? ' done' : ''}`, 'aria-current': now ? 'step' : null },
      h('span', { class: 'vid-n', 'aria-hidden': 'true' }, mark),
      h('div', { class: 'grow' },
        h('div', { class: 'vid-title' }, h('b', {}, s.title), s.taste && h('span', { class: 'tag' }, 'Your choice'), s.does === 'hand' && h('span', { class: 'tag' }, 'By your hand'), s.unsure && h('span', { class: 'tag bad' }, 'Not clear')),
        s.press && s.press !== s.title && h('p', { class: 'vid-press' }, s.press.replaceAll(' > ', ' › ')),
        (now || s.changes || s.why) && h('p', { class: 'vid-sub' }, now ? `${now}…` : s.taste && s.why ? `${s.why.charAt(0).toUpperCase()}${s.why.slice(1)}${/[.!?]$/.test(s.why) ? '' : '.'}` : `Then ${s.changes.charAt(0).toLowerCase()}${s.changes.slice(1)}`),
        box && h('div', { class: 'vid-set' }, box, s.author && h('span', { class: 'vid-label' }, s.value === s.author ? `${s.author} in the video. Empty it, and I stop there for you.` : `${s.author} in the video`))),
      h('div', { class: 'vid-right' }, when(s, name),
        open && h('button', { class: 'icon-btn', type: 'button', title: s.out ? 'Put it back in' : 'Take it out', 'aria-label': `${name}: ${s.out ? 'put it back in' : 'take it out'}`, onclick: () => ask('step', { id: s.id, out: !s.out }) }, sign(s.out ? 'plus' : 'close'))));
  }

  function lessonPart() {
    const l = state.lesson;
    if (!l) return null;
    if (l.phase === 'reading') { const m = meter('Reading the video', l.part ?? 0); return section('Reading the tutorial', {}, h('div', { class: 'card vid-far' }, m, h('p', {}, `${l.note || 'One moment'}…`), act('Stop', 'stop', undefined, 'quiet'))); }
    if (l.phase === 'choose') return section('Which chapter?', { text: `It is ${clock(l.video.length)} long. I do one chapter well rather than all of it badly.` }, h('div', { class: 'card' }, ...l.chapters.map((c, i) => { const b = button('This one', () => ask('chapter', i, b)); return row({ time: clock(c.at), title: c.title, sub: `${clock(c.length)} long`, acts: [b] }); })), acts({ away: act('Never mind', 'drop', undefined, 'quiet'), other: act('All of it', 'chapter', 'all') }));
    if (!l.steps) return l.note ? section('Tutorial', {}, h('div', { class: 'card k-free' }, note(l.note, 'bad'), acts({ main: act('OK', 'drop', undefined) }))) : null;
    const kept = l.steps.filter((s) => !s.out), running = ['running', 'opening'].includes(l.phase), w = l.waiting;
    const about = [l.program && `In ${l.program}${l.version ? `, version ${l.version} in the video` : ''}`, many(kept.length, 'step'), cents(l.usd)].filter(Boolean).join(' · ');
    const parts = [];
    if (w) parts.push(h('div', { class: 'vid-ask', role: 'group', 'aria-label': 'Your turn' }, h('p', {}, h('b', {}, w.words[0]), w.words[1] ? ` ${w.words[1]}` : ''), acts({ away: act('Stop', 'answer', { kind: 'stop' }, 'quiet'), other: w.kind !== 'open' && act('Skip it', 'answer', { kind: 'skip' }), main: w.kind === 'taste' && w.value ? act(`Take ${w.value}`, 'answer', { kind: 'value' }, 'main') : act(w.kind === 'check' ? 'It’s fine' : 'I’ve done it', 'answer', { kind: w.kind === 'check' ? 'fine' : 'done' }, 'main') })));
    if (l.phase === 'done') parts.push(note(l.file?.copy ? `Done. It’s in ${l.file.copy}. Your own file is as it was.` : 'Done.', 'good'));
    if (l.note && l.phase !== 'done') parts.push(note(l.note, l.phase === 'opening' ? 'wait' : 'bad'));
    if (l.phase === 'done' && l.note) parts.push(note(l.note, 'good'));
    const list = h('ol', { class: 'vid-steps' }, ...l.steps.map((s, i) => stepRow(l, s, i + 1)));
    const file = l.phase === 'list' && h('div', { class: 'vid-file' }, sign(l.web ? 'globe' : 'page'), h('div', { class: 'grow' }, l.web ? h('p', {}, h('b', {}, 'On a web page'), h('span', {}, 'I can’t make a copy there. Make one yourself first if it matters.'))
      : l.file ? h('p', {}, h('b', {}, l.file.name), h('span', {}, `In ${l.file.folder}. I work on a copy beside it.`)) : h('p', {}, h('b', {}, l.kind ? `Which ${l.kind}?` : 'No file chosen'), h('span', {}, l.kind ? 'Choose the one I should work on. I take a copy of it.' : 'I’ll work in what is open. Choose a file if you want a copy.'))),
    !l.web && act(l.file ? 'Another file' : 'Choose a file', 'file', undefined), l.file && !l.web && act('None', 'nofile', undefined, 'quiet'));
    const name = l.phase === 'done' && l.keep && input({ value: l.title, 'aria-label': 'Name of the skill', maxlength: '60' });
    const foot = l.phase === 'list' ? acts({ away: act('Put it away', 'drop', undefined, 'quiet'), main: Object.assign(act(l.skill ? 'Do it' : 'Start', 'start', undefined, 'main'), { disabled: !kept.length }) })
      : running ? acts({ away: act('Stop', 'stop', undefined, 'danger') })
        : l.phase === 'stopped' ? acts({ away: act('Put it away', 'drop', undefined, 'quiet'), main: l.resume && act('Go on from there', 'start', undefined, 'main') })
          : name ? h('div', { class: 'vid-keep' }, field('Keep it as a skill called', name), acts({ quiet: act('No, thanks', 'drop', undefined, 'quiet'), main: act('Keep it', 'keep', () => name.value, 'main') })) : acts({ main: act('OK', 'drop', undefined) });
    return h('section', { class: 'group' }, h('header', { class: 'k-over' }, h('h2', {}, l.title), l.heart && h('span', { class: 'tag good' }, 'I know it by heart'), h('p', {}, about)), h('div', { class: 'card vid-lesson' }, ...parts, file, list, l.left > 0 && l.phase === 'list' && note(`I left out ${many(l.left, 'thing')} that I couldn’t make sense of. Compare the list with the video.`, 'tip'), foot));
  }

  function learnedPart() {
    if (!state.learned.length) return null;
    return group('What I learned from videos', ...state.learned.map((s) => { const b = button('Do it', () => ask('again', s.id, b)); return row({ mark: sign('skill'), title: s.name, sub: [s.program, many(s.steps, 'step'), s.runs ? `done ${s.runs === 1 ? 'once' : `${s.runs} times`}` : 'not done again yet', s.heart && 'by heart'].filter(Boolean).join(' · '), acts: [button('Look at it', () => go('skills', '', { open: s.id }), 'quiet'), b] }); }));
  }

  function wishes() {
    const line = (title, sub, key) => ui.switchRow({ title, sub, on: state[key], change: (on) => ask('prefer', { [key]: on }) });
    return group('How I do it', line('Play from the place I found', 'Five seconds before it. Off, I only tell you the time.', 'jump'),
      line('Look at single pictures of a video', 'For a tutorial, and when a number or a name has to be checked. They go to OpenAI and aren’t kept. Off, I go by the captions alone.', 'stills'));
  }

  // --- together -----------------------------------------------------------------------------------------------------
  const asking = h('div', { class: 'card vid-asking' }, h('div', { class: 'vid-bar' }, address, openButton), h('div', { class: 'vid-bar' }, question, askButton), h('div', { class: 'vid-quick' }, pointsButton, followButton));
  const slot = h('div', { class: 'vid-slot' }), below = h('div', { class: 'vid-slot' }), line = h('p', { class: 'vid-told', role: 'status' });
  page.append(slot, asking, line, below);
  let seen = '';
  function draw() {
    if (gone) return;
    const { session: s, lesson: l } = state, film = s?.film, busy = l && !['idle'].includes(l.phase);
    asking.hidden = !!busy && l.phase !== 'stopped' && l.phase !== 'done' && l.phase !== 'list';
    question.disabled = askButton.disabled = false;
    pointsButton.disabled = followButton.disabled = !!l && ['reading', 'opening', 'running'].includes(l.phase);
    // What he has said stands there unless the page shows the same as an answer of its own.
    const own = s?.last && told.startsWith(s.last.text.slice(0, 30)) || s?.points && told.includes(s.points.points[0]?.text || '\n') || (l && (/^“/.test(told) || l.phase === 'choose')) || s?.offer && /Shall I\?$/.test(told);
    line.textContent = own ? '' : told;
    line.hidden = !line.textContent;
    const now = JSON.stringify([state, tolds]);
    if (now === seen) return;
    seen = now;
    const active = document.activeElement, key = active && page.contains(active) && (active.getAttribute('aria-label') || active.textContent);
    const lesson = lessonPart(), answers = answerCard();
    slot.replaceChildren(...[filmCard(), busy && lesson].filter(Boolean)); // what is being done stands before what one could ask
    const first = !film && !l;
    below.replaceChildren(...[
      answers.length > 0 && card(...answers), !busy && lesson, learnedPart(),
      first && empty('Open a video and ask', state.linked ? 'I read the captions the page offers you, find the place and play it from there.' : 'I read the captions the page offers you. For a video in your own browser I need the browser link; a link you paste opens in my browser.', { mark: sign('video'), act: !state.linked && button('Set up the browser link', () => go('browserlink')),
        says: [say(sign('search'), 'What does he say about the lens in this video?', () => fill('What does he say about ')), say(sign('bell'), 'Tell me when he gets to the settings', () => toast('Say it while the video is in front.')), say(sign('spark'), 'Do what this video does', () => address.focus())] }),
      wishes(),
      note(film && s.usd > 0 ? `The captions stay in memory until the tab is closed. I never save the video. Asking has cost ${cents(s.usd).replace(' so far', '')}.` : 'The captions stay in memory until the tab is closed. I never save the video.', 'safe')].filter(Boolean));
    if (key) [...page.querySelectorAll('button, input')].find((x) => (x.getAttribute('aria-label') || x.textContent) === key)?.focus({ preventScroll: true });
  }
  const fill = (text) => { typing = question.value = text; question.focus(); };
  el.append(head('Videos', 'Ask about the video in front, or let me do what a tutorial shows.'), page);
  on((next) => { state = next; draw(); });
  draw();
  return () => (gone = true);
}
