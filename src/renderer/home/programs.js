// Program guides. This protected visit shows one build at a time. No program
// control or user-supplied label ever becomes HTML or an executable command.
export async function mount(el, { call,on,ui }) {
  const { h,icon } = ui, id = await call('enter');
  const ask = (name,data) => call(name,{ id,data });
  let state = await ask('view'), tab = 'Map', filter = '', category = 'All', closed = false, busy = false, seq = 0;
  const box = (cls,...kids) => h('div',{ class:'pg-' + cls },...kids);
  const p = (text) => h('p',{},text);
  const lead = (title,sub) => box('lead',h('strong',{},title),sub && p(sub));
  const h2 = (s) => h('h2',{},s);
  const btn = (text,onclick,cls = 'btn',disabled = false) => h('button',{ type:'button',class:cls,onclick,disabled },text);
  const tag = (text) => h('span',{ class:'pg-tag' },text);
  const input = (name,placeholder,value = '',maxLength = 100) => h('input',{ name,class:'input',placeholder,value,maxLength,autocomplete:'off',spellcheck:false });
  const wrap = (label,field) => h('label',{ class:'pg-field' },label,field);
  const key = (s) => h('kbd',{},s);
  const readable = (g) => g.exe.charAt(0).toUpperCase() + g.exe.slice(1);
  const note = h('div',{ class:'pg-note',role:'status','aria-live':'polite' });
  const alert = (s) => { if (!closed) note.textContent = s; };
  const fail = (e) => alert(e.message || 'Try opening Program guides again.');
  const head = box('head'), body = box('body'), actions = box('actions');
  el.classList.add('programs-page');
  el.append(head,actions,note,body);
  function details(extra = {}) { return { revision:state.revision,guide:state.guide?.id,...extra }; }
  async function run(name,data) {
    if (busy || closed) return;
    const n = ++seq;
    busy = true;
    try {
      const next = await ask(name,details(data));
      if (closed || seq !== n) return;
      state = next;
      if (name === 'choose' || name === 'remove') { tab = 'Map'; filter = ''; category = 'All'; }
      render();
    } catch (e) { fail(e); }
    finally { busy = false; }
  }
  const edit = (change) => run('edit',{ change });
  function toggle(title,text,checked,name) {
    const control = h('input',{type:'checkbox',name,checked});
    return { control,view:h('label',{class:'pg-toggle'},lead(title,text),control) };
  }
  function automatic() {
    const auto = toggle('Learn unfamiliar programs automatically','Only while Bob is working in a program for you. Reads control labels and repairs missing steps. No background recording.',state.automatic,'automatic');
    auto.control.disabled = state.broken || !!state.task;
    auto.control.onchange = () => run('auto',{enabled:auto.control.checked});
    return auto.view;
  }
  const shield = () => icon('M12 2 4 5v6c0 5 3 9 8 11 5-2 8-6 8-11V5z','m8 12 3 3 5-6');
  const mapIcon = () => icon('M4 4h6v5H4zM14 15h6v5h-6zM7 9v6a2 2 0 0 0 2 2h5','M14 6h6m-3-3v6');
  function welcome() {
    return box('welcome',h2('Your first guide'),
      box('steps',[
        ['01','Read the screen','Bob looks for menus, toolbars, field labels and shortcuts, including matches in installed plain text help.'],
        ['02','Explore safely','Choose an empty file or test account. You decide if Bob can open safe menus, tabs and help panels.'],
        ['03','Teach your terms','Add up to five meanings and three jobs. Each version gets its own guide.'],
      ].map(([n,title,text]) => box('step',tag(n),lead(title,text)))),
      box('panel',automatic()),
      box('safe',shield(),p('Guides are encrypted on this PC. Private, browser and administrator windows are skipped. Standard matching controls may go to the model with a request. Other details need your permission.')));
  }
  function explore(g) {
    const practice = h('select',{ name:'practice',class:'input' },[['empty','I have an empty file open'],['test','I’m in a test account'],['current','I’ve checked my current window']]
      .map(([value,s]) => h('option',{ value },s)));
    const consent = toggle('Allow one exploration','I’ve prepared the window. Bob may open recognized menus, tabs and shortcut panels, then dismiss them or restore the original tab.',false,'confirm');
    const start = btn('Explore once',() => run('start',{kind:'explore',practice:practice.value,confirm:consent.control.checked}),'btn main',true);
    consent.control.onchange = () => { start.disabled = !consent.control.checked || !state.enabled; };
    return box('panel',h2('Explore ' + readable(g)),p('Prepare the program yourself. Bob won’t create a file, sign in or change accounts. After starting, switch to that version within 12 seconds.'),
      wrap('Where will you practice?',practice),consent.view,
      box('safe',shield(),p('Moving the mouse or typing stops the tour. Bob leaves unexpected dialogs for you to check. Say “Stop learning this program” to cancel.')),
      box('row',start,btn('Back to map',() => { tab = 'Map'; render(); },'btn quiet')));
  }
  const usable = (r) => !r.hidden && !r.risk && !r.stale;
  function rowCard(g,r) {
    const row = h('details',{class:'pg-control'});
    const meaning = g.terms.find((t) => t.id === r.id)?.text || r.edit || r.hint;
    const route = [r.window,...r.via].join('  ›  ');
    row.append(h('summary',{},box('mark',icon(...(r.kind === 'Tab' || r.kind === 'Menu item' ?
      ['M4 5h16M4 12h16M4 19h11'] : r.kind === 'Link' ? ['m9 15 6-6M11 6l2-2a5 5 0 1 1 7 7l-3 3M13 18l-2 2a5 5 0 1 1-7-7l3-3'] :
      ['M3 5h18v14H3zM7 9v6m3-3h7']))),
      box('label',h('strong',{},r.name),p(route + '  ·  ' + (r.toolbar ? 'Toolbar' : r.kind))),
      box('meta',r.stale ? tag('Check again') : r.hidden ? tag('Hidden') : r.risk ? tag('Reference only') : (r.keys || r.access) && key(r.keys || r.access)),
      h('span',{ class:'pg-caret','aria-hidden':'true' },'›')));
    row.addEventListener('toggle',() => {
      if (!row.open || row.childElementCount > 1) return;
      const text = input('meaning','What this control does',r.edit || '');
      const shortcut = input('keys','e.g. Ctrl+K',r.keys,36);
      const hide = toggle('Hide this control','Leave it out of tips, jobs and exports.',!!r.hidden,'hidden');
      row.append(box('fold',meaning && p(meaning),r.fromHelp && p('Shortcut listed in the program’s local help.'),r.stale && p('This step was unavailable. Read this screen again to check it.'),
        box('pair',wrap('Your correction',text),!r.risk && wrap('Shortcut',shortcut)),hide.view,
        box('row',btn('Save correction',() => edit({kind:'row',id:r.id,text:text.value,keys:shortcut.value,hidden:hide.control.checked}),'btn main'))));
    });
    return row;
  }
  function map(g) {
    const results = box('results'), total = p('');
    const search = input('find','Search controls, meanings or shortcuts',filter);
    search.type = 'search';
    search.setAttribute('aria-label','Search this guide');
    const groups = {
      All:() => true,Shortcuts:(r) => r.keys || r.access,Fields:(r) => ['Number','Slider','Field','Choice','Option','Check box'].includes(r.kind),
      'Menus & tabs':(r) => /Menu|Tab/.test(r.kind) || r.via.length, 'To check':(r) => r.stale,
    };
    const tabs = box('chips');
    const paint = () => {
      const rows = g.rows.filter((r) => groups[category](r) &&
        [r.name,r.keys,r.access,r.kind,r.hint,r.edit,r.window,...r.via,g.terms.find((x) => x.id === r.id)?.text].join(' ').toLowerCase().includes(filter.toLowerCase().trim()));
      rows.sort((a,b) => Number(b.stale)-Number(a.stale) || Number(!a.keys)-Number(!b.keys) || a.via.length-b.via.length || a.name.localeCompare(b.name));
      total.textContent = rows.length + ' of ' + g.rows.length + ' controls';
      [...tabs.children].forEach((b) => b.setAttribute('aria-pressed',String(b.textContent === category)));
      let shown = 0;
      const more = btn('Show more',() => add(),'btn quiet');
      function add() {
        more.remove();
        results.append(...rows.slice(shown,shown+40).map((r) => rowCard(g,r)));
        shown += 40;
        if (shown < rows.length) results.append(more);
      }
      results.replaceChildren();
      if (rows.length) add();
      else results.append(box('blank',h2('No matching controls'),p('Try a different filter or read another screen.')));
    };
    for (const name of Object.keys(groups)) tabs.append(btn(name,() => { category = name; paint(); },'pg-chip'));
    search.oninput = () => { filter = search.value; paint(); };
    paint();
    return box('map',box('search',search,total),tabs,results);
  }
  function words(g) {
    const rows = g.questions.map((id) => g.rows.find((r) => r.id === id)).filter(Boolean);
    return box('panel',h2('Words you use'),p('Optional. Give each term a brief meaning in your work. Omit names and personal details.'),
      rows.length ? rows.map((r) => {
        const field = input('term','A short definition',g.terms.find((x) => x.id === r.id)?.text);
        return box('answer',wrap('What does “' + r.name + '” mean here?',field),
          btn('Save',() => edit({ kind:'term',id:r.id,text:field.value })));
      }) : p('No unfamiliar terms stood out. You can still correct any control in the map.'));
  }
  function jobs(g) {
    const start = box('panel',h2('Three everyday jobs'),p('Name a job and choose Show me. Switch to the program and point to each control before using it.'),
      box('safe',key('Ctrl + Shift + F9'),p('Mark one control at a time. Return here within three minutes to review. Bob only reads a label when you press the shortcut.')));
    if (state.demo) start.append(box('review',h2('Review “' + state.demo.name + '”'),h('ol',{},state.demo.rows.map((r) => h('li',{},r.name))),
      box('row',btn('Save job',() => edit({ kind:'keepDemo' }),'btn main'),btn('Discard',() => run('stop')))));
    const cards = [0,1,2].map((slot) => {
      const job = g.jobs.find((x) => x.slot === slot), steps = [...(job?.steps || [])];
      const name = input('job','e.g. Check the scale',job?.name,56);
      const select = h('select',{ class:'input',name:'step' },h('option',{value:''},'Choose a control'),
        g.rows.filter(usable).map((r) => h('option',{value:r.id},[...r.via,r.name].join(' → '))));
      const list = h('ol',{class:'pg-list'});
      const draw = () => list.replaceChildren(...steps.map((id,i) => {
        const r = g.rows.find((x) => x.id === id);
        return h('li',{},box('row',r?.name || 'Unavailable',(!r || !usable(r)) && tag('Unavailable'),btn('Remove',() => { steps.splice(i,1);draw(); },'btn quiet')));
      }));
      draw();
      const demo = btn('Show me',() => run('start',{ kind:'demo',slot,name:name.value.trim() }),'btn',!state.enabled || !name.value);
      name.oninput = () => { demo.disabled = !name.value.trim() || !state.enabled; };
      return box('panel',box('answer',wrap('Job ' + (slot+1),name),demo),list,
        box('answer',wrap('Or build the steps here',select),btn('Add step',() => { if (select.value && steps.length < 16) { steps.push(select.value); draw(); } })),
        box('row',btn('Save job',() => edit({kind:'job',slot,name:name.value,steps}),'btn main'),
          job && btn('Clear job',() => edit({kind:'job',slot,name:'',steps:[]}),'btn quiet')));
    });
    return box('stack',start,...cards);
  }
  function manage(g) {
    const notes = h('textarea',{ class:'input',name:'note',rows:3,maxLength:240,autocomplete:'off',placeholder:'A tip for this version' });
    notes.value = g.note;
    const use = toggle('Use this guide during requests','Bob can send matching standard controls and shortcuts to the model.',g.use,'use');
    const detailsToggle = toggle('Include my reviewed details','Matching custom labels, tooltips, notes, terms and job steps may also go to the model.',!!g.details,'details');
    detailsToggle.control.disabled = !g.use;
    use.control.onchange = () => { detailsToggle.control.disabled = !use.control.checked; };
    const output = box('output'), remove = box('remove');
    const preview = btn('Preview export',async () => {
      try {
        const text = await ask('preview',details());
        if (closed || !output.isConnected) return;
        output.replaceChildren(...(text ? [h('pre',{},text),btn('Save text file',async () => {
          try { alert(await ask('export',details({preview:text})) || 'Export canceled.'); } catch (e) { fail(e); }
        },'btn main')] : [p('No standard controls can be shared from this guide yet.')]));
      } catch (e) { fail(e); }
    });
    const forget = btn('Forget this guide',() => remove.replaceChildren(p('Remove this version, including your words and jobs?'),
      box('row',btn('Cancel',() => remove.replaceChildren(forget)),btn('Remove guide',() => run('remove',{confirm:true}),'btn main'))),'btn quiet');
    remove.append(forget);
    return box('stack',box('panel',h2('Using this guide'),wrap('Guide note',notes),use.view,detailsToggle.view,
      box('row',btn('Save guide',() => edit({ kind:'overview',note:notes.value,use:use.control.checked,details:use.control.checked && detailsToggle.control.checked }),'btn main'))),
      box('panel',h2('Share with colleagues'),p('The plain text export contains only recognized standard labels, paths through menus and original shortcuts. It omits app and file names, custom labels, corrections, free text and demonstrations.'),box('row',preview),output),
      box('panel',automatic(),remove));
  }
  function render() {
    if (closed) return;
    const g = state.guide, off = !state.enabled || !!state.task;
    head.replaceChildren(box('intro',box('kicker',mapIcon(),'Windows  ·  On this PC'),h('h1',{tabindex:'-1'},'Program guides'),
      p('Say “Learn this program” with an app in front, or start here and switch to it.')),
      box('begin',btn('Read a program',() => run('start',{kind:'read'}),'btn main',off),p('Read only  ·  12 seconds to switch')));
    actions.replaceChildren();
    alert(state.broken ? 'These guides couldn’t be unlocked. Reopen the page.' : !state.windows ? 'Reading programs requires Windows.' :
      !state.enabled && !state.task ? 'Learning is paused. Check Learning and Memory in Settings and close any open question.' : state.message || '');
    if (state.task) {
      body.replaceChildren(box('panel',h2(state.task === 'demo' ? 'Mark your steps' : 'Learning in progress'),
        p(state.task === 'demo' ? 'Press Ctrl+Shift+F9 over each control. Return here to review.' : 'Keep the program in front. You can stop at any time.'),
        box('row',btn('Stop learning',() => run('stop'),'btn main'))));
      return;
    }
    if (!g) { body.replaceChildren(welcome()); return; }
    const choose = h('select',{ class:'input',name:'guide','aria-label':'Select a program and version',
      onchange:() => run('choose',{next:choose.value}) },state.guides.map((x) =>
      h('option',{value:x.id,selected:x.id === g.id},x.title + '  ·  ' + x.version)));
    const updated = new Date(g.at).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
    const nav = box('nav');
    nav.setAttribute('role','group');
    nav.setAttribute('aria-label','Guide sections');
    for (const name of ['Map','Your terms','Your jobs','Guide & export','Explore']) {
      const b = btn(name,() => { tab = name; render(); actions.querySelector('[aria-pressed=true]')?.focus({preventScroll:true}); },'pg-tab');
      b.setAttribute('aria-pressed',String(tab === name));
      nav.append(b);
    }
    actions.append(box('switcher',choose,box('counts',tag(g.rows.filter((r) => r.keys && usable(r)).length + ' shortcuts'),p('Updated ' + updated))),nav);
    body.replaceChildren(({ Map:map,'Your terms':words,'Your jobs':jobs,'Guide & export':manage,Explore:explore })[tab](g));
  }
  function leave() {
    if (closed) return;
    closed = true;
    el.replaceChildren();
    call('leave',id).catch(() => {});
  }
  on(async (event) => {
    if (event.expired) { leave(); el.append(p('Reopen Program guides for this account.')); return; }
    if (closed || !event.refresh) return;
    try {
      const n = seq, next = await ask('view');
      if (closed || n !== seq || next.revision < state.revision) return;
      if (!next.task && !state.task && next.revision === state.revision && next.enabled === state.enabled) return;
      state = next;
      render();
    } catch (e) { fail(e); }
  });
  render();
  return leave;
}
