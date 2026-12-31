'use strict';
// Bob's window as a panel at the edge of the screen, the words of its guide, the card with tools on the desktop, and what is
// said about all of them.
const { preferences, tools, available, command, target, shoppingTitle } = require('../daily/desktop');
const { guideFor } = require('../daily/guide');
const { wayfinding, pages } = require('../daily/wayfinder');

module.exports = (ctx) => {
  const {home,settings,talk,speaker} = ctx;
  let current = '', owner, pending, speaking = false;
  let pageName = '', guiding = false, lent = false; // lent: the panel came with a tool, and goes with it
  /** The tools on the desktop are the ones that they pinned; until then, those that were chosen for it earlier. */
  const prefs = () => {
    const own = preferences(settings.get('desktopTools')), pinned = (settings.get('styleKit')?.pins || []).filter((id) => Object.hasOwn(tools, id));
    return { ...own, pins: pinned.length ? pinned.slice(0, 8) : own.pins };
  };
  const active = () => owner && owner === home.window() && !owner.isDestroyed?.() ? current : '';
  const inFront = (win) => !!win && !win.isDestroyed?.() && win.isVisible?.() && win.isFocused?.() && !win.isMinimized?.();
  const foreground = () => pageName && owner === home.window() && inFront(owner);
  const guide = () => guideFor(pageName, pages[pageName]?.[0] || tools[pageName]?.[0]);
  const store = () => ctx.parts.widgets?.inside?.store;
  const widget = () => store()?.items.find((w) => w.kind === 'quick' && w.key === 'desktop-tools');
  function pin(on,options=prefs()) {
    const list = store(), w = widget();
    if (!list) throw Error('Desktop widgets are unavailable.');
    const data = { pins:options.pins };
    if (w) list.edit(w.id,{open:on,folded:false,tucked:false,data});
    else if (on && !list.add({kind:'quick',key:'desktop-tools',title:'My tools',data})) throw Error('Make room by closing a widget first.');
  }
  function status() {
    return {prefs:prefs(),pinned:!!widget()?.open,docked:!!home.docked?.(),tools};
  }
  // Relinquish the shared voice as soon as another speaker takes over.
  const events = ['silence','audio','windows'];
  function release() {
    speaking = false;
    for (const name of events) speaker?.off?.(name,release);
  }
  function stop() {
    if (!speaking) return;
    release();
    if (speaker?.byWindows !== false) speaker?.stop?.();
  }
  /** At the user's word: then it stays until they say otherwise. */
  const dock = (on) => {
    lent = false;
    home.dock?.(on ? prefs() : null);
  };
  function launchFrame({frame}={}) {
    if (frame === 'screen') return home.fullScreen(true);
    if (frame === 'side' || frame === 'full') return dock(frame === 'side');
    if (home.isFullScreen?.()) return;
    const options = prefs();
    if (options.compact === !!home.docked?.()) return;
    lent = options.compact;
    home.dock?.(options.compact ? options : null);
  }
  function show(page,action={act:'show'}) {
    if (!available(page)) return;
    const name = target(page), request = page === 'shopping' ? {act:'shopping'} : action;
    if (!pending && active() === name) {
      home.open();
      if (request.act === 'show' || request.frame) launchFrame(request);
      // A bare show normally just restores the window. While cooking, make
      // “show my meal plan” return to the actual week on the same page.
      const week = name === 'dinner' && request.act === 'show';
      home.tell('quick-control',{page:name,request:week ? {...request,act:'plan'} : request,status:status()});
    } else if (active()) {
      // Let the current page protect unsaved fields and any open review.
      home.open();
      pending = {win:owner,name,request,until:Date.now()+12000};
      home.tell('quick-control',{navigate:name});
    } else {
      home.open(name);
      pending = {win:home.window(),name,request,until:Date.now()+12000};
    }
  }
  const requireFocus = () => { if (!foreground()) throw Error('Bring my window to the front first.'); };
  home.page('quick',{
    arrive(page) {
      stop();
      if (owner !== home.window()) {
        owner = home.window();
        owner?.once?.('closed',stop);
      }
      pageName = typeof page === 'string' && page !== 'welcome' ? page : '';
      guiding = false;
      current = available(page) ? page : '';
      const visit = pending?.win === owner && pending?.until > Date.now() ? pending : null;
      // A different first page may finish mounting before Home hands over
      // the queued destination. Preserve only that window's pending request.
      pending = visit && visit.name !== current && home.starting?.(visit.name) ? visit : null;
      const request = visit?.name === current ? visit.request : null;
      if (!pageName) return null;
      if (!current) {
        if (lent && home.docked?.()) home.dock(null);
        lent = false;
        return { ...status(), guide: guide(), request: null };
      }
      if (request) {
        launchFrame(request);
        home.open();
      }
      return {...status(),guide:guide(),tool:true,request};
    },
    guiding(value) { guiding = value === true && owner === home.window() && !!pageName; },
    view:status,
    cancel(name) {
      if (pending?.win === owner && pending?.name === name) pending = null;
    },
    open(page) { requireFocus(); show(page); },
    dock(on) {
      requireFocus();
      dock(on);
      return status();
    },
    save(data) {
      requireFocus();
      const old = prefs(), options = preferences({ ...data, pins: preferences(settings.get('desktopTools')).pins });
      settings.set({desktopTools:options}, { strict:true });
      if (!options.voice) stop();
      if (home.docked?.() && ['side','width','top'].some((key) => old[key] !== options[key])) home.dock(options);
      return status();
    },
    pin(on) { requireFocus(); pin(on === true); return status(); },
    narrate(key) {
      requireFocus();
      stop();
      const words = guide();
      if (!key || typeof key !== 'string' || !Object.hasOwn(words,key)) return;
      if (!speaker || speaker.mode() === 'off' || speaker.muted?.()) throw Error('My voice is off, so I can’t read it aloud.');
      speaker.say(words[key].join('. '),{as:'windows'});
      speaking = true;
      for (const event of events) speaker.once?.(event,release);
    },
  });
  // Scoped commands never click a button or consent on the user's behalf.
  // Suggestions, scripts and held/rephrased requests have no direct source.
  talk.daily ||= {};
  function navigate(text, source) {
    const win = home.window(), here = owner === win && inFront(win) && pageName;
    const action = wayfinding(text, here, guiding);
    if (!here && action && require('../features').helpFor(text)) return;
    if (!action || (action.page && home.pages && !home.pages().includes(action.page) && action.page !== 'tasks')) return;
    return { care: 'soon', run() {
      if (!['typed','spoken'].includes(source)) return { answer: 'Ask me directly to navigate my window.', voice: '' };
      if (action.tip) {
        if (!here || win !== home.window() || !inFront(win) || here !== pageName) return { answer: 'Bring my window back to the front first.', voice: '' };
        // Who asked aloud hears the steps too, unless they turned that off.
        const aloud = action.tip === 'tour' && source === 'spoken' && prefs().voice;
        home.tell('home', { orient: aloud ? { ...action, aloud } : action, here });
        return true;
      }
      if (action.style) {
        if (win && owner === win && pageName) {
          home.open();
          home.tell('home', { orient: action });
        } else home.open('start#personalize-' + action.style);
        return { answer: 'Personalize Bob · ' + action.style, voice: '' };
      }
      home.open(action.page);
      return { answer: pages[action.page][0], voice: '' };
    } };
  }
  talk.desktopCommand = (text,source) => {
    if (talk.asked || talk.agent?.approval) return;
    const win = home.window();
    const here = inFront(win) ? active() || (owner === win && pageName) || 'home' : '';
    const intent = command(text,here);
    if (!intent) return navigate(text, source);
    return {care:'soon',run:() => {
      if (source !== 'typed' && source !== 'spoken') return {answer:'Ask me directly for that.',voice:''};
      if (intent.act === 'guide' && source === 'typed') intent.quiet = true; // who types reads it, too
      const {act,page} = intent;
      if (act === 'shopping' && here !== 'dinner' && !intent.frame) {
        // Include hidden lists. Use the widget's normal show action so the
        // original checks, undo and follow-ups such as “add eggs” still work.
        const title = shoppingTitle(text);
        const lists = title && store()?.items.filter((w) => w.kind === 'list' && w.title.toLowerCase() === title);
        const asked = lists?.length === 1 && /^(?:so |and )?(?:what|read|tell me)\b/i.test(text.trim()) && ctx.parts.hand?.all('list').find((e) => e.id === lists[0].id);
        if (asked) return asked.can.ask().then((answer) => ({ answer })); // they want to hear it, the card says it as well
        if (lists?.length === 1) return ctx.parts.widgets.inside.skill.act({act:'show',ids:[lists[0].id]});
      }
      if (act === 'openScreen') {
        home.open();
        return {answer:home.fullScreen(true) ? 'Full screen' : 'I couldn’t change the window size.',voice:''};
      }
      if (['screen','restore','toggleScreen'].includes(act)) {
        if (home.window() !== win || !inFront(win)) return {answer:'Bring my window to the front first.',voice:''};
        const on = act === 'toggleScreen' ? !home.isFullScreen() : act === 'screen';
        const changed = home.fullScreen(on);
        return {answer:changed !== on ? 'I couldn’t change the window size.' : on ? 'Full screen' : 'Window restored',voice:''};
      }
      if (act === 'pin' || act === 'unpin') {
        pin(act === 'pin');
        return {answer:act === 'pin' ? 'Your tools are on your desktop.' : 'Your tools are off your desktop.'};
      }
      if (page === 'quick') home.open('settings#s-panel');
      else if (page) show(page,intent);
      else if (here && here !== 'home' && foreground()) {
        if (act === 'hide') { stop(); owner.minimize(); }
        else {
          if (act === 'side' || act === 'full') dock(act === 'side');
          home.tell('quick-control',{page:here,request:intent,status:status()});
        }
      }
      return {answer:page ? (page === 'quick' ? 'Side panel settings' : tools[page][0]) : 'On screen',voice:''};
    }};
  };
  ctx.onSettings?.(() => { // what was pinned shows on the desktop too
    const w = widget(), {pins} = prefs();
    if (w && String(w.data.pins) !== String(pins)) store().edit(w.id,{data:{pins}});
  });
  ctx.onQuit?.(() => {stop(); pending = owner = null;});
  return {show,pin,options:prefs};
};
