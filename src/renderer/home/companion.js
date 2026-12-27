// The same protected Home page runs in either frame. The guide follows
// visible sections only. Its buttons never invoke the highlighted controls.
import { ICONS } from '../icons.js';

const targets = {
  camera:['.camera-source','.camera-picture, .camera-start'],
  guard:['.sg-state, .sg-line','.sg-model, .sg-packet, .sg-line input'],
  paperwork:['.pw-options, .pw-line','.pw-pair, .pw-sheet, .pw-foot, .pw-stack'],
  sidekick:['.sk-first, .sk-line','.sk-check, .sk-note'],
  translation:['.tr-language, .tr-pick, .tr-setup','.tr-actions, .tr-sample, .tr-note'],
  review:['.review-compose','.review-rows, .review-tools'],
  evidence:['.ev-fields, .ev-pitch, .ev-line','.ev-list, .ev-check, .ev-mini'],
  play:['.play-preview','.play-hint, .play-copy'],
};
export function desktopPanel({ enabled,room,ask,ui,go }) {
  if (!enabled) return {visit(){},command(){}};
  const {h,toast} = ui;
  const rail = h('section',{id:'toolrail',hidden:true,'aria-label':'Desktop view and step guide'});
  room.prepend(rail);
  const call = (action,data) => ask('quick',action,data);
  const icon = (key) => ui.icon(...ICONS[key]);
  let current, observed, marked, step, open = false, timer;
  const dialog = () => !!document.querySelector('dialog[open]');
  const unmark = () => {
    marked?.classList.remove('guide-target');
    marked = null;
  };
  function button(id,name,sign,act,pressed) {
    const keys = {previous:'Alt+ArrowUp',next:'Alt+ArrowDown',repeat:'Alt+R',jump:'Alt+J',guide:open ? 'Alt+G' : undefined};
    return h('button',{class:'tool-key','data-toolkey':id,type:'button',title:name,'aria-label':name,
      'aria-keyshortcuts':keys[id],
      'aria-pressed':pressed === undefined ? undefined : String(pressed),onclick:act},icon(sign),h('span',{},name));
  }
  function sections() {
    const {el,name,guide} = current;
    return Object.entries(guide).flatMap(([key,[title,body]],i) => {
      const selector = targets[name]?.[i] || '[data-guide~="'+key+'"]';
      const node = [...el.querySelectorAll(selector)].find((e) => e.getClientRects().length && !e.closest('[hidden]')) ||
        (targets[name] && el.querySelector(i ? '.card:last-of-type, p' : 'h1'));
      return node ? [{key,title,body,node}] : [];
    });
  }
  function size() {
    room.style.setProperty('--tools-clearance',rail.hidden ? '0px' : rail.offsetHeight+20+'px');
  }
  // The guide wraps differently on a side panel, in full screen and when the
  // fonts arrive. Keep its title from covering the focused step after reflow.
  // As soon as the keyboard moves into the page, leave scrolling to the user.
  const reflow = new ResizeObserver(() => {
    size();
    if (!marked?.isConnected || !rail.contains(document.activeElement)) return;
    const box = marked.getBoundingClientRect(), edge = rail.getBoundingClientRect().bottom;
    if (box.top < edge && box.bottom > edge) room.scrollTop += box.top - edge - 14;
  });
  reflow.observe(rail);
  function narrate(key) {
    call('narrate',key).catch((e) => { if (key) toast(e.message); });
  }
  function paint({scroll=false,read=false,focus}={}) {
    if (!current?.guide) return;
    const {name,prefs,docked,el} = current;
    const cooking = el.dataset.cooking === 'true';
    const old = rail.contains(document.activeElement) && document.activeElement.dataset.toolkey;
    rail.hidden = false;
    document.body.classList.toggle('toolbox',docked);
    room.dataset.readSize = prefs.size;
    room.dataset.tips = prefs.hints ? 'on' : 'off';
    room.dataset.spoken = prefs.voice ? 'on' : 'off';
    if (cooking) open = false;
    unmark();
    const full = button('dock',docked ? 'Full window' : 'Side panel','panelRight',async () => {
      const view = current;
      try {
        const update = await call('dock',!docked);
        if (view === current) {Object.assign(current,update); paint({focus:'dock'});}
      } catch(e) {toast(e.message);}
    });
    const head = h('div',{class:'tool-keys'},
      name !== 'quick' && button('shortcuts','Desktop tools','quick',() => navigate('quick')),
      full,
      !cooking && button('guide',open ? 'End guide' : 'Guide me','toolGuide',() => move(open ? 'end' : 'guide'),open));
    rail.replaceChildren(head);
    if (open) {
      const steps = sections();
      const n = Math.max(0,steps.findIndex((s) => s.key === step));
      const active = steps[n];
      if (!active) { open = false; return paint(); }
      step = active.key;
      marked = active.node;
      marked.classList.add('guide-target');
      const prior = button('previous','Back','back',() => move('previous'));
      prior.disabled = !n;
      const last = n === steps.length-1;
      const next = button('next',last ? 'Done' : 'Next',last ? 'check' : 'next',() => move(last ? 'end' : 'next'));
      const talk = button('repeat','Read step','sound',() => move('repeat'));
      const jump = button('jump','Go to step','open',focusStep);
      const line = h('div',{class:'tool-explain',role:'status','aria-live':'polite','aria-atomic':'true'},
        h('b',{},h('span',{},(n+1)+' / '+steps.length),active.title),h('p',{},active.body));
      rail.append(h('div',{class:'tool-step'},line,h('div',{class:'tool-nav'},talk,jump,prior,next)));
      if (read && !dialog()) narrate(step);
    }
    size();
    if (focus || old) {
      const key = rail.querySelector('[data-toolkey="'+(focus || old)+'"]:enabled') || rail.querySelector('[data-toolkey="guide"]');
      key?.focus({preventScroll:true});
    }
    if (scroll && marked) {
      const aim = marked;
      requestAnimationFrame(() => {
        if (marked !== aim || !aim.isConnected) return;
        size();
        const top = aim.getBoundingClientRect().top-room.getBoundingClientRect().top+room.scrollTop-rail.offsetHeight-22;
        room.scrollTop = Math.max(0,top);
      });
    }
  }
  function focusStep() {
    if (!open || !marked?.isConnected || dialog()) return;
    const controls = 'button:enabled,input:enabled,select:enabled,textarea:enabled,a[href],summary,[tabindex="0"]';
    const to = marked.matches(controls) ? marked : [...marked.querySelectorAll(controls)].find((e) => e.getClientRects().length) || marked;
    if (!to.matches(controls) && !to.hasAttribute('tabindex')) to.tabIndex = -1;
    to.focus({preventScroll:true});
    to.scrollIntoView({block:'nearest'});
  }
  function move(how) {
    if (!current || dialog()) return;
    if (how === 'focus') return focusStep();
    const steps = sections();
    if (how === 'end' || how === 'next' && open && step === steps.at(-1)?.key) {
      open=false; step=null; narrate(null);
      paint({focus:'guide'});
      return;
    }
    const i = open ? steps.findIndex((s) => s.key === step) : -1;
    step = steps[Math.max(0,i+(how==='next' ? 1 : how==='previous' ? -1 : 0))]?.key;
    open = true;
    paint({scroll:true,read:current.prefs.voice || how==='repeat',focus:how==='guide' ? 'next' : undefined});
  }
  // A desktop shortcut can arrive while the user is editing a private page.
  // Track the edited control itself, never a copy of its value.
  const edited = new WeakSet();
  room.addEventListener('input',(event) => {
    // Groceries are saved on each check. The pantry comparison filter is
    // local to this visit. Neither one represents unfinished form input.
    if (event.target.closest('.dinner-shopping,.dinner-pantry')) return;
    if (event.target.matches('.daily-field :is(input,select,textarea),.daily-tick input')) edited.add(event.target);
  });
  function navigate(name) {
    const view = current;
    const cancel = () => call('cancel',name).catch(()=>{});
    if (dialog()) return cancel();
    const table = view?.name === 'finish' && view.el.dataset.working === 'true';
    const dirty = view && [...view.el.querySelectorAll('input,select,textarea')].some((node)=>edited.has(node));
    if (!dirty && !table) return go(name);
    ui.dialog({title:'Leave this page?',immediate:true,
      text:table ? 'This working table only lives on this page. Copy or save your results before leaving.' : 'You have unsaved changes. Leaving now will discard them.',
      acts:(close)=>ui.acts({other:ui.button('Stay here',()=>close()),main:ui.button('Leave page',()=>close(true))}),
      onclose:(leave)=>leave && view === current ? go(name) : cancel()});
  }
  function command({page,request,status,navigate:destination}={}) {
    if (destination) return navigate(destination);
    if (!current || current.name !== page || !current.guide || dialog()) return;
    if (status) Object.assign(current,status);
    const act = request?.act;
    if (!act || ['side','full','show'].includes(act)) return paint();
    if (['guide','next','previous','repeat','end','focus'].includes(act) && current.el.dataset.cooking !== 'true') return move(act);
    if (open) { open=false; step=null; narrate(null); }
    paint();
    for (const fn of current.ears) fn({quick:request});
  }
  function visit(name,el,ears) {
    observed?.disconnect();
    if (current?.el) reflow.unobserve(current.el);
    clearTimeout(timer);
    unmark();
    open = false;
    step = null;
    rail.hidden = true;
    rail.replaceChildren();
    size();
    delete room.dataset.readSize;
    delete room.dataset.tips;
    delete room.dataset.spoken;
    const view = current = {name,el,ears};
    call('arrive',name).then((data) => {
      if (current !== view) return;
      if (!data?.guide) {document.body.classList.remove('toolbox'); return;}
      Object.assign(current,data);
      paint();
      reflow.observe(el);
      observed = new MutationObserver(() => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (current !== view || dialog()) return;
          const cooking = el.dataset.cooking === 'true';
          const changedMode = cooking === !!rail.querySelector('[data-toolkey="guide"]');
          if (!open) { if (changedMode) paint(); return; }
          const next = sections().find((s)=>s.key === step);
          if (next?.node !== marked || changedMode)
            paint({scroll:!next,read:!next && current.prefs.voice && document.hasFocus()});
        },45);
      });
      observed.observe(el,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','data-cooking','data-guide']});
      if (data.request && data.request.act !== 'show') command({page:name,request:data.request});
      else if (data.prefs.auto && name !== 'quick') move('guide');
    }).catch((e) => { if (current === view) toast(e.message); });
  }
  document.addEventListener('quick-options',(event) => {
    if (current?.name === 'quick' && current.guide) {Object.assign(current,event.detail);paint();}
  });
  document.addEventListener('keydown',(e) => {
    if (!open || dialog() || e.defaultPrevented || !e.altKey || e.ctrlKey || e.metaKey) return;
    const action = {ArrowUp:'previous',ArrowDown:'next',KeyR:'repeat',KeyG:'end',KeyJ:'focus'}[e.code];
    if (action) { e.preventDefault(); move(action); }
  });
  return {visit,command};
}
