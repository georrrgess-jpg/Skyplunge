import { ICONS } from '../icons.js';

export async function mount(el,{call,on,ui}) {
  const {h,toast} = ui;
  let state = await call('view'), busy = false, left = false;
  el.classList.add('quick-page');
  const icon = (id) => ui.icon(...ICONS[id === 'play' ? 'desktopPlay' : id]);
  const section = (id,title,subtitle,...nodes) => h('section',{'data-guide':id,class:'deck-section'},
    h('h2',{},title),subtitle && h('p',{},subtitle),...nodes);
  const button = (label,id,action,cls='') => h('button',{type:'button',class:cls,'data-key':id,onclick:action},label);
  const note = h('div',{class:'deck-note',role:'status','aria-live':'polite','aria-atomic':'true'});
  const content = h('div',{class:'deck-content'});
  el.append(content,note);
  // Saves replace the whole preference record. Keep only the edits in the
  // queue and apply them to the last reply, even after a reset or rejection.
  const pending = [];
  const save = (change,word='Preferences saved on this PC.') => ({name:'save',value:{...state.prefs,...change},word});
  function request({name,value}) {
    const {prefs:p,pinned,tools} = state;
    if (name === 'set') return save(value);
    if (name === 'reset') return {name:'save',value:{},word:'Default choices restored.'};
    if (name === 'pin') return {name,value:!pinned,word:pinned ? 'Widget hidden.' : 'Desktop widget added.'};
    if (name === 'pick') {
      const selected = p.pins.includes(value);
      if (!selected && p.pins.length >= 8) return toast('Remove one shortcut first. The widget holds eight.');
      if (selected && p.pins.length === 1) return toast('Keep at least one shortcut.');
      return save({pins:selected ? p.pins.filter((x) => x !== value) : [...p.pins,value]});
    }
    if (name === 'move') {
      const {id,delta} = value;
      const pins = [...p.pins], index = pins.indexOf(id), to = index+delta;
      if (index < 0 || to < 0 || to >= pins.length) return;
      pins.splice(index,1);
      pins.splice(to,0,id);
      return save({pins},tools[id][0]+' is now shortcut '+(to+1)+'.');
    }
    return {name,value};
  }
  async function action(name,value) {
    if (left) return;
    const last = pending.at(-1);
    if (name === 'set' && last?.name === 'set') Object.assign(last.value,value);
    else if (name !== 'view' || last?.name !== 'view') pending.push({name,value});
    if (busy) return;
    busy = true;
    const before = state;
    let message, failed = false;
    try {
      while (pending.length && !left) {
        const job = request(pending.shift());
        if (!job) continue;
        if (job.word && !content.hasAttribute('aria-busy')) {
          content.setAttribute('aria-busy','true');
          note.textContent = 'Saving…';
        }
        try {
          const next = await call(job.name,job.value);
          if (left) return;
          if (!next && job.word) throw Error('I couldn’t save your choices.');
          if (next) state = next;
          if (job.word) message = job.word;
        } catch(e) {
          if (left) return;
          if (job.word) failed = true;
          // A failed settings write may include a private path.
          toast(job.name === 'save' ? 'I couldn’t save your choices.' : e.message);
        }
      }
    } finally {
      busy=false;
      content.removeAttribute('aria-busy');
    }
    if (left) return;
    if (state !== before || failed) render(before.prefs);
    if (state !== before) document.dispatchEvent(new CustomEvent('quick-options',{detail:state}));
    if (failed) note.textContent = 'Some changes weren’t saved. Check your choices and try again.';
    else if (message) note.textContent = message;
  }
  const flip = () => action('pin');
  const pin = button('','pin',flip,'btn'), widget = button('','widget',flip,'btn');
  const intro = h('p');
  const headline = h('header',{class:'deck-heading'},
    h('div',{},h('small',{},'EVERYDAY'),h('h1',{},'Desktop tools'),intro),pin);
  const launch = h('section',{'data-guide':'launch','aria-label':'Your shortcuts',class:'deck-grid'});
  const summary = h('summary'), others = h('div',{class:'deck-grid'});
  const all = h('details',{class:'deck-more'},summary,others);
  const choice = (label,key,items) => h('label',{class:'deck-choice'},label,
    h('select',{class:'input','data-key':key,onchange:(e) => action('set',{[key]:e.target.value})},
      items.map(([v,name]) => h('option',{value:v},name))));
  const toggle = (label,key) => h('label',{class:'deck-switch'},
    h('input',{type:'checkbox','data-key':key,onchange:(e) => action('set',{[key]:e.target.checked})}),label);
  const layout = section('setup','Reading & guidance','Press F11 for full screen or say “Open my dinner plan full screen”. Press Esc to return.',
    h('div',{class:'deck-options'},choice('Position','side',[['right','Right edge'],['left','Left edge']]),
      choice('Panel width','width',[['slim','Slim'],['regular','Regular'],['wide','Wide']]),
      choice('Text size','size',[['normal','Default'],['large','Large'],['largest','Extra large']])),
    h('div',{class:'deck-toggles'},toggle('Open in side panel','compact'),toggle('Keep panel on top','top'),
      toggle('Start guides automatically','auto'),toggle('Speak guide steps','voice'),toggle('Show voice tips','hints')),
    h('p',{class:'voice-tip'},'Say “guide me”, then “next step” or “take me there”. Use Alt + Down or Up to move, Alt + J to focus a control and Alt + R to hear a step.'));
  const picks = h('div',{class:'deck-pins'});
  const customize = section('pin','','Select a tool to add or remove it. Use ↑ to move it earlier, or Shift + Up or Down to reorder.',
    picks,h('div',{class:'deck-buttons'},widget,button('Restore defaults','reset',() => action('reset'),'btn quiet')));
  content.append(headline,launch,all,layout,customize);
  function render(previous) {
    const {prefs:p,pinned,tools} = state;
    intro.textContent = pinned ? 'Your shortcuts are on the desktop.' : 'Keep your favorite tools a click or a sentence away.';
    pin.textContent = widget.textContent = pinned ? 'Hide widget' : 'Add desktop widget';
    pin.classList.toggle('flow',!pinned);
    for (const field of layout.querySelectorAll('[data-key]')) {
      field[field.type === 'checkbox' ? 'checked' : 'value'] = p[field.dataset.key];
    }
    if (previous && previous.hints === p.hints && previous.pins.length === p.pins.length &&
      previous.pins.every((id,i) => id === p.pins[i])) return;
    const open = (id) => {
      const [title,example] = tools[id];
      const b = button([h('span',{class:'deck-sign'},icon(id)),h('span',{},h('b',{},title),
        p.hints && h('span',{class:'deck-phrase'},'“'+example+'”')),icon('next')],id,() => action('open',id),'deck-tool');
      b.dataset.area = id === 'shopping' ? 'dinner' : id;
      return b;
    };
    const remaining = Object.keys(tools).filter((id) => !p.pins.includes(id));
    const move = (id,delta) => action('move',{id,delta});
    const tiles = [...p.pins,...remaining].map((id) => {
      const [name] = tools[id];
      const n = p.pins.indexOf(id);
      const b = button([h('span',{},n<0 ? '+' : String(n+1)),name],'choose-'+id,() => action('pick',id),'deck-pin');
      b.setAttribute('aria-pressed',String(n>=0));
      b.setAttribute('aria-label',name+(n>=0 ? ', shortcut '+(n+1) : ''));
      if (n < 0) return b;
      const up = button('↑','earlier-'+id,()=>move(id,-1),'deck-earlier');
      up.title = 'Move '+name+' earlier';
      up.setAttribute('aria-label',up.title);
      up.setAttribute('aria-disabled',String(n===0));
      b.setAttribute('aria-keyshortcuts','Shift+ArrowUp Shift+ArrowDown');
      b.onkeydown = (e)=>{
        if (!e.shiftKey || e.altKey || e.ctrlKey || !['ArrowUp','ArrowDown'].includes(e.key)) return;
        e.preventDefault();
        move(id,e.key==='ArrowUp' ? -1 : 1);
      };
      return h('div',{class:'deck-picked'},b,up);
    });
    // Preserve native controls and the disclosure. Only replace shortcut
    // buttons, and only return focus if the focused button was replaced.
    const active = document.activeElement;
    const key = content.contains(active) && active.dataset.key;
    launch.replaceChildren(...p.pins.map(open));
    summary.textContent = 'All other tools · '+remaining.length;
    others.replaceChildren(...remaining.map(open));
    customize.querySelector('h2').textContent = 'Your shortcuts · '+p.pins.length+' / 8';
    picks.replaceChildren(...tiles);
    if (key && !active.isConnected) {
      const next = content.querySelector('[data-key="'+key+'"]') ||
        picks.querySelector('[data-key="'+key.replace(/^earlier-/,'choose-')+'"]');
      (others.contains(next) && !all.open ? summary : next)?.focus({preventScroll:true});
    }
  }
  on((data) => { if (data?.update) action('view'); });
  render();
  return () => {left=true;};
}
