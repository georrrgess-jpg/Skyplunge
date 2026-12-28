'use strict';
const { page, voice } = require('../daily/common');
const { createHost } = require('../browser-link/host');
const { controller } = require('../browser-link/controller');
const { activity, ownerOf } = require('../browser-link/activity');
const { createForms } = require('../browser-link/jobs');
const { intent, which, choices } = require('../browser-link/intent');
const { bindAgent } = require('../browser-link/agent');

module.exports = (ctx, { connect = createHost } = {}) => {
  const { home, settings, agent, talk } = ctx;
  const electron = ctx.electron?.safeStorage ? ctx.electron : require('electron');
  const local = { ...ctx, electron };
  let owner, generation, work, linker, forms, ledger, visit, closed, locked, preferred;
  const tell = (text) => talk.emit('local-caption', { kind:'say', text });
  const changed = () => { if (visit?.active()) home.tell('browserlink', { refresh: true }); };
  const stopped = (b,id) => { work?.stopped(b,id); linker?.stopped(b,id); };
  const host = connect(ctx, { onStop: stopped, onChange: changed, onDisconnect: stopped });
  const safe = () => {
    if (closed || locked || agent.assistPrivate?.() || owner !== ownerOf(ctx) || generation !== settings.keyGeneration ||
        talk.fromPreviousAccount?.()) throw Error('Reopen Browser link in your current session.');
  };
  async function confirm(message, detail) {
    safe();
    const win = home.window();
    const result = await electron.dialog.showMessageBox(...(win ? [win] : []), {
      title: 'Bob · Browser link', type: 'question', message, detail,
      buttons: ['Cancel', 'Allow once'], defaultId: 0, cancelId: 0, noLink: true,
    });
    safe();
    return result.response === 1;
  }
  async function save() {
    safe();
    const win = home.window();
    const file = await electron.dialog.showSaveDialog(...(win ? [win] : []), {
      title: 'Save a new Excel copy', defaultPath: 'Web table.xlsx',
      filters: [{ name: 'Excel workbook', extensions: ['xlsx'] }], properties: ['dontAddToRecent'],
    });
    safe();
    return !file.canceled && file.filePath;
  }
  function reset() {
    if (visit?.active()) home.tell('browserlink', { expired:true });
    visit?.close();
    work?.restart();
    linker?.finish(true);
    forms?.dispose();
    owner = ownerOf(ctx);
    generation = settings.keyGeneration;
    preferred = null;
    ledger = activity(local);
    forms = createForms(local);
    work = controller(local,{ host, ledger, forms, check:safe, changed, confirm, save });
    linker = bindAgent(ctx,host,ledger,safe,() => work.inUse());
  }
  reset();
  const view = () => { safe(); return { ...work.view(), preferred }; };
  visit = page(ctx,'browserlink',{
    view,
    async act(data,check) {
      safe();
      if (data?.op !== 'stop' && (agent.approval || linker.active())) throw Error('Finish or stop the active job first.');
      if (data.op === 'stop') linker.finish(true);
      await work.run(data,check);
      check();
      return view();
    },
  }, () => { preferred = null; work.restart(); });
  // Show site activity on demand only. No browsing data is pushed into the
  // renderer's ordinary settings state, search index or conversation history.
  home.page('siteactivity', { async show() {
    safe();
    const win = home.window();
    if (!win?.isVisible() || !win.isFocused()) throw Error('Bring Settings to the front first.');
    const sites = ledger.sites(), detail = sites.slice(0,12).map((s) =>
      choices[s.browser] + ' · ' + s.origin + '\n' + s.reads + ' reads · ' + s.characters.toLocaleString() + ' characters · ' + s.controls + ' controls · ' + s.tables + ' tables');
    if (sites.length > detail.length) detail.push('Open Browser link for all ' + sites.length + ' entries.');
    const answer = await electron.dialog.showMessageBox(win, {
      title: 'Bob · Settings', message: 'What Bob read today', type: 'info',
      detail: detail.join('\n\n') || 'No browser pages read today.', buttons: ['Close', 'Browser link'], cancelId: 0, defaultId: 0,
    });
    if (answer.response === 1) home.open('browserlink');
  } });
  const stop = () => { linker.finish(true); work.restart('Browser work stopped.'); };
  const block = () => { locked = true; stop(); };
  const unlock = () => { locked = false; changed(); };
  const power = { 'lock-screen':block, suspend:block, 'unlock-screen':unlock, resume:unlock };
  for (const [name,fn] of Object.entries(power)) electron.powerMonitor?.on?.(name,fn);
  if (host.status().supported) {
    agent.browserStep = (cmd,batch) => linker.step(cmd,batch);
    agent.browserTab = (name,how) => linker.tab(name,how);
    agent.browserOpen = (url,name) => linker.open(url,name);
    agent.on('finished',() => linker.finish());
  }
  const skill = { order: 7.09, match(text,info = {}) {
    const args = !info.practice && intent(text);
    if (!args) return;
    const expected = work;
    return { care:'certain', run:async () => {
      const direct = ['typed','spoken'].includes(info.direct) && !info.wasAsked && expected === work;
      if (direct && args.op === 'stop') { stop(); tell('Browser work stopped.'); return true; }
      if (!direct || agent.approval ||
          talk.jobs?.starting || talk.jobs?.submitting?.() || talk.localTask?.()) {
        tell('Ask me directly when you’re ready to use your browser.');
        return true;
      }
      safe();
      const front = agent.front?.();
      preferred = args.browser || which(front?.exe) || null;
      const linked = host.status().connected;
      const visible = visit.active();
      if (args.op === 'open' || !linked.length || linker.active()) {
        home.open(visible ? '' : 'browserlink');
        if (!linked.length) tell('Choose your browser to connect it on this PC.');
        else changed();
        return true;
      }
      const active = linked.includes(which(front?.exe)) && !['summary','find','tabs'].includes(args.op) &&
        !(['click','fill'].includes(args.op) && /\bbackground tab\b/i.test(text));
      const request = { ...args, revision: work.view().revision };
      // Verify the actual foreground tab before moving focus to Bob.
      if (!active && !visible && !['summary','find','tabs'].includes(args.op)) request.op = 'tabs';
      if (!active) home.open(visible ? '' : 'browserlink');
      try { await work.run(request,() => { if (expected !== work) throw Error('The session changed.'); }, active ? front : null); }
      catch { tell('Open Browser link and choose the tab to work in.'); }
      if (expected === work && active) home.open(visible ? '' : 'browserlink');
      return true;
    } };
  } };
  voice(talk,'browserlink',skill);
  talk.on('stopped',stop);
  talk.on('account-changed',reset);
  ctx.onSettings?.(() => { if (owner !== ownerOf(ctx) || generation !== settings.keyGeneration) reset(); });
  ctx.onQuit?.(() => {
    closed = true;
    stop();
    forms.dispose();
    host.close();
    for (const [name,fn] of Object.entries(power)) electron.powerMonitor?.removeListener?.(name,fn);
  });
  return {
    list: () => [...forms.list(), ...ledger.list()],
    drop(id) {
      if (ledger.list().some((item) => item.id === id)) ledger.clear(id);
      else forms.drop(id);
      work.restart('Saved item removed.');
    },
  };
};
