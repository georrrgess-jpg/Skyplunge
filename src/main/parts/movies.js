'use strict';
// Movie night owns one private visit. Only the main process has the spare
// cards, the launch addresses, and the encrypted household.
const { page, voice } = require('../daily/common');
const { household, key } = require('../memory/movie-night');
const night = require('../movies/night');
const { tidy } = require('../language');
const { filmMode } = require('../movies/film-mode');
const { COUNTRIES, listed } = require('../movies/discover-search');
const regions = new Intl.DisplayNames(['en'],{type:'region'});
const countries = COUNTRIES.map((code) => [code,regions.of(code)]);
const edit = 'Tell me who is watching, and set an age limit for every child.';
const limits = (people) => people.filter((p) => p.age < 18).map((p) => p.name + ' up to ' + p.age);
const memoryQuestion = 'Shall I remember you, your services and what you have seen on this PC?';
const earlierQuestion = 'I kept a movie night under an earlier key, with its age limits. Was that you? Say “that was us” or “start fresh”.';
const unconfirmed = 'I couldn’t find where it’s showing on your services.';
const reasons = { long:'longer than somebody has time for', kind:'not the kind somebody asked for', unknown:'not in the film list' };
const some = (n, one, many) => n + ' ' + (n === 1 ? one : many);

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
    const usual = old.last?.length && old.services?.length && COUNTRIES.includes(old.country) ? { people:old.last, services:old.services, country:old.country } : null;
    // keep: whether this night is remembered. undefined as long as nobody has said so.
    return visit = { stage:'group', profile, usual, known:old.people || [], selected:0, flipped:-1, note:'', keep:undefined };
  };
  const current = (s) => night.question(s.profile.people);
  const setups = () => (parts.spaces?.store?.items || []).filter((x) => x.items?.length).map(({id,name,changed}) => ({id,name,changed}));
  function view() {
    const s = data(), playing = film.status();
    const stage = playing ? 'playing' : s.stage;
    return {
      revision,stage,note:s.note,saved:!!memory.list().length,enabled:memory.enabled(),
      prompt:film.prompt(),playing,keep:!!s.keep,
      ...(stage === 'group' && { services:SERVICES, countries, known:s.known, usual:s.usual, profile:s.profile, before:memory.earlier() }),
      ...(stage === 'survey' && { people:s.profile.people, services:s.profile.services, country:regions.of(s.profile.country), open:current(s),
        questions:night.QUESTIONS.map(({field,ask,choices}) => ({field,ask,choices:choices.map(([id,label]) => [id,label])})) }),
      ...(stage === 'checking' && { ideas:s.ideas?.length || 0 }),
      ...(stage === 'cards' && {
        country:regions.of(s.profile.country), people:s.profile.people.map((p) => p.name), child:s.profile.people.some((p) => p.age < 18), selected:s.selected, flipped:s.flipped,
        cards:s.deck.shown.map(({url,page,poster,...card}) => ({...card,where:!!page && !card.verified})), more:s.deck.reserve.length,
        outcome:s.outcome, held:s.held || 0, spare:spares(s), loose:!!s.loose, setups:setups(), setup:s.setup?.id || '',
      }),
    };
  }
  /** What there is besides, when nothing fits: how many and why, in words. */
  function spares(s) {
    const count = {};
    for (const {why} of s.spare || []) if (reasons[why]) count[why] = (count[why] || 0)+1;
    return Object.entries(count).map(([why,n]) => some(n,'is ','are ').trim() + ' ' + reasons[why]);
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
      if (!s.profile.people.length && memory.earlier()) return earlierQuestion;
      if (!s.profile.people.length || s.profile.people.some((p) => p.age < 0)) return edit;
      if (!s.profile.country) return 'Which country are you in?';
      return 'Which services do you have? Say their names or choose them here.';
    }
    if (s.stage === 'survey') {
      const rules = limits(s.profile.people), q = current(s);
      if (askedAt === talk.request && s.keep === undefined && memory.enabled())
        return (rules.length ? rules.join(', ') + '. ' : 'All adults. ') + s.profile.services.join(', ') + ' in ' + regions.of(s.profile.country) + '. ' +
          memoryQuestion + ' Say yes or just tonight.';
      return q ? q.name + ', ' + q.ask + ' ' + q.choices.map((c) => c[1]).join(', ') + '?' : 'Say “find a film”, and I look for one.';
    }
    if (s.stage === 'checking') return 'I’m looking for something that suits all of you.';
    if (s.note) return s.note;
    if (s.outcome === 'strict') return 'Nothing fits all of you. Shall I be a little less strict?';
    const item = s.deck?.shown[s.selected], fault = s.outcome === 'offline';
    // Said also when there are some: they would wonder why there are so few.
    const held = s.held ? (fault ? 'I can’t reach the film list right now. ' : '') + 'With a child watching I show only films with an age rating I could check. ' : '';
    if (!item && s.held) return held + (fault ? 'Say “try again”, that costs nothing.' : 'Change your answers, or have me ask for others.');
    if (!item) return 'I have nothing left for tonight. Change your answers, or have me ask for others.';
    return (held || (fault ? 'I can’t reach the film list right now, so this is not checked. ' : '')) + 'Card ' + (s.selected+1) + '. ' + item.title + '. ' +
      (item.verified ? 'On ' + item.service + '.' : item.checked ? unconfirmed : '') + ' Say “another one” to swap it.';
  }
  const wish = (s) => ({ ...s.profile, people:night.settled(s.profile.people), seen:[...s.profile.seen,...(s.skip || [])], feedback:memory.read().feedback || [] });
  /** Finds films. Only this asks OpenAI, and it does so once for the same answers: what was paid for is kept in s.ideas, and
   *  with `again` only the free look at the film list is repeated. */
  async function check(s, spoken, again = false) {
    const controller = job = new AbortController();
    const signal = AbortSignal.any([controller.signal,AbortSignal.timeout(120000)]);
    s.stage = 'checking';
    const account = talk.account, request = wish(s), same = JSON.stringify(request);
    let found, note = '', failed = false;
    try {
      if (!(again || s.asked === same) || !s.ideas?.length) {
        s.ideas = null;
        const ideas = await backend.suggest(ctx,structuredClone(request),signal);
        if (visit !== s) return;
        s.ideas = ideas;
        s.asked = same;
        if (controller === job) refresh();
      }
      if (s.ideas.length) found = await backend.lookup(ctx,structuredClone(s.ideas),structuredClone(request),signal);
    } catch (err) {
      // What was answered is never lost. Without the list it is shown as it is, and says so.
      if (s.ideas?.length) found = { picks:[], spare:s.ideas.map((x) => ({...x,why:'unchecked'})), fault:true };
      else {
        failed = true;
        note = err.code === 'auth' || !ctx.settings?.key?.() ? 'I need a working OpenAI key to find films. You set it in Settings.' :
          err.code === 'budget' || agent?.spent >= agent?.limit ? 'The spending limit of this session is reached, so I didn’t ask.' :
          signal.aborted ? 'That took too long.' : 'I couldn’t reach OpenAI just now.';
        note += ' Your answers are still here.';
      }
    }
    if (controller !== job || visit !== s) return;
    job = null;
    if (account !== talk.account) { reset(); refresh(true); return; }
    s.stage = 'cards';
    s.note = note;
    s.outcome = failed ? 'failed' : 'ok';
    s.loose = false;
    deal(s,found);
    refresh();
    if (spoken && active() && talk.active && !busy() && !talk.speaking) local(message(s));
  }
  /** Puts the cards on the table: what is checked first, and what could not be checked when the list was out of reach. */
  function deal(s, found) {
    const spare = found?.spare || [], unchecked = spare.filter((x) => x.why === 'unchecked');
    const all = night.cards([...(found?.picks || []),...unchecked],s.profile,trusted);
    // Titles that nobody could check are no help for a child, whose age limit always holds. How many there are is said.
    const adults = s.profile.people.every((p) => p.age >= 18);
    s.held = adults ? 0 : spare.filter((x) => ['unchecked','unknown'].includes(x.why)).length;
    s.spare = spare.filter((x) => ['long','kind'].includes(x.why) || (x.why === 'unknown' && adults));
    if (s.outcome !== 'failed') s.outcome = found?.fault && (all.some((c) => !c.checked) || (!adults && unchecked.length)) ? 'offline' :
      all.length ? 'ok' : s.spare.length ? 'strict' : 'none';
    lay(s,all);
  }
  function lay(s, all) {
    s.deck = { shown:all.slice(0,3), reserve:all.slice(3) };
    s.selected = 0;
    s.flipped = -1;
    void pictures(s);
  }
  // The films' own pictures come after the cards, one by one. Without them the drawn posters stay.
  async function pictures(s) {
    if (!backend.picture) return;
    for (const card of [...s.deck.shown]) {
      if (!card.poster || card.picture !== undefined) continue;
      card.picture = '';
      const signal = AbortSignal.timeout(8000), image = await backend.picture(ctx,card,signal).catch(() => '');
      if (visit !== s || s.stage !== 'cards' || film.quiet()) return;
      if (!image) continue;
      card.picture = image;
      if (s.deck.shown.includes(card)) home.tell('movies',{picture:{title:card.title,image}});
    }
  }
  function stop() {
    if (!job && !opening) return;
    job?.abort();
    job = opening = null;
    if (visit) {
      visit.note = 'I stopped. Look at what has opened already before you try again.';
      if (visit.stage === 'checking') { visit.stage = 'survey'; visit.note = 'I stopped looking. Your answers are still here.'; }
    }
    refresh();
  }
  function selected(s, i) {
    if (!Number.isInteger(i) || !s.deck?.shown[i]) throw Error('Choose one of the cards you see.');
    return s.deck.shown[i];
  }
  async function pick(s, i) {
    const item = selected(s,i);
    if (!item.verified || !trusted(item.service,item.url,s.profile.country,item.kind) || !s.profile.services.includes(item.service) ||
        !s.profile.people.every((p) => p.age >= item.minAge)) throw Error(unconfirmed);
    const setup = s.setup && parts.spaces?.store?.get(s.setup.id);
    if (s.setup && (!setup || setup.changed !== s.setup.changed || setup.name !== s.setup.name || !setup.items?.length))
      throw Error('Your setup changed. Choose it again first.');
    const mine = opening = {}, epoch = talk.epoch;
    const valid = () => opening === mine && s === visit && talk.epoch === epoch && !agent?.approval;
    try {
      // The provider goes through Windows' registered HTTPS handler. No
      // search URL, purchase, sign-in or simulated click can come from a card.
      try { await ctx.shell.openExternal(item.url); }
      catch { throw Error('I couldn’t open '+item.service+'. Try once more, or open it yourself.'); }
      if (!valid()) return;
      let note = 'I opened it on ' + item.service + '. Press play there.';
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
  /** The film's page in the public film list, for what is on none of their services. */
  async function where(s, i) {
    const item = selected(s,i);
    if (!item.page || !listed(item.page)) throw Error(unconfirmed);
    try { await ctx.shell.openExternal(item.page); } catch { throw Error('I couldn’t open your browser.'); }
    s.note = 'I opened its page at JustWatch. It says where the film is showing.';
  }
  async function act(input, spoken = false) {
    const {act, revision:seen, value, i} = input || {};
    if (seen !== revision || opening) throw Error('Something changed meanwhile. Look at the page and try again.');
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
    if (film.quiet() || job || busy()) throw Error('One moment, I’m still busy with the last thing.');
    const s = data();
    s.note = '';
    const begin = () => { s.stage = 'survey'; askedAt = talk.request; };
    if (act === 'back' && s.stage === 'survey') {
      s.stage = 'group';
      s.setup = null;
    } else if (act === 'back' && s.stage === 'cards') {
      // The answers stay as they were given.
      s.stage = 'survey';
      s.deck = null;
      s.flipped = -1;
    } else if (act === 'draft' && spoken && s.stage === 'group') {
      Object.assign(s.profile,value);
    } else if (act === 'before' && s.stage === 'group' && typeof value === 'boolean') {
      const {people} = s.profile;
      memory.claim(value);
      if (value) {
        // Who has been named already stays named, with the limit that was kept for them.
        visit = null;
        const now = data(), kept = new Map(now.known.map((p) => [key(p.name),p]));
        if (people.length) now.profile.people = people.map((p) => ({...p,age:p.age < 0 ? kept.get(key(p.name))?.age ?? -1 : Math.min(p.age,kept.get(key(p.name))?.age ?? 18)}));
      }
    } else if (act === 'usual' && s.stage === 'group' && s.usual) {
      s.profile = { ...night.profile({...structuredClone(s.usual),seen:s.profile.seen},{people:s.known},SERVICES) };
      s.keep = true; // they said so the first time
      begin();
    } else if (act === 'group' && s.stage === 'group') {
      const profile = night.profile(value,{people:s.known},SERVICES);
      if (!COUNTRIES.includes(profile.country)) throw Error('Choose a supported country.');
      // Who stays in the group keeps the answers already given.
      const old = new Map(s.profile.people.map((p) => [key(p.name),p]));
      profile.people = profile.people.map((p) => ({ ...(({mood,kind,minutes}) => ({mood,kind,minutes}))(old.get(key(p.name)) || {}), ...p }));
      s.profile = profile;
      begin();
    } else if (act === 'consent' && s.stage === 'survey' && typeof value === 'boolean') {
      if (value) {
        memory.remember(s.profile);
        s.known = memory.read().people;
      }
      s.keep = value;
    } else if (act === 'keep' && s.stage === 'survey' && typeof value === 'boolean') {
      if (value && !memory.enabled()) throw Error('My memory is off, so this is just for tonight.');
      s.keep = value;
    } else if (act === 'answer' && s.stage === 'survey') {
      // Said aloud it belongs to the question that is open. On the page every question is there at once.
      const open = value && typeof value === 'object' ? { ...night.QUESTIONS.find((q) => q.field === value.field), i:value.i } : current(s);
      const said = value && typeof value === 'object' ? value.value : value;
      if (!s.profile.people[open?.i] || !open.choices?.some(([id]) => id === said)) throw Error('Choose one of the answers shown.');
      s.profile.people[open.i][open.field] = said;
      if (spoken && !current(s)) find(s,true);
    } else if (act === 'find' && s.stage === 'survey') find(s,spoken);
    else if (act === 'retry' && s.stage === 'cards' && ['offline','failed'].includes(s.outcome)) void check(s,spoken,s.outcome === 'offline');
    else if (act === 'others' && s.stage === 'cards') {
      // Another answer from OpenAI, without what this one already had.
      s.skip = [...(s.skip || []),...(s.ideas || []).map((x) => x.title)];
      s.ideas = null;
      void check(s,spoken);
    } else if (act === 'loosen' && s.stage === 'cards' && s.spare?.length) {
      const all = night.cards(s.spare,s.profile,trusted,true);
      s.spare = [];
      s.loose = true;
      s.outcome = all.length ? 'ok' : 'none';
      lay(s,all);
    } else if (s.stage === 'cards' && act === 'setup') {
      const setup = setups().find(({id}) => id === value);
      if (value && !setup) throw Error('Choose a current setup.');
      s.setup = setup;
      s.note = setup ? 'With the film I also open “'+setup.name+'”.' : 'I open only the film.';
    } else if (s.stage === 'cards' && act === 'select') {
      selected(s,i);
      s.flipped = i === s.flipped ? -1 : i;
      s.selected = i;
    } else if (s.stage === 'cards' && act === 'swap' && ['another','older','shorter','seen'].includes(value)) {
      const item = selected(s,i);
      if (value === 'seen') {
        if (s.keep) memory.mark(item.title);
        s.profile.seen.push(item.title);
      }
      s.note = night.swap(s.deck,i,value);
      s.flipped = -1;
      s.selected = Math.max(0,Math.min(i,s.deck.shown.length-1));
      if (!s.deck.shown.length) s.outcome = s.spare?.length ? 'strict' : 'none';
      void pictures(s);
    } else if (act === 'pick' && s.stage === 'cards') await pick(s,i);
    else if (act === 'where' && s.stage === 'cards') await where(s,i);
    else throw Error('That option is no longer available.');
    revision++;
    return view();
  }
  function find(s, spoken) {
    if (s.keep) {
      try { memory.remember(s.profile); s.known = memory.read().people; }
      catch { s.keep = false; }
    }
    void check(s,spoken);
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
      if (s.usual && /^(?:(?:the )?same (?:as|like) (?:last time|before|always)|(?:the )?same (?:group|people)(?: as last time)?|(?:the |as )?usual)$/.test(t)) return {act:'usual'};
      if (memory.earlier()) {
        const asked = askedAt === talk.request && Date.now() < promptUntil;
        if (/^(?:that was (?:us|me)|(?:it|that) was ours|bring (?:it|them) back)$/.test(t) || (asked && /^yes(?: please)?$/.test(t))) return {act:'before',value:true};
        if (/^(?:start (?:fresh|over|new)|that was(?:n['’]?t| not) (?:us|me))$/.test(t) || (asked && /^no(?: thanks)?$/.test(t))) return {act:'before',value:false};
      }
      const services = night.serviceNames(text,SERVICES);
      const country = countries.find(([code,name]) => key(name) === t.replace(/^in (?:the )?/,'') || code.toLowerCase() === t);
      const ready = /^(?:continue|next|that['’]?s everyone|all adults)$/.test(t);
      const people = !ready && !services && !country && Date.now() < promptUntil && night.names(text,s.known,memory.earlier() ? -1 : 18);
      if (!services && !country && !people && !ready) return;
      const patch = services ? {services} : country ? {country:country[0]} : people ? {people} : {};
      const profile = { ...s.profile, ...patch };
      return !profile.people.length || profile.people.some((p) => p.age < 0) || !profile.country || !profile.services.length ?
        {act:'draft',value:patch} : {act:'group',value:profile};
    }
    if (s.stage === 'survey' && s.keep === undefined && askedAt === talk.request && Date.now() < promptUntil && /^(?:yes(?: please)?|yes remember|remember|no(?: thanks)?|just tonight|only tonight)$/.test(t))
      return {act:'consent',value:/^(?:yes|remember)/.test(t)};
    if (s.stage === 'survey') {
      const open = current(s), value = open && night.heard(open,text);
      if (value !== undefined) return {act:'answer',value};
      if (/^(?:(?:just )?(?:find|look for|show me|show us) (?:us |me )?(?:a |some )?(?:films?|movies?|something)(?: to watch)?|go(?: ahead)?|that['’]?s (?:all|it)|surprise us)$/.test(t)) return {act:'find'};
    }
    if (s.stage !== 'cards') return;
    if (s.outcome === 'strict' && Date.now() < promptUntil && /^(?:yes(?: please)?|sure|okay|ok|(?:be )?(?:a (?:little|bit) )?less strict)$/.test(t)) return {act:'loosen'};
    if (['offline','failed'].includes(s.outcome) && /^(?:try|look|check)(?: it| them)? again$/.test(t)) return {act:'retry'};
    const setup = /^use (?:my |the )?(.+) setup$/.exec(t);
    if (setup) {
      if (setup[1] === 'no') return {act:'setup',value:''};
      const chosen = setups().filter((item) => key(item.name) === setup[1]);
      if (chosen.length === 1) return {act:'setup',value:chosen[0].id};
    }
    const match = /^(?:(?:card |number )?(one|two|three|first|second|third|[123])[, ]+)?((?:i['’]?ve |we['’]?ve )?(?:already )?seen (?:it|that)|too long|something older|something shorter|(?:show (?:me|us) )?(?:another|a different|the next)(?: (?:one|film|movie|series))?|next(?: one)?)(?: (?:on |for )?(?:card |number )?(one|two|three|first|second|third|[123]))?$/.exec(t);
    if (match) {
      const slot = match[1] || match[3];
      return {act:'swap',i:slot ? night.indexOf(slot) : s.selected,value:/seen/.test(match[2]) ? 'seen' : /older/.test(match[2]) ? 'older' : /too long|shorter/.test(match[2]) ? 'shorter' : 'another'};
    }
    const which = /^(pick|play|watch|open|select|show|turn|flip|choose) (?:the )?(?:card |number )?(one|two|three|first|second|third|[123])(?: one| card)?$/.exec(t);
    if (which) return {act:/^(?:select|show|turn|flip)$/.test(which[1]) ? 'select' : 'pick',i:night.indexOf(which[2])};
    const at = s.deck.shown.findIndex((item) => ['watch ','play ','pick '].some((prefix) => t === prefix+key(item.title)));
    if (at >= 0) return {act:'pick',i:at};
  }
  voice(talk,'movies',{order:7.112,match(text,info = {}) {
    if (info.wasAsked || info.practice || agent?.approval) return;
    const request = intent(text.trim().replace(/^(?:hey )?bob[,!. ]+/i,'').replace(/[?!.]+$/,''));
    if (!request) return;
    const seen = revision;
    return {care:'soon',run:async () => {
      if (!['spoken','typed'].includes(info.direct) || busy()) return {answer:'Ask me yourself, or use Movie night in my window.',voice:''};
      if (request.act === 'open') {
        promptUntil = Date.now()+90000;
        askedAt = talk.request;
        if (edge.active()) {
          // Restore this screening without throwing away a guest list or rerunning discovery.
          data();
          home.open();
          home.tell('movies',{reveal:true});
        } else home.open('movies');
        const line = visit && (visit.stage !== 'group' || film.quiet()) ? message(visit) : memory.earlier() ? earlierQuestion :
          'Who’s watching tonight? Say names and any child ages, or choose them on screen.' + (memory.read().last?.length ? ' Or say “same as last time”.' : '');
        local(line);
        return true;
      }
      if (!['rate','end'].includes(request.act) && !active()) return {answer:'Bring Movie night to the front first.',voice:''};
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
