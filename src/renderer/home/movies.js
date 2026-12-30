// Movie night: who is watching and where, one screen of questions for all of them, and three posters to choose from. The page
// shows what the main process sends and says what was pressed; it never gets an address that could be opened.
import { ICONS } from '../icons.js';
import { KINDS, poster } from './movie-posters.js';

const FAN = [['crime', 0], ['animals', 0], ['comedy', 0], ['space', 0], ['love', 1]];
const LIMITS = [[-1, 'Age limit?'], [18, 'Adult'], ...Array.from({ length: 18 }, (_, i) => [17 - i, i < 17 ? `Up to ${17 - i}` : 'For all ages'])];
const list = (all) => new Intl.ListFormat('en', { type: 'conjunction' }).format(all);
/** "in the United States", but "in Canada". */
const inside = (country) => `in ${/^(?:United |Netherlands|Philippines|Dominican|Czech Rep)/.test(country) ? 'the ' : ''}${country}`;
const seed = (text) => [...text].reduce((n, c) => (n * 31 + c.codePointAt(0)) % 65521, 7);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const about = (p) => ({ people: p.people.map(({ name, age }) => [name, age]), country: p.country, services: p.services });

export async function mount(el, { ui, call, on, go }) {
  const { h, acts, button, card, field, icon, input, link, note, select, seg } = ui;
  const visit = await call('enter');
  let left = false, state, other = false, queue = Promise.resolve(), popup;
  el.classList.add('movies-page');
  const main = h('div', { class: 'mn-main' }), said = h('p', { class: 'mn-said', hidden: true });
  el.append(main);
  const ask = (name, data) => call(name, { id: visit, data });

  /** What came of a press: at the lower edge while the posters are there, otherwise next to the buttons. */
  function say(text, wrong) {
    if (left) return;
    const beside = text && said.isConnected && state?.stage !== 'cards';
    said.hidden = !beside;
    said.textContent = beside ? text : '';
    said.classList.toggle('mn-wrong', !!wrong);
    if (beside) ui.tell(text, !!wrong);
    else if (text) ui.toast(text);
  }
  /** One press after the other: each has to know what the one before it has changed. */
  const send = (act, value, i) => (queue = queue.then(async () => {
    if (left || !state) return;
    say('');
    try { show(await ask('act', { act, value, i, revision: state.revision })); }
    catch (e) { say(e.message || 'Try that again.', true); }
  }));
  const does = (label, act, { kind = '', value, i, name } = {}) => {
    const b = button(label, () => b.getAttribute('aria-busy') !== 'true' && ui.busy(b, send(act, value, i)), kind);
    if (name) b.setAttribute('aria-label', name);
    return b;
  };
  const title = (text, more) => h('header', { class: 'mn-top' }, h('h1', { tabindex: '-1' }, text), more && h('p', {}, more));

  // --------------------------------------------------------------------------------------------------- the posters ---
  /** One sheet of paper with a drawing on it and the title in it. The title is as large as the longest word lets it be. */
  function paper(kind, name, coloring = 0) {
    const art = poster(KINDS.includes(kind) ? kind : 'film', seed(name || kind), coloring);
    const words = name && h('strong', { class: `mn-name ${art.at === 'top' ? 'mn-high' : 'mn-low'}` }, name);
    if (words) {
      const longest = Math.max(...name.split(/[\s-]+/).map((w) => w.length));
      words.style.color = art.ink;
      words.style.fontSize = `${Math.max(7, Math.min(14, 150 / longest, 262 / name.length)).toFixed(1)}cqi`;
    }
    return h('span', { class: 'mn-paper' }, art.el, words);
  }
  const photo = (m) => h('span', { class: 'mn-paper' }, h('img', { src: m.picture, alt: '' }), h('strong', { class: 'only-read' }, m.title));
  /** Two comedies side by side do not get the same colors. */
  function coloring(cards, i) {
    const taken = cards.slice(0, i).filter((c) => c.genre === cards[i].genre).map((c) => coloring(cards, cards.indexOf(c)));
    let n = seed(cards[i].title) % 3;
    while (taken.includes(n) && taken.length < 3) n = (n + 1) % 3;
    return n;
  }
  const face = (cards, i) => (cards[i].picture ? photo(cards[i]) : paper(cards[i].genre, cards[i].title, coloring(cards, i)));

  // ------------------------------------------------------------------------------------------- who is there, and where ---
  function hero() {
    return h('header', { class: 'mn-hero' }, h('div', {}, h('h1', { tabindex: '-1' }, 'Movie night'),
      h('p', {}, 'Everyone says what they feel like, and I find three films that suit all of you.')),
    h('div', { class: 'mn-fan', 'aria-hidden': 'true' }, ...FAN.map(([kind, n]) => paper(kind, '', n))));
  }
  function again(s) {
    const { people, services, country } = s.usual;
    return h('section', { class: 'mn-again' }, card(
      h('div', { class: 'mn-who' }, ...people.map((p) => h('span', {}, ui.letter(p.name), h('span', {}, p.name, p.age < 18 && h('small', {}, LIMITS.find(([n]) => n === p.age)[1]))))),
      h('p', { class: 'mn-quiet' }, `${list(services)}, ${inside(named(s, country))}`),
      acts({ away: button('Somebody else tonight', () => { other = true; draw(state); main.querySelector('.mn-seats input')?.focus(); }, 'quiet'),
        main: does('Same as last time', 'usual', { kind: 'flow' }) }), said));
  }
  const named = (s, code) => s.countries.find(([c]) => c === code)?.[1] || code;
  function form(s) {
    const seats = h('div', { class: 'mn-seats' }), known = h('div', { class: 'mn-known' });
    const names = () => [...seats.children].map((x) => x.querySelector('input').value.trim().toLowerCase());
    function seat({ name = '', age = 18 } = {}, focus) {
      const who = input({ value: name, placeholder: 'Name', maxlength: 32, autocomplete: 'off', 'aria-label': 'Name of the viewer', oninput: offer });
      const limit = select('Age limit', LIMITS, age);
      const away = h('button', { type: 'button', class: 'btn quiet mn-x', 'aria-label': 'Take this viewer out', title: 'Take out', onclick: () => {
        const next = row.nextElementSibling || row.previousElementSibling;
        row.remove();
        if (!next) seat({}, true);
        else next.querySelector('input').focus();
        offer();
      } }, icon(...ICONS.close));
      const row = h('div', { class: 'mn-seat' }, who, limit, away);
      seats.append(row);
      if (focus) who.focus();
    }
    /** Who was here before can be added with one press. */
    function offer() {
      const here = names();
      known.replaceChildren(...(s.known || []).filter((p) => !here.includes(p.name.toLowerCase())).slice(0, 8).map((p) => {
        const b = button([icon(...ICONS.plus), p.name], () => add(p), 'mn-chip');
        b.setAttribute('aria-label', `Add ${p.name}`);
        return b;
      }));
    }
    function add(person, focus) {
      const empty = [...seats.children].find((x) => !x.querySelector('input').value.trim());
      if (person && empty) empty.remove();
      if (seats.childElementCount >= 8) return say('Eight people are the most I can suit in one evening.', true);
      seat(person, focus);
      offer();
    }
    const profile = s.profile, start = profile.people.length ? profile.people : [{}];
    start.slice(0, 8).forEach((p) => seat(p));
    offer();
    const country = select('Country', [['', 'Choose your country'], ...s.countries], profile.country);
    const services = s.services.map((name) => {
      const box = h('input', { type: 'checkbox', checked: profile.services.includes(name) });
      return h('label', { class: 'mn-chip' }, box, name);
    });
    const seen = ui.area({ value: profile.seen.join('\n'), rows: 4, spellcheck: false, autocomplete: 'off', placeholder: 'One title per line' });
    const read = () => ({
      people: [...seats.children].map((x) => ({ name: x.querySelector('input').value, age: LIMITS[x.querySelector('select').selectedIndex][0] })),
      country: country.value, services: s.services.filter((_, i) => services[i].firstChild.checked), seen: seen.value.split(/\r?\n/),
    });
    const keep = () => ask('draft', { revision: s.revision, profile: read() }).catch((e) => say(e.message, true));
    /** What is missing is said before anything is sent, and the cursor goes there. */
    function next() {
      const now = read(), rows = [...seats.children], at = now.people.findIndex((p) => !p.name.trim()), child = now.people.findIndex((p) => p.age < 0);
      const [words, where] = at >= 0 ? ['Who is watching? A first name is enough.', rows[at].querySelector('input')] :
        child >= 0 ? [`Set an age limit for ${now.people[child].name.trim()}.`, rows[child].querySelector('select')] :
        !now.country ? ['Choose your country, so that I look at what is showing there.', country] :
        !now.services.length ? ['Choose at least one of the services.', services[0].firstChild] : [];
      if (!words) return send('group', now);
      say(words, true);
      where.focus();
    }
    const go = button('Continue', () => ui.busy(go, next()), 'flow');
    const box = h('div', { class: 'mn-form', oninput: keep, onclick: (e) => e.target.closest('button') && !e.target.closest('.flow') && keep() },
      ui.section('Who’s watching?', { text: 'Set an age limit for every child. No film goes over the lowest one.' }, card(seats,
        h('div', { class: 'mn-add' }, button([icon(...ICONS.plus), 'Add a viewer'], () => add(undefined, true)), !profile.people.length && button('Just me', () => { seats.replaceChildren(); add({ name: 'Me' }); }, 'quiet'), known))),
      ui.section('Where do you watch?', {}, card(field('Country', country),
        h('div', { class: 'mn-services', role: 'group', 'aria-label': 'Your services' }, ...services),
        h('details', { class: 'mn-seen' }, h('summary', {}, `Films to leave out${profile.seen.length ? ` (${profile.seen.length})` : ''}`), field('What you have seen already', seen)))));
    return [box, foot({ text: 'You can also say it: “Anna and Ben age 10”, then “Netflix”.', main: go })];
  }
  /** The end of a page: what happens, and the way on. */
  const foot = ({ text, ...ways }) => h('footer', { class: 'mn-foot' }, h('div', {}, said, text && (typeof text === 'string' ? note(text) : text)), acts(ways));

  // ------------------------------------------------------------------------------------------ what everybody feels like ---
  let boards = [];
  function survey(s) {
    const alone = s.people.length === 1;
    boards = s.people.map((p, i) => {
      const rows = s.questions.map((q) => {
        const box = seg(`${p.name}: ${q.ask}`, q.choices, p[q.field], (value) => send('answer', { i, field: q.field, value }));
        if (p[q.field] === undefined) box.firstChild.tabIndex = 0; // nothing is chosen yet, and the keyboard still has to get in
        return h('div', { class: 'mn-ask' }, h('span', {}, q.ask), box);
      });
      return h('section', { class: 'mn-person', 'aria-label': p.name }, !alone && h('h2', {}, ui.letter(p.name), p.name, p.age < 18 && h('small', {}, LIMITS.find(([n]) => n === p.age)[1])), ...rows);
    });
    const keep = h('input', { type: 'checkbox', checked: s.keep, onchange: () => send('keep', keep.checked) });
    return [title(alone ? 'What do you feel like tonight?' : 'What does everyone feel like?', 'What you leave open can be anything.'),
      h('div', { class: `mn-people${alone ? ' mn-alone' : ''}` }, ...boards),
      foot({
        text: h('div', { class: 'mn-says' }, note('I send your answers to OpenAI, without names, and look the films up at JustWatch.', 'safe', link('Details', () => details(s))),
          s.enabled ? h('label', { class: 'mn-keep' }, keep, 'Remember us for next time') : note('My memory is off, so this is just for tonight.')),
        away: does('Back', 'back', { kind: 'quiet' }), main: does('Find films', 'find', { kind: 'flow' }),
      })];
  }
  /** The answers in their places, without drawing anything anew: the keyboard stays where it is. */
  function answers(s) {
    s.people.forEach((p, i) => s.questions.forEach((q, n) => {
      const row = boards[i].querySelectorAll('.mn-ask')[n], all = [...row.querySelectorAll('[role=radio]')];
      all.forEach((b, at) => {
        const on = q.choices[at][0] === p[q.field];
        b.setAttribute('aria-checked', String(on));
        b.tabIndex = on || (p[q.field] === undefined && !at) ? 0 : -1;
      });
      row.classList.toggle('mn-open', s.open?.i === i && s.open.field === q.field);
    }));
    const keep = main.querySelector('.mn-keep input');
    if (keep) keep.checked = s.keep;
  }
  function details(s) {
    const child = s.people.some((p) => p.age < 18);
    popup = ui.dialog({
      title: 'What is sent',
      body: ui.notes('', [
        [icon(...ICONS.cloud), 'To OpenAI', `What each of you feels like, the ${child ? 'age limits, the ' : ''}time you have, your services and country, and up to 40 titles you have seen with how you liked them. No names. One question costs about a cent.`],
        [icon(...ICONS.search), 'To JustWatch', 'The titles that OpenAI suggests and your country, to see what is showing where, how long it runs and from what age. The pictures come from there too. What isn’t in that list I look up at Apple.'],
        [icon(...ICONS.lock), 'On this PC', s.enabled ? 'If you tick “Remember us”, I keep names, age limits, services, what you have seen and your ratings, encrypted. “Forget Movie night” on this page deletes them.' : 'Nothing is kept. My memory is off.'],
      ]),
      acts: (close) => acts({ main: button('OK', () => close(), 'main') }), onclose: () => { popup = null; },
    });
  }

  // -------------------------------------------------------------------------------------------------- while I look ---
  function checking(s) {
    return [title('I’m looking for your films'),
      h('div', { class: 'mn-wait' }, h('div', { class: 'mn-deck', 'aria-hidden': 'true' }, ...['film', 'adventure', 'music'].map((kind) => paper(kind, '', 0))),
        h('div', {}, ui.steps(['Ask OpenAI for ideas that suit all of you', s.ideas ? `Look up ${s.ideas} titles at JustWatch` : 'Look the titles up at JustWatch', 'Choose the best three'], { at: s.ideas ? 2 : 1 }),
          acts({ quiet: does('Cancel', 'cancel', { kind: 'quiet' }) })))];
  }

  // ------------------------------------------------------------------------------------------------- the three posters ---
  const COST = 'Other films take one more question to OpenAI, about a cent.';
  function pick(s, i) {
    const m = s.cards[i], alone = s.people.length === 1, last = !s.more;
    const front = h('span', { class: 'mn-front' }, face(s.cards, i), h('span', { class: 'mn-why' }, 'Why this one?'));
    const back = h('span', { class: 'mn-back' }, h('strong', {}, m.title), ...m.reasons.map((r, n) => h('span', {}, !alone && h('b', {}, s.people[n]), r)),
      h('small', {}, m.checked ? `Looked up ${inside(s.country)} at ${list(m.hosts.length ? m.hosts : ['the film list'])}.` : 'Suggested by OpenAI, not checked.'));
    const turn = h('button', { type: 'button', class: 'mn-turn', onclick: () => send('select', null, i) }, h('span', { class: 'mn-reel' }, front, back));
    const swap = (value) => send('swap', value, i);
    const more = h('button', { type: 'button', class: 'btn quiet mn-x', 'aria-label': `More for ${m.title}`, title: 'More', 'aria-haspopup': 'menu', onclick: () => ui.menu(more, [
      { text: 'We’ve seen it', icon: icon(...ICONS.eye), run: () => swap('seen') },
      !last && m.checked && { text: 'Too long', icon: icon(...ICONS.clock), run: () => swap('shorter') },
      !last && { text: 'Something older', icon: icon(...ICONS.history), run: () => swap('older') },
    ].filter(Boolean)) }, icon(...ICONS.more));
    const doubt = !m.checked ? `Not checked: look on your service.${s.child ? ' Look at its age rating too.' : ''}` : m.why === 'long' ? 'Longer than somebody has time for.' : m.why === 'kind' ? 'Not the kind somebody asked for.' : !m.verified ? 'I didn’t find it on your services.' : '';
    return h('article', { class: 'mn-pick', 'aria-label': `${m.title}, film ${i + 1} of ${s.cards.length}` }, turn,
      h('div', { class: 'mn-under' }, h('h2', {}, m.title),
        h('p', { class: 'mn-meta' }, [m.year, m.kind === 'series' ? 'Series' : '', m.minutes && `${m.minutes} min${m.kind === 'series' ? ' an episode' : ''}`, m.rating].filter(Boolean).join(' · ')),
        doubt && h('p', { class: 'mn-doubt' }, icon(...ICONS.warn), h('span', {}, doubt)),
        h('div', { class: 'mn-does' }, m.verified ? does(`Open ${m.service}`, 'pick', { i, kind: 'mn-go', name: `Open ${m.title} on ${m.service}` }) : m.where ? does('Where is it showing?', 'where', { i, name: `Where is ${m.title} showing?` }) : !m.checked && copy(m.title),
          !last && does('Another one', 'swap', { value: 'another', i, kind: 'quiet', name: `Another one instead of ${m.title}` }), more)));
  }
  /** For what I could not check, the title at least is ready to be pasted into the search of a service. */
  function copy(name) {
    const b = button('Copy the title', () => navigator.clipboard.writeText(name).then(() => ui.toast('Copied. Paste it into the search of your service.'), () => ui.toast('I couldn’t copy it.')));
    b.setAttribute('aria-label', `Copy the title ${name}`);
    return b;
  }
  const hint = (s) => (s.more ? `Say “another one” to swap the ${['first', 'second', 'third'][s.selected]} film.` : 'These are all I have for tonight.');
  function mark(s) {
    main.querySelectorAll('.mn-pick').forEach((one, i) => {
      const turned = s.flipped === i;
      one.classList.toggle('mn-chosen', i === s.selected);
      one.classList.toggle('mn-turned', turned);
      one.querySelector('.mn-turn').setAttribute('aria-pressed', String(turned));
      one.querySelector('.mn-front').setAttribute('aria-hidden', String(turned));
      one.querySelector('.mn-back').setAttribute('aria-hidden', String(!turned));
      one.querySelector('.mn-go')?.classList.toggle('flow', i === s.selected); // one light on the page, and it shows which one "another one" means
    });
    const words = main.querySelector('.mn-hint');
    if (words) words.textContent = hint(s);
  }
  const edit = (kind = '') => does('Change our answers', 'back', { kind });
  const unrated = (s) => `I left out ${s.held === 1 ? 'one film' : `${s.held} films`}: with a child watching I show only those whose age rating I could check. `;
  function cards(s) {
    const alone = s.people.length === 1, change = edit('quiet');
    if (!s.cards.length) {
      const failed = s.outcome === 'failed', offline = s.outcome === 'offline', strict = s.outcome === 'strict', others = does('Ask for other films', 'others', { kind: strict ? 'quiet' : '' });
      const [what, means, best] = failed ? ['I have no films for you yet', s.note, does('Try again', 'retry', { kind: 'flow' })] :
        offline ? ['I can’t check the age ratings right now', 'The film list is out of reach, and with a child watching I show only films I have checked. Trying again costs nothing.', does('Try again', 'retry', { kind: 'flow' })] :
          strict ? [alone ? 'Nothing fits you exactly. Shall I be a little less strict?' : 'Nothing fits all of you. Shall I be a little less strict?',
          `${s.held ? unrated(s) : ''}${s.spare.length ? `Of what I found, ${list(s.spare)}. ` : ''}Age limits stay as they are.`, does('Yes, a little', 'loosen', { kind: 'flow' })] :
          [s.loose || !s.more ? 'I have nothing left for tonight' : 'I found nothing', `${s.held ? unrated(s) : ''}Change what you feel like, or have me ask for others.`, does('Change our answers', 'back', { kind: 'flow' })];
      return [title('Tonight’s films'), card(ui.empty(what, h('span', {}, means), { mark: icon(...ICONS.movies), act: acts({ quiet: (failed || strict || offline) && change, other: !failed && !offline && others, main: best }) })),
        !failed && !offline && note(COST, 'cost')];
    }
    const setup = s.setups.length > 0 && select('Open with it', [['', 'Nothing else'], ...s.setups.map(({ id, name }) => [id, name])], s.setup || '', (id) => send('setup', id));
    return [title('Tonight’s films', `For ${alone ? 'you' : list(s.people)}, ${inside(s.country)}`),
      s.outcome === 'offline' && ui.notice({ what: 'I can’t reach the film list right now', means: s.held ? `${unrated(s)}Trying again costs nothing.` : 'These are the ideas I have, not checked. Trying again costs nothing.', acts: [does('Try again', 'retry', { kind: 'main' })] }),
      h('div', { class: 'mn-deck' }, ...s.cards.map((_, i) => pick(s, i))),
      s.held > 0 && s.outcome !== 'offline' && note(unrated(s).trim()),
      setup && h('div', { class: 'mn-setup' }, field('Also open one of your setups', setup)),
      foot({ text: h('div', { class: 'mn-says' }, h('p', { class: 'note mn-hint' }, hint(s)), s.cards.some((m) => m.verified) && note('When you open a film, I hold back routine messages until it is over.'), note(COST, 'cost')),
        away: change, main: does('Other films', 'others') })];
  }
  function playing(s) {
    const time = new Date(s.playing.until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    return h('section', { class: 'mn-now' }, paper(s.playing.genre, s.playing.title, seed(s.playing.title) % 3), h('div', {}, h('h1', { tabindex: '-1' }, 'Enjoy the film'), h('p', {}, s.playing.message),
      note(`I hold back routine messages until ${time}. Timers, questions and important alerts still come through.`, 'wait'), said, acts({ quiet: does('End Film mode', 'end') })));
  }
  function rating(s) {
    return h('section', { class: 'mn-rate', 'aria-label': 'Rate the last film' }, h('h2', {}, `In one word, how was “${s.prompt}”?`),
      h('div', {}, ...['Loved', 'Okay', 'Boring', 'Skip'].map((word) => does(word, 'rate', { value: word, kind: word === 'Skip' ? 'quiet' : '' }))));
  }
  function forget() {
    popup = ui.dialog({
      title: 'Forget Movie night?', text: 'This deletes who watched, the age limits, your services, what you have seen and your ratings from this PC. Film mode ends too.', immediate: true,
      acts: (close) => acts({ other: button('Keep it', () => close()), main: button('Forget it', () => { close(); send('clear'); }, 'danger') }), onclose: () => { popup = null; },
    });
  }

  // -------------------------------------------------------------------------------------------------- drawing it all ---
  function body(s) {
    if (s.stage === 'survey') return survey(s);
    if (s.stage === 'checking') return checking(s);
    if (s.stage === 'cards') return cards(s);
    if (s.stage === 'playing') return [playing(s)];
    if (!same(about(s.profile), about(s.usual || s.profile))) other = true; // somebody has been named by voice
    const before = s.before && ui.notice({ what: 'I kept a movie night under an earlier OpenAI key', means: 'It has names, age limits and services. Was that you?', acts: [does('Start fresh', 'before', { value: false }), does('That was us', 'before', { value: true, kind: 'main' })] });
    return s.usual && !other ? [hero(), before, again(s)] : [hero(), before, form(s)];
  }
  function draw(s) {
    main.dataset.stage = s.stage;
    main.replaceChildren(...[s.prompt && rating(s), ...body(s).flat(), s.saved && s.stage !== 'checking' && h('div', { class: 'mn-forget' }, button('Forget Movie night', forget, 'quiet'))].filter(Boolean));
    if (s.stage === 'survey') answers(s);
    if (s.stage === 'cards') mark(s);
  }
  function show(s) {
    if (left || (state && state.revision > s.revision)) return;
    const before = state;
    state = s;
    const kept = before?.stage === s.stage && before.prompt === s.prompt && before.saved === s.saved && before.enabled === s.enabled;
    if (kept && s.stage === 'survey' && before.people.length === s.people.length) answers(s);
    else if (kept && s.stage === 'cards' && s.cards.length && before.cards.length === s.cards.length && before.outcome === s.outcome && !before.more === !s.more) {
      s.cards.forEach((m, i) => {
        if (m.title === before.cards[i].title) return;
        const held = main.querySelectorAll('.mn-pick')[i], card = pick(s, i), focus = held.contains(document.activeElement);
        card.classList.add('mn-new');
        held.replaceWith(card);
        if (focus) card.querySelector('.mn-turn').focus({ preventScroll: true });
      });
      const setup = main.querySelector('.mn-setup select');
      if (setup) setup.value = s.setup || '';
      mark(s);
    } else {
      if (s.stage !== 'group') other = false;
      draw(s);
      if (before && before.stage !== s.stage) {
        main.querySelector('h1')?.focus({ preventScroll: true });
        main.scrollIntoView({ block: 'start' });
      }
    }
    if (s.stage !== 'playing' && !(s.stage === 'cards' && s.outcome === 'failed')) say(s.note);
  }
  async function reload() {
    try { show(await ask('view')); }
    catch (e) {
      if (state || left) say(e.message, true);
      else main.replaceChildren(ui.trouble({ what: 'I couldn’t open Movie night', means: e.message, again: reload }));
    }
  }
  const leave = () => { left = true; popup?.(); call('leave', visit).catch(() => {}); };
  on(async (event) => {
    if (left) return;
    if (event?.expired) {
      state = null;
      main.replaceChildren(card(ui.empty('Your account changed', 'Open Movie night once more to begin.', { mark: icon(...ICONS.movies), act: button('Open it', () => go('movies'), 'flow') })));
      return leave();
    }
    if (event?.picture && state?.stage === 'cards') {
      const i = state.cards.findIndex((m) => m.title === event.picture.title);
      if (i < 0) return;
      state.cards[i].picture = event.picture.image;
      main.querySelectorAll('.mn-pick')[i]?.querySelector('.mn-paper').replaceWith(photo(state.cards[i]));
      return;
    }
    const fan = event?.reveal && main.querySelector('.mn-fan');
    if (fan) fan.replaceWith(fan.cloneNode(true)); // it is dealt once more
    if (!event?.refresh) return;
    if (event.cleared) { state = null; main.replaceChildren(); }
    await reload();
  });
  await reload();
  return leave;
}
