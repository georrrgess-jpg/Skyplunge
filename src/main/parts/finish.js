'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { voice, page, ask } = require('../daily/common');
const { table, infer, difference, validate, prompt } = require('../daily/pattern');
const { folder, moves, transfer, readRows, delta } = require('../daily/workspace');
const { runPattern } = require('../routines');
const { saveNew } = require('../save-once');
const { tidy } = require('../language');
const { secretText,secretColumn } = require('../evidence/sensitive');

module.exports = (ctx) => {
  const { talk,home,settings } = ctx;
  let w, busy = false, previous, watcher, timer, controller;
  const dialog = () => (ctx.electron || require('electron')).dialog;
  function endWatch() { watcher?.close(); clearTimeout(timer); watcher = null; }
  function reset() { endWatch(); controller?.abort(); w = null; }
  function open(rows, file, f) {
    reset();
    w = { rows,file,f,target:rows[0].length,examples:new Map(),edits:[],offered:false,revision:randomUUID() };
    if (file || f) {
      try {
        watcher = fs.watch(file || f.root,{persistent:false},() => {
          clearTimeout(timer);
          timer = setTimeout(() => {
            if (busy || !w || w.preview || w.done) return;
            exclusive(async () => {
              const old = w.revision;
              await refresh();
              if (w && w.revision !== old) home.tell('finish',{update:true});
            }).catch(() => {
              if (w && !w.done) home.tell('finish',{changed:true});
            });
          },500);
        });
        watcher.on('error',endWatch);
      } catch { endWatch(); }
    }
    return show();
  }
  function show() {
    const undo = previous ? previous.count : 0;
    if (!w) return {undo};
    const {rows,f,file,target,examples,offer,preview,done,revision} = w;
    return { rows,revision,dirs:f?.dirs,file:file && path.basename(file),folder:f && path.basename(f.root),watching:!!watcher,
      target,examples:[...examples],offer,preview,done,undo,results:w.results };
  }
  function train(changes) {
    const keys = new Set();
    for (const {i,after} of changes) {
      if (keys.has(i) || !Number.isInteger(i) || !w.rows[i] || typeof after !== 'string' || after.length > 1000 ||
        /[\t\r\n]/.test(after) || (w.f && after && !w.f.sub.has(after))) throw Error('Check the example in that row.');
      keys.add(i);
    }
    if (JSON.stringify([...w.examples]) === JSON.stringify(changes.map(({i,after}) => [i,after]))) return;
    w.edits = [];
    w.examples.clear();
    for (const {i,after} of changes) {
      const before = w.rows[i][w.target] || '';
      if (!after.trim() || after === before) continue;
      w.examples.set(i,after);
      w.edits.push({i,before,after});
    }
    w.edits = w.edits.slice(-6);
    w.revision = randomUUID();
    w.offer = false;
    w.preview = w.options = null;
    if (!w.offered && w.edits.length >= 3 && settings.get('forward') !== 'quiet' && candidates().length) w.offered = w.offer = true;
  }
  function candidates(model) {
    return infer(w.rows,w.edits,!!w.f,model).filter((o) => [...w.examples].every(([i,v]) => o.results[i] === v));
  }
  async function refresh() {
    const original = w;
    if (!w || w.done || (!w.file && !w.f)) return;
    const changes = original.f ? await moves(original.f) : delta(original.rows,await readRows(original.file),original.target);
    if (original !== w) throw Error('Open the source again.');
    train(changes);
  }
  function preview(options,remote=false) {
    w.offer = false;
    w.options = options;
    w.revision = randomUUID();
    if (!options.length) {
      const examples = w.edits.map((e) => ({row:w.rows[e.i],answer:e.after}));
      const sensitive = examples.some(({row,answer}) => secretText([...row,answer].join('\t')) || row.some(secretColumn));
      const canAsk = !w.f && !remote && !sensitive && JSON.stringify(examples).length < 8000;
      w.preview = {unknown:true,canAsk,sensitive,examples:canAsk ? examples : []};
    } else {
      const question = difference(options);
      if (question) w.preview = {question,remote};
      else {
        const {label,results} = options[0];
        w.steps = results.map((after,i) => ({i,after})).filter(({i,after}) =>
          !w.examples.has(i) && (!after || after !== w.rows[i][w.target]));
        const odd = w.steps.filter((x) => !x.after);
        const count = odd.length ? w.steps.indexOf(odd[0]) : w.steps.length;
        w.preview = {label,remote,count,next:w.steps.slice(0,5),odd:odd.map((x) => x.i)};
      }
    }
    return show();
  }
  function inspect() {
    if (w.edits.length < 2) throw Error('Enter at least two changed results first.');
    return preview(candidates());
  }
  async function exclusive(fn) {
    if (busy) throw Error('Wait for the previous step to finish.');
    busy = true;
    try { return await fn(); } finally { busy = false; }
  }
  function change(fn,allowDone=false) {
    return (data,check) => exclusive(async () => {
      if (!w || data?.revision !== w.revision || (w.done && !allowDone)) throw Error('The examples changed. Refresh this view.');
      return fn(data,check);
    });
  }
  function lines(all) {
    if (w.f || !w.results) throw Error('Run the preview first.');
    // Escape formula-like text when copied into a spreadsheet.
    const cell = (s) => /^\s*[=@+\-]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? "'" + s : s;
    return w.rows.map((r,i) => {
      const row = all ? [...r] : [];
      row[all ? w.target : 0] = w.results[i];
      return row.map(cell).join('\t');
    }).join('\r\n');
  }
  const edge = page(ctx,'finish',{
    view:show,
    load:(text) => exclusive(() => open(table(text))),
    clear:() => exclusive(() => { reset(); return show(); }),
    pick:(kind,check) => exclusive(async () => {
      const dir = kind === 'folder';
      const {filePaths,canceled} = await dialog().showOpenDialog(home.window(),dir ?
        {title:'Choose a folder to sort',properties:['openDirectory']} :
        {title:'Choose a table or list',properties:['openFile'],filters:[{name:'Table or list',extensions:['csv','tsv','txt']}]});
      if (canceled || !filePaths[0]) return show();
      check();
      const file = filePaths[0];
      if (dir) {
        const f = await folder(file);
        check();
        return open(f.files.map((name) => [name]),null,f);
      }
      const rows = await readRows(file);
      check();
      return open(rows,file);
    }),
    target:change(({col}) => {
      if (w.f || w.examples.size || !Number.isInteger(col) || col < 0 || col > w.rows[0].length) throw Error('Choose a column before making edits.');
      w.target = col;
      w.revision = randomUUID();
      return show();
    }),
    edit:change(({changes}) => {
      if (w.file || w.f || w.preview || !Array.isArray(changes)) throw Error('Update the original or return to examples.');
      train(changes);
      return show();
    }),
    refresh:change(async () => { await refresh(); return show(); }),
    inspect:change(async () => { await refresh(); return inspect(); }),
    back:change(() => { w.options = w.preview = w.steps = null; w.revision = randomUUID(); return show(); }),
    choose:change(({value}) => {
      const q = w.preview?.question;
      if (!q || !q.choices.some((c) => c.value === value)) throw Error('Choose an example from the preview.');
      return preview(w.options.filter((o) => o.results[q.i] === value));
    }),
    model:change(async ({revision},check) => {
      if (!w.preview?.canAsk || w.f || candidates().length) throw Error('Use a local rule or edit the examples.');
      await refresh();
      if (w.revision !== revision) throw Error('Examples changed. Preview them again.');
      controller = new AbortController();
      const examples = w.preview.examples;
      w.preview.canAsk = false;
      const reply = await ask(ctx,prompt,examples,AbortSignal.any([controller.signal,AbortSignal.timeout(30000)]),700);
      check();
      const rule = validate(reply?.rule,w.rows[0].length);
      return preview(rule ? candidates(rule) : [],true);
    }),
    apply:change(async ({revision},check) => {
      if (!w.preview?.count || w.options.length !== 1) throw Error('Preview a single matching rule first.');
      await refresh();
      check(true);
      if (w.revision !== revision) throw Error('The source changed. Review it again.');
      endWatch();
      const job = w;
      job.results = job.rows.map((r,i) => job.examples.get(i) ?? r[job.target] ?? '');
      const batch = await runPattern(job.steps,async ({i,after}) => {
        if (job.f) return transfer(job.f,i,after);
        const before = job.results[i];
        job.results[i] = after;
        return () => { job.results[i] = before; };
      },check);
      if (job.f && batch.count) previous = batch;
      if (job.f) for (const step of job.steps.slice(0,batch.count)) job.results[step.i] = step.after;
      job.batch = batch;
      job.done = {count:batch.count,stopped:batch.stopped,reason:batch.reason,odd:batch.odd};
      job.preview = null;
      job.revision = randomUUID();
      return show();
    }),
    copy:change(({all}) => { ctx.clipboard.writeText(lines(all)); },true),
    save:change(async (_,check) => {
      const bytes = Buffer.from(lines(true));
      const {filePath,canceled} = await dialog().showSaveDialog(home.window(),{defaultPath:'Finished.tsv',filters:[{name:'Tab separated',extensions:['tsv']}]});
      if (canceled || !filePath) return '';
      check();
      const r = await saveNew(/\.tsv$/i.test(filePath) ? filePath : filePath+'.tsv',bytes,{check});
      return (r.reused ? 'Already saved at ' : 'Saved to ') + r.file;
    },true),
    undo:(what) => exclusive(async () => {
      const batch = what === 'folder' ? previous : w?.batch;
      if (!batch) throw Error('Nothing to undo.');
      try { await batch.undo(); } catch { throw Error('An original name is occupied or a file has changed. Resolve it and retry Undo.'); }
      if (batch === previous) previous = null;
      if (batch === w?.batch) {
        if (w.f) reset();
        else { w.results = w.done = w.batch = null; w.revision = randomUUID(); }
      }
      return show();
    }),
  },reset);
  voice(talk,'finish',{ order:7.11, match(text,info={}) {
    if (info.practice || info.wasAsked) return;
    const t = tidy(text).toLowerCase().replace(/[?!.]+$/,'');
    if (!/^(?:finish it|(?:can you |do you )?see what i(?:’|'| a)m doing|open finish it)$/.test(t)) return;
    if (t === 'finish it' && ctx.parts['live-typing']?.pen?.now) return; // the text that he is typing for them
    return {care:'soon',run:() => {
      if (edge.active() && w && !w.done) {
        home.open();
        home.tell('finish',{inspect:true});
        return {answer:'Check the examples and preview in Finish it.'};
      }
      if (ctx.parts.quick) ctx.parts.quick.show('finish');
      else home.open('finish');
      return {answer:'Choose a table, list or folder in Finish it and show me two changes.'};
    }};
  } });
};
