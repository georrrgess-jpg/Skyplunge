import { ICONS } from '../icons.js';

export async function mount(el,{call,on,ui}) {
  const {h,toast} = ui;
  let state = await call('view'), busy = false, left = false;
  el.classList.add('quick-page');
  const icon = (id) => ui.icon(...ICONS[id === 'play' ? 'desktopPlay' : id]);
  const section = (id,title,subtitle,...nodes) => h('section',{'data-guide':id,class:'deck-section'},
    h('h2',{},title),subtitle && h('p',{},subtitle),...nodes);
  const button = (label,id,action,cls='') => h('button',{type:'button',class:cls,'data-key':id,onclick:action},label);
  const note = h('div',{class:'deck-note',role:'status','aria-live':'polite'});
  const content = h('div',{class:'deck-content'});
  el.append(content,note);
  async function action(name,value,word='') {
    if (left || busy) return;
    busy = true;
    const back = document.activeElement?.closest('[data-key]')?.dataset.key;
    try {
      const next = await call(name,value);
      if (!next || left) return;
      state = next;
      render();
      document.dispatchEvent(new CustomEvent('quick-options',{detail:state}));
      if (back) content.querySelector('[data-key="'+back+'"]')?.focus({preventScroll:true});
      note.textContent = word;
    } catch(e) {toast(e.message);}
    finally {busy=false;}
  }
  const set = (change) => action('save',{...state.prefs,...change},'Preferences saved on this PC.');
  function render() {
    const {prefs:p,pinned,tools} = state;
    const flip = () => action('pin',!pinned,pinned ? 'Widget hidden.' : 'Desktop widget added.');
    const headline = h('header',{class:'deck-heading'},
      h('div',{},h('small',{},'EVERYDAY'),h('h1',{},'Desktop tools'),
        h('p',{},pinned ? 'Your shortcuts are on the desktop.' : 'Keep your favorite tools a click or a sentence away.')),
      button(pinned ? 'Hide widget' : 'Add desktop widget','pin',flip,'btn '+(pinned ? '' : 'flow')));
    const open = (id) => {
      const [title,example] = tools[id];
      const b = button([h('span',{class:'deck-sign'},icon(id)),h('span',{},h('b',{},title),
        p.hints && h('span',{class:'deck-phrase'},'“'+example+'”')),icon('next')],id,() => action('open',id),'deck-tool');
      b.dataset.area = id === 'shopping' ? 'dinner' : id;
      return b;
    };
    const launch = h('section',{'data-guide':'launch','aria-label':'Your shortcuts',class:'deck-grid'},p.pins.map(open));
    const remaining = Object.keys(tools).filter((id) => !p.pins.includes(id));
    const all = h('details',{class:'deck-more'},h('summary',{},'All other tools · '+remaining.length),h('div',{class:'deck-grid'},remaining.map(open)));
    const choice = (label,key,items) => {
      const field = h('select',{class:'input','data-key':key,onchange:(e) => set({[key]:e.target.value})},
        items.map(([v,name]) => h('option',{value:v},name)));
      field.value=p[key];
      return h('label',{class:'deck-choice'},label,field);
    };
    const toggle = (label,key) => h('label',{class:'deck-switch'},
      h('input',{type:'checkbox',checked:p[key],'data-key':key,onchange:(e) => set({[key]:e.target.checked})}),label);
    const layout = section('setup','Reading & guidance','These choices apply when you open a tool by voice or from the widget.',
      h('div',{class:'deck-options'},choice('Position','side',[['right','Right edge'],['left','Left edge']]),
        choice('Panel width','width',[['slim','Slim'],['regular','Regular'],['wide','Wide']]),
        choice('Text size','size',[['normal','Default'],['large','Large'],['largest','Extra large']])),
      h('div',{class:'deck-toggles'},toggle('Open in side panel','compact'),toggle('Keep panel on top','top'),
        toggle('Start guides automatically','auto'),toggle('Speak guide steps','voice'),toggle('Show voice tips','hints')),
      h('p',{class:'voice-tip'},'Say “guide me”, then “next step” or “take me there”. Use Alt + Down or Up to move, Alt + J to focus a control and Alt + R to hear a step.'));
    function pick(id) {
      const selected = p.pins.includes(id);
      if (!selected && p.pins.length >= 8) return toast('Remove one shortcut first. The widget holds eight.');
      if (selected && p.pins.length === 1) return toast('Keep at least one shortcut.');
      const pins = selected ? p.pins.filter((x) => x !== id) : [...p.pins,id];
      set({pins});
    }
    function move(id,delta) {
      const pins = [...p.pins], index = pins.indexOf(id), to = index+delta;
      if (index < 0 || to < 0 || to >= pins.length) return;
      pins.splice(index,1);
      pins.splice(to,0,id);
      action('save',{...p,pins},tools[id][0]+' is now shortcut '+(to+1)+'.');
    }
    const tiles = [...p.pins,...remaining].map((id) => {
      const [name] = tools[id];
      const n = p.pins.indexOf(id);
      const b = button([h('span',{},n<0 ? '+' : String(n+1)),name],'choose-'+id,() => pick(id),'deck-pin');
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
    const customize = section('pin','Your shortcuts · '+p.pins.length+' / 8','Select a tool to add or remove it. Use ↑ to move it earlier, or Shift + Up or Down to reorder.',
      h('div',{class:'deck-pins'},tiles),
      h('div',{class:'deck-buttons'},button(pinned ? 'Hide widget' : 'Add desktop widget','widget',flip,'btn'),
        button('Restore defaults','reset',() => action('save',{},'Default choices restored.'),'btn quiet')));
    content.replaceChildren(headline,launch,all,layout,customize);
  }
  on((data) => { if (data?.update) action('view'); });
  render();
  return () => {left=true;};
}
