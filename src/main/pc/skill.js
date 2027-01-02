'use strict';
// Does what phrases.js understands, right here and without a model, and says in one short line what came of it.
// Where this PC refuses, the page of Windows that has the switch opens instead, and he says so.
const { understand } = require('./phrases');
const { GB } = require('./hardware');
const { SWITCH } = require('./settings');

const EXES = { chrome: 'chrome', 'google chrome': 'chrome', edge: 'msedge', 'microsoft edge': 'msedge', firefox: 'firefox', brave: 'brave', opera: 'opera', vivaldi: 'vivaldi', word: 'winword', powerpoint: 'powerpnt', excel: 'excel', outlook: 'olk', teams: 'ms-teams', 'microsoft teams': 'ms-teams', zoom: 'zoom', discord: 'discord', slack: 'slack', spotify: 'spotify', skype: 'skype', steam: 'steam', vlc: 'vlc', whatsapp: 'whatsapp', telegram: 'telegram', 'vs code': 'code', itunes: 'itunes', 'apple music': 'applemusic', obs: 'obs64', 'media player': 'microsoft.media.player', minecraft: 'javaw', notifications: 'system', 'system sounds': 'system', 'windows sounds': 'system' };
const TITLES = { msedge: 'Edge', winword: 'Word', powerpnt: 'PowerPoint', olk: 'Outlook', 'ms-teams': 'Teams', code: 'VS Code', vlc: 'VLC', obs64: 'OBS', applemusic: 'Apple Music', itunes: 'iTunes', whatsapp: 'WhatsApp', javaw: 'Minecraft', 'microsoft.media.player': 'Media Player', system: 'The sounds of Windows' };
const BROWSERS = ['chrome', 'msedge', 'firefox', 'brave', 'opera', 'vivaldi'];
const PLAYERS = ['spotify', 'applemusic', 'itunes', 'tidal', 'deezer', 'amazon music', 'musicbee', 'foobar2000', 'aimp', 'winamp', 'microsoft.media.player', 'wmplayer', 'vlc'];
const TALKERS = ['discord', 'ms-teams', 'teams', 'zoom', 'skype', 'slack', 'whatsapp', 'telegram'];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const titled = (exe) => TITLES[exe] || cap(exe);
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const size = (b) => (b >= 995 * GB ? `${(b / 1024 / GB).toFixed(1)} TB` : b >= 10 * GB ? `${Math.round(b / GB)} GB` : b >= GB ? `${(b / GB).toFixed(1)} GB` : `${Math.max(1, Math.round(b / 2 ** 20))} MB`);
const span = (ms) => {
  const m = Math.max(1, Math.round(ms / 6e4)), h = Math.floor(m / 60), d = Math.floor(h / 24), n = (x, w) => `${x} ${w}${x === 1 ? '' : 's'}`;
  return d > 1 ? n(d, 'day') : h > 9 ? n(Math.round(m / 60), 'hour') : h ? `${n(h, 'hour')}${m % 60 ? ` and ${n(m % 60, 'minute')}` : ''}` : n(m, 'minute');
};
const words = (s) => s.toLowerCase().replace(/\([^)]*\)/g, ' ').split(/[^a-z0-9]+/).filter(Boolean);

const PAGE = { sound: ['Sound settings', 'sound'], mixer: ['Volume mixer', 'apps-volume'], Bluetooth: ['Bluetooth settings', 'bluetooth'], WiFi: ['Wi-Fi settings', 'network-wifi'], night: ['Night light settings', 'nightlight'], mic: ['Sound settings', 'sound'] };
// Windows wants to raise the rights of some of these, which only works when Explorer starts them.
const own = (file) => ['explorer.exe', `${process.env.SystemRoot || 'C:\\Windows'}\\System32\\${file}`];
const PROGRAMS = { 'on-screen keyboard': own('osk.exe'), 'task manager': own('Taskmgr.exe'), 'device manager': own('devmgmt.msc'), 'control panel': ['control.exe'], 'disk cleanup': own('cleanmgr.exe') };
const KEYS = { 'quick settings': ['win', 'a'], 'notification centre': ['win', 'n'], 'notification center': ['win', 'n'], 'emoji panel': ['win', '.'], 'emoji picker': ['win', '.'] };
const RADIO = { Bluetooth: 'Bluetooth', WiFi: 'Wi-Fi' };
const DEED = { off: ['Shut down the computer', 'shuts down', 'Shutting down'], restart: ['Restart the computer', 'restarts', 'Restarting'], sleep: ['Put the computer to sleep', 'goes to sleep', 'Going to sleep'] };
const ASKS = new Set(['bin', 'later', 'radio', 'again', 'flip', 'unprint']);
const WARN_MS = 60e3;

/** Which of the PC's outputs they mean. "My headphones" is also "Headset (WH-1000XM4)". */
function pickOutput(all, said) {
  const kinds = [[/\b(?:headphones?|headset|earphones?|earbuds?|ear ?pods?|air ?pods?|buds)\b/i, /head|ear|buds|pods|airpods|\bwh-|\bwf-/i], [/\bspeakers?\b/i, /speaker|realtek|lautsprecher|haut-parleur/i], [/\b(?:tv|television|monitor|screen|display|hdmi)\b/i, /tv|hdmi|displayport|display audio|monitor|nvidia|amd high/i]];
  const wanted = words(said).filter((w) => !/^(?:my|the|a|to|bluetooth|wireless|usb|output|device|other|one)$/.test(w));
  const byName = all.filter((d) => wanted.length && wanted.every((w) => words(d.name.replace(/[()]/g, ' ')).some((x) => x.startsWith(w) || (w.endsWith('s') && x === w.slice(0, -1)))));
  if (byName.length) return byName;
  if (/\bother\b/i.test(said) && all.length === 2) return all.filter((d) => !d.on);
  const kind = kinds.find(([said1]) => said1.test(said));
  const rest = kind ? words(said.replace(kind[0], ' ')).filter((w) => !/^(?:my|the|bluetooth|wireless|usb|built|in|laptop|pc)$/.test(w)) : ['?'];
  return kind && !rest.length ? all.filter((d) => kind[1].test(d.name)) : [];
}

class PcSkill {
  /**
   * @param mixer, hardware as in this folder  @param env { windows(), awake(on), snap(part), open(name, cmd), press(keys), offline() }
   * @param undo (step, { text, said }) keeps what can be taken back
   */
  constructor({ talk, agent, pc, mixer, hardware, env, settings = null, undo = () => {}, now = Date.now }) {
    Object.assign(this, { talk, agent, pc, mixer, hw: hardware, env, settings, undo, now });
    this.due = null; // { kind, at, timer }
    this.until = 0; // awake until then; Infinity without an end
    this.exeOf = (pid) => env.exeOf(pid);
  }

  /** The programs that a name stands for, or null when it is no program that is known here. */
  who(said) {
    const name = said.toLowerCase().replace(/^(?:the|my) /, '').replace(/ (?:app|program|window)$/, ''), open = this.env.windows();
    const heard = () => (this.mixer.programs(this.exeOf) || []), exes = () => new Set([...open.map((w) => w.exe), ...heard().map((p) => p.exe)].filter(Boolean));
    if (/^(?:browser|internet)$/.test(name)) return { name: 'the browser', exes: [open.find((w) => BROWSERS.includes(w.exe))?.exe || 'chrome'] };
    if (/^(?:music|song|songs)$/.test(name)) {
      const all = heard(), p = all.find((x) => PLAYERS.includes(x.exe) && x.active) || all.find((x) => PLAYERS.includes(x.exe)) || all.find((x) => BROWSERS.includes(x.exe) && x.active);
      return { name: 'the music', exes: p ? [p.exe] : ['spotify'] };
    }
    if (/^(?:video|movie|film|show|youtube|netflix|twitch)$/.test(name)) return { name: titled(name), exes: [heard().find((x) => BROWSERS.includes(x.exe) && x.active)?.exe || open.find((w) => BROWSERS.includes(w.exe))?.exe].filter(Boolean) };
    if (/^game$/.test(name)) {
      const known = new Set([...BROWSERS, ...PLAYERS, ...TALKERS, 'system', 'steam', 'explorer']), p = heard().filter((x) => !known.has(x.exe)), front = open.find((w) => w.front)?.exe;
      const g = p.find((x) => x.exe === front) || p.find((x) => x.active) || p[0];
      return { name: 'the game', exes: g ? [g.exe] : [] };
    }
    const exe = EXES[name] || name.replace(/ /g, ''), there = exes();
    if (EXES[name]) return { name: titled(exe), exes: [exe, ...(exe === 'ms-teams' ? ['teams'] : exe === 'olk' ? ['outlook'] : [])] };
    const hit = [...there].find((x) => x === exe || x === name) || (exe.length > 3 && [...there].find((x) => x.startsWith(exe) || exe.startsWith(x) && x.length > 3));
    if (hit) return { name: titled(hit), exes: [hit] };
    const w = name.length > 2 && open.find((x) => x.exe && x.title.toLowerCase().split(/\s[-–—|]\s/).includes(name)); // a program of the Store, by its title
    return w ? { name: cap(name), exes: [w.exe] } : null;
  }

  /** @returns what is meant, or null when it is not for here */
  read(t) {
    const front = this.env.windows().find((w) => w.front)?.exe || '', r = understand(t, this.now(), { front, browser: BROWSERS.includes(front) });
    if (!r || (r.act === 'flip' && !this.settings)) return null;
    if (['program', 'only', 'programIs'].includes(r.act)) {
      const who = this.who(r.who);
      if (!who || (r.act === 'only' && !who.exes.length)) return null;
      return { ...r, who };
    }
    if (r.act === 'cancel' && !this.due) return /sleep|\bnot?\b|n't/i.test(t) ? null : { ...r, none: true };
    if (r.act === 'awakeOff' && !this.until) return null;
    return r;
  }

  /** @returns { answer } | true | null: null when another way has to be found */
  async run(r, text = '') {
    if (this.agent.running && ASKS.has(r.act)) return { answer: 'I’m still working on something. Say “stop” first, then ask me again.' };
    const got = await this[`do_${r.act}`](r);
    if (got?.step) this.undo(got.step, { text, said: got.answer });
    return got && got.step ? { answer: got.answer } : got;
  }

  /** The switch is not reachable from here, so the page with it opens. */
  async page(key, why) {
    const [name, id] = PAGE[key];
    if (!(await this.env.open(name, ['explorer.exe', `ms-settings:${id}`]))) return null;
    return { answer: `${why} I’ve opened ${name} instead.` };
  }

  // --- sound ---------------------------------------------------------------------------------------------------
  do_program({ who, level, by, mute }) {
    const before = this.mixer.programs(this.exeOf);
    if (!before) return null;
    const was = before.find((p) => who.exes.includes(p.exe));
    const now = was && this.mixer.setProgram(who.exes, this.exeOf, mute !== undefined ? { mute } : { level, by })?.[0];
    if (!now) return { answer: `${cap(who.name)} isn’t making any sound right now, so Windows has no volume for it yet. Ask me again once something plays.` };
    const { exe } = now, step = { op: 'pc', what: 'program', name: cap(who.name), exe, before: { level: was.level, muted: was.muted }, after: { level: now.level, muted: now.muted } };
    if (mute !== undefined) return { answer: mute ? `${cap(who.name)} is muted. Everything else still plays.` : `${cap(who.name)} is back, at ${now.level}%.`, step };
    if (by && was.level === now.level) return { answer: `${cap(who.name)} is at ${now.level}% already${by > 0 ? ', and that is as loud as it goes by itself' : ''}.` };
    return { answer: `${cap(who.name)} is at ${now.level}%.`, step };
  }

  do_programIs({ who }) {
    const all = this.mixer.programs(this.exeOf), p = all?.find((x) => who.exes.includes(x.exe));
    if (!all) return null;
    return { answer: !p ? `${cap(who.name)} isn’t making any sound right now.` : p.muted ? `${cap(who.name)} is muted. Unmuted it would be at ${p.level}%.` : `${cap(who.name)} is at ${p.level}%.` };
  }
  do_unmuteAll() {
    const all = this.mixer.programs(this.exeOf), was = all?.filter((p) => p.muted);
    if (!all || (!was.length && this.pc.getVolume?.()?.muted)) return null; // the PC as a whole is what is muted
    if (!was.length) return { answer: 'No program is muted.' };
    this.mixer.setProgram(was.map((p) => p.exe), this.exeOf, { mute: false });
    return { answer: `${list(was.map((p) => titled(p.exe)))} can be heard again.`, step: { op: 'pc', what: 'mutes', name: 'which programs are muted', off: true, before: was.map((p) => p.exe), after: [] } };
  }

  do_only({ who }) {
    const all = this.mixer.programs(this.exeOf)?.filter((p) => !who.exes.includes(p.exe) && !p.muted);
    if (!all) return null;
    if (!all.length) return { answer: 'Nothing else is making a sound.' };
    this.mixer.setProgram(all.map((p) => p.exe), this.exeOf, { mute: true });
    return { answer: `I’ve muted ${list(all.map((p) => titled(p.exe).replace(/^The/, 'the')))}. Only ${who.name} can be heard.`, step: { op: 'pc', what: 'mutes', name: `everything but ${who.name}`, before: all.map((p) => p.exe), after: [] } };
  }

  do_outputs() {
    const all = this.mixer.outputs();
    if (!all) return null;
    if (!all.length) return { answer: 'Windows sees nothing here that can play sound.' };
    const now = all.find((d) => d.on), rest = all.filter((d) => !d.on).map((d) => d.name);
    return { answer: `${now ? `The sound comes out of ${now.name}.` : 'Nothing is picked for the sound.'}${rest.length ? ` You could also use ${list(rest)}.` : ''}` };
  }

  do_output({ name }) {
    const all = this.mixer.outputs();
    if (!all) return null;
    const hits = pickOutput(all, name), now = all.find((d) => d.on);
    if (!hits.length) return { answer: `I can’t find “${name}” here. ${all.length ? `There ${all.length > 1 ? 'are' : 'is'} ${list(all.map((d) => d.name))}.` : 'Nothing that plays sound is connected.'} If it is a Bluetooth one, connect it first.` };
    if (hits.length > 1 && !hits.every((d) => d.on)) {
      const off = hits.filter((d) => !d.on);
      if (off.length > 1) return { answer: `That could be ${list(off.map((d) => d.name)).replace(/ and (?=[^,]*$)/, ' or ')}. Say the one you mean.` };
      hits.splice(0, hits.length, ...off);
    }
    if (hits[0].on) return { answer: `The sound comes out of ${hits[0].name} already.` };
    if (!this.mixer.useOutput(hits[0].id)) return this.page('sound', 'Windows didn’t let me switch that.');
    return { answer: `The sound comes out of ${hits[0].name} now.`, step: now && { op: 'pc', what: 'output', name: 'the sound output', before: now, after: hits[0] } };
  }

  do_mic({ mute }) {
    const was = this.mixer.mic();
    if (!was) return null;
    if (mute === undefined) return { answer: was.muted ? 'Your microphone is muted in Windows.' : 'Your microphone is on.' };
    if (was.muted === mute) return { answer: mute ? 'Your microphone is muted already.' : 'Your microphone is on already.' };
    if (this.mixer.mic(mute)?.muted !== mute) return this.page('mic', 'Windows didn’t let me switch that.');
    return { answer: mute ? 'Your microphone is muted for every program, so I can’t hear you either. Type to me, or use the button on my bar, to turn it back on.' : 'Your microphone is on again.', step: { op: 'pc', what: 'mic', name: 'your microphone', before: { muted: !mute }, after: { muted: mute } } };
  }

  // --- switches ----------------------------------------------------------------------------------------------------
  async do_radio({ kind, on }) {
    const name = RADIO[kind], was = await this.hw.radio(kind);
    if (!was) return this.page(kind, `I can’t switch ${name} from here.`);
    if (was === 'none') return { answer: `This PC has no ${name}, or its driver is off.` };
    if ((was === 'on') === on) return { answer: `${name} is ${was} already.` };
    if (!on && kind === 'WiFi' && !(await this.agree('Turn off Wi-Fi? Without the internet I can’t hear you until you turn it on again.'))) return { answer: 'Okay, I’ll leave it on.' };
    if (!on && kind === 'Bluetooth' && !(await this.agree('Turn off Bluetooth? A mouse, keyboard or headset that uses it stops working.'))) return { answer: 'Okay, I’ll leave it on.' };
    const now = await this.hw.radio(kind, on);
    if (now !== (on ? 'on' : 'off')) return this.page(kind, `Windows didn’t let me switch ${name}.`);
    return { answer: `${name} is ${now}.`, step: { op: 'pc', what: 'radio', name, kind, before: was, after: now } };
  }
  async do_radioIs({ kind }) {
    const now = await this.hw.radio(kind);
    return now ? { answer: now === 'none' ? `This PC has no ${RADIO[kind]}.` : `${RADIO[kind]} is ${now}.` } : null;
  }

  async do_night({ on }) {
    const was = await this.hw.night();
    if (!was) return this.page('night', 'I can’t switch the night light from here.');
    if ((was === 'on') === on) return { answer: `Night light is ${was} already.` };
    if (!(await this.hw.night(on))) return this.page('night', 'Windows didn’t let me switch it.');
    return { answer: `Night light is ${on ? 'on' : 'off'}.`, step: { op: 'pc', what: 'night', name: 'the night light', before: was, after: on ? 'on' : 'off' } };
  }

  do_screenOff() {
    if (!this.hw.screenOff()) return null;
    return { answer: 'Your screens go dark. Move the mouse to wake them.', voice: '' };
  }

  do_awake({ ms }) {
    const end = ms ? this.now() + ms : Infinity;
    clearTimeout(this.sleepy);
    if (!this.env.awake(true)) return null;
    this.until = end;
    if (ms) (this.sleepy = setTimeout(() => this.do_awakeOff(), Math.min(ms, 2 ** 31 - 1))).unref?.();
    return { answer: ms ? `I’ll keep your screen on for ${span(ms)}.` : 'I’ll keep your screen on. Say “the screen can sleep again” when you’re done.' };
  }
  do_awakeOff() {
    clearTimeout(this.sleepy);
    this.env.awake(false);
    this.until = 0;
    return { answer: 'Your PC may go to sleep again as usual.' };
  }

  // --- pictures of the screen -----------------------------------------------------------------------------------------
  async do_region() {
    if (!(await this.env.press(['win', 'shift', 's']))) return null;
    return { answer: 'Drag over the part you want. It’s copied when you let go.' };
  }
  async do_half({ part }) {
    if (!(await this.env.snap(part))) return null;
    return { answer: `Got the ${part} of your screen. It’s copied, and saved in Pictures, Bob.` };
  }

  // --- what is plugged in ----------------------------------------------------------------------------------------------
  async do_eject({ which, name }) {
    const all = await this.hw.sticks(), called = (d) => (d.name ? `${d.name} (${d.drive})` : `drive ${d.drive}`), plain = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!all) return null;
    const fit = all.filter((d) => (which ? d.drive === which : !name || plain(d.name) === plain(name)));
    if (name && !fit.length) return null; // a disc, or a page of something else
    if (!all.length) return { answer: 'I see no USB drive on this PC.' };
    if (!fit.length) return { answer: `Drive ${which} is not a USB drive. I see ${list(all.map(called))}.` };
    const out = async (d) => (await this.hw.eject(d.drive)) ? `${cap(called(d))} can be unplugged now.` : `${cap(called(d))} is still in use. Close what is open from it and tell me again.`;
    if (fit.length > 1) {
      const there = `There are ${fit.length}: ${list(fit.map(called))}.`, ask = this.env.ask?.({
        question: `${there} Which one?`, many: true, verbs: 'eject|unplug|remove|take out', options: fit.map((d) => ({ label: called(d), words: [d.name, `drive ${d.drive}`], drive: d })),
        then: async (some) => (await some.reduce(async (all, o) => [...(await all), await out(o.drive)], [])).join(' '),
      });
      return ask || { answer: `${there} Say “eject drive ${fit[0].drive}”, for example.` };
    }
    return { answer: await out(fit[0]) };
  }

  // --- the Recycle Bin ----------------------------------------------------------------------------------------------------
  do_binAsk() {
    const b = this.hw.bin();
    return b && { answer: b.count ? `There ${b.count === 1 ? 'is 1 thing' : `are ${b.count.toLocaleString('en-US')} things`} in it, ${size(b.size)} altogether.` : 'The Recycle Bin is empty.' };
  }
  async do_bin() {
    const b = this.hw.bin();
    if (!b) return null;
    if (!b.count) return { answer: 'The Recycle Bin is empty already.' };
    if (!(await this.agree(`Empty the Recycle Bin for good? ${b.count === 1 ? '1 thing' : `${b.count.toLocaleString('en-US')} things`}, ${size(b.size)}. This can’t be taken back.`))) return { answer: 'Okay, I’ll leave it.' };
    if (!(await this.hw.emptyBin())) return { answer: 'Windows couldn’t empty all of it. Something in there may still be in use.' };
    return { answer: `Done. That freed ${size(b.size)}.` };
  }

  // --- how it is doing --------------------------------------------------------------------------------------------------------
  async do_space({ drive }) {
    const all = await this.hw.drives(drive);
    if (!all.length) return drive ? { answer: `There is no drive ${drive} on this PC.` } : null;
    const about = (d) => `${size(d.free)} of ${size(d.size)} free on ${d.drive}`, full = all.filter((d) => d.free / d.size < 0.08);
    return { answer: `You have ${list(all.map(about))}.${full.length ? ` ${list(full.map((d) => d.drive))} is nearly full.` : ''}` };
  }
  do_memory() {
    const m = this.hw.memory();
    return { answer: `${size(m.used)} of ${size(m.size)} memory is in use, so ${size(m.size - m.used)} is free.` };
  }
  /** @param by 'bytes' or 'cpu'  @param full they ask why it is full  @param free they want some of it back */
  async do_heavy({ by, full = false, free = false }) {
    const all = await this.hw.heavy();
    if (!all?.length) return null;
    const top = [...all].sort((a, b) => b[by] - a[by]).slice(0, 3).filter((p) => p[by] > (by === 'bytes' ? 50e6 : 0));
    const line = (p) => `${named(p)} with ${by === 'bytes' ? size(p.bytes) : `${p.cpu}%`}`;
    const m = full && this.hw.memory(), how = m ? `${Math.round((m.used / m.size) * 100)}% of the memory is in use. ` : '';
    return { answer: top.length ? `${how}Most ${by === 'bytes' ? 'memory' : 'of the processor'} goes to ${list(top.map(line))}.${free ? ' Closing one of them frees it. Tell me which, and I will.' : ''}` : 'Nothing is keeping the processor busy right now.' };
  }
  /** @param need they ask whether it takes a new one  @param loud it is the fan or the heat that troubles them */
  async do_slow({ need = false, loud = false } = {}) {
    const [all, drives] = await Promise.all([this.hw.heavy(), this.hw.drives()]), m = this.hw.memory(), why = [];
    if (!all?.length) return null;
    const cpu = [...all].sort((a, b) => b.cpu - a.cpu)[0], mem = [...all].sort((a, b) => b.bytes - a.bytes)[0], sum = all.reduce((n, p) => n + p.cpu, 0);
    if (sum > 70 || cpu.cpu > 40) why.push(`${named(cpu)} takes ${cpu.cpu}% of the processor`);
    if (m.used / m.size > 0.85) why.push(`${Math.round((m.used / m.size) * 100)}% of the memory is full, most of it by ${named(mem)} with ${size(mem.bytes)}`);
    for (const d of drives) if (d.free / d.size < 0.06) why.push(`drive ${d.drive} has only ${size(d.free)} left`);
    const up = this.hw.uptime() * 1000;
    if (up > 7 * 864e5) why.push(`it has been on for ${span(up)}, and a restart helps with that`);
    if (loud || need) {
      const busy = Math.min(100, sum), now = why.length ? `${cap(list(why))}.` : `Right now the processor is ${busy}% busy and ${size(m.size - m.used)} of memory is free, so nothing stands out.`;
      const fan = !loud ? '' : sum > 40 ? ' With that much to do a fan gets loud, and that is normal.' : ' A fan that is loud with so little to do often has dust in it, or the air can’t get out below.';
      const buy = !need ? '' : why.length ? ' That can be mended without a new one. See how it is after that.' : ` Nothing of this speaks for a new one. Ask me again at the moment when it is ${loud ? 'loud' : 'slow'}, then I see what it is.`;
      return { answer: `${now}${fan}${buy}` };
    }
    return { answer: why.length ? `${cap(list(why))}.` : `Nothing stands out: the processor is ${Math.min(100, sum)}% busy and ${size(m.size - m.used)} of memory is free. If it’s one program or page that is slow, tell me which.` };
  }
  async do_state() {
    const m = this.hw.memory(), [drive] = await this.hw.drives('C').then(async (d) => (d.length ? d : this.hw.drives()));
    this.hw.busy();
    await new Promise((r) => setTimeout(r, 400));
    const b = this.pc.battery?.();
    return { answer: `The processor is ${this.hw.busy()}% busy, ${Math.round((m.used / m.size) * 100)}% of the memory is in use${drive ? `, and there is ${size(drive.free)} free on ${drive.drive}` : ''}.${b && !b.none ? ` The battery is at ${b.level}%.` : ''}` };
  }
  async do_specs({ about }) {
    const s = await this.hw.specs(), m = this.hw.memory(), drives = about ? [] : await this.hw.drives();
    if (!s) return null;
    if (about) return s[about] ? { answer: `${about === 'windows' ? 'This is' : 'It’s'} ${/^(?:windows)/i.test(s[about]) ? '' : 'an '}${s[about]}.`.replace(/\ban (?=[^AEION])/i, 'a ') } : null;
    const parts = [s.windows, s.processor, s.graphics, `${Math.ceil(m.size / GB)} GB of memory`, drives.length && `${size(drives.reduce((n, d) => n + d.size, 0))} of disk space`].filter(Boolean);
    return { answer: `${s.model ? `This is a ${s.model}: ` : ''}${list(parts)}.` };
  }
  do_charging() {
    const b = this.pc.battery?.();
    if (!b) return null;
    if (b.none) return { answer: 'This PC has no battery, it runs on mains power.' };
    if (b.level > 99 && !b.minutes) return { answer: 'It’s full, at 100%.' };
    return { answer: b.charging ? `It’s charging, at ${b.level}%.` : `It’s on battery, at ${b.level}%${b.minutes ? `. That lasts about ${span(b.minutes * 6e4)}` : ''}.` };
  }
  do_uptime() {
    const ms = this.hw.uptime() * 1000, at = new Date(this.now() - ms);
    return { answer: `It has been on for ${span(ms)}, since ${ms > 6 * 864e5 ? at.toLocaleDateString('en-US', { month: 'long', day: 'numeric' }) : at.toLocaleString('en-US', { weekday: 'long', hour: 'numeric', minute: '2-digit' })}.` };
  }
  async do_network() {
    if (this.env.offline?.()) return { answer: 'You’re not connected to the internet.' };
    const n = await this.hw.network();
    return n && { answer: n.wireless ? `You’re on ${n.name}${n.signal ? `, with ${n.signal}% signal` : ''}.` : `You’re connected by cable, to ${n.name}.` };
  }
  do_address() {
    const a = this.hw.address();
    return { answer: a ? `In your own network this PC is ${a}.` : 'This PC is in no network right now.' };
  }

  // --- off in a while ----------------------------------------------------------------------------------------------------------------
  async do_later({ kind, at }) {
    const when = this.clock(at);
    if (!(await this.agree(`${DEED[kind][0]} at ${when}, in ${span(at - this.now())}?`))) return { answer: 'Okay, I won’t.' };
    if (at <= this.now()) return { answer: 'That time has passed by now. Tell me again when.' };
    clearTimeout(this.due?.timer);
    this.due = { kind, at };
    this.arm();
    return { answer: `Okay, your PC ${DEED[kind][1]} at ${when}. I’ll warn you a minute before. Say “cancel the ${kind === 'off' ? 'shutdown' : kind}” if you change your mind.` };
  }
  clock(at) {
    return new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
  arm() {
    const { due } = this, left = Math.max(0, due.at - this.now()), early = left > WARN_MS + 500;
    if (!early && !due.told) {
      due.told = true;
      this.env.tell(`${DEED[due.kind][2]} in ${left > 45e3 ? 'a minute' : 'a moment'}. Say “cancel the ${due.kind === 'off' ? 'shutdown' : due.kind}” to stop it.`);
    }
    due.timer = setTimeout(() => this.due === due && (early ? this.arm() : this.end(due)), Math.min(early ? left - WARN_MS : left, 2 ** 31 - 1));
    due.timer.unref?.();
  }
  /** What he is in the middle of is finished first. */
  async end(due) {
    if (this.agent.running) return void (due.timer = setTimeout(() => this.due === due && this.end(due), 15e3)).unref?.();
    this.due = null;
    if (!(await this.pc.power(due.kind))) this.env.tell(`Windows wouldn’t ${{ off: 'shut down', restart: 'restart', sleep: 'go to sleep' }[due.kind]}. The Start menu has a button for it.`);
  }
  async do_cancel({ none }) {
    // Windows may have one planned itself, after an update for instance.
    if (none) return { answer: (await this.hw.abort?.()) ? 'Canceled. Your PC stays on.' : 'There is no shutdown planned.' };
    const { kind, at } = this.due;
    clearTimeout(this.due.timer);
    this.due = null;
    return { answer: `Canceled. Your PC won’t ${{ off: 'shut down', restart: 'restart', sleep: 'go to sleep' }[kind]} at ${this.clock(at)}.` };
  }
  do_whenOff() {
    return { answer: this.due ? `It ${DEED[this.due.kind][1]} at ${this.clock(this.due.at)}, in ${span(this.due.at - this.now())}.` : 'I have nothing planned for it.' };
  }

  async do_page({ name }) {
    if (KEYS[name]) return (await this.env.press(KEYS[name])) ? { answer: `Here ${/s$/.test(name) ? 'are your' : 'is the'} ${name}.` } : null;
    return (await this.env.open(cap(name), PROGRAMS[name])) ? { answer: `Opening ${name === 'task manager' ? 'Task Manager' : `the ${name}`}.` } : null;
  }

  async do_destination({ destination }) {
    const { name, cmd } = destination;
    if (!await this.env.open(name, cmd, destination)) return { answer: 'Windows couldn’t open ' + name + '. Check whether this version of Windows has that page.' };
    // Successful launch is not proof of arrival. A filtered page can fall
    // back to Settings Home on another edition or an employer-managed PC.
    return { answer: 'Opening ' + name + (destination.kind === 'explorer' ? ' in File Explorer.' : destination.kind === 'panel' ? ' in Control Panel.' : ' in Windows Settings.') };
  }

  // --- the settings of Windows, see ./settings.js ------------------------------------------------------------------------------------
  async do_flip({ key, on }) {
    const s = SWITCH[key], is = (x) => `${s.name} ${s.many ? 'are' : 'is'} ${x ? 'on' : 'off'}`;
    if (on && s.ask && !(await this.agree(s.ask))) return { answer: 'Okay, I’ll leave it off.' };
    const got = await this.settings.flip(key, on);
    if (!got) return null;
    if (got.open) return this.hand(`The page of Windows Settings with “${s.names[0]}” is open and in front already: turn it ${on ? 'on' : 'off'} there.`);
    if (got.was === on) return { answer: `${is(on)} already.` };
    return { answer: (on && s.on) || `${is(on)}.`, step: { op: 'pc', what: 'switch', key, name: s.name, before: !on, after: on } };
  }
  /** What is left goes to the model, which is told how far it is. */
  hand(note) {
    this.agent.note?.(note);
    return null;
  }
  async do_settings({ page, name, say }) {
    const target = { kind: 'settings', name, words: [name, name.replace(/ settings$/i, '')] };
    return (await this.env.open(name, ['explorer.exe', 'ms-settings:' + page], target)) ? { answer: 'Opening ' + name + '.' + (say ? ' ' + say : ''), voice: say || undefined } : null;
  }
  async do_updates({ asked }) {
    const w = this.settings && (await this.settings.page('windowsupdate-action', 'Windows Update'));
    if (!w) return null;
    const said = await this.settings.sees(w.id, ['up to date', 'Restart now', 'Updates available', 'Update available', 'Download & install', 'Downloading', 'Installing'], 9000);
    if (/up to date/.test(said)) return { answer: `${asked ? 'Yes. ' : ''}Windows is up to date.` };
    if (/Restart/.test(said)) return { answer: 'An update is waiting for a restart. Say “restart the PC” when it suits you.' };
    if (/ownload|nstall/.test(said) && /ing$/.test(said)) return { answer: `Windows is ${said.toLowerCase()} updates now.` };
    if (said) return { answer: 'There are updates. Press the button on the page to get them.' };
    return { answer: 'Windows is looking for updates. The page shows what it finds.' };
  }
  async do_virus() {
    const w = this.settings && (await this.settings.page('windowsdefender://threat', 'Windows Security', /^(?:sechealthui|applicationframehost|securityhealthhost)$/i));
    if (!w) return null;
    const going = await this.settings.press(w.id, ['Quick scan'], ['Quick scan running', 'Cancel', 'Estimated time remaining'], 6000);
    return { answer: going ? 'Windows Security is doing a quick scan. It says so there when it finds something.' : 'Windows Security is open. Press “Quick scan”, and it looks through the places where viruses hide.' };
  }
  async do_vpn({ on }) {
    const w = this.settings && (await this.settings.page('network-vpn', 'VPN settings'));
    if (!w) return null;
    const [press, then] = on ? [['Connect'], ['Disconnect']] : [['Disconnect'], ['Connect']];
    return (await this.settings.press(w.id, press, then)) ? { answer: on ? 'You’re connected to the VPN.' : 'The VPN is off.' } : { answer: `VPN settings are open. Press “${press[0]}” next to the one you use.${on ? ' A VPN with a program of its own is switched on there.' : ''}` };
  }
  async do_standard({ browser }) {
    if (!(await this.env.open('Default apps', ['explorer.exe', `ms-settings:defaultapps?registeredAppMachine=${encodeURIComponent(browser)}`]))) return null;
    return { answer: `The page for ${browser} is open. Press “Set default” at the top: Windows wants that from you.` };
  }

  // --- small things --------------------------------------------------------------------------------------------------------------------
  async do_shown({ what, on }) {
    const was = await this.hw.shown(what), name = what === 'hidden' ? 'Hidden files' : 'The endings of file names', is = (x) => `${name} are ${x ? 'shown' : 'hidden'}`;
    if (was === null) return null;
    if (was === on) return { answer: `${is(on)} already.` };
    if ((await this.hw.shown(what, on)) !== on) return null;
    return { answer: `${is(on)} now.`, step: { op: 'pc', what: 'shown', key: what, name, before: was, after: on } };
  }
  do_mouse({ faster }) {
    const was = this.hw.mouseSpeed(), to = Math.max(1, Math.min(20, was + (faster ? 3 : -3)));
    if (!was) return null;
    if (was === to) return { answer: `It’s at its ${faster ? 'fastest' : 'slowest'} already.` };
    if (this.hw.mouseSpeed(to) !== to) return null;
    return { answer: `Your mouse is ${faster ? 'faster' : 'slower'} now, ${to} of 20. Say it again for more, or “undo that”.`, voice: `Your mouse is ${faster ? 'faster' : 'slower'} now.`, step: { op: 'pc', what: 'mouse', name: 'the mouse speed', before: was, after: to } };
  }
  async do_caps({ on }) {
    const was = await this.hw.capsLock();
    if (was === null) return null;
    if (was === on) return { answer: `Caps Lock is ${on ? 'on' : 'off'} already.` };
    await this.env.press(['capslock']);
    return (await this.hw.capsLock()) === on ? { answer: `Caps Lock is ${on ? 'on' : 'off'}.` } : null;
  }
  do_keyLights() {
    return { answer: 'Windows has no switch for the lights of a keyboard, so I can’t reach them. It is usually a key with a small lamp or keyboard on it, pressed together with Fn.' };
  }
  async do_again({ kind }) {
    const name = RADIO[kind], was = await this.hw.radio(kind);
    if (!was) return this.page(kind, `I can’t restart ${name} from here.`);
    if (was === 'none') return { answer: `This PC has no ${name}, or its driver is off.` };
    if (was === 'on') await this.hw.radio(kind, false);
    return (await this.hw.radio(kind, true)) === 'on' ? { answer: was === 'on' ? `${name} was off for a moment and is on again.` : `${name} was off. It’s on now.` } : this.page(kind, `${name} didn’t come back on by itself.`);
  }
  async do_slowNet() {
    if (this.env.offline?.()) return { answer: 'You’re not connected to the internet at all right now. Say “restart my Wi-Fi” and I’ll try that.' };
    const n = await this.hw.network();
    if (!n) return null;
    if (n.wireless && n.signal && n.signal < 55) return { answer: `Your Wi-Fi is weak here, at ${n.signal}%. Go closer to the router, or restart it if it was better before.` };
    return { answer: `${n.wireless ? `Your Wi-Fi is good here${n.signal ? `, at ${n.signal}%` : ''}` : 'You’re connected by cable'}, so it isn’t that. Say “run a speed test” to see how fast your internet is.` };
  }
  async do_speedTest() {
    return (await this.env.browse?.('https://fast.com')) ? { answer: 'It’s measuring in your browser. The big number is how fast things come in; about 25 is enough for films.' } : null;
  }
  async do_printerIs() {
    const p = await this.hw.printer();
    if (!p) return null;
    if (p === 'none') return { answer: 'Windows has no printer set as yours. Say “add a printer” and I’ll open the page.' };
    const waits = p.jobs.length ? ` ${p.jobs.length === 1 ? `“${p.jobs[0]}” is` : `${p.jobs.length} documents are`} waiting.` : ' Nothing is waiting.', wrong = { 4: 'it has no paper', 5: 'it has little ink or toner left', 6: 'it has no ink or toner', 7: 'its door is open', 8: 'paper is stuck in it', 9: 'it is offline' }[p.error];
    if (p.offline || wrong) return { answer: `${p.name}: ${wrong || 'it is offline, so check that it is on and connected'}.${p.jobs.length ? waits : ''}` };
    return { answer: `${p.name} is ready, as far as Windows can tell.${waits}` };
  }
  async do_unprint() {
    const p = await this.hw.printer();
    if (!p) return null;
    if (p === 'none' || !p.jobs.length) return { answer: 'Nothing is waiting to be printed.' };
    if (p.jobs.length > 1 && !(await this.agree(`Cancel all ${p.jobs.length} documents that wait for ${p.name}?`))) return { answer: 'Okay, they stay.' };
    const left = await this.hw.unprint();
    if (left === null) return null;
    return { answer: left ? `${left === 1 ? 'One is' : `${left} are`} still there: what the printer has already begun has to be stopped on the printer.` : 'Canceled. What is already in the printer may still come out.' };
  }

  // --- to and fro ------------------------------------------------------------------------------------------------------------------------
  /** Always asked, whatever they have set. */
  async agree(question) {
    this.agent.halted = false; // an earlier stop is over
    return (await this.agent.askApproval(question)).yes;
  }

  /** Puts a switch to what it was, for ../undo. @returns why not, or nothing */
  async back(step, redo) {
    const to = redo ? step.after : step.before, from = redo ? step.before : step.after, changed = `${step.name} has been changed since, so I left it`;
    switch (step.what) {
      case 'program': {
        const now = this.mixer.programs(this.exeOf)?.find((p) => p.exe === step.exe);
        if (!now) return `${step.name} is closed`;
        if (now.level !== from.level || now.muted !== from.muted) return changed;
        this.mixer.setProgram([step.exe], this.exeOf, { level: to.level });
        this.mixer.setProgram([step.exe], this.exeOf, { mute: to.muted });
        return '';
      }
      case 'mutes':
        this.mixer.setProgram(step.before, this.exeOf, { mute: !!redo !== !!step.off }); // `off` when they had been muted before
        return '';
      case 'output':
        if (this.mixer.outputs()?.find((d) => d.on)?.id !== from.id) return changed;
        return this.mixer.useOutput(to.id) ? '' : `${to.name} is not connected any more`;
      case 'mic':
        return this.mixer.mic(to.muted)?.muted === to.muted ? '' : 'Windows did not let me switch your microphone';
      case 'radio':
        return (await this.hw.radio(step.kind, to === 'on')) === to ? '' : `Windows did not let me switch ${step.name}`;
      case 'night':
        return (await this.hw.night(to === 'on')) === to ? '' : 'Windows did not let me switch the night light';
      case 'shown':
        return (await this.hw.shown(step.key, to)) === to ? '' : 'Windows did not let me switch that';
      case 'mouse':
        return this.hw.mouseSpeed(to) === to ? '' : 'Windows did not let me change the mouse';
      case 'switch': {
        const got = await this.settings?.flip(step.key, to);
        return got && !got.open ? '' : 'I could not reach the switch in the settings';
      }
      case 'dark':
        return (await this.pc.setDark(to)) ? '' : 'Windows did not let me switch that';
      default:
        return 'I no longer know how';
    }
  }
}
const named = (p) => (TITLES[p.exe] || (p.name && p.name.length < 32 ? p.name : cap(p.exe)));

module.exports = { PcSkill, pickOutput, size, span };
