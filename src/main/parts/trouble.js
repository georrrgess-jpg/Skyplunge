'use strict';
// Nothing of his fails without a word. This looks at what can be known about his ears, his voice, his line and his
// files, says once in plain words what is wrong and what mends it, and gives the true answer to “why can't you hear me?”.
// The words are in ../trouble.js.
const path = require('path');
const { Notification, net } = require('electron');
const { asked, causes, fine, list } = require('../trouble');
const { around } = require('../talk/around');
const { news } = require('../safe-file');
const windowsSound = require('../system');
const { CREDIT, reasonOf } = require('../openai');

const AGAIN_MS = 10 * 60e3; // the same trouble is told again after that, if it had gone meanwhile
const SETTLE_MS = 1500; // after he wakes, until he looks whether all is well
const EARS_MS = 20e3; // for the page with his ears to be there
const LATE_MS = 10e3; // a thought mostly shows its first words within three seconds. Three times that when he was told to think hard
const KEYS_MS = 60e3; // how often the wake shortcut is tried again while another program has it
const DEAF = { blocked: 'Microphone blocked', none: 'No microphone', held: 'Microphone in use', stalled: 'Microphone hangs', failed: 'Microphone hangs', silent: 'Microphone silent', dead: 'I can’t hear you' };
/** What a file of his holds, for those who have never seen its name. */
const HOLDS = { settings: 'my settings', tasks: 'your tasks and reminders', rules: 'your automatic rules', setups: 'your setups', connections: 'your connections', skills: 'the skills you taught me', playlists: 'your playlists', memory: 'what I remember about you', study: 'your study cards', widgets: 'your widgets', web: 'what I found on the web', crew: 'the results of earlier jobs', corrections: 'what you corrected', spent: 'what I have spent' };
const LATER = ['silent', 'stalled', 'dead']; // found out after it was open
const ONCE = new Set(['none', 'lame']); // whoever has no microphone knows it, and a part that did not start stays away until the next start
const PARTS = { tasks: 'my reminders and tasks', connections: 'your mail and calendar', memory: 'my memory', wake: '“Hey Bob”', undo: 'undoing', widgets: 'my widgets', skills: 'your skills', library: 'my file search', web: 'my own browser', crew: 'jobs side by side', canvas: 'my board', music: 'music', rules: 'your automatic rules', study: 'the study coach', tutorials: 'tutorials', rewind: 'Rewind', photos: 'photo search' };
const PAGES = { settings: 'settings', voice: 'settings', keys: 'settings' };
const WINDOWS = { micprivacy: 'ms-settings:privacy-microphone', sound: 'ms-settings:sound', network: 'ms-settings:network-status', storage: 'ms-settings:storagesense', credit: CREDIT, openaikeys: 'https://platform.openai.com/api-keys' };
const KNOWN = new Set(['auth', 'quota', 'network', 'rate', 'busy', 'model_not_found', 'permission', 'region']); // these have words of their own in ../trouble.js

module.exports = (ctx) => {
  const { app, agent, talk, settings, speaker, uia, input, home, shell, windows, send, listen, isWin } = ctx;
  const pc = ctx.pc || windowsSound, online = ctx.online || (() => net?.isOnline?.() ?? true), ms = ctx.troubleMs ?? 1;
  const state = { mic: '', name: '', chosen: true, error: '', refusal: '', unheard: '', wordless: false, disk: 0 }; // what the pages and lines have told
  const waiting = []; // to be told once he is up and nothing else goes on: { id, text, act }
  const told = new Map(); // id -> when
  const open = new Set(), mended = new Set(); // of those that he has told of: what is still so, and what was over since
  const spoken = () => talk.stt?.wanted === true; // is he to listen at all?
  const later = (fn, wait) => {
    const timer = setTimeout(fn, wait * ms);
    timer.unref?.();
    return timer;
  };

  // --- the facts --------------------------------------------------------------------------
  /** Those that are there at once. */
  function known() {
    const key = settings.key?.() ?? 'k', { lanes = {} } = agent.habits || {}, words = [...(lanes.talk?.standard || []), ...(lanes.job?.standard || [])].slice(-6).sort((a, b) => a - b);
    return {
      key: !!key, keyLost: !key && !!settings.lost, error: state.error, refusal: state.refusal, unheard: state.unheard, online: online(),
      active: talk.active, muted: !!talk.muted, dozing: !!talk.dozing, voice: !talk.active || spoken() || !!talk.muted,
      mic: state.mic, micName: state.name, micOther: !state.chosen,
      voiceMode: settings.get('voice') || 'natural', voiceBroken: state.wordless,
      question: agent.approval?.question || '', yielding: talk.state === 'yielding', admin: input.blocked?.() || '',
      sparing: !!settings.sparing, pace: settings.get('pace'), mouse: settings.get('mouse'), firstWords: words[words.length >> 1] || 0,
      disk: Date.now() - state.disk < 5 * 60e3, lame: (ctx.lame || []).map((n) => PARTS[n]).filter(Boolean), keysTaken: state.keys ? pretty(settings.get('shortcut')) : '',
    };
  }
  /** And those that Windows has to be asked for. */
  async function facts(about) {
    const f = known(), ask = async (mic) => (isWin || ctx.pc ? uia.sound?.(mic) : null);
    const [out, mike] = await Promise.all([about === 'sound' ? ask(false) : null, ['hear', 'work'].includes(about) && !DEAF[f.mic] ? ask(true) : null]);
    return { ...f, sound: out, micMuted: !!mike?.muted, micLevel: mike ? mike.level : 100 };
  }
  const pretty = (keys = '') => keys.replace('Control', 'Ctrl').split('+').join(' ');

  // --- said by himself, once ------------------------------------------------------------------
  const OPEN_MS = 30e3; // so long a question of his stays in sight before something else may take its place
  const busy = () => agent.running || agent.approval || talk.speaking || talk.busy > 0 || talk.asked || (agent.offered && Date.now() - agent.offered.at < OPEN_MS);
  /** @returns whether it was told, and not left out as known */
  function tell({ id, text, act }) {
    // A microphone that comes and goes, as with a loose plug, is told of once. The bar shows how it is at every moment.
    if (told.has(id) && ((ONCE.has(id) && !mended.has(id)) || Date.now() - told.get(id) < AGAIN_MS)) return false;
    told.set(id, Date.now());
    open.add(id);
    mended.delete(id);
    talk.emit('caption', { kind: 'say', text, ...(busy() ? { voice: '' } : {}), ...(act ? { acts: [act] } : {}) });
    return true;
  }
  function soon(what) {
    if (waiting.some((w) => w.id === what.id)) return;
    waiting.push(what);
    if (talk.active) later(look, SETTLE_MS);
  }
  /** Is he up, and can he do what they expect of him? */
  function look() {
    if (!talk.active || talk.state === 'error') return;
    if (spoken() && !talk.muted && DEAF[state.mic]) {
      const [why] = causes('hear', known()).filter((c) => ['blocked', 'none', 'held', 'stalled', 'dead', 'silent'].includes(c.id));
      if (why) return void tell(why);
    }
    while (!busy() && waiting.length && !tell(waiting.shift())); // one at a time
    if (waiting.length && agent.offered) later(look, OPEN_MS);
  }

  // --- his ears ------------------------------------------------------------------------------------
  /** The bar never says “I’m listening” while it is not so. */
  const show = () => send(windows().island, 'deaf', DEAF[state.mic] || '');
  function ears(mic, { name = '', chosen = true } = {}) {
    const was = DEAF[state.mic];
    Object.assign(state, { mic, name: name || state.name, chosen });
    show();
    if (DEAF[mic]) {
      if (!talk.active && LATER.includes(mic)) ctx.parts.wake?.broken?.(causes('hear', { ...known(), key: true, online: true, error: '' })[0].text); // the others come with mic:error
      return look();
    }
    if (!was) return;
    if (['blocked', 'none', 'held', 'stalled', 'silent', 'dead'].filter((id) => open.delete(id) && mended.add(id)).length && talk.active) {
      talk.emit('caption', { kind: 'say', text: 'I can hear you again.', ...(busy() ? { voice: '' } : {}), stock: true });
    }
    if (!talk.active) ctx.parts.wake?.mended?.();
  }
  const capture = () => windows().capture, island = () => windows().island;
  listen(capture, 'mic:health', (h) => typeof h?.state === 'string' && ears(h.state, { name: String(h.name || '').replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)$/i, '').slice(0, 60), chosen: h.chosen !== false }));
  // The page with his ears may be there and never get going. It is loaded once more, and then he says so.
  let there = false;
  const expect = (tries) => later(() => {
    if (there || !capture()) return;
    ctx.note?.('The page with his ears has not reported');
    if (tries) return capture()?.webContents?.reload?.(), expect(tries - 1);
    ears('dead');
  }, EARS_MS);
  listen(capture, 'capture:ready', () => ((there = true), state.mic === 'dead' && ears('')));
  expect(1);
  listen(island, 'island:ready', show);
  const hopeless = (page) => {
    if (page === 'capture') return (there = false), ears('dead');
    if (page === 'island') announce('My bar doesn’t open', 'I keep trying. If it stays away, quit me from the icon by the clock and start me again.');
  };
  /** Where the bar cannot say it. */
  function announce(title, body) {
    if (!Notification?.isSupported?.()) return;
    const n = new Notification({ title, body, icon: path.join(ctx.ROOT, 'assets', 'icon.png'), silent: true });
    n.on('click', () => home.open('settings'));
    n.show();
  }

  // --- his voice, his line, his files --------------------------------------------------------------------
  listen(island, 'island:voiceless', (why) => {
    ctx.note?.(`The voice of Windows does not start: ${String(why).slice(0, 80)}`);
    if (state.wordless) return;
    state.wordless = true;
    const [what] = causes('sound', { ...known(), sound: null }).filter((c) => c.id === 'novoice');
    if (what) soon({ ...what, act: what.act });
  });
  // Whatever they are told, bob.log gets the true reason. The same one over and over is one line.
  let logged = { line: '', at: 0 };
  const log = (line) => {
    if (line === logged.line && Date.now() - logged.at < 60e3) return;
    logged = { line, at: Date.now() };
    ctx.note?.(line);
  };
  talk.on('failed', ({ error: e, where }) => {
    log(`${where === 'listening' ? 'Listening' : 'A request'} broke off. ${reasonOf(e)}`);
    const code = String(e?.code || ''), said = !KNOWN.has(code) && e?.said ? e.said : '';
    if (where !== 'listening') return void Object.assign(state, { error: KNOWN.has(code) ? code : '', refusal: said });
    if (said || ['permission', 'model_not_found'].includes(code)) state.unheard = code === 'permission' ? code : said || e.said || code;
    else if (KNOWN.has(code)) state.error = code;
  });
  talk.stt?.on?.('noted', log);
  talk.stt?.on?.('heard', () => (state.unheard = ''));
  talk.on('caption', (c) => c.kind === 'error' && KNOWN.has(c.code) && !state.unheard && (state.error = c.code));
  talk.on('paid', ({ kind }) => ['think', 'speak'].includes(kind) && (state.error = state.refusal = '')); // it has answered
  talk.stt?.on?.('back', () => state.error === 'network' && (state.error = ''));
  ctx.onSettings(() => (state.error = state.refusal = state.unheard = ''));

  const own = app.getPath('userData');
  const broken = ({ file, from }) => {
    const name = path.basename(file, '.json'), what = HOLDS[name];
    if (!what || !file.startsWith(own)) return; // his own notes, which he makes again by himself
    soon({ id: `file ${name}`, text: `I couldn’t read the file with ${what}. That happens when the power goes at the wrong moment. ${from ? 'I went back to the copy from an earlier start, so the latest changes may be missing.' : 'It starts empty again, and I put the damaged file aside.'}`, act: from ? null : { label: 'Show the file', send: 'island:mend', data: `file:${name}` } });
  };
  news.hurt.forEach(broken);
  const unsaved = ({ code }) => {
    if (code !== 'ENOSPC') return;
    state.disk = Date.now();
    soon({ id: 'disk', ...causes('work', { disk: true, key: 'k' }).find((c) => c.id === 'disk') });
  };
  news.on('hurt', broken);
  news.on('unsaved', unsaved);
  ctx.onQuit(() => (news.off('hurt', broken), news.off('unsaved', unsaved)));

  // A line that opens and says nothing: he gives it half a minute, see openai.js. They should not wonder that long.
  let waited = null;
  talk.on('state', ({ state: now, detail }) => {
    clearTimeout(waited);
    if (now !== 'thinking' || !/^(?:|Thinking|Thinking it through|One moment)$/.test(detail)) return;
    waited = later(() => talk.state === 'thinking' && talk.setState('thinking', 'OpenAI is slow to answer'), /hard|through/.test(detail) || ['careful', 'best'].includes(settings.get('pace')) ? 3 * LATE_MS : LATE_MS);
  });

  // --- the keys that wake him ---------------------------------------------------------------------------------
  // Another program may have been there first. He tries again, and says it where it is seen while he rests.
  function shortcut(first) {
    const mine = ctx.keys(!first), keys = settings.get('shortcut');
    if (mine && settings.get('shortcutTold')) settings.set({ shortcutTold: '' }); // should it be taken later on, that is news
    if (mine) return void (state.keys = false);
    // Not at every start of the PC, if they leave it like that. The settings go on showing it.
    if (!state.keys && settings.get('shortcutTold') !== keys) {
      settings.set({ shortcutTold: keys });
      (ctx.announce || announce)('My wake shortcut is taken', causes('work', { key: 'k', keysTaken: pretty(keys) }).find((c) => c.id === 'keys').text);
    }
    state.keys = true;
    later(() => shortcut(false), KEYS_MS);
  }
  if (ctx.keys) later(() => shortcut(true), 3000);

  talk.on('state', ({ state: now }) => {
    if (now === 'off') told.delete('hello');
    else if (!told.has('hello')) {
      told.set('hello', Infinity);
      const { lame } = known();
      if (lame.length) soon({ id: 'lame', text: `${list(lame)} did not start this time. Quit me from the icon by the clock and start me again.`, act: null });
      later(look, SETTLE_MS);
    } else if (now === 'ready' && waiting.length) later(look, SETTLE_MS);
  });

  // --- when they ask -------------------------------------------------------------------------------------------
  talk.use({
    order: 6.05,
    match(text, { running, wasAsked, spoken: aloud, practice } = {}) {
      const q = wasAsked ? null : asked(text);
      if (!q || (q.typed && aloud !== false)) return null;
      // "There's no sound" is about the whole PC and not about his voice: around.js turns it on again there and then. "Why" gets the reason.
      if (q.about === 'sound' && !running && !/\byou|\bwhy\b/i.test(text) && around(text) === 'silent') return null;
      if ((q.only || (q.about === 'slow' && running)) && !causes(q.about, known()).length) return null; // about something else, or the job in hand
      // "I can't hear anything" is a complaint about the PC: parts/around.js puts that right at once instead of offering it.
      const plain = q.about === 'sound' && !/^why\b|\byou(?:r|rself|'re|'ve)?\b/i.test(text.replace(/[‘’]/g, "'")) && settings.get('voice') !== 'off';
      return { care: 'soon', run: async () => (plain && (await ctx.parts.around?.silent?.())) || why(q.about) };
    },
  });
  /** Why the PC itself makes no sound, when it is known to be so; null otherwise. */
  async function mute() {
    const why = causes('sound', await facts('sound')).find((c) => ['nospeaker', 'pcmuted', 'pcquiet'].includes(c.id));
    return why ? { answer: why.text, ...(why.act ? { acts: [why.act] } : {}) } : null;
  }
  async function why(about) {
    const f = await facts(about), [worst, next] = causes(about, f);
    const { text, act } = worst || fine(about, f);
    // Two things at once are both told, or mending the one would look as if it had not helped.
    const more = next && !next.id.startsWith('typ') && worst.id !== 'key' && about !== 'slow' ? ` ${next.text}` : '', acts = [act, more && next.act].filter(Boolean);
    return { answer: `${text}${more}`, ...(acts.length ? { acts } : {}) };
  }

  // --- the one press that mends it ----------------------------------------------------------------------------------
  const said = (text) => talk.active && talk.emit('caption', { kind: 'done', text });
  async function mend(id) {
    if (PAGES[id]) return void home.open(PAGES[id]);
    if (WINDOWS[id]) return void shell.openExternal(WINDOWS[id]);
    if (id === 'unmute') return void (pc.setMuted(false) ? said('Your PC has its sound back.') : shell.openExternal(WINDOWS.sound));
    if (id === 'louder') return void (pc.setVolume(40) ? said('Your PC is at 40% now.') : shell.openExternal(WINDOWS.sound));
    const prefer = { voiceon: { voice: 'natural' }, natural: { voice: 'natural' }, smart: { pace: 'smart' }, best: { pace: 'best' }, mouse: { mouse: 'fast' } }[id];
    if (prefer) return void (talk.emit('prefer', prefer), said({ voiceon: 'My voice is back on.', natural: 'I use my natural voice now.', smart: 'Balanced again.', best: 'I work at my best from now on. Thinking costs nearly twice as much.', mouse: 'My mouse is fast now.' }[id]));
    const file = /^file:([a-z]+)$/.exec(id)?.[1];
    if (HOLDS[file]) shell.showItemInFolder(path.join(own, `${file}.json.${file === 'memory' ? 'damaged' : 'broken'}`));
  }
  listen(island, 'island:mend', (id) => mend(String(id)));

  /** For the settings: what is wrong with each, or null. */
  async function report() {
    const one = async (about, ids) => causes(about, await facts(about)).find((c) => ids.includes(c.id)) || null;
    return {
      hear: await one('hear', ['unheard', 'blocked', 'none', 'held', 'stalled', 'dead', 'micmuted', 'silent', 'low', 'other']),
      sound: await one('sound', ['nospeaker', 'pcmuted', 'pcquiet', 'novoice']),
      key: await one('work', ['key', 'auth', 'quota', 'network', 'model_not_found', 'permission', 'region', 'refused']),
      keys: await one('work', ['keys']),
    };
  }
  home.page('trouble', { report, mend: (id) => mend(String(id)) }, { of: 'settings' });

  return { hopeless, report, mend, why, mute, look, known, state, deaf: () => DEAF[state.mic] || '' };
};
