'use strict';
// Movie Night owns one private visit. Only the main process has the spare
// cards, the launch addresses, and the encrypted household.
const { page, voice } = require('../daily/common');
const { household, key } = require('../memory/movie-night');
const night = require('../movies/night');
const { tidy } = require('../language');
const { filmMode } = require('../movies/film-mode');
const { COUNTRIES } = require('../movies/discover-search');
const regions = new Intl.DisplayNames(['en'],{type:'region'});
const countries = COUNTRIES.map((code) => [code,regions.of(code)]);
const edit = 'Choose your viewers and set an age limit for every child.';
const limits = (people) => people.filter((p) => p.age < 18).map((p) => p.name + ' up to ' + p.age);
const memoryQuestion = 'Remember names, limits, services, country, watched titles and ratings on this PC?';
const unconfirmed = 'I couldn’t confirm where it’s showing on your services.';

module.exports = (ctx, options = {}) => {
  const {home,talk,parts,agent} = ctx;
  const memory = household(ctx);
  const backend = options.backend || require('../movies/discover');
  const {SERVICES,trusted} = backend;
  let visit, revision = 0, job, opening, promptUntil = 0, askedAt, enabled = memory.enabled();
  const refresh = (cleared = false) => {
    revision++;
    if (edge.active()) home.tell('movies',{refresh:true,cleared});
  };
  const film = filmMode(ctx,memory,() => refresh(),options.now);
  const active = () => {
    const win = home.window();
    return edge.active() && win.isVisible() && win.isFocused() && !win.isMinimized?.();
  };
  const local = (text) => talk.emit('local-caption',{kind:'done',text,read:true});
  const busy = () => agent?.approval || agent?.running || talk.asked || talk.jobs?.starting || talk.jobs?.current;
  const data = () => {
    if (visit) return visit;
    const old = memory.read();
    const here = ctx.app.getLocaleCountryCode?.() || new Intl.Locale(Intl.DateTimeFormat().resolvedOptions().locale).region;
    const profile = { people:old.last || old.people || [], country:old.country || (COUNTRIES.includes(here) ? here : ''),
      services:old.services || [], seen:old.seen || [] };
    promptUntil = Date.now()+90000;
    return visit = { stage:'group', profile, known:old.people || [], turn:0, selected:0, note:'', keep:false };
  };
  const current = (s) => night.question(s.profile.people,s.turn);
  const setups = () => (parts.spaces?.store?.items || []).filter((x) => x.items?.length).map(({id,name,changed}) => ({id,name,changed}));
  function view() {
    const s = data(), playing = film.status();
    const stage = playing ? 'playing' : s.stage;
    return {
      revision,stage,note:s.note,saved:!!memory.list().length,enabled:memory.enabled(),
      prompt:film.prompt(),playing,keep:s.keep,
      ...(stage === 'group' && { services:SERVICES, countries, known:s.known }),
      ...(['group','consent'].includes(stage) && { profile:s.profile }),
      ...(stage === 'survey' && { question:current(s) }),
      ...(stage === 'cards' && {
        country:s.profile.country, people:s.profile.people.map((p) => p.name), selected:s.selected, flipped:s.flipped,
        cards:s.deck.shown.map(({url,...card}) => card), setups:setups(), setup:s.setup?.id || '',
      }),
    };
  }
  function reset() {
    job?.abort();
    job = opening = visit = null;
    promptUntil = 0;
    revision++;
  }
  function forget(id) {
    if (!memory.list().some((item) => item.id === id)) return;
    memory.drop(id);
    reset();
    film.reset();
    refresh(true);
  }
  function message(s) {
    if (film.quiet()) return 'Film mode is on. Say “end Film mode” to bring messages back.';
    if (s.stage === 'group') {
      if (!s.profile.people.length || s.profile.people.some((p) => p.age < 0)) return edit;
      if (!s.profile.country) return 'Which country are you in?';
      return 'Which services do you have? Say their names or choose them here.';
    }
    if (s.stage === 'consent') {
      const rules = limits(s.profile.people);
      return (rules.length ? rules.join(', ') + '. ' : 'All adults. ') +
        s.profile.services.join(', ') + ' in ' + regions.of(s.profile.country) + '. ' +
        (memory.enabled() ? memoryQuestion + ' Say yes or just tonight.' : 'Memory is off. Say “just tonight” to continue.');
    }
    if (s.stage === 'survey') {
      const q = current(s);
      return q.name + ', ' + q.ask + ' ' + q.choices.map((c) => c[1]).join(', ') + '?';
    }
    if (s.stage === 'checking') return 'I’m checking the picks for everyone.';
    const item = s.deck?.shown[s.selected];
    return s.note || (item ? 'Card ' + (s.selected+1) + '. ' + item.title + '. ' + (item.verified ? 'On ' + item.service + '.' : unconfirmed) : 'No checked picks left.');
  }
  async function check(s, spoken) {
    const controller = job = new AbortController();
    const signal = AbortSignal.any([controller.signal,AbortSignal.timeout(120000)]);
    s.stage = 'checking';
    const account = talk.account;
    let result = [], note = '';
    try {
      const request = { ...s.profile, feedback:memory.read().feedback || [] };
      const list = await backend.discover(ctx,structuredClone(request),signal);
      signal.throwIfAborted();
      result = night.cards(list,s.profile,trusted);
      if (!result.length) note = 'I couldn’t verify any picks that fit everyone. Check your preferences or try another night.';
    } catch (err) {
      note = signal.aborted ? 'The checks timed out.' :
        err.code === 'auth' || !ctx.settings?.key?.() ? 'Check your OpenAI key in Settings to find Movie Night picks.' :
        err.code === 'budget' || agent?.spent >= agent?.limit ? 'The session spending limit has been reached.' :
        'I couldn’t finish checking these picks. Check the connection and site permissions.';
    }
    if (controller !== job || visit !== s) return;
    job = null;
    if (account !== talk.account) { reset(); refresh(true); return; }
    s.stage = 'cards';
    s.note = note;
    s.deck = { shown:result.slice(0,3), reserve:result.slice(3) };
    refresh();
    if (spoken && active() && talk.active && !busy() && !talk.speaking) local(message(s));
  }
  function stop() {
    if (!job && !opening) return;
    job?.abort();
    job = opening = null;
    if (visit) {
      visit.note = 'Stopped. Check what opened before trying again.';
      if (visit.stage === 'checking') { visit.stage = 'survey'; visit.turn--; visit.note = 'Stopped checking. Your answers are still here.'; }
    }
    refresh();
  }
  function selected(s, i) {
    if (!Number.isInteger(i) || !s.deck?.shown[i]) throw Error('Choose a visible card.');
    return s.deck.shown[i];
  }
  async function pick(s, i) {
    const item = selected(s,i);
    if (!item.verified || !trusted(item.service,item.url,s.profile.country,item.kind) || !s.profile.services.includes(item.service) ||
        !s.profile.people.every((p) => p.age >= item.minAge)) throw Error(unconfirmed);
    const setup = s.setup && parts.spaces?.store?.get(s.setup.id);
    if (s.setup && (!setup || setup.changed !== s.setup.changed || setup.name !== s.setup.name || !setup.items?.length))
      throw Error('Your setup changed. Choose it again before watching.');
    const mine = opening = {}, epoch = talk.epoch;
    const valid = () => opening === mine && s === visit && talk.epoch === epoch && !agent?.approval;
    try {
      // The provider goes through Windows' registered HTTPS handler. No
      // search URL, purchase, sign-in or simulated click can come from a card.
      try { await ctx.shell.openExternal(item.url); }
      catch { throw Error('I couldn’t open the provider. Film mode is off.'); }
      if (!valid()) return;
      let note = 'Sent the title to ' + item.service + '. Start playback there.';
      if (setup) {
        try {
          const latest = parts.spaces.store.get(setup.id);
          if (latest !== setup || latest.changed !== s.setup.changed) throw Error();
          const report = await parts.spaces.skill.do_open({setup});
          note += ' ' + (typeof report === 'string' ? report : report?.answer || 'Check your setup.');
        } catch { note += ' I couldn’t open that setup.'; }
      }
      if (!valid()) return;
      film.begin(item,s.keep,note);
      s.selected = i;
    } finally { if (opening === mine) opening = null; }
  }
  async function act(input, spoken = false) {
    const {act, revision:seen, value, i} = input || {};
    if (seen !== revision || opening) throw Error('Movie Night changed. Check the page and try again.');
    if (act === 'clear') {
      for (const item of memory.list()) forget(item.id);
      return view();
    }
    if (act === 'end' && film.quiet()) { film.end(); return view(); }
    if (act === 'cancel' && job) { stop(); return view(); }
    if (act === 'rate') {
      const answer = film.rate(value);
      data().note = answer;
      revision++;
      return view();
    }
    if (film.quiet() || job || busy()) throw Error('Finish the current request first.');
    const s = data();
    s.note = '';
    if (act === 'back' && ['survey','consent','cards'].includes(s.stage)) {
      if (s.stage === 'survey' && s.turn > 0) s.turn--;
      else { s.stage = 'group'; s.turn = s.selected = 0; s.flipped = -1; s.deck = s.setup = null; }
    } else if (act === 'draft' && spoken && s.stage === 'group') {
      Object.assign(s.profile,value);
    } else if (act === 'group' && s.stage === 'group') {
      const profile = night.profile(value,{people:s.known},SERVICES);
      if (!COUNTRIES.includes(profile.country)) throw Error('Choose a supported country.');
      s.profile = profile;
      s.stage = 'consent';
      askedAt = talk.request;
    } else if (act === 'consent' && s.stage === 'consent' && typeof value === 'boolean') {
      if (value) {
        memory.remember(s.profile);
        s.known = memory.read().people;
      }
      s.keep = value;
      s.stage = 'survey';
    } else if (act === 'answer' && s.stage === 'survey') {
      const q = current(s);
      if (!q.choices.some(([id]) => id === value)) throw Error('Choose one of the answers shown.');
      s.profile.people[q.i][q.field] = value;
      s.turn++;
      if (!current(s)) void check(s,spoken);
    } else if (s.stage === 'cards' && act === 'setup') {
      const setup = setups().find(({id}) => id === value);
      if (value && !setup) throw Error('Choose a current setup.');
      s.setup = setup;
      s.note = setup ? 'When you pick, I’ll also open “'+setup.name+'”.' : 'I’ll open just the provider.';
    } else if (s.stage === 'cards' && act === 'select') {
      selected(s,i);
      s.flipped = i === s.flipped ? -1 : i;
      s.selected = i;
    } else if (s.stage === 'cards' && act === 'swap' && ['older','shorter','seen'].includes(value)) {
      const item = selected(s,i);
      if (value === 'seen') {
        if (s.keep) memory.mark(item.title);
        s.profile.seen.push(item.title);
      }
      s.note = night.swap(s.deck,i,value);
      s.flipped = -1;
      s.selected = Math.max(0,Math.min(i,s.deck.shown.length-1));
    } else if (act === 'pick' && s.stage === 'cards') await pick(s,i);
    else throw Error('That option is no longer available.');
    revision++;
    return view();
  }
  // A viewer can type a name, tap a limit, then speak the service. Keep
  // those edits in the current protected visit until the actual group check.
  function draft({revision:seen,profile} = {}) {
    if (seen !== revision || visit?.stage !== 'group' || film.quiet()) return;
    if (!Array.isArray(profile?.people) || profile.people.length > 8 ||
        !profile.people.every((p) => typeof p?.name === 'string' && p.name.length <= 32 &&
          Number.isInteger(p.age) && p.age >= -1 && p.age <= 18) ||
        !Array.isArray(profile.services) || profile.services.length > SERVICES.length ||
        !profile.services.every((s) => SERVICES.includes(s)) ||
        !Array.isArray(profile.seen) || profile.seen.length > 1000 ||
        !profile.seen.every((t) => typeof t === 'string' && t.length <= 150) ||
        !(profile.country === '' || COUNTRIES.includes(profile.country))) return;
    const {people,country,services,seen:titles} = profile;
    visit.profile = {people:people.map(({name,age}) => ({name,age})),country,services,seen:titles};
  }
  const edge = page(ctx,'movies',{ view,draft,act:(input) => {
    promptUntil = Date.now()+90000;
    return act(input);
  } },reset);
  function intent(text) {
    if (film.quiet() && /^(?:end|stop|exit|turn off) (?:film|movie) mode$/i.test(text)) return {act:'end'};
    if (film.listening() && night.reaction(text)) return {act:'rate',value:text};
    const launch = tidy(text);
    if (/^(?:(?:open|show|start|bring up|pull up) (?:me )?)?(?:the )?(?:movie|film) night(?: picker)?$|^what should (?:we|i) watch(?: tonight)?$/i.test(launch) ||
        /^(?:pick(?: out)?|choose|suggest|recommend|find) (?:(?:me|us) )?(?:a )?(?:movie|film)(?: (?:for (?:us|me) )?to watch| for (?:us|me))?(?: (?:for )?tonight)?$/i.test(launch))
      return {act:'open'};
    if (!active() || !visit || film.quiet()) return;
    const s = visit, t = key(text);
    if (s.stage === 'group') {
      const services = night.serviceNames(text,SERVICES);
      const country = countries.find(([code,name]) => key(name) === t.replace(/^in (?:the )?/,'') || code.toLowerCase() === t);
      const ready = /^(?:continue|next|that['’]?s everyone|all adults)$/.test(t);
      const people = !ready && !services && !country && Date.now() < promptUntil && night.names(text,s.known);
      if (!services && !country && !people && !ready) return;
      const patch = services ? {services} : country ? {country:country[0]} : people ? {people} : {};
      const profile = { ...s.profile, ...patch };
      return !profile.people.length || profile.people.some((p) => p.age < 0) || !profile.country || !profile.services.length ?
        {act:'draft',value:patch} : {act:'group',value:profile};
    }
    if (s.stage === 'consent' && askedAt === talk.request && Date.now() < promptUntil && /^(?:yes(?: please)?|yes remember|remember|no(?: thanks)?|just tonight|only tonight)$/.test(t))
      return {act:'consent',value:/^(?:yes|remember)/.test(t)};
    if (s.stage === 'survey') {
      const value = night.heard(current(s),text);
      if (value !== undefined) return {act:'answer',value};
    }
    if (s.stage !== 'cards') return;
    const setup = /^use (?:my |the )?(.+) setup$/.exec(t);
    if (setup) {
      if (setup[1] === 'no') return {act:'setup',value:''};
      const chosen = setups().filter((item) => key(item.name) === setup[1]);
      if (chosen.length === 1) return {act:'setup',value:chosen[0].id};
    }
    const match = /^(?:(?:card |number )?(one|two|three|first|second|third|[123])[, ]+)?((?:i['’]?ve |we['’]?ve )?(?:already )?seen (?:it|that)|too long|something older|something shorter)(?: (?:on |for )?(?:card |number )?(one|two|three|first|second|third|[123]))?$/.exec(t);
    if (match) {
      const slot = match[1] || match[3];
      return {act:'swap',i:slot ? night.indexOf(slot) : s.selected,value:match[2].includes('seen') ? 'seen' : match[2].includes('older') ? 'older' : 'shorter'};
    }
    const which = /^(pick|play|watch|open|select|show|turn|flip|choose) (?:the )?(?:card |number )?(one|two|three|first|second|third|[123])(?: one| card)?$/.exec(t);
    if (which) return {act:/^(?:select|show|turn|flip)$/.test(which[1]) ? 'select' : 'pick',i:night.indexOf(which[2])};
    const at = s.deck.shown.findIndex((item) => ['watch ','play ','pick '].some((prefix) => t === prefix+key(item.title)));
    if (at >= 0) return {act:'pick',i:at};
  }
  voice(talk,'movies',{order:7.11,match(text,info = {}) {
    if (info.wasAsked || info.practice || agent?.approval) return;
    const request = intent(text.trim().replace(/^(?:hey )?bob[,!. ]+/i,'').replace(/[?!.]+$/,''));
    if (!request) return;
    const seen = revision;
    return {care:'soon',run:async () => {
      if (!['spoken','typed'].includes(info.direct) || busy()) return {answer:'Ask me directly or use Movie Night in my window.',voice:''};
      if (request.act === 'open') {
        promptUntil = Date.now()+90000;
        askedAt = talk.request;
        if (edge.active()) {
          // Restore this screening without throwing away a guest list or rerunning discovery.
          data();
          home.open();
          home.tell('movies',{reveal:true});
        } else home.open('movies');
        const line = visit && (visit.stage !== 'group' || film.quiet()) ? message(visit) :
          'Who’s watching tonight? Say names and any child ages, or choose them on screen.';
        local(line);
        return true;
      }
      if (!['rate','end'].includes(request.act) && !active()) return {answer:'Bring Movie Night to the front first.',voice:''};
      try {
        if (request.act === 'end') { film.end(); local('Film mode is off.'); return true; }
        if (request.act === 'rate') { local(film.rate(request.value)); refresh(); return true; }
        await act({...request,revision:seen},true);
        promptUntil = Date.now()+90000;
        if (edge.active()) home.tell('movies',{refresh:true});
        if (visit && request.act !== 'pick') local(message(visit));
      } catch (e) { local(e.message); }
      return true;
    }};
  }});
  talk.on?.('stopped',stop);
  function change() {
    if (edge.active()) home.tell('movies',{expired:true});
    edge.close();
    reset();
    memory.change();
    film.reset(true);
  }
  talk.on?.('account-changed',change);
  ctx.onSettings?.(() => {
    if (memory.changed()) change();
    if (enabled === memory.enabled()) return;
    enabled = memory.enabled();
    reset();
    film.reset();
    refresh(true);
  });
  return { list:memory.list, drop:forget, quiet:film.quiet, hold:film.hold, end:film.end, morning:film.morning };
};
