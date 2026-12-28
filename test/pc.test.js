'use strict';
// Shut down, restart, sleep, dark mode and his own voice at a word: see src/main/parts/pc.js.
const { rig } = require('./rig');
const test = require('node:test');
const assert = require('node:assert/strict');
const { ears, utter } = require('./speech');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function ready(t, { approval, voice = 'natural' } = {}) {
  const b = rig(t), did = [], set = { voice };
  await b.talk.start({ voice: false });
  if (approval) b.agent.settings.set?.({ approval });
  const pc = { power: async (k) => (did.push(k), true), setDark: async (on) => (did.push(on ? 'dark' : 'light'), true), getVolume: () => ({ level: 40, muted: false }), setVolume: (n) => did.push(`volume ${n}`), setMuted() {} };
  b.talk.on('prefer', (p) => Object.assign(set, p));
  require('../src/main/parts/pc')({ agent: b.agent, talk: b.talk, pc, graceMs: 40, settings: { get: (k) => set[k] } });
  const lines = [];
  b.talk.on('caption', (c) => c.text && lines.push(c.text));
  const tell = async (text) => { const p = b.talk.submit(text); await sleep(15); return p; };
  return { ...b, did, set, lines, tell };
}
const asked = async (b, text) => {
  const p = b.talk.submit(text);
  for (let i = 0; i < 50 && !b.agent.approval; i++) await sleep(5);
  return { p, question: b.agent.approval?.question };
};

test('what ends the work on the PC is asked first, and done only after a yes', async (t) => {
  for (const [text, kind] of [['shut down the computer', 'off'], ['turn off the laptop please', 'off'], ['restart my pc', 'restart'], ['put the computer to sleep', 'sleep']]) {
    for (const approval of [undefined, 'never']) {
      const b = await ready(t, { approval }), { p, question } = await asked(b, text);
      assert.ok(question, text);
      assert.deepEqual(b.did, [], text);
      b.agent.answer(false);
      await p;
      await sleep(80);
      assert.deepEqual(b.did, [], `no: ${text}`);
      const again = await asked(b, text);
      b.agent.answer(true);
      await again.p;
      assert.deepEqual(b.did, [], 'there is a moment for a stop');
      await sleep(80);
      assert.deepEqual(b.did, [kind], text);
    }
  }
});

test('a stop after the yes still counts', async (t) => {
  const b = await ready(t), { p } = await asked(b, 'shut down the computer');
  b.agent.answer(true);
  await p;
  await b.talk.submit('stop');
  await sleep(90);
  assert.deepEqual(b.did, []);
});

test('dark mode, and back', async (t) => {
  const b = await ready(t);
  for (const text of ['turn on dark mode', 'switch to light mode', 'turn dark mode off']) await b.tell(text);
  assert.deepEqual(b.did, ['dark', 'light', 'light']);
  assert.equal(b.lines.at(-1), 'Light mode is on.');
});

test('his own voice: off, on, louder, and honest about what he cannot do', async (t) => {
  const b = await ready(t);
  await b.tell('mute yourself');
  assert.equal(b.set.voice, 'off');
  await b.tell('you can talk again');
  assert.equal(b.set.voice, 'natural');
  await b.tell('speak up');
  assert.deepEqual(b.did, ['volume 55']);
  await b.tell('talk slower please');
  assert.match(b.lines.at(-1), /can’t change how fast/);
});

test('what only sounds like it is not for him', () => {
  let match;
  const { darkness } = require('../src/main/parts/pc')({ agent: {}, settings: {}, talk: { use: (s) => (match = s.match) } });
  for (const text of ["don't shut down the computer", 'why does my laptop restart by itself', 'the kids won’t go to sleep', 'restart the numbering in this list', 'speak to me about the French revolution', 'if I shut down the computer will I lose this', 'he told me to shut the computer down', 'is dark mode better for your eyes', 'turn off dark mode in Word', 'shut down the argument in paragraph two', 'turn off the lights', 'speak louder is what the teacher said']) assert.equal(match(text), null, text);
  assert.equal(darkness('make this darker'), null);
});

test('that he has heard it shows before it is acted on, and goes again when nothing comes of it', async (t) => {
  const { Transcriber } = require('../src/main/openai');
  const b = rig(t);
  await b.talk.start();
  b.input.windows = [{ id: 1, title: 'News - Google Chrome', exe: 'chrome', front: true }];
  ears(b.talk, Transcriber);
  const seen = [];
  b.talk.on('state', (s) => seen.push([s.detail, Date.now()]));
  b.log.length = 0;
  const marks = await utter(b.talk, 'Close this window.', { lag: 60, official: 400 });
  await sleep(700);
  const sign = seen.find(([d]) => d === 'One moment');
  assert.ok(sign && sign[1] - marks.last < 600, JSON.stringify(seen));
  assert.equal(b.talk.state, 'ready');
  b.talk.onCaught('Close this window.');
  assert.equal(b.talk.state, 'thinking');
  b.talk.stt.emit('final', '', {});
  await sleep(5);
  assert.equal(b.talk.state, 'ready');
});

test('a reason behind a request is left out of it, and one that says which is not', () => {
  const { readings } = require('../src/main/plainer');
  for (const [said, meant] of [["turn it down the kids are asleep", 'turn it down'], ["lock my computer I'm going for tea", 'lock my computer'], ["turn the volume right down the baby's asleep", 'turn the volume down'], ['have I got any mail', 'any new emails'], ['did the school email me', 'any emails from school'], ['close youtube', 'close the youtube tab'], ['turn the music off', 'pause the music']]) assert.ok(readings(said, {}).includes(meant), `${said}: ${readings(said, {})}`);
  for (const said of ["close the window it's freezing", 'did tom like my email', 'delete the one the kids are in', "write that I'm on the phone"]) assert.deepEqual(readings(said, {}), [], said);
});

// --- the switches of the PC, see src/main/pc -------------------------------------------------------
const pretend = require('./pretend-pc');
async function withPc(t, over = {}) {
  const b = rig(t), w = pretend();
  await b.talk.start({ voice: false });
  Object.assign(b.input, { windows: [{ id: 1, title: 'The Witcher 3', exe: 'witcher3', front: true }, { id: 2, title: 'News - Google Chrome', exe: 'chrome', front: false }] });
  const undone = [], opened = [];
  b.agent.open = async (name, app) => void opened.push(app?.cmd?.at(-1) || name);
  const ctx = { agent: b.agent, talk: b.talk, input: b.input, pc: { power: async (k) => (w.did.push(k), true), setDark: async () => true }, mixer: w.mixer, hardware: w.hardware, isWin: true, graceMs: 20, settings: { get: () => 'natural' }, electron: { powerSaveBlocker: { start: (k) => (w.did.push(k), 7), stop: (n) => w.did.push(`stop ${n}`) } }, parts: { undo: { inside: { done: (step) => undone.push(step) } } }, ...over };
  const { inside } = require('../src/main/parts/pc')(ctx);
  let said = '';
  b.talk.on('caption', (c) => c.text && (said = c.text));
  const tell = async (text, yes) => {
    said = '';
    const p = b.talk.submit(text);
    if (yes !== undefined) {
      for (let i = 0; i < 60 && !b.agent.approval; i++) await sleep(5);
      assert.ok(b.agent.approval, `asked first: ${text}`);
      b.agent.answer(yes);
    }
    await p;
    await sleep(10);
    return said;
  };
  return { ...b, ...w, inside, tell, undone, opened };
}

test('one program is turned down, up or off, and the others stay as they are', async (t) => {
  const b = await withPc(t);
  assert.equal(await b.tell('turn spotify down'), 'Spotify is at 60%.');
  assert.equal(await b.tell('set Spotify to 30 percent'), 'Spotify is at 30%.');
  assert.match(await b.tell('mute chrome'), /^Chrome is muted/);
  assert.match(await b.tell('mute the game'), /^The game is muted/);
  assert.deepEqual(b.sound.get('witcher3'), { level: 100, muted: true, active: true });
  assert.match(await b.tell('unmute the game'), /back, at 100%/);
  assert.equal(await b.tell('turn up the music but not the game'), 'The music is at 50%.');
  assert.match(await b.tell('turn discord down'), /isn’t making any sound right now/);
  assert.match(await b.tell('mute everything except spotify'), /^I’ve muted The game|^I’ve muted Witcher3\. Only Spotify/);
  assert.equal(b.sound.get('spotify').muted, false);
  assert.equal(b.undone[0].before.level, 80);
});

test('too loud, a bit quieter, how loud, and all that was muted at once', async (t) => {
  const b = await withPc(t), of = (exe) => b.sound.get(exe);
  assert.equal(await b.tell('Spotify is too loud'), 'Spotify is at 60%.');
  assert.equal(await b.tell('make Spotify a bit louder'), 'Spotify is at 70%.');
  assert.equal(await b.tell('the music is way too quiet'), 'The music is at 90%.');
  assert.equal(await b.tell('Spotify volume 40'), 'Spotify is at 40%.');
  assert.equal(await b.tell('how loud is Spotify?'), 'Spotify is at 40%.');
  assert.equal(await b.tell('unmute everything'), 'No program is muted.');
  await b.tell('mute Chrome');
  assert.match(await b.tell('is Chrome muted?'), /^Chrome is muted\. Unmuted it would be at \d+%\.$/);
  b.inside.pc.battery = () => ({ level: 62, charging: false, minutes: 150 });
  assert.equal(await b.tell('how long will my battery last?'), 'It’s on battery, at 62%. That lasts about 2 hours and 30 minutes.');
  b.inside.pc.battery = () => ({ level: 62, charging: true });
  assert.equal(await b.tell('is my laptop charging?'), 'It’s charging, at 62%.');
  await b.tell('mute Spotify');
  assert.match(await b.tell('unmute everything'), /^(?:Chrome and Spotify|Spotify and Chrome) can be heard again\.$/);
  assert.ok(!of('chrome').muted && !of('spotify').muted);
  // Taken back, they are as silent as before, and only they.
  assert.deepEqual(require('../src/main/undo/tell').gist([b.undone.at(-1)]), ['Every program can be heard again']);
  assert.equal(await b.inside.back(b.undone.at(-1)), '');
  assert.ok(of('chrome').muted && of('spotify').muted && !of('witcher3').muted);
  assert.equal(await b.inside.back(b.undone.at(-1), true), '');
  assert.ok(!of('chrome').muted && !of('spotify').muted);
  assert.equal(b.requests?.length || 0, 0);
});

test('what is in this PC, in plain names', async (t) => {
  const b = await withPc(t), { tidySpecs } = require('../src/main/pc/hardware');
  assert.equal(await b.tell("what are my PC's specs?"), 'This is a Zephyrus G14: Windows 11 Home 24H2, Intel Core i7-13620H, NVIDIA GeForce RTX 4060, 16 GB of memory and 2.5 TB of disk space.');
  assert.equal(await b.tell("what's inside my PC?"), await b.tell('what are my specs'));
  assert.equal(await b.tell('which graphics card do I have?'), 'It’s an NVIDIA GeForce RTX 4060.');
  assert.equal(await b.tell('what version of Windows do I have'), 'This is Windows 11 Home 24H2.');
  const s = tidySpecs({ graphics: ['Microsoft Basic Display Adapter', 'Intel(R) UHD Graphics', 'NVIDIA GeForce RTX 4060'], maker: ['To Be Filled By O.E.M.'], model: ['System Product Name'], windows: 'Windows 10 Pro', processor: 'AMD Ryzen 7 5800X 8-Core Processor            ' });
  assert.deepEqual(s, { windows: 'Windows 10 Pro', processor: 'AMD Ryzen 7 5800X', graphics: 'NVIDIA GeForce RTX 4060', model: '' });
});

test('the sound goes to another output by what people call it, and he is honest when it can’t', async (t) => {
  const b = await withPc(t);
  assert.match(await b.tell('switch the sound to my headphones'), /comes out of Headphones \(WH-1000XM4 Stereo\) now/);
  assert.match(await b.tell('which speakers are you using'), /comes out of Headphones.*You could also use Speakers \(Realtek Audio\) and LG TV/);
  assert.match(await b.tell('play sound through the tv'), /LG TV/);
  assert.match(await b.tell('switch the audio output to airpods'), /can’t find|Headphones/);
  assert.match(await b.tell('switch the sound to my kitchen speaker'), /can’t find “kitchen speaker”/);
  b.state.refuses = true;
  assert.match(await b.tell('switch the sound to the speakers'), /didn’t let me.*Sound settings/);
  assert.deepEqual(b.opened, ['ms-settings:sound']);
});

test('microphone, Bluetooth, Wi-Fi and night light are switched, and only what can cut him off is asked', async (t) => {
  const b = await withPc(t);
  assert.match(await b.tell('mute my microphone'), /muted for every program/);
  assert.equal(b.state.mic, true);
  assert.equal(await b.tell('unmute my mic'), 'Your microphone is on again.');
  assert.match(await b.tell('turn off wifi', false), /leave it on/);
  assert.equal(b.state.WiFi, 'on');
  assert.equal(await b.tell('turn off bluetooth', true), 'Bluetooth is off.');
  assert.equal(await b.tell('turn bluetooth back on'), 'Bluetooth is on.');
  assert.equal(await b.tell('turn on night light'), 'Night light is on.');
  assert.equal(await b.tell('turn the night light on'), 'Night light is on already.');
  b.state.refuses = true;
  assert.match(await b.tell('turn off bluetooth', true), /opened Bluetooth settings instead/);
  assert.ok(b.undone.some((s) => s.what === 'night' && s.before === 'off'));
});

test('what the PC is doing is answered on the spot', async (t) => {
  const b = await withPc(t);
  assert.match(await b.tell('how much space do i have left'), /41 GB of 476 GB free on C and 1\.2 TB of 2\.0 TB free on D/);
  assert.match(await b.tell('how much free space is on my c drive'), /^You have 41 GB/);
  assert.match(await b.tell("what's using my memory"), /Google Chrome with 6\.0 GB(?:,| and) Witcher3 with 4\.0 GB(?!.* MB)/);
  assert.match(await b.tell('why is my memory so full'), /^88% of the memory is in use\. Most memory goes to Google Chrome with 6\.0 GB/);
  assert.match(await b.tell('is something eating my memory'), /^Most memory goes to Google Chrome/);
  assert.match(await b.tell('free up some memory'), /^Most memory goes to Google Chrome .*Closing one of them frees it\. Tell me which, and I will\.$/);
  assert.match(await b.tell('why is my computer slow'), /Witcher3 takes 55% of the processor, 88% of the memory is full, most of it by Google Chrome with 6\.0 GB and it has been on for 9 days/);
  assert.match(await b.tell('how long has my pc been on'), /^It has been on for 9 days/);
  assert.equal(await b.tell('which wifi am i on'), 'You’re on Home 5G, with 83% signal.');
  assert.match(await b.tell("what's my ip address"), /192\.168\.1\.20/);
});

test('the Recycle Bin is emptied only after a yes, and he says what is in it', async (t) => {
  const b = await withPc(t);
  const p = b.talk.submit('empty the recycle bin');
  for (let i = 0; i < 60 && !b.agent.approval; i++) await sleep(5);
  assert.match(b.agent.approval.question, /12 things, 3\.0 GB\. This can’t be taken back/);
  b.agent.answer(false);
  await p;
  assert.equal(b.state.bin.count, 12);
  assert.match(await b.tell('empty my recycle bin', true), /freed 3\.0 GB/);
  assert.match(await b.tell('empty the recycle bin'), /empty already/);
});

test('a USB stick is ejected by its kind, letter or name, and not while it is in use', async (t) => {
  const b = await withPc(t), { readSticks } = require('../src/main/pc/hardware');
  assert.equal(await b.tell('eject the USB stick'), 'There are 2: HOLIDAY (E) and drive F. Say “eject drive E”, for example.');
  assert.match(await b.tell('eject drive D'), /^Drive D is not a USB drive/);
  b.state.refuses = true;
  assert.match(await b.tell('eject holiday'), /^HOLIDAY \(E\) is still in use/);
  b.state.refuses = false;
  assert.equal(await b.tell('eject drive E'), 'HOLIDAY (E) can be unplugged now.');
  assert.equal(await b.tell('safely remove my flash drive'), 'Drive F can be unplugged now.');
  assert.equal(await b.tell('eject the usb drive'), 'I see no USB drive on this PC.');
  assert.deepEqual(readSticks('E|HOLIDAY\r\nC|Windows\r\n\r\nF|\r\n'), [{ drive: 'E', name: 'HOLIDAY' }, { drive: 'F', name: '' }]);
});

test('the screen stays on, or goes dark, at a word', async (t) => {
  const b = await withPc(t);
  assert.match(await b.tell("don't let the pc go to sleep for 2 hours"), /for 2 hours/);
  assert.match(await b.tell('keep my screen on'), /keep your screen on/);
  assert.match(await b.tell('the screen can sleep again'), /as usual/);
  assert.match(await b.tell('turn off the screen'), /go dark/);
  assert.deepEqual(b.did, ['prevent-display-sleep', 'stop 7', 'prevent-display-sleep', 'stop 7', 'screen off']);
});

test('off in a while: asked, warned before it, and cancelled at a word', async (t) => {
  const b = await withPc(t), { inside } = b;
  assert.match(await b.tell('shut down the pc in an hour', false), /won’t/);
  assert.equal(inside.due, null);
  assert.match(await b.tell('shut down the pc in an hour', true), /^Your PC shuts down at/); // no second “Okay” right after the first
  assert.match(await b.tell('when will my pc shut down'), /in 1 hour/);
  assert.match(await b.tell('cancel the shutdown'), /^Cancelled/);
  assert.equal(inside.due, null);
  assert.deepEqual(b.did, []);
  // The last minute, with a clock that runs ahead.
  const lines = [];
  b.talk.on('caption', (c) => c.text && lines.push(c.text));
  inside.due = { kind: 'sleep', at: Date.now() + 60 };
  inside.arm();
  await sleep(120);
  assert.match(lines[0], /^Going to sleep in a moment\. Say “cancel the sleep”/);
  assert.deepEqual(b.did, ['sleep']);
});

test('what only sounds like the volume or the PC is left alone', async (t) => {
  const b = await withPc(t);
  for (const text of ['turn down the offer', 'turn the page down', 'make the text bigger', 'mute tom in the group chat', 'set the price to 40', 'turn down the lights', 'how much space does the sofa need', 'empty the bin in the kitchen', 'turn off the alarm in ten minutes', 'how long has the kettle been on', 'how much space do i have on my phone', 'keep my screen recording on the desktop', 'raise the invoice', 'turn up at eight', 'use the headphones emoji', 'mute this tab', 'turn down the music', 'the price is too low', 'how loud is a jet engine', 'reset the volume mixer', 'what laptop should I buy']) assert.equal(b.inside.read(text), null, text);
});

test('times are read as people say them', () => {
  const { duration, clock, understand } = require('../src/main/pc/phrases'), now = new Date(2026, 4, 5, 20, 10).getTime();
  assert.deepEqual(['two hours', 'half an hour', 'an hour and a half', 'twenty five minutes', '1 hour and 15 minutes', 'a while'].map((x) => duration(x) / 6e4), [120, 30, 90, 25, 75, 0]);
  const at = (x) => { const d = new Date(clock(x, now)); return `${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
  assert.deepEqual(['11 pm', 'eleven', '9', '23:30', 'midnight', 'half past ten', 'quarter to nine', '7 am'].map(at), ['5 23:00', '5 23:00', '5 21:00', '5 23:30', '6 0:00', '5 22:30', '5 20:45', '6 7:00']);
  assert.equal(clock('the station', now), 0);
  assert.equal(understand('turn off in twenty minutes', now), null, 'of what?');
});

test('the night light of Windows is switched in what Windows keeps of it, and an unknown shape is not touched', () => {
  const { nightState } = require('../src/main/pc/hardware');
  const off = Buffer.from('434201000a0201002a06a8d3ceb5062a2b0e1343420100d00a02c614e3a5b4a9d8b8ec010000000000', 'hex');
  const on = nightState(off, true);
  assert.equal(on.on, false);
  assert.equal(on.next.length, off.length + 2);
  assert.equal(on.next[18], 0x15);
  assert.deepEqual([...on.next.subarray(23, 25)], [0x10, 0]);
  const back = nightState(on.next, false);
  assert.equal(back.on, true);
  assert.deepEqual(back.next.subarray(15), off.subarray(15));
  assert.ok(back.next.compare(off) > 0, 'newer than before, or Windows does not look');
  assert.equal(nightState(off, false).next, null);
  assert.equal(nightState(Buffer.alloc(60), true), null);
});

test('what Windows prints about the network and the programs is read', () => {
  const { wifi, joined, weigh } = require('../src/main/pc/hardware');
  assert.deepEqual(wifi('    Name                   : Wi-Fi\r\n    SSID                   : Café 5 : up\r\n    BSSID                  : 00:11\r\n    Signal                 : 83% \r\n'), { name: 'Café 5 : up', signal: 83, wireless: true });
  assert.equal(wifi('There is no wireless interface'), null);
  assert.deepEqual(joined('Office LAN|Ethernet\r\n'), { name: 'Office LAN', signal: 0, wireless: false });
  assert.deepEqual(weigh('chrome|1000|450|Google Chrome\r\nchrome|3000|450|\r\nMemory Compression|9|0|\r\n', 2, 900), [{ exe: 'chrome', name: 'Google Chrome', bytes: 4000, cpu: 50 }]);
});

test('dark mode that is on already is said to be, and leaves nothing to undo that would switch it off', async (t) => {
  let dark = true;
  const did = [], b = await withPc(t, { pc: { power: async () => true, isDark: async () => dark, setDark: async (on) => (did.push(on), (dark = on), true) } });
  assert.match(await b.tell('turn on dark mode'), /on already/);
  assert.deepEqual([did, b.undone], [[], []]);
  await b.tell('switch to light mode');
  assert.deepEqual([did, b.undone.map((s) => [s.before, s.after])], [[false], [[true, false]]]);
});
