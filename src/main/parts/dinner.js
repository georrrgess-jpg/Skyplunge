'use strict';
// A reviewed plate can open the same lists as “let’s cook”. Only a second,
// explicit confirmation can send a list to a connected account's own address.
const { randomUUID } = require('node:crypto');
const { voice, record, page } = require('../daily/common');
const { tidy } = require('../language');
const { DAYS, plan, view, shopping } = require('../daily/dinner');
module.exports = (ctx) => {
  const db = record(ctx, 'dinner'), { home, talk, parts } = ctx;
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
  const show = () => ({ ...view(pending || db.read()), pending: !!pending, revision });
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
  function make(input, change) {
    const before = db.read();
    const out = plan(before, input, change);
    if (out.blocked.length || (!change && out.excluded.length)) return review(out);
    return save(out);
  }
  function replacement({day,pick,id,fast,revision:seen},preview) {
    const old = pending || db.read();
    const plate = view(old).plates.find((p) => p.day === day);
    if (!plate || (preview && id !== plate.id) || (seen !== undefined && seen !== revision))
      throw Error('Your plan changed. Review the replacement again.');
    if ((!preview || pick !== undefined) && !plate.choices.some((x) => x.id === pick))
      throw Error('Choose a replacement that fits your home card.');
    const next = plan(old,old.card,{day,pick,fast:fast === true});
    if (!preview) return pending || next.blocked.length ? review(next) : save(next);
    const {plates,list,total} = view(next);
    const {id:choice,name,minutes,items,foods,gear,cost} = plates.find((p) => p.day === day);
    return {revision,meal:{id:choice,name,minutes,items,foods,gear,cost},list,total};
  }
  function selected(day, id) {
    if (pending) throw Error('Review the replacements first.');
    const meal = show().plates.find((p) => p.day === day);
    if (!meal || (id !== undefined && id !== meal.id)) throw Error('That plate changed. Select it again.');
    return meal;
  }
  function checkItem(name,done,amount) {
    if (pending) throw Error('Review this list first.');
    const s = db.read();
    const item = view(s).list.find((i) => i.name === name);
    if (!item || (amount !== undefined && amount !== item.amount)) throw Error('Your list changed. Review it again.');
    const checked = new Set(s.checked);
    if (done === undefined) done = !item.done;
    if (done === item.done) return show();
    if (done) checked.add(name); else checked.delete(name);
    return save({ ...s, checked: [...checked] });
  }
  const reset = () => { stop(); update(null); };
  const edge = page(ctx, 'dinner', {
    view() { const s = show(); if (initial) s.card.fridge = initial; initial = ''; return s; },
    plan: (input) => make(input),
    accept() {
      if (!pending) throw Error('Plan the days again.');
      return save({ ...pending, blocked: [] });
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
      if (!Number.isInteger(id)) throw Error('Select a plate to hear its recipe.');
      const p = selected(day,id);
      const ingredients = step === 'ingredients';
      if (!ingredients && !(Number.isInteger(step) && step >= 0 && step < p.steps.length)) throw Error('Choose a recipe step.');
      stop();
      if (automatic && ctx.settings?.get('desktopTools')?.voice === false) return;
      const speaker = ctx.speaker;
      if (!speaker || speaker.mode() === 'off' || speaker.muted?.()) {
        if (automatic) return;
        throw Error('Bob’s voice is off or muted. The recipe is still on screen.');
      }
      const reminder = 'Read labels and check for cross-contact.';
      const text = ingredients ? p.name + '. ' + reminder + ' ' + p.items.map((i) => i.quantity+' '+i.name).join(', ') + '.' :
        (step === 0 ? p.name + '. ' + reminder + ' ' : '') + 'Step ' + (step+1) + ' of ' + p.steps.length + '. ' + p.steps[step];
      speaker.say(text,{as:'windows'});
      reading = true;
      for (const event of events) speaker.once?.(event,release);
    },
    cook(day) {
      const meal = selected(day);
      if (!parts.widgets?.inside?.setups) throw Error('Cooking widgets are unavailable.');
      return parts.widgets.inside.setups.cook(meal);
    },
    timer(day) {
      const meal = selected(day), ms = meal.timer * 60000;
      if (!ms || !parts.tasks) throw Error('No timer for this plate.');
      const ends = Date.now() + ms;
      if (timers.get(meal.id) > Date.now()) return 'A timer was already started for this dish.';
      parts.tasks.add({ title: meal.name, when: { type: 'timer', ms, ends } });
      timers.set(meal.id, ends);
      return 'Started a ' + meal.timer + ' minute timer.';
    },
    copy() {
      const text = shopping(show());
      if (pending || !text) throw Error('No reviewed items to copy.');
      ctx.clipboard.writeText(text);
    },
    prepare() {
      const text = shopping(show());
      if (pending || !text) throw Error('No reviewed items to send.');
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
          !parts.connections.mail.accounts().some((a) => a.id === draft.account.id && a.address === draft.address)) throw Error('Review this list and address again.');
      sending = true;
      sent = draft.text;
      try {
        await parts.connections.mail.send({ account: draft.account, everyone: [draft.address], to: [{ address: draft.address }], cc: [], bcc: [],
          subject: 'Dinner shopping list', text: draft.text + '\n\nRead labels for allergens and cross-contact before using ingredients.' });
      } catch { throw Error('Delivery is uncertain. Check Sent. I won’t resend automatically.'); }
      finally { sending = false; }
    },
    clear() { reset(); db.list().forEach((x) => db.drop(x.id)); return show(); },
  }, () => { stop(); mail = null; });
  voice(talk,'dinner',{ order: 7.12, match(text, info = {}) {
    if (info.wasAsked || info.practice || talk.agent?.approval) return;
    const t = tidy(text).replace(/[?!.]+$/, '');
    const request = /^(?:what are we eating this week|plan (?:my |our )?(?:dinners|meals)(?: this week| for the week)?)(?:[?.,! ]+(?:i have|we have|with|in (?:my |the )?fridge (?:is|are)) (.+))?$/i.exec(t);
    const fast = /^(?:something faster|(?:make|do) something quicker) (?:on |for )?(\w+)$/i.exec(t);
    const day = fast && DAYS.find((d) => d.toLowerCase() === fast[1].toLowerCase());
    if (!request && !day && !/^(?:open |show )?(?:the |my )?dinner planner$/i.test(t)) return;
    return { care: 'soon', run: () => {
      const s = db.read();
      let answer = 'Choose your days and check the home card first.';
      try {
        if (pending) {
          answer = 'Review the proposed replacements before changing your plan.';
        } else if (day && s.card) {
          const r = make(s.card, { day, fast: true });
          answer = day + ' is now ' + r.plates.find((p) => p.day === day).name + '.';
        } else if (request) {
          const fridge = request[1]?.replace(/ in (?:my |the )?fridge$/i,'') || s.card?.fridge || '';
          if (s.card) {
            const r = make({ ...s.card, fridge });
            answer = r.pending ? 'Review my alternatives before cooking.' : 'Your plates and shopping list are ready. Remember to read the labels.';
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
  return { list: db.list, drop(id) {
    if (!db.list().some((item) => item.id === id)) return;
    db.drop(id);
    reset();
    home.tell('dinner', { refresh: true, cleared: true });
  } };
};
