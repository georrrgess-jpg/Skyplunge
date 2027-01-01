'use strict';
// Bob knows and handles himself: “what are your settings?”, “bigger text and a slower voice”, “where do I change your
// voice?”, “something for the evening”, “what did you change?”, “put it back”. All of it on this PC, without the model.
//
// What is meant is found in ../self/understand.js, what there is to set in ../self/catalogue.js, and it is set and taken
// back by ../self/changer.js. Here it is joined to what is said, to the card on his bar, to his window and to the model.
//
// Other parts change some of his settings at a word as well, and did so before: how fast he speaks (./speech.js), the size
// of his text (./easier.js), his place at the top (./bar.js). They are asked first and answer as they always did; the card
// with what changed, and the way back, are put on their answers here.
const { understand, flat, wish, value, speaksOf, which } = require('../self/understand');
const { catalogue } = require('../self/catalogue');
const { LOOKS, lookFor, patchOf, another, answerTo } = require('../self/looks');
const makeChanger = require('../self/changer');
const { monitorIn } = require('../desk/places');
const { sentences } = require('../self/overview');

const { list, cap } = makeChanger;
const JUST_MS = 10 * 60e3; // “undo” means his settings for this long, when nothing else was asked for since
const TRY_MS = 2 * 60e3; // so long a look is shown that nobody has said anything about
const CHOOSE_MS = 60e3; // “which one?” can be answered with a bare word for this long
const AWHILE_MS = 60e3; // nothing was said for so long that a sentence cannot go on from the one before
const WARM_MS = 6000; // after the start, when that is over
const ROWS = 4; // more do not fit on a card that is read at a glance
const MENU = ['tasks', 'calendar', 'study', 'crew', 'history']; // the ones that are named when somebody asks what there is
const LOOK = new Set(['accent', 'look']); // and all that lies in styleKit
const isLook = (e) => LOOK.has(e.key) || e.kit;

module.exports = (ctx) => {
  const { talk, agent, settings, home, listen, windows, broadcast = () => {} } = ctx;
  const changer = makeChanger(ctx), { read, by } = changer;
  let mine = -1; // the last request that was about him, in a row with the one that changed something: “undo” is about that
  let topic = -1; // the last request that was about him at all: “a bit slower”, after “how fast do you speak?”
  let last = null; // { e, by, at }: that setting, and which way it went
  let several = null; // { all: [e], at }: those that were changed together
  let choice = null; // { e, at }: he has asked which one
  let offer = null; // { name, at }: a look that they may have meant
  let gone = null; // { change, at }: what was taken back just now, for “no, the other was better”
  let emptied = 0; // when the last of what was changed just now was taken back
  let inked = 0;
  talk.on('draw', () => (inked = Date.now()));

  /** Nothing else was asked for since. The sentence at hand may have been counted already, or not. */
  const since = (request) => request >= 0 && talk.request - request <= 1;
  const just = () => since(mine);
  /** Something about him has changed with this sentence. */
  const changedNow = () => ((mine = topic = talk.request), (choice = offer = null));

  // --- the card --------------------------------------------------------------------------------------------------------
  const press = (label, data) => ({ label, send: 'island:self', data });
  const card = (rows, more = {}) => ({ type: 'changed', rows: rows.slice(0, ROWS), more: Math.max(0, rows.length - ROWS), ...more });
  /** What came of it, as an answer with its card and the way back. */
  function answered(got, { text = '', way = 0, again = false } = {}) {
    const said = changer.told(got), change = changer.note(got.did, { text: text || talk.said?.text || '', said });
    changedNow();
    if (got.did.length === 1) last = { e: got.did[0].e, by: way, at: Date.now() };
    else if (got.did.length) (last = null), (several = { all: got.did.map((x) => x.e), at: Date.now() });
    else if (got.same.length === 1) last = { e: got.same[0].e, by: way, at: Date.now() };
    if (!change) return { answer: said };
    if (!again) gone = null;
    return { answer: said, card: card(changer.rows(change)), acts: [press('Undo', { undo: change.id })] };
  }
  const tell = (told) => talk.emit('caption', { kind: 'done', voice: '', ...told, text: told.answer });

  // --- a look that is only shown ------------------------------------------------------------------------------------------
  let trying = null; // { name, shown: [names], patch, timer }
  let tried = { shown: [], at: 0 }; // what they have seen already, for “another look” after a “no”
  function show(name, shown = []) {
    const patch = patchOf(name, settings.values?.styleKit || settings.get('styleKit') || {});
    clearTimeout(trying?.timer);
    const stay = Number(settings.get('stay') ?? 1); // whoever needs longer to read has as long as they like
    tried = { shown: [...shown, name], at: Date.now() };
    trying = { name, shown: tried.shown, patch, timer: stay ? setTimeout(() => leave(true), TRY_MS * stay) : 0 };
    trying.timer?.unref?.();
    settings.try(patch);
    broadcast();
    changedNow();
    const l = LOOKS[name];
    return {
      answer: `${l.line} Shall I keep it?`,
      card: { type: 'changed', look: l.name, line: l.line, colours: colours(patch), rows: [], more: 0, ...(stay && { ms: TRY_MS * stay }) },
      acts: [press('Keep', { keep: true }), press('Back', { back: true }), press('Another', { next: true })],
    };
  }
  const colours = (patch) => {
    const { THEMES } = require('../../renderer/themes.js'), t = THEMES.find((x) => x.a === patch.accent);
    return [t?.a, t?.b, patch.styleKit.windowColor].filter((c, i, all) => /^#/.test(c || '') && all.indexOf(c) === i);
  };
  function over() {
    const was = trying;
    clearTimeout(trying?.timer);
    trying = null;
    if (was) settings.try(null);
    return was;
  }
  /** @param late nobody said anything about it */
  function leave(late = false) {
    if (!trying) return null;
    over();
    broadcast();
    changedNow();
    if (!late) return { answer: 'Okay, I look as before.' };
    if (!agent.running && !agent.approval && !(talk.busy > 0)) tell({ answer: 'I look as before again. Say “keep it” next time, and it stays.' });
    return null;
  }
  function keep(text) {
    const { patch, name } = over(), before = settings.view(), kit = patch.styleKit && styleOf(patch.styleKit);
    changer.put([...Object.entries(patch).filter(([k]) => k !== 'styleKit').map(([k, to]) => ({ e: by(k), to })), ...(kit ? catalogue().list.filter((e) => e.kit && e.kind !== 'hand').map((e) => ({ e, to: kit[e.key] })) : [])]);
    const did = read.changes(before, settings.view()), answer = `It stays. ${LOOKS[name].name} is my look now.`;
    const change = changer.note(did.map(({ e, was, now }) => ({ e, was, now })), { text, said: answer });
    changedNow();
    gone = null;
    return change ? { answer, acts: [press('Undo', { undo: change.id })] } : { answer };
  }
  const styleOf = (kit) => require('../../renderer/appearance.js').styleOf(kit);
  // Somebody has gone on from it by hand, on the page: then it is theirs already, and the rest of it stays with it.
  ctx.onSettings?.(() => {
    if (!trying || changer.own()) return;
    const left = Object.entries(trying.patch).filter(([k]) => k in (settings.trial || {}));
    if (left.length < Object.keys(trying.patch).length) (trying.patch = Object.fromEntries(left)), keep('');
  });
  ctx.onQuit?.(() => over());

  // --- what others change at a word ------------------------------------------------------------------------------------------
  let heard = null; // { text, did }: since something was said, until it has been answered
  let before = { text: '', at: 0 }, said = before; // the sentence at hand and the one before it
  talk.on('asked', (text) => {
    heard = { text, did: [] };
    [before, said] = [said, { text, at: Date.now() }];
  });
  talk.prependListener('prefer', (patch) => {
    if (changer.own() || !heard || agent.running) return;
    heard.did.push(...read.changes(settings.values || settings.view(), patch));
  });
  talk.prependListener('caption', (c) => {
    if (c.kind !== 'done' || !heard) return;
    const { did, text } = heard;
    heard = null;
    if (changer.own() || !did.length || c.by) return;
    // The same setting twice: from where it was at first.
    const once = [...new Map(did.map((d) => [d.e, { ...did.find((x) => x.e === d.e), now: d.now }])).values()].filter((d) => read.get(d.e) === d.now && d.was !== d.now);
    const change = changer.note(once, { text, said: c.text });
    if (!change) return;
    changedNow();
    gone = null;
    if (once.length === 1) last = { e: once[0].e, by: typeof once[0].now === 'number' ? Math.sign(once[0].now - once[0].was) : 0, at: Date.now() };
    else (last = null), (several = { all: once.map((x) => x.e), at: Date.now() });
    if (!c.card) c.card = card(changer.rows(change));
    c.acts = [...(c.acts || []), press('Undo', { undo: change.id })].slice(0, 3);
  });
  // His place at the top is no such change, see ./bar.js; it calls this itself.
  const moved = (was, now) => heard && !changer.own() && was !== now && heard.did.push({ e: by('barAt'), was, now });

  // --- what each wish comes to -------------------------------------------------------------------------------------------
  const who = () => (talk.by ? '' : 'person');
  const open = (place) => home.open(place);
  /** His window opens at the place, and what is meant lights up. */
  function where(e) {
    if (!e.place) return { answer: e.key === 'barAt' ? 'That’s on no page. Say “move your bar to the left”, or drag me along the top.' : `That’s on no page. Just tell me: “${e.is}” on or off.` };
    open(e.place);
    return { answer: e.hand || (e.kind === 'switch' ? 'Here it is. You can also just tell me.' : 'Here it is. You can also just tell me what you’d like.') };
  }
  /** “Change your voice”: between two he takes the other one, of a few he asks which, and for the rest he shows the place. */
  function alter(e) {
    const now = read.get(e), rest = e.values.filter((v) => v.v !== now);
    if (e.kind === 'switch') return { answer: e.tells(now), acts: [press(now ? 'Turn off' : 'Turn on', { set: [e.key, !now] }), ...(e.place ? [press('Show me', { open: e.place })] : [])] };
    if (e.kind === 'one' && rest.length === 1) return set([{ e, to: rest[0].v }]);
    if (e.kind === 'one' && rest.length <= 3 && rest.length) {
      choice = { e, at: Date.now() };
      return { answer: `At the moment: ${e.nameOf(now)}. Which one would you like: ${rest.length > 1 ? `${rest.slice(0, -1).map((v) => v.name).join(', ')} or ${rest.at(-1).name}` : rest[0].name}?`, acts: rest.map((v) => press(v.name, { set: [e.key, v.v] })) };
    }
    if (e.kind === 'number') return { answer: `${e.tells(now)} More or less?`, acts: [press('Less', { step: [e.key, -1] }), press('More', { step: [e.key, 1] })] };
    return where(e);
  }
  async function set(items, more) {
    choice = null;
    if (trying && items.every((x) => isLook(x.e))) return further(items);
    return answered(await changer.set(items, { who: who() }), { way: items.length === 1 ? items[0].by || 0 : 0, ...more });
  }
  /** Something about the look that is being shown: “but darker” goes on with it, and nothing is kept yet. */
  function further(items) {
    const { target } = require('../self/steps'), { name, shown } = trying;
    let { patch } = trying;
    for (const x of items) patch = x.e.kit ? { ...patch, styleKit: { ...patch.styleKit, [x.e.key]: target(x.e, read.get(x.e), x) } } : { ...patch, [x.e.key]: target(x.e, read.get(x.e), x) };
    const told = show(name, shown.slice(0, -1));
    trying.patch = patch;
    settings.try(patch);
    broadcast();
    return { ...told, answer: `${cap(list(items.map((x) => x.e.brief(read.get(x.e)))))}. Shall I keep it?`, card: { ...told.card, colours: colours(patch) } };
  }
  /** @param change of `changer.all()` */
  async function back(change, { redo = false, only = '' } = {}) {
    if (redo ? !change?.undone : !change || (change.undone && !only)) return { answer: 'That is back already.' };
    const got = await changer.turn(change, { redo, only });
    changedNow();
    if (!got.did.length) return { answer: got.left.length ? got.left.map((x) => x.why).join(' ') : `${got.moved === 1 ? 'That has' : 'Those have'} been changed since, so I left ${got.moved === 1 ? 'it' : 'them'}.` };
    gone = redo ? null : { change, at: Date.now() };
    if (!redo) emptied = Date.now();
    last = got.did.length === 1 ? { e: got.did[0].e, by: 0, at: Date.now() } : null;
    const what = got.did.length === 1 ? got.did[0].e.now(got.did[0].now) : got.did.length <= 3 ? `${cap(list(got.did.map(({ e, now }) => e.brief(now))))}, as ${redo ? 'just now' : 'before'}.` : redo ? 'I’ve set it all again.' : 'All of that is as before.';
    return { answer: [got.did.length === 1 && !redo ? `Back. ${what}` : what, ...got.left.map((x) => x.why), got.moved ? 'The rest has been changed since, so I left it.' : ''].filter(Boolean).join(' '),
      card: card(got.did.map(changer.row)), acts: [redo ? press('Undo', { undo: change.id }) : press('Redo', { redo: change.id })] };
  }
  /** Whether this setting was changed there, and is still so. */
  const of = (c, e) => !c.undone && c.items.some((i) => i.k === e.key && !i.back);
  /** All that was changed since they began to talk about it. */
  async function allBack() {
    const from = Date.now() - JUST_MS, some = changer.all().filter((c) => !c.undone && c.at > from);
    if (some.length < 2) return back(some[0]);
    let did = 0, moved = 0;
    const left = [];
    for (const c of some) {
      const got = await changer.turn(c);
      did += got.did.length;
      moved += got.moved;
      left.push(...got.left.map((x) => x.why));
    }
    changedNow();
    emptied = Date.now();
    const why = [...new Set(left)], since = moved === 1 ? 'One thing has been changed since, so I left it.' : `${moved} things have been changed since, so I left them.`;
    if (!why.length && !moved) return { answer: 'All that I changed just now is as before.' };
    return { answer: [did ? (did === 1 ? 'One of them is as before.' : `${did} of them are as before.`) : 'Nothing of it went back.', ...why, moved ? since : ''].filter(Boolean).join(' ') };
  }
  const LOOKS_AT = ['accent', 'look'];
  async function reset(what) {
    const { list: all } = catalogue();
    if (what !== 'look' && what !== 'all') return set([{ e: what, to: what.usual, usual: true }]);
    if (trying && what === 'look') return leave();
    if (trying) over();
    const other = all.filter((e) => e.kind !== 'hand' && !e.keys && !e.part && (what === 'all' || LOOKS_AT.includes(e.key) || e.kit)).filter((e) => read.get(e) !== e.usual);
    // What needs a yes of its own is not loosened by the way.
    const some = other.filter((e) => !e.risk(read.get(e), e.usual)).map((e) => ({ e, to: e.usual })), kept = other.filter((e) => e.risk(read.get(e), e.usual)).map((e) => e.name);
    const stays = kept.length ? ` I left this as you have it, since I ask about it on its own: ${kept.join(', ')}.` : '';
    if (!some.length && stays) return { answer: `Everything else about me is as it was at first already.${stays}` };
    if (!some.length) return { answer: what === 'look' ? 'I look as I did at first already.' : 'Everything about me is as it was at first already.' };
    if (what === 'all') {
      if (!who()) return { answer: 'I only do that when you tell me yourself.' };
      if (agent.running) return { answer: 'I’m in the middle of a job. Tell me again once it’s done.' };
      agent.halted = false;
      const { yes } = await agent.askApproval(`Put ${some.length === 1 ? 'the one setting' : `the ${some.length} settings`} that you changed back to how I was at first? Your key, your limits, what I know about you and your own words stay.`, { local: true });
      if (!yes) return { answer: 'Okay, everything stays.' };
    }
    const got = await changer.set(some, { who: who() }), told = answered(got);
    return { ...told, answer: what === 'look' ? 'I look as I did at first. Say “undo” to have your own look back.' : `I’m as I was at first: ${got.did.length} setting${got.did.length === 1 ? '' : 's'}.${stays} Say “undo” if you miss something.` };
  }
  const reach = () => ctx.parts.desk?.monitors;
  /** To another monitor, where he stays until he is sent elsewhere. */
  function goTo(word) {
    const monitors = reach(), e = by('barOn');
    if (!monitors || !ctx.parts.bar?.seat) return null;
    const all = monitors.list(), ref = /^(?:this|here|me|where i am)$/.test(word) ? { by: 'cursor' } : monitorIn(`the ${word} monitor`, monitors.kept.names.map((n) => n.name));
    if (!ref) return null;
    const at = all.find((m) => m.id === String(ctx.parts.bar.seat().id)), to = monitors.resolve(ref, { from: at, all });
    if (to.problem) return { answer: to.problem };
    if (at && to.id === at.id && ref.by !== 'cursor') return { answer: `I’m on ${monitors.call(to, all)} already.` };
    const display = ctx.screen.getAllDisplays().find((d) => String(d.id) === to.id), was = read.get(e), now = ref.by === 'cursor' ? '' : ctx.parts.bar.markOf(display);
    if (was === now) return { answer: 'I’m where your mouse is already.' };
    changer.put([{ e, to: now }]);
    const told = answered({ did: [{ e, was, now }], same: [], left: [] });
    return { ...told, answer: now ? `I’m on ${monitors.call(to, all)} now, and stay there. Say “come here” to have me back.` : 'Here I am. I go where your mouse is again.' };
  }
  function pin({ page, name, on }) {
    const { TOOLS } = require('../../renderer/appearance.js');
    if (!Object.hasOwn(TOOLS, page)) return { answer: `${name} can’t be pinned. It’s in the list on the left.` };
    const was = styleOf(settings.get('styleKit')).pins, has = was.includes(page);
    if (has === on) return { answer: on ? `${name} is on my start page already.` : `${name} is not on my start page.` };
    if (on && was.length >= 12) return { answer: 'Twelve are pinned already. Take one off first.' };
    const e = by('pins'), now = on ? [...was, page] : was.filter((x) => x !== page);
    changer.put([{ e, to: now }]);
    const change = changer.note([{ e, was, now }], { text: talk.said?.text || '', said: '' });
    changedNow();
    return { answer: on ? `${name} is on my start page now.` : `${name} is off my start page.`, acts: [press('Undo', { undo: change.id })] };
  }

  /** @returns what to answer, or null when somebody else knows better */
  function run(w, text) {
    if (just()) mine = talk.request; // still about him, so “undo” still is as well
    topic = talk.request;
    if (w.e && ['ask', 'explain', 'where', 'alter'].includes(w.do)) last = { e: w.e, by: 0, at: Date.now() };
    switch (w.do) {
      case 'set': {
        if (w.then) open(w.then);
        return set(w.items, { text });
      }
      case 'look': {
        if (agent.running && !trying) return { answer: 'Let me finish this first. Then I’ll show you some looks.' };
        const shown = Date.now() - tried.at < JUST_MS ? tried.shown : [];
        return show(w.name || another(shown), shown);
      }
      case 'list': case 'mine': {
        const told = sentences[w.do](catalogue().list.filter((e) => e.key !== 'secret'), read.get);
        return { answer: told.answer, voice: told.voice, card: told.rows.length ? card(told.rows, { plain: true, more: told.more }) : undefined, acts: [press('Open settings', { open: 'settings' })] };
      }
      case 'menu': {
        const { pages } = require('../self/pages').all(), names = MENU.map((n) => pages.find((p) => p.name === n)?.title).filter(Boolean);
        if (w.open) open('start');
        return { answer: `${w.open ? 'It’s all in the list on the left' : `I have ${pages.length} pages`}: ${list([...names, 'more'])}. Say “open” and a name.`, voice: w.open ? 'Here they are, in the list on the left.' : '', acts: w.open ? undefined : [press('Show me', { open: 'start' })] };
      }
      case 'changed': {
        const some = changer.all().filter((c) => !c.undone), [one] = some;
        const items = some.filter((c) => c.at > one.at - JUST_MS).flatMap((c) => changer.rows(c)), seen = [...new Map(items.map((r) => [r.k, { ...r, was: items.findLast((x) => x.k === r.k).was, from: items.findLast((x) => x.k === r.k).from }])).values()];
        return { answer: seen.length === 1 ? `${seen[0].name}: it was ${seen[0].was}, now it’s ${seen[0].now}.` : `${cap(list(seen.slice(0, 5).map((r) => r.name)))}${seen.length > 5 ? `, and ${seen.length - 5} more` : ''}.`,
          card: card(seen), acts: [press('Undo', { undo: one.id }), press('Open settings', { open: 'settings' })] };
      }
      case 'undo': {
        if (w.e) return back(changer.all().find((c) => of(c, w.e)), { only: w.e.key });
        return /\b(?:every ?thing|all)\b/.test(flat(text)) ? allBack() : back(changer.last());
      }
      case 'redo': return back(gone.change, { redo: true });
      case 'reset': return reset(w.what);
      case 'alter': return alter(w.e);
      case 'where': return where(w.e);
      case 'hands': return open(w.place), { answer: w.says };
      case 'open': return open(w.page.place), (w.page.makes && ctx.parts.craft?.canMake?.()) || { answer: /^your /i.test(w.page.name) ? `Here are ${w.page.name.toLowerCase()}.` : `Here’s ${w.page.page ? `my ${w.page.name} page` : w.page.name || 'it'}.`, voice: 'Here it is.' };
      case 'ask': return w.e.answers || w.e.key === 'secret' ? { answer: asked(w) } : where(w.e);
      case 'explain': {
        const now = read.get(w.e), said = w.v !== undefined ? w.e.helpOf(w.v) : w.e.helpOf(now) || w.e.help;
        return { answer: `${/[.!?]$/.test(said) ? said : `${said}.`}${w.e.kind === 'hand' ? '' : ` At the moment: ${w.e.nameOf(now)}.`}`, acts: w.e.place ? [press('Show me', { open: w.e.place })] : undefined };
      }
      case 'monitor': return goTo(w.to);
      case 'pin': return pin(w);
      case 'step': return home.tell('home', { step: w.by }), { answer: w.by < 0 ? 'Back.' : 'Forward.', voice: '' };
      case 'close': {
        const win = home.window?.();
        // "Close settings", with those of Windows open and his own window not: they mean the ones they see.
        const theirs = !win?.isVisible?.() && /\bsettings\b/i.test(text) && !/\b(?:your|bob)\b/i.test(text) && talk.windows?.().find((x) => /^Settings$/i.test(x.title));
        if (theirs) return talk.run([{ kind: 'close', window: theirs.id, name: 'Settings', closes: true, doing: 'Closing Settings', note: 'Closed Settings' }]).then(({ error }) => ({ answer: error ? `I couldn’t close Settings: ${error}` : 'Closed Settings.' }));
        if (!win?.isVisible?.()) return { answer: 'My window is closed already.' };
        win.close();
        return { answer: 'It’s closed.', voice: '' };
      }
      default: return null;
    }
  }
  function asked({ e, is, yes, flip }) {
    if (e.key === 'secret') return settings.key?.() ? 'Yes, your key is set. I don’t read it out.' : 'No, there is no key yet.';
    const now = read.get(e), says = e.tells(now), right = is !== undefined ? is === now : e.yes(now);
    return yes && right !== null ? `${right !== !!flip ? 'Yes' : 'No'}. ${says}` : says;
  }

  // --- by voice --------------------------------------------------------------------------------------------------------------
  const front = () => { const w = home.window?.(); return !!w?.isVisible?.() && !!w.isFocused?.(); };
  let memo = null; // the same sentence is looked at several times until somebody takes it
  function meant(text) {
    const here = front(), near = since(topic), fresh = near ? last : null, at = last?.at || several?.at || 0, ago = at ? Date.now() - at : Infinity, lately = near && several && Date.now() - several.at < AWHILE_MS * 2 ? several.all : [], key = [text, here, fresh?.e.key, fresh?.by, ago < 120e3, !!trying, near, lately.length].join('\n');
    if (memo?.key !== key) memo = { key, is: understand(text, { here, last: fresh, lately, ago, inked: Date.now() - inked < JUST_MS, previewing: !!trying && since(topic), talking: since(topic) }) };
    return memo.is;
  }
  // Reading his own pages and building the patterns takes a moment: the first sentence of the day shall not wait for it.
  setTimeout(() => understand('and what about the rest of it'), WARM_MS).unref?.();
  const answers = (fn) => ({ care: 'soon', all: true, brief: true, run: async () => fn() });
  /** Whether it can only be meant for him now, because of what he has just done to himself. */
  function following(text) {
    const s = flat(text);
    if (!s || s.length > 80) return null;
    if (trying) {
      // Something else was asked for since: then a bare “yes” or “back” belongs to that, and a look has to be named.
      const near = since(topic), a = (near || /\b(?:keep|look(?:ed)?|stay|before|colou?rs?)\b/.test(s)) && answerTo(s);
      if (a) return answers(() => (!trying ? null : a === 'keep' ? keep(text) : leave()));
      // “But darker”, “and in blue”: about what is on show, without a name for it.
      if (!near) return null;
      const more = s.replace(/^(?:(?:but|and|now|ok(?:ay)?|nice|good|yes|only|just|maybe|almost)[\s,]+)+/, ''), bare = more.replace(/^(?:make it|in|with|rather|a (?:bit|little)|more|not so|a) /, '').replace(/^(?:in|a (?:bit|little)|a) /, '');
      const e = ['look', 'accent'].map(by).find((x) => x.values.some((v) => v.say.test(bare))), w = e ? { e, to: e.values.find((v) => v.say.test(bare)).v } : wish(more, { loose: true });
      if (w && isLook(w.e)) return answers(() => (trying ? further([w]) : set([w], { text })));
    }
    if (choice && Date.now() - choice.at < CHOOSE_MS && since(topic)) {
      const { e } = choice, v = e.values.find((x) => x.say.test(s.replace(/^(?:the|to|use|take|make it) /, '').replace(/ (?:one|please)$/, '')));
      if (v) return answers(() => set([{ e, to: v.v }], { text }));
      if (answerTo(s) === 'back') return answers(() => ((choice = null), { answer: `Okay, it stays ${e.nameOf(read.get(e))}.` }));
    }
    if (offer && Date.now() - offer.at < CHOOSE_MS && since(topic) && answerTo(s) === 'keep') {
      const { name } = offer;
      return answers(() => ((offer = null), show(name)));
    }
    // “No, blue”, “make it green instead”: the same setting once more.
    const fix = since(topic) && last && Date.now() - last.at < 120e3 && /^(?:(?:no|nope|hm+|actually|sorry|wait|or)[\s,]+(?:rather |maybe |i mean(?:t)? |make it |let's take )?|(?:make|turn|set|change|switch) it (?:to |into )?|(?:i mean(?:t)?|rather|maybe|how about|what about|try) )(.+?)(?: (?:instead|please|then|rather|though))?$/.exec(s);
    const v = fix && value(last.e, fix[1]);
    return v && ('to' in v || last.e.order || last.e.kind === 'number') ? answers(() => set([{ e: last.e, ...v }], { text })) : null;
  }
  const EARLY = new Set(['narrate', 'guard', 'sounds']); // others hear something else in these sentences
  const usable = (text, { wasAsked = false, practice = false } = {}) => !practice && !wasAsked && !!text && text.length <= 240 && !agent.assistPrivate?.();
  talk.use({
    order: 4.5, all: true, brief: true, // after dictation, before each part that knows one of his settings and would take a half of the sentence
    match(text, about) {
      if (!usable(text, about)) return null;
      const next = following(text);
      if (next) return next;
      const w = meant(text), then = () => run(w, text);
      if (!w) return null;
      if (w.do === 'set') {
        const [one] = w.items, fresh = w.items.length === 1 && since(topic) && last?.e === one.e && !wish(flat(text));
        return w.items.length > 1 || fresh || EARLY.has(one.e.key) || (trying && isLook(one.e)) || one.e.risk(read.get(one.e), aim(one)) ? answers(then) : null;
      }
      if (w.do === 'look' && trying) return answers(then);
      if (w.do === 'undo' && w.e) return changer.all().some((c) => of(c, w.e)) ? answers(then) : null;
      if (w.do === 'undo') {
        const one = just() && changer.last();
        if (one && Date.now() - one.at < JUST_MS) return answers(then);
        // One “undo” more than there was to undo: it must not become a Ctrl+Z in their letter.
        return just() && Date.now() - emptied < JUST_MS ? answers(() => ((mine = talk.request), { answer: 'That was all that I changed just now.' })) : null;
      }
      if (w.do === 'redo') return just() && gone && Date.now() - gone.at < JUST_MS ? answers(then) : null;
      if (w.do === 'changed') return changer.last() && (just() || /\b(?:yourself|settings?|about you)\b/.test(flat(text))) ? answers(then) : null;
      return null;
    },
  });
  const aim = (w) => require('../self/steps').target(w.e, read.get(w.e), w, { windows: ctx.system?.textScale || 100 });
  talk.use({
    order: 6.55, all: true, brief: true, // after the parts that have always answered to single ones, before the PC’s own volume, brightness and programs
    match(text, about) {
      if (!usable(text, about)) return null;
      const w = meant(text);
      if (w?.do === 'step' && require('../learn/turn')(agent).later('page', text, about)) return null; // “back” in a lesson or a picture is a step there
      if (w) return !['undo', 'redo', 'changed'].includes(w.do) && (w.do !== 'monitor' || reach()) ? answers(() => run(w, text)) : null;
      // “Something for the evening”, out of nowhere: a film, a dinner or a look. The one thing that he has himself is offered.
      const may = !about?.running && Date.now() - (said.text === text ? before : said).at > AWHILE_MS && /^(?:i(?:'d)? (?:want|like|need) |give me |show me )?something\b/.test(flat(text)) && lookFor(flat(text), { about: true })?.name;
      return may ? answers(() => {
        topic = talk.request;
        offer = { name: may, at: Date.now() };
        return { answer: `Do you mean how I look? I have ${/^[aeiou]/i.test(LOOKS[may].name) ? 'an' : 'a'} ${LOOKS[may].name} look. For anything else, say a little more.`, acts: [press('Show it', { look: may })] };
      }) : null;
    },
  });

  // --- by a press --------------------------------------------------------------------------------------------------------------
  listen(() => windows().island, 'island:self', async (d) => {
    if (!d || typeof d !== 'object') return;
    const change = (id) => changer.all().find((c) => c.id === id);
    try {
      const told = d.keep ? trying && keep('') : d.back ? leave() : d.next ? trying && show(another(trying.shown), trying.shown) : typeof d.look === 'string' && Object.hasOwn(LOOKS, d.look) ? show(d.look)
        : typeof d.undo === 'string' ? change(d.undo) && (await back(change(d.undo))) : typeof d.redo === 'string' ? change(d.redo) && (await back(change(d.redo), { redo: true }))
          : Array.isArray(d.set) && (by(d.set[0])?.values.some((v) => v.v === d.set[1]) || (by(d.set[0])?.kind === 'switch' && typeof d.set[1] === 'boolean')) ? await set([{ e: by(d.set[0]), to: d.set[1] }])
            : Array.isArray(d.step) && by(d.step[0]) ? await stepped(by(d.step[0]), d.step[1] < 0 ? -1 : 1) : typeof d.open === 'string' ? (open(d.open), null) : null;
      if (told) tell(told);
    } catch (e) {
      console.error('Settings by a press:', e);
      talk.emit('caption', { kind: 'error', text: 'I couldn’t change that. Please try again.' });
    }
  });
  /** “Less” and “More” stay on the card, so that one can go on. */
  async function stepped(e, way) {
    const told = await set([{ e, by: way, deg: '' }]);
    return { ...told, acts: [press('Less', { step: [e.key, -1] }), press('More', { step: [e.key, 1] }), ...(told.acts || [])] };
  }

  // --- on his page --------------------------------------------------------------------------------------------------------------
  home.page('self', {
    /** What was changed by voice, newest first, for the line at the top of the settings. */
    changes: () => changer.all().slice(0, 5).map((c) => ({ id: c.id, at: c.at, text: cut(c.text), undone: !!c.undone, rows: changer.rows(c).slice(0, 6), more: Math.max(0, c.items.length - 6), now: changer.rows(c).length > 0 && c.items.every((i) => same(read.get(by(i.k)), i.now)) })),
    undo: async ({ id, redo } = {}) => {
      const c = changer.all().find((x) => x.id === id);
      if (!c) throw new Error('That is no longer in my history.');
      const told = await back(c, { redo: redo === true });
      return { answer: told.answer };
    },
  }, { of: 'settings' });
  const cut = (text = '') => (text.length > 60 ? `${text.slice(0, 58).trimEnd()}…` : text).replace(/[.!?]+$/, '');
  const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);

  /** Taken back by way of the history: “undo” a second time is still about him. */
  function step(s, how) {
    const got = changer.step(s, how);
    return got.act ? { act: async () => { await got.act(); changedNow(); emptied = Date.now(); } } : got;
  }
  const inside = { changer, moved, step, trying: () => trying, meant, set, who, where, which, speaksOf };
  require('../self/model').join(ctx, inside);
  return { inside };
};
