'use strict';
const { preferences, tools, available, command, target } = require('../daily/desktop');
const guides = require('../daily/guide');

module.exports = (ctx) => {
  const {home,settings,talk,speaker} = ctx;
  let current = '', owner, pending, speaking = false;
  const prefs = () => preferences(settings.get('desktopTools'));
  const active = () => owner && owner === home.window() && !owner.isDestroyed?.() ? current : '';
  const foreground = () => active() && owner.isVisible() && owner.isFocused() && !owner.isMinimized?.();
  const store = () => ctx.parts.widgets?.inside?.store;
  const widget = () => store()?.items.find((w) => w.kind === 'quick' && w.key === 'desktop-tools');
  function pin(on,options=prefs()) {
    const list = store(), w = widget();
    if (!list) throw Error('Desktop widgets are unavailable.');
    const data = { pins:options.pins };
    if (w) list.edit(w.id,{open:on,folded:false,tucked:false,data});
    else if (on && !list.add({kind:'quick',key:'desktop-tools',title:'Desktop tools',data})) throw Error('Make room by closing a widget first.');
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
  function launchFrame() {
    const options = prefs();
    if (options.compact !== !!home.docked?.()) home.dock?.(options.compact ? options : null);
  }
  function show(page,action={act:'show'}) {
    if (!available(page)) return;
    const name = target(page), request = page === 'shopping' ? {act:'shopping'} : action;
    if (!pending && active() === name) {
      home.open();
      if (request.act === 'show') launchFrame();
      home.tell('quick-control',{page:name,request,status:status()});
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
  const requireFocus = () => { if (!foreground()) throw Error('Bring Bob’s window to the front first.'); };
  home.page('quick',{
    arrive(page) {
      stop();
      if (owner !== home.window()) {
        owner = home.window();
        owner?.once?.('closed',stop);
      }
      current = available(page) ? page : '';
      const visit = pending;
      pending = null;
      const request = visit && visit.win === owner && visit.name === current && visit.until > Date.now() ? visit.request : null;
      if (!current) {
        if (home.docked?.()) home.dock(null);
        return null;
      }
      if (request) {
        launchFrame();
        home.open();
      }
      return {...status(),guide:guides[current],request};
    },
    view:status,
    cancel(name) {
      if (pending?.win === owner && pending?.name === name) pending = null;
    },
    open(page) { requireFocus(); show(page); },
    dock(on) {
      requireFocus();
      home.dock?.(on ? prefs() : null);
      return status();
    },
    save(data) {
      requireFocus();
      if (current !== 'quick') throw Error('Open Desktop tools to change these settings.');
      const options = preferences(data);
      settings.set({desktopTools:options});
      if (!options.voice) stop();
      if (home.docked?.()) home.dock(options.compact ? options : null);
      if (widget()) store().edit(widget().id,{data:{pins:options.pins}});
      return status();
    },
    pin(on) { requireFocus(); pin(on === true); return status(); },
    narrate(key) {
      requireFocus();
      stop();
      if (!key || typeof key !== 'string' || !Object.hasOwn(guides[current] || {},key)) return;
      if (!speaker || speaker.mode() === 'off' || speaker.muted?.()) throw Error('Bob’s voice is off or muted. You can still follow the highlighted steps.');
      speaker.say(guides[current][key].join('. '),{as:'windows'});
      speaking = true;
      for (const event of events) speaker.once?.(event,release);
    },
  });
  // Scoped commands never click a button or consent on the user's behalf.
  // Suggestions, scripts and held/rephrased requests have no direct source.
  talk.daily ||= {};
  talk.desktopCommand = (text,source) => {
    if (talk.asked || talk.agent?.approval) return;
    const here = foreground() ? current : '';
    const intent = command(text,here);
    if (!intent) return;
    return {care:'soon',run:() => {
      if (source !== 'typed' && source !== 'spoken') return {answer:'Ask me directly or choose Desktop tools in Bob’s window.',voice:''};
      const {act,page} = intent;
      if (act === 'pin' || act === 'unpin') {
        pin(act === 'pin');
        if (active() === 'quick') home.tell('quick',{update:true});
        return {answer:act === 'pin' ? 'Desktop tools is on your screen.' : 'Desktop tools is hidden.'};
      }
      if (page) show(page,intent);
      else if (here && active() === here && foreground()) {
        if (act === 'hide') { stop(); owner.minimize(); }
        else {
          if (act === 'side' || act === 'full') home.dock?.(act === 'side' ? prefs() : null);
          home.tell('quick-control',{page:here,request:intent,status:status()});
        }
      }
      return {answer:page ? (page === 'quick' ? 'Desktop tools' : tools[page][0]) : 'On screen',voice:''};
    }};
  };
  ctx.onQuit?.(() => {stop(); pending = owner = null;});
  return {show,pin,options:prefs};
};
