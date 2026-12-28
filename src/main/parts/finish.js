'use strict';
// "Fill in the rest": they do the first two rows of a list, Bob does the others on this PC, and after they have looked it over it
// goes back into the file or into Excel as a new column. Sorting a folder by two examples works with the same rules.
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { voice, page, ask, record } = require('../daily/common');
const { table, infer, difference, prompt } = require('../daily/pattern');
const list = require('../daily/list-file');
const { Filling } = require('../daily/filling');
const { folder, moves, transfer } = require('../daily/workspace');
const { runPattern } = require('../routines');
const { saveNew } = require('../save-once');
const { tidy } = require('../language');
const { mark } = require('../undo/back');

const DEMO = ['First\tLast\tCity\tEmail', 'Ana\tRuiz\tMadrid', 'Tom\tBerg\tOslo', 'Lea\tKim\tSeoul', 'Noah\tStone\tDenver', 'Mia\tRossi\tRome', 'Omar\tHaddad\tCairo', 'Ella\tNovak\tPrague', 'Jon\tPark\tBoston', 'Ida\tLund\tMalmö', 'Max\tWolf\tBerlin', 'Zoe\tMartin\tParis', 'Ben\tOrtiz\tAustin'].join('\n');
const RUN = 400; // rows that go into Excel at once

module.exports = (ctx,{ save_ms = 900 } = {}) => {
  const { talk,home,settings } = ctx, db = record(ctx,'finish');
  let it, revision, done = null, controller, saving, want = '';
  let w, busy = false, previous, watcher, timer; // the folder that is being sorted
  const dialog = () => (ctx.electron || require('electron')).dialog, office = () => ctx.parts?.office?.inside?.office, history = () => ctx.parts?.undo?.inside;

  // --- the list ----------------------------------------------------------------------------------------------------------
  /** The list they were at, also after Bob was closed. */
  function current() {
    if (!it && !w && db.list().length) try {
      const s = db.read();
      if (Array.isArray(s.rows)) { it = new Filling(s); revision = randomUUID(); }
    } catch {}
    return it;
  }
  function keep() {
    clearTimeout(saving);
    if (!it || it.from.kind === 'example') return;
    saving = setTimeout(write,save_ms);
    saving.unref?.();
  }
  function write() {
    clearTimeout(saving);
    saving = null;
    if (it && it.from.kind !== 'example') try { db.put(it.save()); } catch (e) { console.error('Fill in the rest:',e.message); }
  }
  function forget() {
    clearTimeout(saving);
    controller?.abort();
    it = done = null;
    for (const x of db.list()) db.drop(x.id);
  }
  function begin(s) {
    endWatch();
    controller?.abort();
    clearTimeout(saving);
    w = null;
    it = new Filling(s);
    done = null;
    revision = randomUUID();
    write();
    return show();
  }
  function changed() {
    done = null;
    revision = randomUUID();
    keep();
  }
  function show() {
    const undo = previous ? previous.count : 0, wanted = want;
    want = '';
    if (w) return { ...folderView(), undo };
    if (!current()) return { undo, want:wanted, excel:!!office()?.can('excel') };
    const { kind, file, sheet, sheets, title, below } = it.from, seen = it.look(), helped = seen.unknown && it.share();
    return { undo, want:wanted, revision, kind, title:title || (file && path.basename(file)) || '', sheet, sheets, below, rows:it.rows, names:it.names, heads:it.heads, target:it.target, open:it.open.map((g) => g.col), name:it.name,
      look:{ ...seen, share:helped || null, secret:seen.unknown && !helped }, done:done && { count:done.count, open:done.open }, first:kind === 'file' || kind === 'excel' ? (it.from.top || 1) + (it.heads ? 1 : 0) : 1, key:!!settings.key?.() };
  }
  const mine = (fn) => (data,check) => {
    if (!current()) throw Error('Open a list first.');
    if (data?.revision && data.revision !== revision) throw Error('The list has changed. Look at it again.');
    return fn(data,check);
  };
  async function openFile(file,sheet,typed) {
    const got = await list.read(file,sheet);
    return begin({ ...got, kind:'file', typed });
  }

  // --- Excel itself --------------------------------------------------------------------------------------------------------
  /** Reads what is selected, or the table around it when that is only a cell. Excel gives 80 rows at a time. */
  async function fromExcel() {
    const o = office();
    if (!o?.can('excel')) throw Error('Excel is not open. Open your list there and select it, or open the file here.');
    let got = await o.ask('excel','read',{ at:'selection' });
    if (got.rows < 3) got = await o.ask('excel','read',{ at:'' });
    if (got.empty) throw Error('There is nothing in the part that is selected in Excel.');
    if (got.rows > 5001 || got.columns > 26) throw Error('That is too large for me. Select up to 5,000 rows and 26 columns.');
    const name = got.sheet, [from,to = from] = got.at.split(':'), first = Number(from.replace(/\D/g,'')), last = first + got.rows - 1, left = list.column(from), right = list.letters(left + got.columns - 1), lines = new Map();
    const take = (text) => {
      for (const line of text.split('\n').slice(1)) {
        const [n,...cells] = line.split('\t');
        lines.set(Number(n),cells.map((s) => s.trim()));
      }
    };
    take(got.text);
    for (let next = end(got,first), rounds = 0; next <= last && rounds < 200; rounds++) {
      got = await o.ask('excel','read',{ at:`${sheetName(name)}!${list.letters(left)}${next}:${right}${last}` });
      take(got.text);
      next = end(got,next);
    }
    const all = Array.from({ length:last - first + 1 },(_,i) => ({ n:first + i, cells:lines.get(first + i) || [] })), part = list.block(all);
    if (part.rows.length < 3) throw Error('That list is too short. I need at least three rows.');
    return begin({ ...part, left:left + part.left, kind:'excel', doc:got.full, title:got.name, sheet:name, sheets:[] });
  }
  /** The row after those that came, as the answer says where it was cut. */
  const end = (got,from) => (/only \$?[A-Z]+\$?\d+(?::\$?[A-Z]+\$?(\d+))? is shown/.exec(got.more || '')?.[1] ? Number(/:\$?[A-Z]+\$?(\d+) is shown/.exec(got.more)[1]) : from + got.rows - 1) + 1;
  const sheetName = (s) => `'${String(s).replace(/'/g,"''")}'`;
  /** As text and never as a formula, and with the zeros at the front. */
  const plain = (s) => (/^[=+@]|^-(?!\d+(?:\.\d+)?$)|^0\d/.test(s) ? "'" + s : s);
  /** @param cells Map: row of the sheet → text */
  async function intoExcel(doc,{ sheet,col,cells,head }) {
    const o = office(), was = o.now, all = [...cells].sort(([a],[b]) => a-b), steps = [];
    if (head) all.unshift([head.n,head.text]);
    const back = async () => { for (const step of steps.splice(0).reverse()) await o.ask('excel','undo',{ step },{ doc }); };
    try {
      o.now = { text:'Fill in the rest of ' + path.basename(doc), said:'I filled in a column.' }; // how the History page calls it
      for (let i=0;i<all.length;) {
        const run = [all[i++]];
        while (i < all.length && run.length < RUN && all[i][0] === run.at(-1)[0] + 1) run.push(all[i++]);
        const got = await o.ask('excel','write',{ at:`${sheetName(sheet)}!${list.letters(col)}${run[0][0]}`, rows:run.map(([,v]) => [plain(v)]) },{ doc });
        if (got.ask || got.replaced?.length) {
          if (got.undo) steps.push(got.undo);
          throw Error('There is something in that column of the sheet now. Read it again from Excel.');
        }
        if (got.undo) steps.push(got.undo);
      }
    } catch (e) { await back().catch(() => {}); throw e; }
    finally { o.now = was; }
    return { back };
  }

  // --- into the file ---------------------------------------------------------------------------------------------------------
  async function intoFile(file,job,check) {
    const { was,data } = await list.filled(file,job);
    if (list.hash(was) !== it.from.hash) {
      const again = await list.read(file,job.sheet);
      if (JSON.stringify(again.rows) !== JSON.stringify(it.all)) throw Error(path.basename(file) + ' has changed since I opened it. Press “Read it again”.');
    }
    check();
    const books = history()?.journal, entry = books?.begin({ text:'Fill in the rest of ' + path.basename(file), how:'instant' }), before = entry && await mark(file).catch(() => null), copy = before && await books.keep(entry,file);
    let step;
    try {
      await list.put(file,data,was);
      // Only what is there now counts, not what was meant to be.
      if (list.hash(await list.bytesOf(file)) !== list.hash(data)) throw Error('The file did not take it. Is there room on the disk?');
      if (copy) step = books.step(entry,{ op:'doc', file, copy, before, after:await mark(file) });
    } catch (e) {
      if (entry) books.drop(entry);
      throw e;
    }
    if (entry && !step) books.drop(entry);
    else if (entry) { books.patch(entry,{ end:Date.now(), said:'I filled in a column of ' + path.basename(file) + '.', outcome:'done' }); books.close(entry); }
    return { hash:list.hash(data), async back() {
      await list.put(file,was,data);
      if (step) { books.mark(entry,step,{ undone:true }); books.patch(entry,{ undone:Date.now() }); books.close(entry); }
    } };
  }
  async function put(_,check) {
    const { kind,file,doc,sheet,top = 1,left = 0 } = it.from, cells = new Map(), results = it.result();
    if (!results.size) throw Error('There is nothing to put in yet. Do the first two rows.');
    for (const [i,text] of results) cells.set(top + (it.heads ? 1 : 0) + i,text);
    const fresh = it.target === it.names.length, col = left + it.target, job = { sheet, col, cells, width:it.names.length, head:fresh && it.heads ? { n:top, text:it.title() } : null };
    let into;
    if (kind === 'excel') into = await intoExcel(doc,job);
    else if (kind === 'file') {
      try { into = await intoFile(file,job,check); }
      catch (e) {
        // While Excel has the file open, it is Excel that has to take it.
        if (!e.held || !/\.xls[xm]$/i.test(file) || !office()?.can('excel')) throw e;
        try { into = await intoExcel(file,job); } catch { throw e; }
      }
    } else throw Error('This list has no file. Copy the column, or save it as a new file.');
    // What is in the file now is the list from here on: rows that stayed open can be done next, or another column.
    const before = it, rows = it.all.map((r) => { const row = [...r]; row[it.target] ||= ''; return row; });
    if (job.head) rows[0][it.target] = job.head.text;
    for (const [i,text] of results) rows[i + (it.heads ? 1 : 0)][it.target] = text;
    const gap = rows.some((r,i) => !r[before.target] && (i || !before.heads));
    it = new Filling({ ...before.from, hash:into.hash, rows, heads:before.heads, target:gap ? before.target : rows[0].length });
    done = { count:results.size, open:gap ? before.rows.length - results.size - before.rows.filter((_,i) => before.had(i)).length : 0, back:into.back, before };
    revision = randomUUID();
    write();
    return show();
  }
  /** Text that begins like a formula would be run by a spreadsheet. */
  const cell = (s) => (/^\s*[=@+\-]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? "'" + s : s);
  function column() {
    const { cells } = it.look();
    return (it.heads ? [it.title()] : []).concat(cells.map(([v]) => v));
  }

  // --- a folder ------------------------------------------------------------------------------------------------------------
  function endWatch() { watcher?.close(); clearTimeout(timer); watcher = null; }
  function openFolder(f) {
    endWatch();
    write();
    w = { rows:f.files.map((name) => [name]),f,target:1,examples:new Map(),edits:[],revision:randomUUID() };
    try {
      watcher = fs.watch(f.root,{persistent:false},() => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (busy || !w || w.preview || w.done) return;
          exclusive(async () => {
            const old = w.revision;
            await refresh();
            if (w && w.revision !== old) home.tell('finish',{update:true});
          }).catch(() => { if (w && !w.done) home.tell('finish',{changed:true}); });
        },500);
      });
      watcher.on('error',endWatch);
    } catch { endWatch(); }
    return show();
  }
  function folderView() {
    const {rows,f,examples,preview,done:over,revision:at} = w;
    return { folder:path.basename(f.root),rows,revision:at,dirs:f.dirs,watching:!!watcher,examples:[...examples],preview,done:over,results:w.results };
  }
  function train(changes) {
    if (JSON.stringify([...w.examples]) === JSON.stringify(changes.map(({i,after}) => [i,after]))) return;
    w.edits = [];
    w.examples.clear();
    for (const {i,after} of changes) {
      if (!Number.isInteger(i) || !w.rows[i] || !w.f.sub.has(after)) throw Error('Check where that file went.');
      w.examples.set(i,after);
      w.edits.push({i,before:'',after});
    }
    w.edits = w.edits.slice(-6);
    w.revision = randomUUID();
    w.preview = w.options = null;
  }
  async function refresh() {
    const original = w;
    if (!w || w.done) return;
    const changes = await moves(original.f);
    if (original !== w) throw Error('Open the folder again.');
    train(changes);
  }
  function preview(options) {
    w.options = options;
    w.revision = randomUUID();
    const question = options.length && difference(options);
    if (!options.length) w.preview = { unknown:true };
    else if (question) w.preview = { question };
    else {
      const {label,results} = options[0];
      w.steps = results.map((after,i) => ({i,after})).filter(({i}) => !w.examples.has(i));
      // Files of a kind that was not shown stay where they are.
      const odd = w.steps.filter((x) => !x.after);
      w.steps = w.steps.filter((x) => x.after);
      w.preview = {label,count:w.steps.length,next:w.steps.slice(0,200),odd:odd.map((x) => x.i)};
    }
    return show();
  }
  async function exclusive(fn) {
    if (busy) throw Error('Wait for the previous step to finish.');
    busy = true;
    try { return await fn(); } finally { busy = false; }
  }
  const change = (fn) => (data,check) => exclusive(async () => {
    if (!w || data?.revision !== w.revision || w.done) throw Error('The examples changed. Look at them again.');
    return fn(data,check);
  });

  const leave = () => { endWatch(); controller?.abort(); if (w && !w.done) w = null; if (saving) write(); };
  const edge = page(ctx,'finish',{
    view:show,
    example:() => begin({ rows:table(DEMO), kind:'example', title:'Guest list', typed:[[0,'ana.ruiz@example.com'],[1,'tom.berg@example.com']] }),
    load:(text) => { const rows = table(text); return begin({ rows, kind:'paste', title:'The list you pasted' }); },
    clear:() => exclusive(() => { if (w) w = null; else forget(); endWatch(); return show(); }),
    open:(file) => exclusive(() => openFile(String(file || ''))),
    pick:(kind,check) => exclusive(async () => {
      const dir = kind === 'folder';
      const {filePaths,canceled} = await dialog().showOpenDialog(home.window(),dir ?
        {title:'Choose a folder to sort',properties:['openDirectory']} :
        {title:'Open a list or an Excel file',properties:['openFile'],filters:[{name:'Lists and Excel files',extensions:list.KINDS.map((k) => k.slice(1))}]});
      if (canceled || !filePaths[0]) return show();
      check();
      if (!dir) return openFile(filePaths[0]);
      const f = await folder(filePaths[0]);
      check();
      return openFolder(f);
    }),
    excel:() => exclusive(fromExcel),
    sheet:mine(({ name }) => exclusive(() => openFile(it.from.file,name))),
    /** The file or the selection once more. What they typed stays in the rows that are still the same. */
    again:mine(() => exclusive(async () => {
      const old = it, typed = (s) => [...old.typed].filter(([i]) => JSON.stringify(s.rows[i]) === JSON.stringify(old.rows[i]));
      if (old.from.kind === 'excel') await fromExcel();
      else await openFile(old.from.file,old.from.sheet);
      if (it.heads !== old.heads) it.headings(old.heads);
      if (it.names.length === old.names.length) { it.name = old.name; it.aim(old.target); it.typed = new Map(typed(it)); }
      changed();
      return show();
    })),
    heads:mine(({ on }) => { it.headings(!!on); changed(); return show(); }),
    aim:mine(({ col }) => { it.aim(col); changed(); return show(); }),
    name:mine(({ text }) => { it.name = String(text || '').replace(/\s+/g,' ').slice(0,80); keep(); return it.title(); }),
    /** With every key: only what is on the page changes, and it costs nothing. */
    fill:mine(({ changes }) => { it.type(changes); changed(); const s = show(); return { revision:s.revision, look:s.look }; }),
    model:mine(async (_,check) => {
      const examples = it.share(), asked = it;
      if (!it.look().unknown || !examples) throw Error('Do the first two rows, then I can ask.');
      controller = new AbortController();
      const reply = await ask(ctx,prompt,examples,AbortSignal.any([controller.signal,AbortSignal.timeout(30000)]),700);
      check();
      if (asked !== it) throw Error('The list has changed. Look at it again.');
      const found = it.help(reply?.rule);
      changed();
      return { ...show(), nothing:!found };
    }),
    copy:mine(({ all }) => {
      const col = column(), rows = all ? it.all.map((r,i) => { const row = [...r]; row[it.target] = col[i]; return row; }) : col.map((v) => [v]);
      ctx.clipboard.writeText(rows.map((r) => r.map((s) => cell(s || '')).join('\t')).join('\r\n'));
    }),
    save:mine(async (_,check) => {
      const col = column(), text = '\ufeff' + it.all.map((r,i) => { const row = [...r]; row[it.target] = col[i]; return row.map((s) => list.quoted(s || '',',')).join(','); }).join('\r\n') + '\r\n';
      const name = (it.from.file ? path.basename(it.from.file,path.extname(it.from.file)) : it.from.title || 'List').replace(/\.\w{2,5}$/,'').replace(/[<>:"|?*\\/]/g,' ');
      const {filePath,canceled} = await dialog().showSaveDialog(home.window(),{defaultPath:name + ' filled in.csv',filters:[{name:'List for Excel',extensions:['csv']}]});
      if (canceled || !filePath) return '';
      check();
      const r = await saveNew(/\.csv$/i.test(filePath) ? filePath : filePath+'.csv',Buffer.from(text),{check});
      return (r.reused ? 'Already saved at ' : 'Saved to ') + r.file;
    }),
    put:mine((data,check) => exclusive(() => { check(true); return put(data,check); })),
    undo:mine(() => exclusive(async () => {
      if (!done?.back) throw Error('There is nothing to undo here.');
      const { before } = done;
      try { await done.back(); } catch (e) { throw e.held ? e : Error('The file has been changed since, so I left it. The version from before is on the History page.'); }
      it = before;
      done = null;
      revision = randomUUID();
      write();
      return show();
    })),
    // The folder
    refresh:change(async () => { await refresh(); return show(); }),
    inspect:change(async () => {
      await refresh();
      if (w.edits.length < 2) throw Error('Move two files into their folders first.');
      return preview(infer(w.rows,w.edits,true));
    }),
    back:change(() => { w.options = w.preview = w.steps = null; w.revision = randomUUID(); return show(); }),
    choose:change(({value}) => {
      const q = w.preview?.question;
      if (!q || !q.choices.some((c) => c.value === value)) throw Error('Choose one of these.');
      return preview(w.options.filter((o) => o.results[q.i] === value));
    }),
    apply:change(async ({revision:seen},check) => {
      if (!w.preview?.count || w.options.length !== 1) throw Error('Look at the files first.');
      await refresh();
      check(true);
      if (w.revision !== seen) throw Error('The folder has changed. Look at it again.');
      endWatch();
      const job = w, batch = await runPattern(job.steps,({i,after}) => transfer(job.f,i,after),check);
      if (batch.count) previous = batch;
      job.done = {count:batch.count,stopped:batch.stopped,reason:batch.reason,odd:job.preview.odd};
      job.preview = null;
      job.revision = randomUUID();
      return show();
    }),
    undoMoves:() => exclusive(async () => {
      if (!previous) throw Error('There is nothing to undo here.');
      try { await previous.undo(); } catch { throw Error('A file has changed or its old name is taken. Clear that up and press Undo again.'); }
      previous = null;
      w = null;
      return show();
    }),
  },leave);
  voice(talk,'finish',{ order:7.11, match(text,info={}) {
    if (info.practice || info.wasAsked) return;
    const t = tidy(text).toLowerCase().replace(/[?!.]+$/,'').replace(/^(?:please |can you |could you |bob,? )+/,'').replace(/ (?:for me|please)$/,'');
    const rest = /^(?:fill in|fill out|finish|complete) the rest(?: of (?:the|this|my) (?:list|column|table|sheet|spreadsheet|rows))?$/.exec(t), named = /(?:list|column|table|sheet|rows)$/.test(t);
    const here = edge.active() && (it || w), sheet = office()?.front?.() === 'excel';
    if (rest ? !(named || here || sheet) : !/^(?:finish it|see what i(?:’|'| a)m doing|open (?:finish it|fill in the rest))$/.test(t)) return;
    if (t === 'finish it' && ctx.parts['live-typing']?.pen?.now) return; // the text that he is typing for them
    return {care:'soon',run:() => {
      if (here) {
        home.open();
        home.tell('finish',{ look:true });
        return {answer:'Look it over, then press the orange button.'};
      }
      want = rest && sheet ? 'excel' : '';
      if (ctx.parts.quick) ctx.parts.quick.show('finish');
      else home.open('finish');
      return {answer:want ? 'I’m reading your selection. Do the first two rows, and I do the rest.' : 'Open a list or an Excel file. Do the first two rows, and I do the rest.'};
    }};
  } });
  ctx.onQuit?.(() => { if (saving) write(); });
  return { list:db.list, drop(id) { clearTimeout(saving); it = done = null; db.drop(id); home.tell('finish',{update:true}); } };
};
