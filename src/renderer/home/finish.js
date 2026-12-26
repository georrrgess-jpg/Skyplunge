import { panel } from './daily.js';

const letter = (n) => String.fromCharCode(65+n);
const demo = 'River Park\tLondon\nNorth Station\tOslo\nOak Street\tParis\nGreen Hill\tRome\nMarket Square\tBerlin\nHarbor Road\tLisbon\nStone Lane\tPorto';
export async function mount(el,opts) {
  const {h,ask,main,action,row,say,field,select,leave,on,run,confirm,input} = await panel(el,opts,'finish');
  let state, offset = 0, edits = new Map(), touched = false, saving;
  const call = (key,opts={}) => ask(key,{revision:state.revision,...opts});
  const act = async (key,data) => render(await call(key,data));
  const pile = (...items) => h('section',{class:'daily-box'},...items);
  const controls = (label,fn) => action(label,async () => { offset=0; render(await fn()); });
  function start() {
    const box = h('textarea',{class:'input',rows:4,spellcheck:'false',placeholder:'Paste a list or a selection of spreadsheet cells, without headers.'});
    main.append(pile(h('small',{},'01   /   Choose the work'),h('h2',{},'Table or list'),field('Paste rows · tabs separate columns',box),
      h('div',{class:'pattern-demo'},h('span',{},'River Park'),h('b',{},'+'),h('span',{},'London'),h('b',{},'→'),h('strong',{},'River Park, London')),
      row(action('Use these rows',async () => render(await ask('load',box.value)),'flow'),
        action('Try an example',async () => {
          state = await ask('load',demo);
          await act('edit',{changes:[{i:0,after:'River Park, London'},{i:1,after:'North Station, Oslo'}]});
          say('I filled the first two rows. Choose Preview to see the rule.');
        }))),h('div',{class:'daily-pair'},
      pile(h('h2',{},'Work in a file'),h('p',{},'Open a UTF-8 CSV, TSV or text list without headers. Choose a result column, edit two rows in your app and save. Export a copy here.'),
        controls('Choose file',() => ask('pick','file'))),
      pile(h('h2',{},'Sort a folder'),h('p',{},'Choose a local folder first. Move two files into existing subfolders in Explorer. Bob learns which types go where.'),
        controls('Choose folder',() => ask('pick','folder')))));
  }
  function original(i) {
    const r = state.rows[i];
    return r.map((s,j) => r.length > 1 ? letter(j) + ' · ' + (s || '—') : s).join('   /   ');
  }
  function sample(steps,count) {
    return h('div',{class:'pattern-scroll'},h('table',{},h('thead',{},h('tr',{},['Row','Original','Result'].map((s) => h('th',{},s)))),
      h('tbody',{},steps.map(({i,after},n) => h('tr',{class:n >= count ? 'skipped' : ''},h('th',{},i+1),h('td',{},original(i)),
        h('td',{},after ? (n >= count ? 'Skipped · ' : '') + after : 'Stop here'))))));
  }
  function exceptions(odd) {
    if (odd?.length) main.append(h('details',{class:'daily-box'},h('summary',{},odd.length+' exceptions · inspect rows'),odd.map((i) => h('p',{},(i+1)+' · '+original(i)))));
  }
  function review(p) {
    const back = action('Edit examples',() => act('back'));
    if (p.question) {
      const {i,choices} = p.question;
      main.append(pile(h('small',{},'Choose a rule'),h('h2',{},'What should row '+(i+1)+' become?'),h('p',{},original(i)),
        choices.map(({label,value}) => row(action((value || 'Stop here')+'   ·   '+label,() => act('choose',{value})))),back));
    } else if (p.unknown) {
      main.append(pile(h('h2',{},'No matching rule yet'),h('p',{},p.sensitive ? 'These examples may contain private codes. They stay on this PC.' : 'Check your examples for a typo or try another pair.'),row(back,p.canAsk &&
        action('Ask the model…',() => confirm('Share these examples?', 'Only these example rows and answers go to the model. Remove sensitive details first. One paid request will try a short rule.',
          h('pre',{},p.examples.map((e) => e.row.join(' | ') + ' → ' + e.answer).join('\n')),'Ask once',async () => { say('Looking for a rule…'); await act('model'); })))));
    } else {
      const dir = !!state.dirs;
      main.append(pile(h('small',{},p.remote ? 'Validated model suggestion' : 'Found on this PC'),h('h2',{},p.label),
        h('p',{},'Preview · '+p.count+' changes before the first exception. Your examples stay as they are.'),
        sample(p.next,p.count),h('p',{},dir ? 'Moves real files. Undo is available here until the next folder batch or until Bob exits.' : 'Changes the table here. Your source stays as it is.'),
        row(back,p.count > 0 && action((dir ? 'Move ' : 'Apply to ')+p.count+(dir ? ' files' : ' rows'),() => {
          if (dir) confirm('Move these files?',p.count+' files in '+state.folder+' will move by type. Nothing will be overwritten.',[h('p',{},p.label)],'Move files',() => act('apply'));
          else return act('apply');
        },'flow'))));
      exceptions(p.odd);
    }
  }
  async function flush() {
    if (saving) await saving;
    if (!touched) return;
    const current = state;
    const changes = [...edits].map(([i,after]) => ({i,after}));
    touched = false;
    saving = call('edit',{changes}).then((next) => {
      if (state !== current) return;
      state = next;
      if (state.offer) say('Three changes fit the same rule. Want a preview?');
    }).catch((e) => {touched = true; throw e;}).finally(() => {saving = null;});
    await saving;
  }
  async function inspect() {
    await flush();
    await act('inspect');
  }
  function grid() {
    const {rows,target,done,dirs,file,watching} = state, attached = !!(file || dirs);
    const width = rows[0].length;
    const col = select([...rows[0].map((_,i) => [i,'Replace column '+letter(i)]), [width,'New column '+letter(width)]],target);
    col.disabled = !!edits.size;
    col.onchange = () => run(async () => act('target',{col:+col.value}));
    const result = (i) => {
      if (done) return state.results[i] || '—';
      if (attached) return edits.get(i) || '—';
      const cell = input(edits.get(i) ?? rows[i][target] ?? '',{maxlength:1000,'aria-label':'Result for row '+(i+1),placeholder:'Show me'});
      cell.oninput = () => {
        edits.delete(i);
        if (cell.value.trim() && cell.value !== rows[i][target]) edits.set(i,cell.value);
        col.disabled = !!edits.size;
        touched = true;
      };
      cell.onkeydown = (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const next = cell.closest('tr').nextElementSibling;
          if (next) next.querySelector('input').focus(); else run(inspect);
        }
      };
      cell.onblur = () => { if (edits.size >= 3 && touched) flush().catch((e) => say(e.message)); };
      return cell;
    };
    const size = 30;
    const change = (n) => action(n < 0 ? 'Previous' : 'Next',async () => { await flush(); offset += n; render(state); });
    const head = h('tr',{},h('th',{},'#'),rows[0].map((_,i) => h('th',{},dirs ? 'File' : letter(i))),h('th',{},dirs ? 'Destination' : 'Result'));
    const lines = rows.slice(offset,offset+size).map((r,k) => {
      const i = offset+k;
      return h('tr',{},h('th',{},i+1),r.map((s) => h('td',{},s)),h('td',{},result(i)));
    });
    const editor = pile(h('small',{},done ? 'Results' : '02   /   Show me two changes'),
      h('h2',{},state.folder || file || (width > 1 ? 'Your table' : 'Your list')),
      !done && h('p',{},attached ? (watching ? 'Following saved changes while this page is open. ' : 'Choose Refresh after making changes. ') +
        (dirs ? 'Move files into existing subfolders in Explorer.' : 'Edit just the result column and save your file.') : 'Enter examples in Result. Press Enter to move down.'),
      !done && row(!dirs && field('Result goes in',col),attached && action('Refresh',async () => {state = await ask('view'); await act('refresh');}),
        action('Preview',inspect,'flow')),
      row(h('span',{},(offset+1)+'–'+Math.min(rows.length,offset+size)+' of '+rows.length),offset > 0 && change(-size),offset+size < rows.length && change(size)),
      h('div',{class:'pattern-scroll'},h('table',{},h('thead',{},head),h('tbody',{},lines))));
    main.append(editor);
  }
  function render(s) {
    state = s;
    el.dataset.working = String(!!s.rows);
    edits = new Map(s.examples);
    touched = false;
    const undo = (dir) => action('Undo '+(dir ? s.undo+' moves' : 'batch'),async () => {render(await ask('undo',dir ? 'folder' : 'table')); say('Batch undone. Your examples were left alone.'); });
    main.replaceChildren(h('header',{class:'daily-head'},h('div',{},h('small',{},'EVERYDAY'),h('h1',{},'Finish it'),
      h('p',{},'Examples stay in memory for this page. You decide before anything runs.')),
      row(s.undo > 0 && undo(true),s.rows && controls('Start over',() => ask('clear')))));
    const tag = (selector,key) => main.querySelector(selector)?.setAttribute('data-guide',key);
    if (!s.rows) {
      start();
      tag('textarea','paste');
      tag('.daily-pair','file');
      return;
    }
    if (s.preview) {
      review(s.preview);
      if (s.preview.question || s.preview.unknown) tag('.daily-box','choose');
      else {
        tag('.pattern-scroll','compare');
        tag('.daily-box .daily-actions','apply');
      }
      return;
    }
    if (s.done) {
      const {count,stopped,reason,odd} = s.done;
      main.append(pile(h('h2',{},count+' changes made'),reason && h('p',{},'Stopped at row '+(stopped+1)+' · '+reason+'. Later rows are untouched.'),
        !s.dirs && row(action('Copy results',async () => {await call('copy');say('Result column copied.');},'flow'),
          action('Copy table',async () => {await call('copy',{all:true});say('Table copied.');}),
          action('Save a copy',async () => say(await call('save'))),undo(false)),
        !s.dirs && h('p',{},'Copied or exported text beginning like a formula is prefixed with an apostrophe. Undo affects this working table only.')));
      exceptions(odd);
    }
    grid();
    if (s.done) tag('.daily-box','done');
    else {
      tag('.daily-field','target');
      tag('.pattern-scroll','examples');
      tag('.daily-box .daily-actions .flow','preview');
    }
    if (s.offer) say('Three changes fit the same rule. Want a preview?');
  }
  on((data) => run(async () => {
    if (data?.changed) return say('I could not compare the latest changes. Choose Refresh once you finish saving.');
    if (data?.inspect || data?.quick?.act === 'inspect') {
      if (!state.rows) return say('Choose a source or try an example first.');
      if (!state.preview && !state.done) return inspect();
      main.querySelector('.daily-box')?.scrollIntoView({block:'nearest'});
      return;
    }
    render(await ask('view'));
  }));
  await run(async () => render(await ask('view')));
  return leave;
}
