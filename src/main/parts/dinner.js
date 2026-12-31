'use strict';
// A reviewed plate can open the same lists as “let’s cook”. Only a second,
// explicit confirmation can send a list to a connected account's own address.
const { randomUUID } = require('node:crypto');
const { voice, record, page } = require('../daily/common');
const { tidy } = require('../language');
const { DAYS, KITCHENS, USUAL, OWN, RECIPES, plan, view, shopping, mine } = require('../daily/dinner');
const reader = require('../daily/recipe-reader');
const { load, allowed, address } = require('../daily/feeds');
const { isBrowser } = require('../apps');
const { isProtected } = require('../private-view');
const { isPrivate } = require('../hearing');
const MOST_OWN = 200, WEEK = 7 * 86400e3;
module.exports = (ctx, { fetchPage = (url, signal) => load(url, signal, { most: 6 << 20, accept: 'text/html,*/*;q=0.1' }) } = {}) => {
  const db = record(ctx, 'dinner'), shelf = record(ctx, 'recipes'), { home, talk, parts } = ctx;
  let { items: own = [], next: number = OWN } = shelf.read(), lost = null, proposal = null;
  let initial = '', pending, mail, sent = '', sending = false, revision = 0;
  let reading = false;
  // The speaker is shared with guides and conversation. Once either takes over,
  // leaving a recipe should no longer silence it.
  const events = ['windows','audio','silence'];
  const release = () => {
    reading = false;
    for (const event of events) ctx.speaker?.removeListener?.(event,release);
  };
  const stop = () => {
    if (!reading) return;
    release();
    if (ctx.speaker?.byWindows !== false) ctx.speaker?.stop?.();
  };
  const timers = new Map();
  const show = () => {
    const s = pending || db.read(), v = view(s, own);
    return { ...v, pending: !!pending, example: !!pending?.example, revision, stale: !pending && v.plates.length > 0 && v.at > 0 && Date.now() - v.at > WEEK,
      own: mine(own, v.card), usual: USUAL, kitchens: KITCHENS, cookbook: RECIPES.length };
  };
  // A replacement preview describes both the meal and the current checklist.
  // A check, a new draft or a forgotten plan invalidates that comparison.
  function update(draft) {
    revision++;
    initial = '';
    pending = draft;
    mail = null;
  }
  function save(data) {
    db.put(data);
    update(null);
    return show();
  }
  function review(data) {
    update(data);
    return show();
  }
  function make(input, change, fresh = false) {
    const before = db.read();
    const out = plan(before, input, change, { own, fresh });
    if (out.blocked.length || (!change && out.excluded.length)) return review(out);
    return save(out);
  }
  function replacement({day,pick,id,fast,revision:seen},preview) {
    const old = pending || db.read();
    const plate = view(old, own).plates.find((p) => p.day === day);
    if (!plate || (preview && id !== plate.id) || (seen !== undefined && seen !== revision))
      throw Error('Your plan changed. Look at the replacement again.');
    if ((!preview || pick !== undefined) && !plate.choices.some((x) => x.id === pick))
      throw Error('Choose a replacement that fits your home card.');
    const next = plan(old,old.card,{day,pick,fast:fast === true},{own});
    if (!preview) return pending || next.blocked.length ? review(next) : save(next);
    const {plates,list,total} = view(next, own);
    const {id:choice,name,minutes,items,foods,steps,gear,cost,from} = plates.find((p) => p.day === day);
    return {revision,meal:{id:choice,name,minutes,items,foods,steps,gear,cost,from},list,total};
  }
  function selected(day, id) {
    if (pending) throw Error('Look over the new dinners first.');
    const meal = show().plates.find((p) => p.day === day);
    if (!meal || (id !== undefined && id !== meal.id)) throw Error('That evening has changed. Choose it again.');
    return meal;
  }
  function checkItem(name,done,amount) {
    if (pending) throw Error('Look over the new dinners first.');
    const s = db.read();
    const item = view(s, own).list.find((i) => i.name === name);
    if (!item || (amount !== undefined && amount !== item.amount)) throw Error('Your list changed. Look at it again.');
    const checked = new Set(s.checked);
    if (done === undefined) done = !item.done;
    if (done === item.done) return show();
    if (done) checked.add(name); else checked.delete(name);
    return save({ ...s, checked: [...checked] });
  }
  // --- recipes of their own ----------------------------------------------------------------------
  /** The browser window that lies on top of the others. Never a private one, and never one that Bob must not see. */
  async function openPage(check) {
    const { input, uia } = ctx, w = input?.listWindows?.().find((x) => isBrowser(x) && !x.minimized && !isProtected(x.id) && !isPrivate(x.title));
    const none = 'I see no recipe in your browser. Open the page with the recipe there, then press this again.';
    if (!w || !uia?.address) throw Error(none);
    const bar = await uia.address(w.id, input.windowInfo(w.id), { privacy: true }).catch(() => null);
    check?.();
    if (bar?.hidden !== false || !bar.address) throw Error(none);
    const url = /^https?:\/\//i.test(bar.address) ? bar.address : `https://${bar.address}`;
    const seen = reader.fromText(String((await Promise.resolve(uia.text?.(w.id, { page: true })).catch(() => '')) || ''), { title: w.title.replace(/ - (?:Google Chrome|Microsoft\W* Edge|Mozilla Firefox|Brave|Opera|Vivaldi).*$/i, '') });
    // Most recipe sites describe the recipe for search engines, without the story around it. That is the better copy, where the site allows it.
    const described = await fetched(url).catch(() => null);
    check?.();
    const found = described || (seen.items.length && seen.steps.length ? seen : null);
    if (!found) throw Error('I can’t make out the recipe on that page. Copy its ingredients and steps, and paste them here.');
    return { ...found, from: URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, '') : '' };
  }
  async function fetched(url) {
    const at = new URL(address(url)), signal = AbortSignal.timeout(12000);
    const rule = await fetchPage(at.origin + '/robots.txt', signal);
    if (rule.status === 200 && !/<html/i.test(rule.text) && !allowed(rule.text, at.pathname + at.search)) return null;
    const r = await fetchPage(at.href, signal);
    return r.status === 200 ? reader.fromPage(r.text, at.href) : null;
  }
  async function photo(bytes) {
    const eyes = ctx.agent?.reader;
    if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length > 30e6) throw Error('I can’t open that picture.');
    if (!eyes) throw Error('Reading pictures needs Windows’ own text recognition. Type the recipe instead.');
    const read = await eyes.read({ data: Buffer.from(bytes) });
    const found = reader.fromText((read?.lines || []).map((l) => l.map((w) => w.text).join(' ')).join('\n'));
    if (!found.items.length) throw Error('I can’t read a recipe in that picture. Try a straight, sharp photo, or type it.');
    return found;
  }
  function shelve(items) {
    shelf.put({ items, next: number });
    own = items;
  }
  /** Takes one off the shelf. An evening that had it gets another dish by the same rules. */
  function forget(id) {
    const at = own.findIndex((r) => r.id === id);
    if (at < 0) return show();
    const gone = own[at], rest = own.filter((r) => r !== gone), s = db.read();
    let next = s;
    for (const day of s.card?.days || []) if (next.ids?.[day] === id) next = { ...plan(next, next.card, { day }, { own: rest }), blocked: [] };
    shelve(rest);
    lost = { recipe: gone, at };
    if (next !== s) return save(next);
    update(null);
    return show();
  }
  function restore() {
    if (!lost) throw Error('There is nothing to bring back.');
    const items = own.slice();
    items.splice(lost.at, 0, lost.recipe);
    shelve(items);
    lost = null;
    update(null);
  }
  const reset = () => { stop(); update(null); };
  const edge = page(ctx, 'dinner', {
    view() { const s = show(); if (initial) s.card.fridge = initial; initial = ''; return s; },
    plan: (input) => make(input),
    /** A week to look at before anybody has answered anything. It is kept only when they say so. */
    example() { return pending || db.read().ids ? show() : review({ ...plan({}, { days: DAYS.slice(0, 5), gear: ['pan', 'oven'] }, undefined, { fresh: false }), example: true }); },
    /** Another week by the same answers, without the dishes of the last few. */
    fresh() { const { card } = db.read(); if (!card) throw Error('Answer the three questions first.'); return make(card, undefined, true); },
    /** What is in a page, a photo or a text, to be looked over. Nothing is kept yet. */
    async find({ from, text, bytes } = {}, check) {
      const got = from === 'page' ? await openPage(check) : from === 'photo' ? await photo(bytes) : reader.fromText(text);
      check?.();
      return got;
    },
    proposed() { const p = proposal; proposal = null; return p; },
    keep(data) {
      const one = reader.complete(data), known = own.find((r) => r.id === data?.id);
      if (!known && own.length >= MOST_OWN) throw Error(`I keep ${MOST_OWN} recipes at most. Delete one first.`);
      const id = known?.id || number++, recipe = { ...one, id, at: known?.at || Date.now() }; // a number is never used twice: a like may still have it
      shelve(known ? own.map((r) => (r === known ? recipe : r)) : [...own, recipe]);
      update(null);
      return { ...show(), kept: id };
    },
    forget: ({ id } = {}) => forget(id),
    back() { restore(); return show(); },
    accept() {
      if (!pending) throw Error('Plan the days again.');
      const { example, ...good } = pending;
      return save({ ...good, blocked: [] });
    },
    discard() { reset(); return show(); },
    preview: (request) => replacement(request,true),
    replace: (request) => replacement(request,false),
    swap({ day, fast }) { selected(day); return make(db.read().card, { day, fast }); },
    like(day) {
      const { id } = selected(day), s = db.read();
      return save({ ...s, likes: s.likes.includes(id) ? s.likes.filter((v) => v !== id) : [...s.likes,id] });
    },
    tick(name) { return checkItem(name); },
    check({name,done,amount}) {
      if (typeof done !== 'boolean' || !Number.isFinite(amount)) throw Error('Pick one item on your list.');
      return checkItem(name,done,amount);
    },
    stop,
    read({day,id,step,automatic}) {
      // Speak only the reviewed local recipe. A caller cannot dictate text or
      // read the home card, and a repeated step cannot start a timer.
      if (!Number.isInteger(id)) throw Error('Choose a dinner to hear its recipe.');
      const p = selected(day,id);
      const ingredients = step === 'ingredients';
      if (!ingredients && !(Number.isInteger(step) && step >= 0 && step < p.steps.length)) throw Error('Choose a recipe step.');
      stop();
      if (automatic && ctx.settings?.get('desktopTools')?.voice === false) return;
      const speaker = ctx.speaker;
      if (!speaker || speaker.mode() === 'off' || speaker.muted?.()) {
        if (automatic) return;
        throw Error('My voice is off or muted. The recipe is still on the screen.');
      }
      const reminder = 'Read labels and check for cross-contact.';
      const text = ingredients ? p.name + '. ' + reminder + ' ' + p.items.map((i) => i.said).join(', ') + '.' :
        (step === 0 ? p.name + '. ' + reminder + ' ' : '') + 'Step ' + (step+1) + ' of ' + p.steps.length + '. ' + p.steps[step];
      speaker.say(text,{as:'windows'});
      reading = true;
      for (const event of events) speaker.once?.(event,release);
    },
    cook(day) {
      const meal = selected(day);
      if (!parts.widgets?.inside?.setups) throw Error('Cooking widgets are unavailable.');
      return parts.widgets.inside.setups.cook({ ...meal, items: meal.items.map((i) => ({ ...i, quantity: i.quantity || 'some' })) });
    },
    timer(day) {
      const meal = selected(day), ms = meal.timer * 60000;
      if (!ms || !parts.tasks) throw Error('This dish needs no timer.');
      const ends = Date.now() + ms;
      if (timers.get(meal.id) > Date.now()) return 'A timer was already started for this dish.';
      parts.tasks.add({ title: meal.name, when: { type: 'timer', ms, ends } });
      timers.set(meal.id, ends);
      return 'Started a ' + meal.timer + ' minute timer.';
    },
    copy() {
      const text = shopping(show());
      if (pending || !text) throw Error('There is nothing on the list to copy.');
      ctx.clipboard.writeText(text);
    },
    prepare() {
      const text = shopping(show());
      if (pending || !text) throw Error('There is nothing on the list to send.');
      const account = parts.connections?.mail.accounts()[0];
      if (!account?.address) throw Error('Connect your own mail account in Connections first.');
      if (sent === text || sending) throw Error('This list has already been sent or submitted. Check Sent before trying another list.');
      mail = { token: randomUUID(), address: account.address, account, text, until: Date.now() + 90000 };
      return { token: mail.token, address: mail.address, text };
    },
    async send(token) {
      const draft = mail;
      mail = null;
      if (sending || !draft || draft.token !== token || draft.until < Date.now() || draft.text !== shopping(show()) ||
          !parts.connections.mail.accounts().some((a) => a.id === draft.account.id && a.address === draft.address)) throw Error('Look over the list and the address again.');
      sending = true;
      sent = draft.text;
      try {
        await parts.connections.mail.send({ account: draft.account, everyone: [draft.address], to: [{ address: draft.address }], cc: [], bcc: [],
          subject: 'Dinner shopping list', text: draft.text + '\n\nRead labels for allergens and cross-contact before using ingredients.' });
      } catch { throw Error('Delivery is uncertain. Check Sent. I won’t resend automatically.'); }
      finally { sending = false; }
    },
    clear({ recipes = false } = {}) {
      reset();
      db.list().forEach((x) => db.drop(x.id));
      if (recipes) { shelf.list().forEach((x) => shelf.drop(x.id)); own = []; lost = null; }
      return show();
    },
  }, () => { stop(); mail = null; });
  voice(talk,'dinner',{ order: 7.12, match(text, info = {}) {
    if (info.wasAsked || info.practice || talk.agent?.approval) return;
    const t = tidy(text).replace(/[?!.]+$/, '');
    const request = /^(?:what are we eating this week|plan (?:my |our )?(?:dinners|meals)(?: this week| for the week)?)(?:[?.,! ]+(?:i have|we have|with|in (?:my |the )?fridge (?:is|are)) (.+))?$/i.exec(t);
    const fast = /^(?:something faster|(?:make|do) something quicker) (?:on |for )?(\w+)$/i.exec(t);
    const day = fast && DAYS.find((d) => d.toLowerCase() === fast[1].toLowerCase());
    const add = /^(?:add|save|keep) (?:this|that|the) recipe(?: (?:for me|(?:to|in) (?:my |the |your )?(?:recipes|recipe book|cookbook|dinners|dinner planner)|(?:from|on) (?:this|the|my) (?:page|site|website|browser)))?$/i.test(t);
    const anew = /^(?:plan|make|give) (?:me |us )?(?:a |an )?(?:new|another|different) (?:week of (?:dinners|meals)|(?:dinner|meal) plan)$/i.test(t);
    if (add) return { care: 'soon', async run() {
      try { proposal = await openPage(); } catch (e) { return { answer: e.message }; }
      home.open('dinner');
      home.tell('dinner', { proposed: true });
      return { answer: 'Here is ' + (proposal?.name || 'the recipe') + '. Look it over, then press Keep recipe.' };
    } };
    if (!request && !day && !anew && !/^(?:open |show )?(?:the |my )?dinner planner$/i.test(t)) return;
    return { care: 'soon', run: () => {
      const s = db.read();
      let answer = 'Tell me who eats, what must not be in it and what you like, and I plan the week.';
      try {
        if (pending) {
          answer = 'Look over the dinners I proposed first, then change your plan.';
        } else if (day && s.card) {
          const r = make(s.card, { day, fast: true });
          answer = day + ' is now ' + r.plates.find((p) => p.day === day).name + '.';
        } else if (anew && s.card) {
          answer = make(s.card, undefined, true).pending ? 'Look over the new week before I use it.' : 'Your new week and its shopping list are ready.';
        } else if (request) {
          const fridge = request[1]?.replace(/ in (?:my |the )?fridge$/i,'') || s.card?.fridge || '';
          // The question alone shows the week as it stands, with every swap they have made.
          if (s.card) {
            const r = request[1] || !s.ids ? make({ ...s.card, fridge }) : show();
            answer = r.pending ? 'Look over my other dinners before you cook.' : 'Your dinners and the shopping list are ready. Remember to read the labels.';
          }
          if (!s.card) initial = fridge;
        }
      } catch (e) { answer = e.message; }
      if (edge.active()) { home.open(); home.tell('dinner', { refresh: true, day }); }
      else if (parts.quick?.show) parts.quick.show('dinner',day ? {act:'plate',day} : {act:'show'});
      else home.open('dinner');
      return { answer };
    } };
  } });
  return {
    list: db.list,
    /** What the dinners of this week still need, as lines for the shopping list, see widgets/shopping.js. Nothing from a plan that has to be made anew. */
    groceries() {
      if (pending || !db.read().ids) return [];
      const v = show();
      return v.stale ? [] : (v.list || []).filter((i) => !i.done).map((i) => (i.quantity ? `${i.name} (${i.quantity})` : i.name));
    },
    recipes: () => own.map((r) => ({ id: r.id, name: r.name, at: r.at })),
    forget(id) { forget(id); home.tell('dinner', { refresh: true }); },
    restore() { if (lost) restore(); home.tell('dinner', { refresh: true }); },
    drop(id) {
      if (!db.list().some((item) => item.id === id)) return;
      db.drop(id);
      reset();
      home.tell('dinner', { refresh: true, cleared: true });
    },
  };
};
