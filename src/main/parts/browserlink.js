'use strict';
// Browser link: the page, the sentences and the setting up. The link itself is in ../browser-link.
const { setTimeout: sleep } = require('node:timers/promises');
const { page, voice } = require('../daily/common');
const { createHost } = require('../browser-link/host');
const { controller } = require('../browser-link/controller');
const { channel } = require('../browser-link/channel');
const { survey, readRules } = require('../browser-link/survey');
const { checkup, suggest, hero } = require('../browser-link/checkup');
const createDriver = require('../browser-link/driver'), createFlow = require('../browser-link/flow');
const { words } = createFlow;
const { activity, ownerOf } = require('../browser-link/activity');
const { createForms } = require('../browser-link/jobs');
const { intent, which, choices, choice, others } = require('../browser-link/intent');
const { bindAgent } = require('../browser-link/agent');

const FRESH_MS = 3000, RULES_MS = 10 * 60e3, OFFER_MS = 2 * 60e3, SOON_MS = 4000;
const SETTING = new Set(['setup', 'do', 'guide', 'later', 'mend', 'launch', 'reload', 'resume', 'remove', 'check', 'copy']);

module.exports = (ctx, { connect = createHost, timing = { pause: sleep }, rules = readRules, isWin = ctx.isWin } = {}) => {
  const { home, settings, agent, talk } = ctx;
  const electron = ctx.electron?.safeStorage ? ctx.electron : require('electron');
  const local = { ...ctx, electron };
  let owner, generation, work, linker, forms, ledger, visit, closed, locked, preferred;
  let tiles = [], seenAt = 0, aloud = false, offer = null, checked = null, put = -1; // put: in which request he has asked something
  const tell = (text, read = false, acts) => talk.emit('local-caption', { kind:'say', text, read, ...(acts && { acts }) });
  const changed = () => { if (visit?.active()) home.tell('browserlink', { refresh: true }); };
  const stopped = (b,id) => { work?.stopped(b,id); linker?.stopped(b,id); };
  // Somebody chose "Send to Bob" on words or a link of a page. It opens his line about them, and nothing more happens by itself.
  const giving = () => ctx.settings?.get?.('askMenu') !== false;
  const given = (browser, { text, link }) => {
    if (!giving() || closed || locked || agent.assistPrivate?.()) return;
    ctx.parts?.['right-click']?.askAbout({ text: text || link, what: `${text ? 'words' : 'a link'} they sent from ${choices[browser] || 'their browser'}` }).catch((e) => console.error('From the browser:', e.message));
  };
  let gave = giving(), awake = false;
  ctx.onSettings?.(() => giving() !== gave && host.gives?.((gave = !gave)));
  const host = connect(ctx, { onStop: stopped, onChange: () => { seenAt = 0; changed(); remind(); renewed(); }, onDisconnect: stopped, gives: giving, onGive: given });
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
    flow.stop();
    offer = checked = null;
  }

  // --- setting it up -------------------------------------------------------------------------
  const draw = (d) => ctx.send?.(ctx.windows?.().overlay, 'draw', { op:'spot', ...d });
  const flow = createFlow({
    host, driver: createDriver(ctx, timing), input: ctx.input, ...timing,
    light: {
      spot: (it, text, how) => agent.explainer?.spot(it, text, how), pause: () => agent.explainer?.pause(),
      off: () => agent.explainer?.dark(false), done: () => draw({ done:true }), end: (count) => draw({ end:true, count }),
    },
    copy: (text) => ctx.clipboard?.writeText?.(text), occupied: () => !!agent.running,
    say: (text) => tell(text, aloud), changed: () => { seenAt = 0; changed(); },
    busy: (on, text) => talk.setState?.(on ? 'acting' : 'ready', on ? text : ''),
    async test(browser) {
      const c = channel(local, host, ledger, safe);
      try {
        const tabs = await c.tabs(browser), t = tabs.find((v) => v.active) || tabs[0];
        return { site: t ? new URL(t.origin).hostname.replace(/^www\./, '') : '', tabs: tabs.length };
      } finally { void c.close(); }
    },
  });
  reset();

  // The rules of whoever looks after the PC hardly ever change, and asking Windows for them starts a program.
  const ruled = new Map();
  const rulesOf = async (id) => {
    const was = ruled.get(id);
    if (was && Date.now() - was.at < RULES_MS) return was.tree;
    const tree = await rules(id);
    ruled.set(id, { tree, at: Date.now() });
    return tree;
  };
  async function refresh(anew = false) {
    if (anew) ruled.clear();
    if (!anew && Date.now() - seenAt < FRESH_MS) return tiles;
    const status = host.status(), list = await survey(ctx, { rules: rulesOf, isWin });
    seenAt = Date.now();
    return (tiles = list.map((b) => ({ ...b, ...checkup(b, status, host.detail?.(b.id)) })));
  }
  const tile = (id) => tiles.find((t) => t.id === id);
  const wanted = () => (tile(preferred)?.installed && preferred) || suggest(tiles, agent.browsers?.usual?.());

  /** What stands in the one question before it. The steps themselves come from the flow. */
  function question(f) {
    const { name, profile, profiles } = tile(f.browser) || { name: choices[f.browser] };
    const steps = {
      link: 'I register my link for your Windows account. Other accounts on this PC don’t get it.',
      page: 'I open ' + (f.browser === 'firefox' ? 'Firefox’s add-on page.' : name + '’s extensions page.'),
      developer: 'I turn on Developer mode there. ' + name + ' wants it for an extension that isn’t from its store.',
      folder: f.browser === 'firefox' ? 'I load my extension. Firefox forgets it when it closes, so this is needed again each time.' : 'I load my extension from my own folder.',
    };
    return {
      title: 'Connect me to ' + name + '?',
      lines: f.steps.filter((s) => steps[s.id]).map((s) => ({ text: steps[s.id], done: s.state === 'done' })),
      note: 'Once connected, I see the addresses of open sites, without titles or text. I read a page only after you allow that site. Its text can go to OpenAI when you give me a task there.',
      where: profiles > 1 ? 'It counts for one profile. I use the window in front, or “' + profile + '”.' : '',
    };
  }

  const view = async () => {
    safe();
    await refresh();
    safe();
    const status = host.status(), f = flow.view();
    return { ...work.view(), preferred, tiles, check: checked, flow: f, question: f?.phase === 'ask' ? question(f) : null,
      hero: hero(tiles, wanted(), status.supported) };
  };

  const how = (data) => (data.how === 'guide' ? 'guide' : 'do');
  /** Everything about setting up. None of it touches Windows or a browser before the person has said so. */
  async function set(data) {
    const { op, browser, id } = data;
    if (op === 'later') { offer = checked = null; return flow.stop(); }
    if (op === 'copy') return flow.copy();
    if (['do', 'guide'].includes(op)) {
      const f = flow.view();
      if (!f || !id || id !== f.id) throw Error('That question has closed. Start again.');
      if (agent.running) throw Error('I’m still busy with something else. Try again in a moment.');
      return void flow.begin(op, id);
    }
    if (!Object.hasOwn(choices, browser) || !host.status().supported) throw Error('Browser links need Bob for Windows.');
    await refresh(op === 'check');
    safe();
    const t = tile(browser);
    if (op === 'check') {
      checked = { browser, name: t.name, rows: t.rows, state: t.state, todo: t.todo };
      return changed();
    }
    checked = null;
    if (op === 'remove') {
      if (!await confirm('Remove the ' + choices[browser] + ' link?', 'I disconnect, take my registration out of Windows and delete my copy of the extension. Then I show you where to remove the extension itself in ' + choices[browser] + '. To forget saved sites as well, choose Reset to Ask under Site access first.')) return;
      flow.stop();
      work.restart();
      const r = await host.remove(browser);
      if (!r.ok) throw Error(r.message);
      if (t.running) flow.start('remove', browser, 'do');
      return changed();
    }
    if (t.state === 'blocked' || t.state === 'missing') throw Error(t.text);
    if (op === 'launch') {
      if (!await agent.browsers.launch(browser)) throw Error('I couldn’t open ' + t.name + '.');
      return;
    }
    if (agent.running) throw Error('I’m still busy with something else. Try again in a moment.');
    // The link was allowed before. Only what has gone missing is put back.
    const before = host.status().configured.includes(browser) || ['missing', 'moved'].includes(host.detail(browser).link);
    if (op === 'mend' && before) {
      const r = await host.setup(browser);
      if (!r.ok) throw Error(r.message);
      return changed();
    }
    if (before && (op === 'reload' || (op === 'setup' && host.detail(browser).reload))) return flow.start('reload', browser, how(data));
    if (before && ['resume', 'setup'].includes(op)) return flow.start('setup', browser, how(data));
    flow.ask(browser);
    put = talk.request || 0;
  }
  visit = page(ctx,'browserlink',{
    view,
    async act(data,check) {
      safe();
      if (data?.op !== 'stop' && (agent.approval || linker.active())) throw Error('Finish or stop the active job first.');
      if (SETTING.has(data.op)) {
        aloud = false;
        await set(data);
      } else {
        if (data.op === 'stop') { linker.finish(true); flow.stop(); }
        await work.run(data,check);
      }
      check();
      return view();
    },
  }, () => { preferred = checked = null; work.restart(); });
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
      title: 'Bob · Settings', message: 'What I read today', type: 'info',
      detail: detail.join('\n\n') || 'No browser pages read today.', buttons: ['Close', 'Browser link'], cancelId: 0, defaultId: 0,
    });
    if (answer.response === 1) home.open('browserlink');
  } }, { of: 'browserlink' });
  const halt = () => { if (flow.going()) flow.stop('Stopped. You can go on from here at any time.'); };
  const stop = () => { linker.finish(true); work.restart('Browser work stopped.'); halt(); };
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
  /** Which browser is meant. Without a name it is the one in front, or the one they use, and he says which. */
  async function named(args) {
    await refresh();
    preferred = args.browser || which(agent.front?.()?.exe) || null;
    return args.browser || (args.op === 'setup' ? null : host.status().configured[0]) || wanted();
  }
  const show = () => home.open(visit.active() ? '' : 'browserlink');
  async function answer(args) {
    if (args.other) return tell('I can’t link with ' + args.other + '. My extension only works in Chrome, Edge and Firefox.', aloud);
    if (!host.status().supported) return tell('The browser link needs Bob for Windows.', aloud);
    const browser = await named(args), t = tile(browser);
    if (!t) { show(); return tell(hero(tiles, null, true).text, aloud); }
    if (args.op === 'check') {
      await set({ op:'check', browser });
      offer = t.todo && { ...t.todo, at: Date.now() };
      put = talk.request || 0;
      show();
      return tell(t.text + (offer?.ask ? ' ' + offer.ask : offer ? ' Say “connect to ' + t.name + '” to start.' : ''), aloud);
    }
    if (args.op === 'remove') {
      if (!host.status().configured.includes(browser) && host.detail(browser).link !== 'missing') return tell('There’s no link with ' + t.name + ' to remove.', aloud);
      show();
      return set({ op:'remove', browser }).catch((e) => tell(e.message, aloud));
    }
    if (t.state === 'blocked' || t.state === 'missing') { show(); return tell(t.text, aloud); }
    show();
    await set({ op:'setup', browser });
    const usual = agent.browsers?.usual?.(), foreign = !args.browser && !t.front && usual && !choices[usual] ? others[usual] : '';
    const why = args.browser ? '' : foreign ? 'My extension doesn’t work in ' + foreign + ', so I’ll take ' + t.name + '. ' : t.front ? 'I’ll take ' + t.name + ', as it’s in front. ' : t.id === usual ? 'I’ll take ' + t.name + ', the one you use. ' : 'I’ll take ' + t.name + '. ';
    if (flow.asking()) tell((args.need || '') + why + 'Shall I connect to ' + t.name + '? Say “do it for me”, “guide me” or “not now”.', aloud);
  }

  /** "Do it for me", "guide me", "not now", as long as something has just been asked, or to change hands in the middle. */
  function reply(text, wasAsked) {
    const said = choice(text), fresh = offer && Date.now() - offer.at < OFFER_MS;
    // "Yes" and "no" go to whatever was asked last: the question whether he may send the letter, or one of a job.
    const last = (talk.request || 0) === put;
    if (!said || agent.approval || (!last && (wasAsked || agent.offered || !visit.active()))) return null;
    if (flow.asking()) return () => (said === 'later' ? set({ op:'later' }) : set({ op: said, id: flow.view().id }));
    if (flow.going()) return said !== 'later' && /for me|rest|yourself|guide|show me|i['’]?ll do/i.test(text) ? () => set({ op: said, id: flow.view().id }) : null;
    if (!fresh) return null;
    const { op, browser } = offer;
    return () => { offer = null; return said === 'later' ? null : set({ op, browser, how: said }); };
  }

  const skill = { order: 7.09, match(text,info = {}) {
    if (info.practice) return;
    const args = intent(text), said = !args && reply(text, info.wasAsked);
    if (!args && !said) return;
    const expected = work;
    return { care:'certain', run:async () => {
      const direct = ['typed','spoken'].includes(info.direct) && !info.wasAsked && expected === work;
      if (direct && args?.op === 'stop') { stop(); tell('Browser work stopped.'); return true; }
      if ((!direct && !(said && ['typed','spoken'].includes(info.direct))) || agent.approval ||
          talk.jobs?.starting || talk.jobs?.submitting?.() || talk.localTask?.()) {
        tell('Ask me directly when you’re ready to use your browser.');
        return true;
      }
      safe();
      aloud = info.direct === 'spoken';
      if (said) {
        await Promise.resolve(said()).catch((e) => tell(e.message, aloud));
        return true;
      }
      if (['setup', 'check', 'remove'].includes(args.op)) {
        await answer(args).catch((e) => tell(e.message, aloud));
        return true;
      }
      const front = agent.front?.();
      preferred = args.browser || which(front?.exe) || null;
      const linked = host.status().connected;
      const visible = visit.active();
      if (args.op !== 'open' && !linked.length && host.status().supported) {
        await answer({ op:'setup', need:'For that I need my extension in your browser. ' }).catch((e) => tell(e.message, aloud));
        return true;
      }
      if (args.op === 'open' || !linked.length || linker.active()) {
        home.open(visible ? '' : 'browserlink');
        if (!linked.length && args.op !== 'open') tell('Choose your browser to connect it on this PC.');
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
  // An update has changed the extension: the browser goes on with the old one until it loads it again, and that one goes
  // on working. Said once for each version, when Bob is awake and not at work: right after the update, or when a browser
  // with the old one connects later. Not when the browser has loaded the new one by itself meanwhile.
  const old = () => Object.keys(choices).find((b) => host.status().supported && host.detail?.(b).reload);
  let reminding = false, missed = false;
  async function remind() {
    if (!awake || reminding || closed || !old()) return;
    reminding = true;
    await timing.pause(SOON_MS, undefined, { ref: false });
    reminding = false;
    const b = old();
    missed = !!b && (agent.running || flow.going()); // then after that
    if (b && !closed && !missed && (host.first?.(b) ?? true)) {
      tell('I’ve been updated. ' + choices[b] + ' still has my old extension, which goes on working. For the new one say “reload the browser link”, and I’ll press Reload.', false,
        [{ label: 'Show me how', send: 'island:reloadlink', data: b }]);
    }
  }
  /** The new one runs: said once, and only to whom he has spoken of the old one. While he leads them there, the end of that says it. */
  function renewed() {
    if (!awake || closed || !host.status().supported) return;
    for (const b of host.status().connected) {
      if (!host.detail?.(b).reload && host.renewed?.(b) && !flow.going()) tell('My new extension runs in ' + choices[b] + ' now. You don’t have to do anything else.');
    }
  }
  /** "Show me how": he opens the page, names what there is to press, and lights it up there. The pressing is theirs. */
  function lead(browser) {
    safe();
    if (!Object.hasOwn(choices, browser) || !host.status().supported) return;
    if (!host.detail(browser).reload) return tell('My new extension runs in ' + choices[browser] + ' already.');
    if (agent.running || agent.approval) return tell('I’m still busy with something else. Then say “reload the browser link”.');
    const does = (step) => words(step, browser)[1];
    tell(browser === 'firefox' ? 'I’m opening the page. There, ' + does('reload').replace(/^P/, 'p') :
      'I’m opening the page. 1. If Developer mode is off, turn it on: ' + does('developer').replace(/^T/, 't') + ' 2. Only then: ' + does('reload').replace(/^P/, 'p') + ' I’ll notice when it’s done.');
    flow.start('reload', browser, 'guide', { open: true });
  }
  ctx.listen?.(() => ctx.windows?.().island, 'island:reloadlink', (browser) => { try { lead(browser); } catch (e) { tell(e.message); } });
  talk.once?.('state', () => { awake = true; remind(); renewed(); });
  agent.on?.('finished', () => { if (missed) remind(); });
  agent.on?.('begin',() => { if (flow.going() && flow.view().mode === 'do') halt(); }); // one thing at a time on the screen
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
    // For what only looks at a page: a lease of its own, with the same checks as everywhere. See ../video/player.js.
    reach: () => {
      safe();
      const linked = host.status().connected;
      return linked.length ? { browsers: linked, ch: channel(local, host, ledger, safe) } : null;
    },
    supported: () => !!host.status().supported,
    /** For ../marker/tab.js: a channel under the same rules, and the browsers that are connected. */
    marks: { open: () => channel(local, host, ledger, safe), linked: () => (host.status().supported ? host.status().connected : []) },
    list: () => [...forms.list(), ...ledger.list()],
    drop(id) {
      if (ledger.list().some((item) => item.id === id)) ledger.clear(id);
      else forms.drop(id);
      work.restart('Saved item removed.');
    },
  };
};
