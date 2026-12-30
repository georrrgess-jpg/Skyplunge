// "Fill in the rest": a list with one column to fill. They write the first two rows, the others fill in while they type, and
// nothing goes into their file before they have looked it over and pressed the button.
import { panel } from './daily.js';
import { ICONS } from '../icons.js';

const PAGE = 150, KINDS = ['.xlsx','.xlsm','.csv','.tsv','.txt'];
const many = (n,one,more = one + 's') => (n === 1 ? '1 ' + one : n.toLocaleString('en-US') + ' ' + more);
export async function mount(el,opts) {
  const { ui } = opts, { h,ask,main,action,say,leave,on,run,confirm,alive } = await panel(el,opts,'finish');
  let state, typed, cells, shown, only = false, timer, sending = null, naming = null, head;
  const call = async (key,data = {}) => { await flush(); await named(); return ask(key,{ revision:state.revision,...data }); };
  const act = (key,data) => async () => render(await call(key,data));

  // --- nothing open yet --------------------------------------------------------------------------------------------------
  /** What one gets, drawn small: two rows written, the others filled in. */
  const art = () => h('span',{class:'fill-art'},...[1,1,0,0].map((mine) => h('i',{class:mine ? 'mine' : ''},h('u',{}),h('u',{}))));
  const load = (text) => run(async () => render(await ask('load',text)));
  function start() {
    const box = ui.area({ rows:3, spellcheck:'false', placeholder:'Paste cells from Excel, or a list with one thing in each line' });
    const use = ui.button('Use this list',() => load(box.value)), under = h('div',{class:'daily-actions'},use);
    under.hidden = true;
    box.addEventListener('input',() => { under.hidden = !box.value.trim(); });
    // Cells that were copied somewhere need no second press.
    box.addEventListener('paste',(e) => {
      const text = e.clipboardData?.getData('text/plain') || '';
      if (box.value.trim() || text.trim().split(/\r?\n/).length < 3) return;
      e.preventDefault();
      box.value = text;
      load(text);
    });
    const place = ui.drop({ title:'Open a list or an Excel file', text:'Drop it here. Excel, CSV or a text list, up to 5,000 rows.', sign:ICONS.page, accept:KINDS, most:40 * 1048576, over:el,
      acts:state.excel ? [ui.button('Take what is selected in Excel',() => run(async () => render(await ask('excel'))),'main')] : [],
      take:async ([file]) => {
        const path = globalThis.bobApi?.paths?.([file])[0];
        if (!path) throw Error('I can only open files that are on this PC.');
        render(await ask('open',path));
      } });
    place.setAttribute('data-guide','file');
    const paste = ui.field('Or paste it here',box);
    paste.classList.add('daily-field'); // typed by hand, it is worth a question before they leave
    paste.setAttribute('data-guide','paste');
    main.append(h('div',{class:'fill-start'},place,ui.example({ art:art(), title:'A guest list without its emails', text:'Two are written, and ten fill in by themselves. Costs nothing.', open:() => run(async () => render(await ask('example'))) }),
      ui.card(paste,under), ui.note('Your list stays on this PC, encrypted, until you press Clear.','safe'),
      ui.section('Sort a folder the same way',{ text:'Move two files into the folders they belong in. I move the others of their kind.' },ui.card(ui.row({ mark:ui.icon(...ICONS.folder), title:'A folder with loose files', sub:'You see every move before it happens, and Undo brings them back.',
        acts:[action('Choose a folder',async () => render(await ask('pick','folder')))] })))));
  }

  // --- the list ------------------------------------------------------------------------------------------------------------
  const nameOf = () => (state.target < state.names.length ? state.names[state.target] : state.name || 'New column');
  const number = (i) => i + state.first; // in a file, the numbers that Excel shows
  const others = (i) => state.rows[i].map((s,j) => (j === state.target ? '' : s)).filter(Boolean);
  function rowsShown() {
    const { left } = state.look;
    return only && left.length ? left : state.rows.map((_,i) => i);
  }
  /** Where a row stands: written by them, found by him, there before, or open. */
  function mark(line,i) {
    const [value,by] = state.look.cells[i], box = line.box;
    line.className = by || (state.look.label ? 'open' : '');
    if (!box) return;
    if (!typed.has(i) && box.value !== value) {
      box.value = value;
      if (document.activeElement === box) box.select();
    }
    line.classList.toggle('alone',state.look.alone.includes(i));
    box.placeholder = i === nextOpen() ? 'Write it here' : state.look.label ? 'Yours to write' : '';
  }
  const nextOpen = () => state.look.cells.findIndex(([v]) => !v);
  function change(i,box) {
    if (box.value.trim()) typed.set(i,box.value); else typed.delete(i);
    clearTimeout(timer);
    timer = setTimeout(() => flush().catch((e) => alive() && say(e.message)),220);
  }
  /** What they have typed goes over, and what follows from it comes back into the same rows. Never two at a time. */
  function flush() {
    if (sending) return sending.then(flush);
    if (!timer) return Promise.resolve();
    clearTimeout(timer);
    timer = null;
    const at = state;
    sending = ask('fill',{ revision:state.revision, changes:[...typed].map(([i,after]) => ({ i,after:after.replace(/\s+/g,' ') })) }).then((next) => {
      if (state !== at || !alive()) return;
      state.revision = next.revision;
      state.look = next.look;
      state.done = null;
      say('');
      redraw();
    }).finally(() => { sending = null; });
    return sending;
  }
  /** The name of the new column goes over by itself, and at the latest before anything is done with it. */
  function named() {
    if (!naming) return null;
    clearTimeout(naming);
    naming = null;
    return ask('name',{ text:state.name });
  }
  function redraw() {
    for (const line of cells.values()) mark(line,line.i);
    if (only) list();
    wide();
    status();
  }
  /** The column is as wide as what is in it, so that one can look it over without scrolling in the cells. */
  function wide() { shown.room.style.setProperty('--fill-wide',Math.min(44,Math.max(16,...state.look.cells.map(([v]) => v.length + 5))) + 'ch'); }
  function line(i) {
    const was = state.look.cells[i][1] === 'had';
    const box = was ? null : h('input',{ class:'input', autocomplete:'off', maxlength:1000, spellcheck:'false', 'aria-label':`${nameOf()}, row ${number(i)}: ${others(i).join(', ').slice(0,80)}`, value:typed.get(i) ?? '' });
    const el = h('tr',{},h('th',{scope:'row'},number(i)),state.rows[i].map((s,j) => (j === state.target ? null : h('td',{},s))),h('td',{class:'fill-cell'},box || state.look.cells[i][0]));
    Object.assign(el,{ i,box });
    if (box) {
      box.oninput = () => change(i,box);
      box.onfocus = () => { if (!typed.has(i)) box.select(); };
      box.onkeydown = (e) => {
        const step = e.key === 'Enter' && !e.isComposing ? (e.shiftKey ? -1 : 1) : { ArrowDown:1, ArrowUp:-1 }[e.key];
        if (!step || e.altKey || e.ctrlKey) return;
        e.preventDefault();
        let next = el;
        do next = step > 0 ? next.nextElementSibling : next.previousElementSibling; while (next && !next.box);
        next?.box.focus();
      };
      // Several cells out of a sheet go into as many rows.
      box.onpaste = (e) => {
        const all = (e.clipboardData?.getData('text/plain') || '').replace(/\r?\n$/,'').split(/\r?\n/);
        if (all.length < 2) return;
        e.preventDefault();
        let at = i;
        for (const text of all) {
          while (at < state.rows.length && state.look.cells[at][1] === 'had') at++;
          if (at >= state.rows.length) break;
          const cell = cells.get(at)?.box;
          if (cell) cell.value = text;
          typed.set(at,text);
          at++;
        }
        timer = setTimeout(() => {},0);
        flush().catch((x) => say(x.message));
      };
    }
    return el;
  }
  /** Long lists come in parts: what is further down is drawn when somebody gets there. */
  function list(to = PAGE) {
    const rows = rowsShown(), body = shown.body, old = document.activeElement?.closest?.('tr')?.i;
    if (to <= PAGE) { body.replaceChildren(); cells = new Map(); shown.at = 0; }
    const more = rows.slice(shown.at,to).map((i) => { const x = line(i); cells.set(i,x); mark(x,i); return x; });
    shown.at += more.length;
    body.append(...more);
    shown.more.hidden = shown.at >= rows.length;
    shown.more.textContent = `Show more rows (${(rows.length - shown.at).toLocaleString('en-US')} below)`;
    if (old !== undefined && to <= PAGE) cells.get(old)?.box?.focus({ preventScroll:true });
  }
  function table() {
    const { names,target,heads } = state, fresh = target === names.length;
    const title = fresh && heads ? ui.input({ value:state.name, maxlength:80, placeholder:'Name this column', 'aria-label':'Name of the new column', oninput:(e) => { state.name = e.target.value; clearTimeout(naming); naming = setTimeout(() => named().catch(() => {}),300); } }) : null;
    const body = h('tbody',{}), more = h('button',{ type:'button', class:'btn quiet fill-more', onclick:() => list(shown.at + PAGE) });
    const room = h('div',{ class:'fill-scroll', tabindex:'-1', onscroll:() => { if (!more.hidden && room.scrollTop + room.clientHeight > room.scrollHeight - 600) list(shown.at + PAGE); } },
      h('table',{},h('thead',{},h('tr',{},h('th',{},h('span',{class:'only-read'},'Row')),names.map((s,j) => (j === target ? null : h('th',{scope:'col'},s))),h('th',{ scope:'col', class:'fill-cell' },title || (fresh ? 'New column' : names[target])))),body),more);
    room.setAttribute('data-guide','examples');
    shown = { body,more,room,at:0 };
    list();
    wide();
    return room;
  }
  const place = () => (state.kind === 'file' ? state.title : state.kind === 'excel' ? 'Excel' : '');
  /** One line on how it stands, and the one button that comes next. */
  function status() {
    const { look,rows,done } = state, file = place(), box = shown.status, first = nextOpen();
    const filled = look.cells.filter(([,by]) => by === 'typed' || by === 'guess').length;
    let sign = '', text, ways = [];
    if (done) {
      text = h('span',{},h('b',{},`${many(done.count,'cell')} ${done.count === 1 ? 'is' : 'are'} in ${file} now.`),`${state.kind === 'file' ? ' I read it again to make sure.' : ''}${done.open ? ` ${many(done.open,'row')} ${done.open === 1 ? 'is' : 'are'} still open.` : ''}`);
      sign = 'good';
      ways = [action('Undo',async () => { render(await call('undo')); say(`${file} is as it was before.`); })];
    } else if (look.question) {
      const { i,choices } = look.question;
      text = h('span',{},h('b',{},`What goes with “${others(i).join(', ').slice(0,70)}”?`),' Your rows fit more than one way of doing it.');
      ways = choices.map((v) => ui.button(v,() => { typed.set(i,v); timer = setTimeout(() => {},0); run(flush); }));
    } else if (look.unknown) {
      text = h('span',{},h('b',{},'I don’t see yet how your rows follow from the others.'),look.secret ? ' Check them for a typo, or do one more. They look private, so they stay on this PC.' : ' Check them for a typo, or do one more.');
      if (look.share && state.key) ways = [action('Ask OpenAI…',() => confirm('Ask OpenAI for the rule?','Only these rows go out, once, for less than a cent. If the answer does not give exactly what you wrote, I leave it.',
        h('pre',{},look.share.map((x) => x.row.filter(Boolean).join(' | ') + '  →  ' + x.answer).join('\n')),'Send these rows',async () => { say('Looking for the rule…'); const next = await call('model'); render(next); if (next.nothing) say('No rule came back that gives what you wrote. Do one more row, or fill in the rest by hand.'); }))];
    } else if (look.label) {
      const open = look.left.length, alone = look.alone.length;
      text = h('span',{},h('b',{},open ? `${many(look.count,'row')} filled in, ${open.toLocaleString('en-US')} left open.` : `${many(look.count,'row')} filled in.`),` ${look.label[0].toUpperCase() + look.label.slice(1)}.`,alone ? ` Row ${number(look.alone[0])} is different, so I leave it as you wrote it.` : '',look.mixed ? ` “${look.mixed[0]}” begins with the day and “${look.mixed[1]}” with the month, so I can’t be sure of the open ones. Write those yourself.` : open ? ' I left out what does not fit. Write those yourself.' : ' Look them over, and change what is wrong.');
      sign = 'good';
    } else text = h('span',{},first < 0 ? 'Nothing is open in this column.' : look.examples === 1 ? h('b',{},'Now one more, and I do the rest.') : h('b',{},'Write the first two rows of the last column.'),look.examples ? '' : ' The rest fills in while you type.');
    const left = look.label && look.left.length && look.left.length < rows.length ? ui.seg('Which rows',[[false,'All rows'],[true,'Only the open ones']],only,(v) => { only = v; list(); }) : null;
    if (!left && only) { only = false; list(); }
    // By hand it goes as well; but then the button does not call for a press.
    const kind = look.label ? 'flow' : '', main1 = done || !filled || look.question || (!look.label && !look.unknown && first >= 0) ? null : file ? action(`Put it into ${file}`,over,kind) : action('Copy the column',async () => { await call('copy'); say(`Copied. Click the first cell of your column${state.heads ? ', the heading,' : ''} and paste it there.`); },kind);
    main1?.setAttribute('data-guide','apply');
    box.className = `fill-status ${sign}`;
    box.replaceChildren(sign ? ui.icon(...ICONS.check) : '',h('div',{class:'grow',role:'status'},h('p',{},text),left || ''),h('div',{class:'daily-actions'},...ways.filter(Boolean),main1 || ''));
    box.setAttribute('data-guide',done ? 'done' : look.question || look.unknown ? 'choose' : 'preview');
  }
  /** The last look before anything is written. */
  async function over() {
    await flush();
    const { look } = state, news = look.cells.flatMap(([v,by],i) => (by === 'typed' || by === 'guess' ? [i] : [])), open = look.cells.filter(([v]) => !v).length, fresh = state.target === state.names.length;
    const some = news.length < 9 ? news : [...news.slice(0,4),...[.4,.6,.8,1].map((x) => news[Math.ceil(x * news.length) - 1])];
    const nameless = fresh && state.heads && !state.name.trim();
    confirm(`Put it into ${place()}?`,`${many(news.length,'cell')} go into ${fresh ? `a new column${state.heads ? ` “${nameless ? 'New column' : state.name.trim()}”` : ''}` : `the empty cells of “${nameOf()}”`}${state.sheet ? ` on the sheet “${state.sheet}”` : ''}. Nothing else changes, and Undo takes them out again.`,
      [h('div',{class:'fill-scroll fill-sample'},h('table',{},h('tbody',{},some.map((i) => h('tr',{class:look.cells[i][1]},h('th',{},number(i)),h('td',{},others(i).slice(0,2).join(' · ')),h('td',{class:'fill-cell'},look.cells[i][0])))))),
        news.length > some.length ? ui.note(`These are ${some.length} of them, from the top to the bottom.`) : '',open ? ui.note(`${many(open,'row')} ${open === 1 ? 'stays' : 'stay'} empty.`,'tip') : ''].filter(Boolean),'Put them in',async () => render(await call('put')));
  }
  function work() {
    const { title,sheets,sheet,open,names,target,heads,kind,below } = state;
    typed = new Map(state.look.cells.flatMap(([v,by],i) => (by === 'typed' ? [[i,v]] : [])));
    only = false;
    const filed = kind === 'file' || kind === 'excel';
    const more = ui.button('More',() => ui.menu(more,[
      { text:'Copy the column', run:() => run(async () => { await call('copy'); say('The column is copied.'); }) },
      { text:'Copy the whole list', run:() => run(async () => { await call('copy',{ all:true }); say('The whole list is copied.'); }) },
      { text:'Save as a new file', run:() => run(async () => say(await call('save'))) },
      filed && { text:'Read it again', run:() => run(act('again')) },
      null,
      { text:'Clear this list', danger:true, run:() => run(async () => { state = null; clearTimeout(timer); timer = null; render(await ask('clear')); }) },
    ].filter((x) => x !== false)),'quiet');
    const pick = [
      sheets?.length > 1 && ui.field('Sheet',ui.select('Sheet',sheets,sheet,(name) => run(act('sheet',{ name })))),
      open.length && ui.field('Fill in',ui.select('Fill in',[[names.length,'A new column'],...open.map((c) => [c,`The gaps in “${names[c]}”`])],target,(col) => run(act('aim',{ col })))),
    ].filter(Boolean);
    const tick = h('label',{class:'daily-tick'},h('input',{ type:'checkbox', checked:heads, onchange:(e) => run(act('heads',{ on:e.target.checked })) }),'The first row is a heading');
    const status1 = h('div',{});
    const list = table();
    shown.status = status1;
    const bar = h('div',{class:'fill-bar'},h('span',{class:'fill-name'},ui.icon(...(filed ? ICONS.page : ICONS.finish)),h('b',{},title || 'Your list'),h('small',{},many(state.rows.length,'row'))),...pick,tick,more);
    if (pick.length) bar.setAttribute('data-guide','target');
    main.append(h('section',{class:'fill-work'},bar,status1,list),
      below ? ui.note(`Below an empty row there ${below === 1 ? 'is 1 more row' : `are ${below.toLocaleString('en-US')} more rows`}. I work on the list above it only.`,'tip') : '',
      ui.note(kind === 'example' ? 'This is an example. Nothing of it is kept.' : filed ? `Nothing goes into ${place()} before you press the button. Your list stays on this PC, encrypted, until you clear it.` : 'Your list stays on this PC, encrypted, until you clear it.','safe'));
    status();
    if (!state.done && !matchMedia('(pointer:coarse)').matches) cells.get(nextOpen() < 0 ? 0 : Math.min(nextOpen(),PAGE - 1))?.box?.focus({ preventScroll:true });
  }

  // --- a folder ----------------------------------------------------------------------------------------------------------------
  function folder() {
    const { folder:name,rows,dirs,examples,preview:p,done,watching } = state, where = new Map(examples), look = (fn) => action(...fn);
    const moves = (list,to) => h('div',{class:'fill-scroll'},h('table',{},h('thead',{},h('tr',{},h('th',{scope:'col'},'File'),h('th',{scope:'col',class:'fill-cell'},'Goes into'))),h('tbody',{},list.map((i) => h('tr',{},h('td',{},rows[i][0]),h('td',{class:'fill-cell'},to(i) || ''))))));
    const card = (title,text,acts,...body) => main.append(h('section',{class:'fill-work'},h('div',{class:'fill-status'},h('div',{class:'grow',role:'status'},h('p',{},h('b',{},title),' ',text)),h('div',{class:'daily-actions'},...acts.filter(Boolean))),...body));
    const close = look(['Close the folder',async () => render(await ask('clear')),'quiet']);
    if (done) {
      card(`${many(done.count,'file')} moved.`,done.reason ? `I stopped at “${rows[done.stopped][0]}”: ${done.reason[0].toLowerCase() + done.reason.slice(1)}. The later ones are where they were.` : 'They are in their folders.',[close,state.undo > 0 && look(['Undo',async () => { render(await ask('undoMoves')); say('The files are back where they were.'); }])]);
    } else if (p?.question) {
      card(`Where does “${rows[p.question.i][0]}” go?`,'Your two files fit more than one way of sorting.',[look(['Back',act('back'),'quiet'])],h('div',{class:'daily-actions fill-ways'},p.question.choices.filter((c) => c.value).map((c) => look([c.value,act('choose',{ value:c.value })]))));
    } else if (p?.unknown) card('I don’t see yet what these files have in common.','Move one more of the same kind.',[look(['Back',act('back')])]);
    else if (p) {
      card(p.count ? `${many(p.count,'file')} would move.` : 'No other file is of that kind.',`${p.label[0].toUpperCase() + p.label.slice(1)}.`,[look(['Back',act('back'),'quiet']),p.count && look([`Move ${many(p.count,'file')}`,act('apply'),'flow'])],p.count ? moves(p.next.map((x) => x.i),(i) => p.next.find((x) => x.i === i).after) : '');
      const more = p.count - p.next.length;
      if (more > 0 || p.odd.length) main.append(ui.note([more > 0 && `${many(more,'more file')} of the same kind.`,p.odd.length && `${many(p.odd.length,'file')} of another kind ${p.odd.length === 1 ? 'stays' : 'stay'} where ${p.odd.length === 1 ? 'it is' : 'they are'}.`].filter(Boolean).join(' '),'tip'));
    } else card(where.size < 2 ? `Move ${where.size ? 'one more file' : 'two files'} in “${name}”.` : 'I have seen two moves.',where.size < 2 ? `Do it in Windows’ own window: drag them into ${dirs.slice(0,3).map((d) => `“${d}”`).join(' or ')}. ${watching ? 'I see it by myself.' : ''}` : 'Now look at what would happen to the others.',
      [close,look(['Look again',async () => { state = await ask('view'); render(await ask('refresh',{ revision:state.revision })); }]),where.size > 1 && look(['Show me the others',act('inspect'),'flow'])],moves(rows.map((_,i) => i).slice(0,200),(i) => where.get(i)));
    main.append(ui.note('Files are only moved inside this folder. Nothing is written over or deleted.','safe'));
  }

  function render(s) {
    if (!alive()) return;
    clearTimeout(timer);
    clearTimeout(naming);
    timer = naming = null;
    state = s;
    head ||= ui.head('Fill in the rest','Do the first two rows. I do the rest, and you look it over first.');
    main.replaceChildren(head);
    say('');
    if (s.folder) return folder();
    if (!s.rows) return start();
    work();
  }
  on((data) => run(async () => {
    if (data?.changed) return say('I could not follow the last change. Press Look again when you are done moving.');
    if (data?.look || data?.inspect || data?.quick?.act === 'inspect') {
      if (!state?.rows) return say('Open a list first.');
      if (state.folder) return state.examples.length > 1 && !state.preview && !state.done ? render(await ask('inspect',{ revision:state.revision })) : null;
      await flush();
      shown.status.scrollIntoView({ block:'nearest' });
      return;
    }
    if (timer || sending) await flush();
    await view();
  }));
  async function view() {
    const s = await ask('view');
    if (s.want !== 'excel') return render(s);
    if (!s.rows) render(s);
    render(await ask('excel'));
  }
  await run(view);
  return () => { flush().then(named).catch(() => {}).finally(leave); };
}
