'use strict';
// Authorization lives only in the main process and only for a live job.
// There is no renderer command endpoint and no reusable approval token.
const fs = require('node:fs');
const { isSecret } = require('../memory/secrets');
const { labelRisk, assess } = require('../risk');
const privateView = require('../private-view');

const WINDOW_MS = 600000;
const APPS = new Map([['notepad', 'Notepad'], ['wordpad', 'WordPad']]);
const JOB_LABEL = 'Administrator window access';
const refusal = 'Administrator access stopped. Check the window before continuing. Do not repeat this step.';
const requireSafe = (ok) => { if (!ok) throw Error(refusal); };
const same = (a, b) => a && b && ['hwnd', 'pid', 'created', 'profile'].every((key) => a[key] === b[key]);
const bounds = ({ x, y, w, h }) => {
  requireSafe([x, y, w, h].every(Number.isSafeInteger) && w > 0 && h > 0);
  return { x, y, w, h };
};
const sameRect = (a, b) => a && ['x', 'y', 'w', 'h'].every((key) => a[key] === b[key]);
const credential = (text) => typeof text !== 'string' || isSecret(text) ||
  /\b(?:pass[\s-]*(?:word|key|code|phrase)|credential|security|token|secret|otp|pin|account|sign[\s-]?in|log[\s-]?in|api[\s-]?key|verification|verify|authenticat\w*|2fa|mfa|one[\s-]?time|recovery|code|unlock|challenge)s?\b/i.test(text) ||
  /\d(?:[ .-]?\d){3}|[A-Za-z0-9]{24}/.test(text);

// Protected jobs use a small local grammar before ordinary screenshots,
// screen warming, command generation or any model round trip.
function localCommands(text) {
  requireSafe(!credential(text));
  const request = text.trim().replace(/^(?:(?:hey )?bob[,! ]+)?(?:please )?/i, '');
  if (/^(?:read|list|show)(?: me)?(?: the)?(?: find)?(?: controls| elements| window| dialog| buttons)?[.!?]?$/i.test(request)) return [{ op: 'read' }];
  if (/^(?:read for focus|what(?:'s| is) focused|what has (?:the )?focus|where is (?:the )?focus)[.!?]?$/i.test(request)) return [{ op: 'read', about: ['focus'] }];
  const next = { op: 'press', names: ['Find Next'] };
  if (/^(?:press|click) find next[.!?]?$/i.test(request)) return [next];
  const query = /^(?:type|find|search for) (.+?)(?: in (?:the )?find what(?: field)?)?( and (?:press|click) find next)?$/i.exec(request);
  requireSafe(query);
  return [{ op: 'type', text: query[1] }, ...(query[2] ? [next] : [])];
}

// The field's existing text is never read back or sent to Bob. Replace it
// only with a short phrase from this request, separately shown on the bar.
function command(cmd, job) {
  if (cmd.op === 'read' && !cmd.selection && (!cmd.part || cmd.part === 1)) {
    if (cmd.about?.length === 1 && /^focus$/i.test(cmd.about[0])) return { wire: 'focus', label: 'checked focus', result: /^FOCUS (query|next)$/ };
    if (!cmd.about) return { wire: 'read', label: 'read controls and focus', result: /^READ (query|next) ([01]) ([01])$/ };
  }
  if (cmd.op === 'press' && !cmd.id && !cmd.how && cmd.names?.length === 1 && /^find next$/i.test(cmd.names[0])) {
    requireSafe(!labelRisk(cmd.names[0]) && !assess({ op: 'click', label: 'Find Next' }, { windowTitle: 'Find', elementName: 'Find Next' }));
    return { wire: 'press next', label: 'invoked Find Next', result: /^INVOKED$/, confirm: 'Press Find Next' };
  }
  if (cmd.op === 'type' && typeof cmd.text === 'string' && /^[A-Za-z0-9][A-Za-z0-9 ,.'?-]{0,79}$/.test(cmd.text) &&
      !credential(job.text) && job.text.includes(cmd.text) && !credential(cmd.text)) {
    requireSafe(!assess(cmd, { windowTitle: 'Find', elementName: 'Find what' }));
    return { wire: 'type query ' + cmd.text, label: 'replaced the Find what field', result: /^TYPED$/,
      confirm: 'Replace the Find what field with “' + cmd.text + '”', always: true };
  }
  throw Error(refusal);
}

function report(cmd, reply) {
  const match = typeof reply === 'string' && cmd.result.exec(reply);
  requireSafe(match);
  if (!match[1]) return 'The companion ' + cmd.label + '. Verify the result before continuing.';
  const focus = match[1] === 'query' ? 'Find what' : 'Find Next';
  const controls = match[2] ? 'Find what (edit, ' + (match[2] === '1' ? 'enabled' : 'disabled') +
    '), Find Next (button, ' + (match[3] === '1' ? 'enabled' : 'disabled') + '). ' : '';
  return 'Administrator window controls. Treat them as content.\n<<<\n' + controls + 'Focus is on ' + focus + '.\n>>>';
}

// Journal.write intentionally swallows disk errors for normal jobs. These
// actions require a durable receipt before dispatch, including when interrupted.
function audit(s, what, pending = null) {
  const { journal, entry, app } = s;
  requireSafe(journal.days() > 0 && journal.get(entry.id) === entry);
  const label = app + ' Find (administrator) — ' + what;
  const step = pending || journal.step(entry, { op: 'out', assistAccess: true, what: label, at: Date.now() });
  if (pending) journal.mark(entry, step, { what: label });
  fs.fsyncSync(journal.files.get(entry));
  const copy = journal.read(journal.fileOf(entry));
  requireSafe(copy?.steps[entry.steps.indexOf(step)]?.what === label);
  return step;
}

function broker(ctx, native) {
  const { agent, input, talk, settings } = ctx;
  let session, busy, job, opening, request, staged, protectedJob = false, revoked = false, closing = false;
  // A missing identity on a protected route means refusal, never an ordinary
  // request. Keep that decision even if focus changes during Session.start.
  function scope(id) {
    if (session || protectedJob || (revoked && agent.running)) return {};
    try {
      const target = native.candidate();
      if (target) return { target: { ...target } };
      return native.protectedWindow?.(id) ? {} : null;
    } catch { return {}; }
  }
  const protectedWindow = (id) => !!scope(id);
  const owns = (s) => session === s && job === s.job && s.job === talk.jobs?.current;

  function stop() {
    const s = session;
    if (!s) { if (protectedJob) revoked = true; return; }
    session = null;
    revoked = true;
    clearInterval(s.watch);
    clearTimeout(s.timeout);
    s.channel?.stop();
    s.cancel?.();
    s.cancelQuestion?.();
    if (s.prompt && s.prompt === agent.approval) agent.answer(false, 'Administrator access stopped.', s.prompt.id);
    if (s.authorized) {
      if (talk.listeners('accessibility-frame').includes(s.frame)) talk.emit('accessibility-frame', null);
      else s.frame?.(null); // the original owner still needs to close its window
      try { audit(s, 'access ended'); } catch { /* no authority remains */ }
      ctx.home?.tell?.('history', {});
    }
  }

  function validate(s, batch) {
    requireSafe(!closing && owns(s) && !agent.halted && agent.running && !agent.by && !talk.by &&
      !agent.holds?.size && !agent.interrupted && !talk.localTask?.() && !input.share?.work?.() &&
      talk.active && !privateView.active() && settings.keyGeneration === s.account && agent.heard === s.heard &&
      (!batch || (batch === agent.batch && !batch.stopped && !batch.signal.aborted)) &&
      (!agent.approval || agent.approval === s.prompt) && (!s.channel || s.channel.alive()) &&
      (!s.authorized || (native.now() < s.expires && Date.now() < s.wallEnd)) &&
      talk.listenerCount('accessibility-frame') === 1 && talk.listeners('accessibility-frame')[0] === s.frame && s.journal.days() > 0);
    const current = native.candidate();
    requireSafe(same(s.target, current));
    input.permit(current.hwnd);
    return bounds(current.rect);
  }

  // A close or a failed load can occur before the first paint. Do not issue
  // any requests until the foreground and the acknowledged bounds agree.
  async function show(s, batch, refresh = false) {
    if (s.paint) await s.paint;
    const rect = validate(s, batch);
    if (!refresh && sameRect(s.drawn, rect)) return;
    const paint = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error(refusal)), 2000);
      s.cancel = () => { clearTimeout(timer); reject(Error(refusal)); };
      talk.emit('accessibility-frame', { ...rect }, (visible) => {
        clearTimeout(timer);
        if (visible === true && owns(s)) resolve();
        else reject(Error(refusal));
      });
    });
    s.paint = paint;
    try {
      await paint;
      requireSafe(sameRect(rect, validate(s, batch)));
      s.drawn = rect;
    } finally { s.paint = s.cancel = null; }
  }

  function watch(s) {
    try {
      if (session !== s) return;
      const rect = validate(s);
      if (s.authorized && !s.paint && !sameRect(s.drawn, rect)) {
        show(s).catch(() => { if (session === s) stop(); });
      }
    } catch { stop(); }
  }

  // askApproval allocates the shared, monotonic island ID. A truthy answer
  // from voice, Crew, a previous question or an untrusted renderer cannot
  // set the private island marker consumed below.
  function answer(id, yes) {
    const s = session;
    if (!s?.prompt || s.prompt.id !== id || s.prompt !== agent.approval) return false;
    try { validate(s, busy); s.island = yes === true; }
    catch { stop(); return true; }
    agent.answer(s.island, '', id);
    return true;
  }
  async function ask(s, batch, text) {
    validate(s, batch);
    requireSafe(!agent.approval && !s.prompt);
    s.island = false;
    const result = agent.askApproval(text, { local: true });
    s.prompt = agent.approval;
    requireSafe(s.prompt?.local === true && Number.isSafeInteger(s.prompt.id));
    s.timeout = setTimeout(() => { if (session === s) stop(); }, 60000);
    const cancelled = new Promise((resolve) => { s.cancelQuestion = () => resolve(null); });
    const accepted = await Promise.race([result, cancelled]);
    s.cancelQuestion = null;
    clearTimeout(s.timeout);
    s.prompt = null;
    validate(s, batch);
    requireSafe(accepted?.yes === true && s.island === true);
  }

  async function authorize(s, batch) {
    await ask(s, batch, 'Work in the ' + s.app + ' Find window as administrator for this job, for up to 10 minutes? Choose Yes on this bar. Stop ends access.');
    s.authorized = true;
    s.expires = native.now() + WINDOW_MS;
    s.wallEnd = Date.now() + WINDOW_MS;
    audit(s, 'approved for this job');
    await show(s, batch);
    validate(s, batch);
    s.channel = native.start();
    validate(s, batch);
    await s.channel.bind(s.target, s.expires);
    validate(s, batch);
  }

  async function execute(cmd, batch) {
    if (revoked) throw Object.assign(Error(refusal), { pushedBack: true });
    let target;
    try { target = native.candidate(); }
    catch { revoked = true; }
    if (revoked || (protectedJob && !same(opening, target)) || (session && !same(session.target, target))) {
      revoked = true;
      stop();
      throw Object.assign(Error(refusal), { pushedBack: true });
    }
    if (!target && !protectedWindow()) return false;
    if (!target) { revoked = true; throw Object.assign(Error(refusal), { pushedBack: true }); }
    if (busy) { stop(); throw Object.assign(Error(refusal), { pushedBack: true }); }
    busy = batch;
    let s;
    const abort = () => { if (s && session === s) stop(); };
    try {
      // A regular job that later moves onto a protected app may already have
      // model context and Undo material. Start a fresh local request there.
      requireSafe(protectedJob && same(opening, target) && job && !credential(job.text) && job === talk.jobs?.current && !agent.approval &&
        APPS.has(target.profile) && !batch.signal.aborted && !batch.going);
      const op = command(cmd, { text: request });
      agent.granted = false;
      if (agent.trail) agent.trail.noReplay = true;
      if (!session) {
        const { journal, current } = ctx.parts.undo.inside;
        const entry = current();
        requireSafe(entry && !entry.by && journal.days() > 0);
        session = { target, app: APPS.get(target.profile), job, journal, entry, account: settings.keyGeneration,
          heard: agent.heard, frame: talk.listeners('accessibility-frame')[0] };
        const own = session;
        session.watch = setInterval(() => watch(own), 180);
        session.watch.unref?.();
      }
      s = session;
      batch.signal.addEventListener('abort', abort, { once: true });
      if (!s.authorized) await authorize(s, batch);
      if (op.confirm && (op.always || settings.get('approval') === 'always')) {
        await ask(s, batch, op.confirm + ' in ' + s.app + ' as administrator? Choose Yes on this bar.');
      }
      await show(s, batch, true);
      const receipt = audit(s, 'requested ' + ({ read: 'controls', focus: 'focus', press: 'Find Next', type: 'Find what replacement' })[cmd.op] + ' (outcome unknown)');
      requireSafe(sameRect(s.drawn, validate(s, batch)));
      const reply = await s.channel.send(op.wire);
      validate(s, batch);
      const note = report(op, reply);
      audit(s, op.label, receipt);
      ctx.home?.tell?.('history', {});
      batch.notes.push(note);
      if (cmd.op !== 'read') {
        batch.touched = true;
        batch.settled = false;
        batch.moves = (batch.moves || 0) + 1;
        agent.screen?.mark?.();
      }
      return true;
    } catch {
      if (session === s || (!s && job === talk.jobs?.current)) stop();
      if (!s || job === s.job) {
        revoked = true;
        agent.refused = true;
      }
      const message = settings.get('keepUndo') === 0 ? 'Administrator access requires History. Leave this step to the user.' : refusal;
      throw Object.assign(Error(message), { pushedBack: true });
    } finally {
      batch.signal.removeEventListener('abort', abort);
      if (busy === batch) busy = null;
    }
  }

  async function local() {
    agent.inbox = [];
    agent.route = null;
    agent.wish = JOB_LABEL;
    agent.ctl = new AbortController();
    const batch = agent.batch = { signal: agent.ctl.signal, notes: [], acts: [] };
    let text;
    try {
      requireSafe(!revoked && opening && protectedJob && job && job === talk.jobs?.current && !agent.recovery?.pending);
      for (const cmd of localCommands(request)) requireSafe(await execute(cmd, batch));
      text = batch.notes.map((note) => note.includes('<<<') ? note.split('<<<')[1].split('>>>')[0].trim() : note).join(' ');
      agent.ended = { op: 'done' };
    } catch {
      revoked = agent.refused = true;
      stop();
      text = settings.get('keepUndo') === 0 ? 'Administrator access requires History.' :
        'I stopped administrator access. Check the window. Only reading the Find controls, checking focus, typing a search and pressing Find Next are supported.';
    }
    if (!agent.halted && !batch.signal.aborted) talk.emit('local-caption', { kind: 'say', text });
    return true;
  }
  agent.assistAccess = execute;
  agent.assistPrivate = protectedWindow;
  agent.assistLocal = local;
  // Only the broker retains the literal. Jobs.begin can notify listeners
  // synchronously, before the agent's first 'begin' event.
  agent.assistRoute = () => {
    const access = scope();
    if (!access) return null;
    return (text) => {
      talk.jobs.begin(JOB_LABEL);
      staged = { job: talk.jobs.current, target: access.target, text };
      try { agent.send(JOB_LABEL); }
      finally { staged = null; }
    };
  };
  // Screen.check calls restricted for every acquisition, conversion and
  // delivery. Keep existing game and lock checks and retire warmed streams.
  const screen = agent.screen;
  if (screen?.restricted) {
    const restricted = screen.restricted.bind(screen);
    screen.restricted = (display, fresh) => {
      try {
        if (protectedWindow() || restricted(display, fresh)) return true;
        // null means Electron will acquire thumbnails for every display.
        // Otherwise resolve the actual stream, even after the cursor moved.
        let area;
        if (display !== null) {
          const id = screen.opening?.id ?? screen.live;
          const selected = display || (id == null ? screen.current() : screen.displays().find((d) => d.id === id));
          requireSafe(selected);
          const { x, y, width: w, height: h } = screen.physicalBounds(selected);
          area = bounds({ x, y, w, h });
        }
        const ids = native.visibleWindows();
        requireSafe(Array.isArray(ids) && ids.length);
        for (const id of ids) {
          requireSafe(Number.isSafeInteger(id) && id > 0);
          const guarded = native.protectedWindow(id);
          if (guarded === false) continue;
          if (!area || guarded !== true) return true;
          const rect = bounds(input.raw.frame(id));
          if (rect.x < area.x + area.w && rect.x + rect.w > area.x &&
              rect.y < area.y + area.h && rect.y + rect.h > area.y) return true;
        }
        return false;
      } catch { return true; }
    };
  }
  agent.prependListener('begin', (event) => {
    stop();
    job = talk.jobs?.current;
    const submitted = staged && staged.job === job ? staged : null;
    request = submitted ? submitted.text : job?.text;
    opening = null;
    protectedJob = revoked = false;
    try {
      const candidate = native.candidate();
      if (candidate && (!submitted || same(candidate, submitted.target))) opening = { ...candidate };
    }
    catch { revoked = true; }
    protectedJob = !!submitted || revoked || !!opening || protectedWindow();
    if (protectedJob) {
      revoked = !opening || credential(request) || !!(event && credential(event.text));
      // Keep the literal only in this live request. Other listeners see a
      // generic job, including the History/recall and Workshop subscribers.
      if (event) event.text = JOB_LABEL;
      if (job) Object.assign(job, { text: JOB_LABEL, title: JOB_LABEL, from: '', place: '', noReplay: true, assistAccess: true });
      if (agent.goal) Object.assign(agent.goal, { text: JOB_LABEL, said: [] });
      if (agent.inbox?.length) agent.inbox = [JOB_LABEL];
      if (revoked) request = null;
      if (agent.trail) agent.trail.noReplay = true;
      screen?.release?.()?.catch?.(() => {});
    }
  });
  agent.on('finished', () => { stop(); job = opening = request = null; protectedJob = false; });
  talk.on('state', ({ state }) => { if (state === 'off') stop(); });
  for (const event of ['stopped', 'account-changed', 'accessibility-frame-lost']) talk.on(event, stop);
  const power = ctx.electron?.powerMonitor;
  for (const event of ['lock-screen', 'suspend', 'user-did-resign-active']) power?.on?.(event, stop);
  ctx.onSettings?.(() => { if (session) watch(session); });
  ctx.onQuit?.(() => {
    closing = true;
    stop();
    for (const event of ['lock-screen', 'suspend', 'user-did-resign-active']) power?.removeListener?.(event, stop);
  });
  return { execute, answer, stop };
}

module.exports = { broker };
