'use strict';
// Learn a Windows program while helping there. Automatic visits cannot open
// anything. Tours and demonstrations need a live, focused, private Home page.
const path = require('node:path');
const { createHash } = require('node:crypto');
const { page, record, voice } = require('../daily/common');
const { forget } = require('../safe-file');
const { saveNew } = require('../save-once');
const { target, same, cancelled, scan, mark } = require('../programs/discover');
const { build, revise, detail, share, signature, passive } = require('../programs/guide');
const MARK = 'Control+Shift+F9';
const sleep = (ms) => new Promise((r) => setTimeout(r,ms));
const titleOf = (g) => g.exe.slice(0,1).toUpperCase() + g.exe.slice(1);
const waitText = 'Switch to the program within 12 seconds. Leave it in front until I finish.';
const blocked = 'I need a regular Windows program in front. Private, browser, sign-in and administrator windows are skipped.';
const inactive = 'Open Program guides again to load the latest changes.';
const spare = () => ({ automatic:true, guides:[] });

module.exports = (ctx, { probe, wait = sleep, rest } = {}) => {
  const { settings, agent, talk, home, input } = ctx;
  const electron = ctx.electron?.safeStorage ? ctx.electron : require('electron');
  const db = record({ ...ctx,electron },'programs');
  const file = path.join(ctx.app.getPath('userData'),'programs-private.json');
  const account = () => createHash('sha256').update(settings.key?.() || '').digest('hex');
  let owner = account(), generation = settings.keyGeneration, data, broken = false, revision = 0;
  let locked = false, quit = false, task, job, selected, demo, message = '', notification = 0;
  const own = () => !quit && (generation == null ? account() === owner : generation === settings.keyGeneration);
  const allowed = () => own() && !locked && !broken && ctx.isWin && electron.safeStorage?.isEncryptionAvailable?.() &&
    settings.get('learning') !== false &&
    settings.get('memory') !== false && !ctx.parts?.rewind?.watcher?.paused && !agent.approval && !talk.asked;
  const available = () => allowed() && !agent.running && !talk.by && !talk.jobs?.starting &&
    !talk.jobs?.submitting?.() && !talk.localTask?.();
  const caption = (text) => talk.emit('local-caption',{ kind:'say',text });
  const current = () => data.guides.find((g) => g.id === selected) || data.guides[0];
  const refresh = () => { if (visit.active()) home.tell('programs',{ refresh:true }); };
  function load() {
    try {
      data = db.read()[owner] || spare();
      if (!Array.isArray(data.guides)) throw Error();
      broken = false;
    } catch { data = spare(); broken = true; }
    selected = current()?.id;
  }
  function save(value, erase = false) {
    if (!own() || broken) throw Error(inactive);
    const records = db.read();
    if (!value.guides.length && value.automatic) delete records[owner];
    else records[owner] = value;
    if (Object.keys(records).length) db.put(records);
    else for (const v of db.list()) db.drop(v.id);
    data = value;
    revision++;
    if (erase) forget(file);
  }
  function store(g, select = true) {
    const others = data.guides.filter((x) => x.id !== g.id);
    if (others.length >= 30) throw Error('There are 30 guides. Forget an older one before adding another.');
    save({ ...data,guides:[g,...others] },true);
    if (select) selected = g.id;
  }
  function view() {
    if (!own()) throw Error(inactive);
    const g = current();
    return { revision, windows:!!ctx.isWin, broken, enabled:!!allowed(), automatic:data.automatic, message,
      task:task?.kind || '', guide:g, demo:demo && { slot:demo.slot,name:demo.name,rows:demo.rows },
      guides:data.guides.map((g) => ({ id:g.id,title:titleOf(g),version:g.version,at:g.at,count:g.rows.length })) };
  }
  function guard(req) {
    if (!own() || broken || req?.revision !== revision || (req.guide && req.guide !== current()?.id)) throw Error(inactive);
  }
  function stop(text = '') {
    const was = task;
    task = null;
    was?.stop();
    if (was?.shortcut) electron.globalShortcut.unregister(MARK);
    demo = null;
    message = text;
    if (was) refresh();
  }
  function drop(id) {
    if (!own() || !id || !data.guides.some((g) => g.id === id)) return;
    stop();
    job?.stop();
    save({ ...data,guides:data.guides.filter((g) => g.id !== id) },true);
    selected = current()?.id;
    message = 'Guide forgotten on this PC.';
    refresh();
  }
  function begin(kind) {
    if (task || !available()) throw Error('Finish any open question or job and check your learning and memory settings.');
    const op = { ...cancelled(),kind,revision };
    op.active = () => task === op && !op.stopped() && available() && revision === op.revision && (kind === 'voice' || visit.active());
    task = op;
    demo = null;
    return op;
  }
  const status = (s) => { message = s; refresh(); };
  async function pick(op) {
    const raw = input.raw;
    for (let i = 0; i < 120 && op.active(); i++) {
      await wait(100);
      if (!op.active()) break;
      const id = raw.foreground();
      if (!id || raw.ownWindow(id)) continue;
      // Wait for Alt+Tab to settle without reading any other window.
      await wait(480);
      if (!op.active() || Number(raw.foreground()) !== Number(id)) break;
      const t = target(ctx,false,probe);
      if (!t) throw Error(blocked);
      return t;
    }
    throw Error('I stopped before finding a stable program window. Start again when ready.');
  }
  async function demonstrate(op,t,req) {
    const g = current();
    if (!Number.isInteger(req.slot) || req.slot < 0 || req.slot > 2 || !req.name) throw Error('Name one of the three jobs first.');
    // Validate a title without keeping any job until review.
    revise(g,{ kind:'overview',note:req.name,use:true });
    if (req.name.length > 56) throw Error('Use a shorter name for the job.');
    const rows = [];
    let pending;
    const fail = () => { if (task === op) stop('I stopped the demonstration. Nothing was saved.'); };
    const capture = () => {
      if (pending || rows.length >= 16 || !op.active()) return;
      pending = mark(ctx,t,op.active).then((r) => {
        if (!op.active()) return;
        if (r) { rows.push(r); caption('Marked ' + rows.length + '.'); }
        else caption('I couldn’t mark a single safe control there.');
      }).catch(fail).finally(() => { pending = null; });
    };
    if (!electron.globalShortcut?.register?.(MARK,capture)) throw Error('Ctrl+Shift+F9 is in use. Choose the steps by hand instead.');
    op.shortcut = true;
    caption('Point to a control and press Ctrl+Shift+F9 before each step. Return to Program guides to review.');
    for (let i = 0; i < 720 && op.active(); i++) {
      await wait(250);
      if (!op.active()) break;
      if (input.raw.ownWindow(input.raw.foreground()) && home.window()?.isFocused()) {
        if (pending) await pending;
        if (!op.active()) return;
        if (!rows.length) throw Error('No controls were marked. Nothing was saved.');
        demo = { slot:req.slot,name:req.name,rows };
        return 'Review the marked steps, then save the job.';
      }
      if (!same(ctx,t)) break;
    }
    throw Error('The demonstration timed out or the window changed. Nothing was saved.');
  }
  async function run(op,req) {
    try {
      const t = op.kind === 'voice' ? target(ctx,false,probe) : await pick(op);
      if (!t || !op.active()) throw Error(blocked);
      const previous = data.guides.find((g) => g.key === t.key);
      if (['explore','demo'].includes(op.kind) && (!req.guide || previous?.id !== req.guide)) throw Error('That is a different program or build. Read it first.');
      if (op.kind === 'demo') {
        message = await demonstrate(op,t,req);
        return;
      }
      const explore = op.kind === 'explore';
      status('Reading accessible labels and shortcuts…');
      const pages = await scan(ctx,t,op,{ explore,manual:true,active:op.active,rest,progress:(name) => status('Checking ' + name + '…') });
      if (!op.active() || !same(ctx,t)) return;
      const guide = build(t,pages,previous);
      if (!guide || !guide.rows.some((r) => !r.stale)) throw Error('This window didn’t expose usable controls. Try its main screen.');
      store(guide);
      message = explore && pages.length === 1 ? 'Read the screen. No menus or tabs passed all safety checks.' :
        'Saved ' + guide.rows.filter((r) => !r.stale).length + ' controls for ' + titleOf(guide) + ' on this PC.';
      if (op.kind === 'voice') home.open('programs');
    } catch (e) {
      if (task !== op) return;
      message = /^(?:I |I couldn|There |This |The |Use |Name |No |That |Ctrl|Finish|Open |Choose|Guide)/.test(e.message) ? e.message : 'I couldn’t finish reading this program safely.';
    } finally {
      if (task === op) {
        if (op.shortcut) electron.globalShortcut.unregister(MARK);
        task = null;
        op.stop();
        refresh();
        if (message) caption(message);
      }
    }
  }
  const visit = page(ctx,'programs',{
    view,
    choose(req) {
      guard(req);
      if (task || !data.guides.some((g) => g.id === req.next)) throw Error(inactive);
      selected = req.next;
      demo = null;
      message = '';
      return view();
    },
    start(req) {
      guard(req);
      if (!['read','explore','demo'].includes(req.kind)) throw Error('Choose a way to learn.');
      if (req.kind === 'explore' && (!['empty','test','current'].includes(req.practice) || req.confirm !== true)) throw Error('Choose a practice window and confirm exploration first.');
      const op = begin(req.kind);
      status(waitText);
      void run(op,req);
      return view();
    },
    stop() { stop('Stopped. No new steps were saved.'); return view(); },
    auto(req) {
      guard(req);
      job?.stop();
      save({ ...data,automatic:req.enabled === true });
      message = data.automatic ? 'Automatic reading is on for unfamiliar programs.' : 'Automatic reading and repairs are off.';
      return view();
    },
    edit(req) {
      guard(req);
      if (task || !req.guide) throw Error(inactive);
      let g = current();
      if (req.change?.kind === 'keepDemo' && demo) {
        g = structuredClone(g);
        for (const r of demo.rows) if (!g.rows.some((x) => x.id === r.id)) g.rows.push(r);
        if (g.rows.length > 500) throw Error('The guide is full. Pick existing controls instead.');
        g = revise(g,{ kind:'job',slot:demo.slot,name:demo.name,steps:demo.rows.map((r) => r.id) });
      } else g = revise(g,req.change || {});
      store(g);
      demo = null;
      message = 'Changes saved on this PC.';
      return view();
    },
    remove(req) { guard(req); if (req.confirm === true) drop(req.guide); return view(); },
    preview(req) { guard(req); return share(current()); },
    async export(req,check) {
      guard(req);
      const text = share(current());
      if (!text || text !== req.preview) throw Error('Review the current export first.');
      const { filePath,canceled } = await electron.dialog.showSaveDialog(home.window(),{
        title:'Export standard program controls',defaultPath:'Program guide.txt',filters:[{name:'Plain text',extensions:['txt']}],
      });
      if (!filePath || canceled) return '';
      const valid = () => { check(); guard(req); };
      valid();
      const saved = await saveNew(/\.txt$/i.test(filePath) ? filePath : filePath + '.txt',Buffer.from(text,'utf8'),{ check:valid });
      return saved.reused ? 'The same guide is already saved.' : 'Saved a plain text guide for sharing.';
    },
  },() => { if (task?.kind !== 'voice') stop(); });
  voice(talk,'programs',{ order:7.13,match(text,info = {}) {
    const phrase = text.trim().toLowerCase().replace(/^(?:(?:hey )?bob[,! ]+)?(?:please )?/,'').replace(/(?:,? please)?[.?!]*$/,'');
    const read = /^learn (?:this|the current) (?:program|application|app)$/.test(phrase);
    const show = /^(?:open|show(?: me)?|bring up) (?:my |the )?program guides?$/.test(phrase);
    const cancel = /^stop (?:learning (?:this|the) (?:program|app)|program learning)$/.test(phrase);
    if (info.practice || !(read || show || cancel)) return;
    const who = owner;
    return { care:'certain',async run() {
      if (!['typed','spoken'].includes(info.direct) || info.wasAsked || !own() || owner !== who || talk.by || agent.approval || talk.jobs?.starting || talk.jobs?.submitting?.() || talk.localTask?.()) {
        caption('Ask me directly when you’re ready.');
      } else if (cancel) stop('Program learning stopped.');
      else if (show) home.open('programs');
      else if (!available() || task) caption('Finish the current job and check that Learning and Memory are on in Settings.');
      else await run(begin('voice'),{});
      return true;
    } };
  } });

  // No foreground monitor. Only real agent work on a desktop control can
  // start an automatic read, once per unknown build in a direct job.
  function active(mine) {
    return mine && job === mine && !mine.stopped() && !task && agent.running && !agent.by && !talk.by &&
      (!input.share || Number(input.foreground?.()) === Number(input.raw?.foreground?.())) &&
      !agent.halted && !agent.refused && allowed() && !agent.trail?.noReplay;
  }
  function observe(missed = '') {
    const mine = job;
    if (!active(mine) || !data.automatic || mine.reading || mine.seen.size >= 4) return;
    const t = target(ctx,!missed,probe);
    if (!t || !same(ctx,t)) return;
    const old = data.guides.find((g) => g.key === t.key);
    if (!missed && (old || mine.seen.has(t.key) || data.guides.length >= 30)) return;
    if (missed && (!old || !old.use || !old.rows.some((r) => [r.name,r.keys,r.access].some((x) => x && x.toLowerCase() === missed.toLowerCase())))) return;
    if (missed) {
      const stale = build(t,[],old,missed);
      if (stale) store(stale,false);
    }
    mine.seen.add(t.key);
    const rev = revision;
    mine.reading = scan(ctx,t,mine,{ active:() => active(mine) && data.automatic && revision === rev }).then((pages) => {
      if (!active(mine) || revision !== rev || !same(ctx,t)) return;
      // No free-form tooltip or help prose from an unreviewed background read.
      for (const p of pages) p.items = passive(p.items);
      const g = build(t,pages,old,missed);
      if (!g || (!old && (g.rows.length < 3 || !g.rows.some((r) => r.toolbar || r.kind === 'Menu item' || r.kind === 'Tab')))) return;
      store(g,false);
      refresh();
      if (!old && Date.now() - notification > 300000) {
        notification = Date.now();
        caption('I made a local guide for an unfamiliar program. Review it or turn off automatic reading in Program guides.');
      }
    }).catch(() => {}).finally(() => { mine.reading = null; });
  }
  agent.on('begin',({ by } = {}) => {
    if (task) stop('Stopped for the new job.');
    job?.stop();
    job = !by && !talk.by && (!talk.jobs?.starting || talk.jobs.starting.said) ? { ...cancelled(),seen:new Set() } : null;
  });
  agent.on('op',(cmd) => {
    if (!['press','click','menu','set','list','focus','double','choose'].includes(cmd?.op)) return;
    try { observe(); } catch {}
  });
  agent.on('program-miss',({ cmd } = {}) => {
    try {
      const label = cmd?.names?.[0] || cmd?.label || cmd?.combos?.[0]?.join('+');
      if (typeof label === 'string' && label.trim()) observe(label.trim());
    } catch {}
  });
  agent.on('finished',() => { job?.stop(); job = null; });
  agent.programGuide = (front,wish,has = new Set(),more = false) => {
    try {
      if (!active(job) || !front?.id || Number(front.id) !== Number(input.raw?.foreground?.())) return [];
      if (/\b(?:this|the current) (?:program|app|application|toolbar|menu|window)\b/i.test(wish)) observe();
      if (!data.guides.some((g) => g.use && g.exe === front.exe)) return [];
      const t = target(ctx,false,probe);
      if (!t || Number(front.id) !== t.hwnd || !same(ctx,t)) return [];
      const guide = data.guides.find((g) => g.key === t.key);
      if (!guide) return [];
      const text = detail(guide,wish,more), key = 'program ' + signature(t.key + text);
      if (!text || has.has(key)) return [];
      agent.outside?.hear(text);
      return [{ key,text }];
    } catch { return []; }
  };
  function halt() { stop(); job?.stop(); job = null; }
  function reset() {
    halt();
    if (visit.active()) home.tell('programs',{ expired:true });
    visit.close();
    revision++;
    owner = account();
    generation = settings.keyGeneration;
    load();
  }
  load();
  talk.on('account-changed',reset);
  talk.on('stopped',halt);
  talk.on('state',({ state }) => { if (state === 'off') halt(); });
  ctx.onSettings?.(() => { if (!own() || owner !== account()) reset(); else { if (!allowed()) halt(); refresh(); } });
  const lock = () => { locked = true; halt(); }, unlock = () => { locked = false; refresh(); };
  const events = { 'lock-screen':lock,'unlock-screen':unlock,suspend:lock,resume:unlock };
  for (const [name,fn] of Object.entries(events)) electron.powerMonitor?.on?.(name,fn);
  ctx.onQuit?.(() => {
    quit = true;
    halt();
    for (const [name,fn] of Object.entries(events)) electron.powerMonitor?.removeListener?.(name,fn);
  });
  return { list:() => own() ? data.guides.map((g) => ({ id:g.id,at:g.at,name:'Program guide · ' + titleOf(g) })) : [],drop };
};
