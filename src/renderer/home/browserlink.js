// All page strings go to text nodes. Never copy a capability into the DOM.
export async function mount(el, { call, on, ui }) {
  const id = await call('enter'), { h, icon } = ui;
  const ask = (name,data) => call(name,{ id,data });
  const browsers = { chrome: 'Chrome', edge: 'Edge', firefox: 'Firefox' };
  const permissions = { ask: 'Ask first', never: 'Never', always: 'Always here', once: 'This time' };
  const heading = (label) => h('h2',{},label);
  const tag = (cls,...kids) => h('div',{ class:'bl-' + cls },...kids);
  const note = (s) => h('p',{},s);
  const title = (s) => h('strong',{},s);
  const row = (label,body,...controls) => tag('row',tag('body',title(label),body && note(body)),...controls);
  const button = (label,onclick,style = '') => h('button',{ type:'button',class:'btn ' + style,onclick },label);
  const field = (name,props = {}) => h('input',{ type:'text',autocomplete:'off',spellcheck:false,placeholder:name,'aria-label':name,...props });
  const nameOf = (t) => t.origin.replace(/^https:\/\//,'');
  const select = (name, values) => h('select',{'aria-label':name},values.map(([value,label]) => h('option',{ value:String(value) },label)));
  const status = h('div',{ class:'bl-feedback',role:'status','aria-live':'polite' });
  const stage = tag('stage'), nav = h('div',{ class:'bl-nav',role:'group','aria-label':'Browser link sections' });
  let state = await ask('view'), closed = false, turn = 0, sending = false;
  let section = state.connected.length ? 'Tabs' : 'Connect';
  const sessions = () => state.connected.length ? state.connected.map((b) => browsers[b]).join(' · ') : 'No browsers connected';
  const label = tag('link',sessions()), end = button('Stop', () => perform({ op:'stop' }),'bl-stop');
  const go = (name) => { section = name; draw(); };
  const act = (s,op,args = {},style = '') => button(s,() => perform({ op,...args }),style);
  const query = field('Find a tab by its contents',{ type:'search',maxlength:120 });
  const search = h('form',{ class:'bl-line',onsubmit:(e) => {
    e.preventDefault();
    if (query.value.trim()) perform({ op:'find',query:query.value.trim() });
    else query.focus();
  } },query,h('button',{ type:'submit',class:'btn' },'Find tab'));
  const hero = tag('hero',tag('heroText',tag('eyebrow','On this PC'),h('h1',{tabindex:'-1'},'Browser link'),
    note('Work in a tab while you keep using another. Click the blue frame on a page to stop Bob.'),label),
    tag('art',icon('M3 4h15a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM1 8h19','M4 6h.1m2.1 0h.1M5 12h6m-6 2.6h3','M14 11l9 5-4 .8-1.8 4z')));
  el.classList.add('browserlink-page');
  el.append(hero, tag('bar',nav,end),status,stage);
  const tabs = ['Tabs','Connect','Site access','Today'].map((name) => button(name,() => {
    if (name === 'Site access' && state.connected.length) perform({op:'grants'},name);
    else go(name);
  }));
  nav.append(...tabs);
  function setup() {
    const groups = tag('choices');
    for (const [key,name] of Object.entries(browsers)) {
      const online = state.connected.includes(key), ready = state.configured.includes(key);
      const connect = act(ready ? 'Setup steps' : 'Set up ' + name,'setup',{browser:key},state.preferred === key ? 'main' : '');
      connect.disabled = !state.supported;
      const card = tag('choice',tag('glyph',icon('M3 4h18v16H3zM3 9h18','M6 6.5h.2m2.4 0h.2','M8 14h8m-4-2v4')),
        title(name),note(online ? 'Connected' : ready ? 'Waiting for extension' : 'Not linked'),
        tag('actions',connect,ready && act('Remove link','remove',{browser:key},'quiet')));
      card.dataset.browser = key;
      card.classList.toggle('online',online);
      groups.append(card);
    }
    return [heading('Connect a browser'),groups,
      state.setup && tag('notice',title(browsers[state.setup.browser] + ' setup'),state.setup.page && h('code',{},state.setup.page),state.setup.path && h('code',{},state.setup.path)),
      !state.supported && note('The Windows preview includes the local link. Setup is unavailable in this session.'),
      tag('panel',title('You choose which sites Bob can use'),
        note('Setup registers the local link and opens the extension manager. Approve the extension there. Firefox preview access lasts until restart.'),
        note('Choose Only this time, Always here or Never for each site. Private windows and recognized banking, payment, health and password pages are excluded.'),
        note('Remove the link here before uninstalling Bob. You can also remove the extension in the browser.'))];
  }
  function access() {
    return [heading('Site access'),note('Always here lets Bob read this site on request. One-time access ends with the tab task or after five idle minutes. Reset a site to ask again.'),
      ...state.grants.map((g) => row(nameOf(g),browsers[g.browser] + ' · ' + permissions[g.permission],
        act('Reset to Ask','revoke',{ browser:g.browser,origin:g.origin }))),
      !state.grants.length && note(state.connected.length ? 'No saved decisions in connected browsers.' : 'Connect your browser to review site choices.'),
      row('Saved form values',state.remembered + ' saved on this PC. You review every fill.',state.remembered > 0 && act('Forget values','forget'))];
  }
  function today() {
    return [heading('What Bob read today'),note('Only the site, browser, time and counts are kept in this activity record.'),
      !state.sites.length && tag('notice','No pages read today.'),
      ...state.sites.map((s) => row(nameOf(s),browsers[s.browser] + ' · ' + s.characters.toLocaleString() + ' characters · ' + s.controls + ' controls · ' + s.tables + ' tables',
        tag('meta',s.reads + (s.reads === 1 ? ' read' : ' reads'),note(new Date(s.at).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}))))),
      !!state.sites.length && act('Clear today’s activity','clear')];
  }
  function table(t) {
    const lines = t.sample.map((r,i) => h('tr',{},r.map((cell) => h(i === 0 && t.header ? 'th' : 'td',{},cell))));
    const op = select('Apply to every row',[['trim','Trim spaces'],['extract','Keep column'],['sum','Add numbers'],['upper','Uppercase'],['lower','Lowercase'],['reset','Original rows']]);
    const cols = select('Column',Array.from({length:t.sourceWidth || t.width},(_,i) => [i,'Column ' + (i+1)]));
    return tag('panel',tag('line',heading('Excel preview'),act(t.complete ? 'Save new workbook' : 'Save partial copy','export',{},'main')),
      note(t.count + ' rows · ' + t.pages + ' page(s)' + (t.complete ? '' : ' · Partial result') + (t.overlaps ? ' · ' + t.overlaps + ' overlapping rows kept' : '')),
      t.reason && note(t.reason),tag('grid',h('table',{},h('tbody',{},lines))),
      note('Preview shows up to six rows and eight columns. Changes apply to the local copy.'),
      tag('line',op,cols,button('Apply to every row',()=>perform({op:'apply',operation:op.value,column:Number(cols.value)}))));
  }
  function control(e) {
    const kind = e.ref + ' · ' + e.role;
    if (e.role !== 'textbox') return row(e.name,kind, e.role !== 'combobox' && act('Press','click',{ref:e.ref}));
    const input = field('Value for ' + e.name,{maxlength:4000});
    const submit = (op) => () => input.value.trim() ? perform({op,ref:e.ref,value:input.value}) : input.focus();
    return tag('field',title(e.name),note(kind),tag('line',input,button('Fill',submit('fill')),button('Remember',submit('remember'),'quiet'),
      e.saved && act('Use saved value','reuse',{ref:e.ref},'main')));
  }
  function sheet(s) {
    const filter = field('Filter page controls',{ type:'search' }), list = tag('controls');
    const update = () => {
      const found = s.controls.filter((e) => (e.name + ' ' + e.role + ' ' + e.ref).toLowerCase().includes(filter.value.toLowerCase()));
      list.replaceChildren(...found.map(control));
      if (!found.length) list.append(note('No matching controls.'));
    };
    filter.oninput = update;
    update();
    return tag('panel',tag('eyebrow',browsers[s.browser] + ' · ' + nameOf(s)),heading(s.title || nameOf(s)),
      tag('line',act('Read again','read',{tab:ref(s)}),act('Scroll up','scroll',{direction:'up'}),act('Scroll down','scroll',{direction:'down'})),
      ...s.tables.map((t,index) => {
        const limit = field('Page limit',{type:'number',min:1,max:30,value:'12'});
        return tag('box',title('Table ' + (index+1) + ' · ' + t.size + ' rows'),note(t.headings.join(' · ')),
          tag('line',t.more && h('label',{},'Up to ',limit,' pages'),button('Collect for Excel',()=>perform({ op:'table',index,limit:t.more ? Number(limit.value) : 1 }),'main')));
      }),
      h('details',{open:s.purpose === 'read'},h('summary',{},'Page text'),tag('text',s.text || 'No text available.')),
      !!s.controls.length && h('details',{open:s.purpose === 'reuse'},h('summary',{},s.controls.length + ' numbered controls'),filter,list));
  }
  const ref = ({ browser,origin,tabId }) => ({ browser,origin,tabId });
  function work() {
    if (!state.connected.length) return [heading('Your tabs'),note('Choose a browser to begin.'),button('Connect a browser',()=>go('Connect'),'main')];
    const list = state.results || state.tabs;
    return [tag('line',heading('Your tabs'),act('List tabs','tabs'),act('Summarize locally','summary',{},'main')),
      search,note('Search and summaries include only sites set to Always here. Read any other eligible tab separately.'),
      tag('line',act('Combine with OpenAI','summary',{model:true},'quiet'),note('Sends allowed titles and excerpts after you confirm.')),
      state.table && table(state.table),state.sheet && sheet(state.sheet),
      state.headline && tag('notice',state.headline),
      state.results && !list.length && note('No matching tabs.'),
      !state.results && !list.length && !state.busy && tag('notice',title('Try saying'),note('“Find the tab with the invoice” or “Copy this table to Excel, all twelve pages.”')),
      ...list.map((t) => row(t.title || nameOf(t),[browsers[t.browser],t.title && nameOf(t),t.active && 'Active',t.permission && permissions[t.permission],t.summary || t.excerpt].filter(Boolean).join(' · '),
        act(t.permission === 'ask' ? 'Ask for access' : 'Read tab','read',{tab:ref(t)})))];
  }
  function draw() {
    if (closed) return;
    const was = document.activeElement, back = was?.closest('.bl-stage') && was.textContent;
    label.textContent = sessions();
    label.classList.toggle('online',!!state.connected.length);
    status.textContent = state.message || state.warning || (state.busy ? 'Checking the browser…' : '');
    end.hidden = !(state.busy || state.sheet || state.tabs.length || state.results || state.table);
    tabs.forEach((b) => b.setAttribute('aria-pressed',String(b.textContent === section)));
    stage.replaceChildren(...({ Connect:setup, Tabs:work, 'Site access':access, Today:today })[section]().filter(Boolean));
    stage.setAttribute('aria-busy',String(state.busy));
    if (state.busy) stage.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    if (back && !was.isConnected) ([...stage.querySelectorAll('button')].find((b) => b.textContent === back) || tabs.find((b) => b.textContent === section))?.focus({preventScroll:true});
  }
  async function perform(args, destination = section) {
    if (closed || (sending && args.op !== 'stop')) return;
    const mine = ++turn;
    sending = true;
    status.textContent = args.op === 'stop' ? 'Stopping…' : 'Working…';
    end.hidden = false;
    stage.setAttribute('aria-busy','true');
    try {
      const next = await ask('act',{ ...args,revision:state.revision });
      if (closed || mine !== turn) return;
      state = next;
      section = destination;
      draw();
    } catch (e) { if (!closed && mine === turn) status.textContent = e.message; }
    finally { if (turn === mine) { sending = false; stage.removeAttribute('aria-busy'); } }
  }
  function leave() {
    if (closed) return;
    closed = true;
    turn++;
    el.replaceChildren();
    el.classList.remove('browserlink-page');
    call('leave',id).catch(() => {});
  }
  on(async ({ expired,refresh } = {}) => {
    if (expired) { leave(); el.append(note('Reopen Browser link for this account.')); return; }
    if (closed || !refresh) return;
    const mine = turn;
    try {
      const next = await ask('view');
      if (closed || mine !== turn) return;
      if (sending) { if (next.message) status.textContent = next.message; return; }
      if (next.results || next.sheet || next.tabs.length && !state.tabs.length) section = 'Tabs';
      state = next;
      draw();
    } catch (e) { if (!closed) status.textContent = e.message; }
  });
  draw();
  return leave;
}
