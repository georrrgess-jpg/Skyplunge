'use strict';
// Music at a word: the player's buttons, what is on, and playlists by their names, on a pretend Spotify.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { whole, sleep } = require('./whole');
const { pretend, ID } = require('./pretend-player');
const { wish } = require('../src/main/music/phrases');
const { readLink, choose, Playlists } = require('../src/main/music/links');
const { nameOf, Player } = require('../src/main/music/player');

const LINK = (n) => `https://open.spotify.com/playlist/${ID(n)}?si=abc`;
async function ready(t, how = {}, options = {}) {
  const spotify = pretend(how);
  const b = await whole(t, { ...options, spotify });
  await b.talk.start();
  b.ctx.clipboard.readText = async () => b.copied || '';
  b.input.windows = [{ id: 2, title: 'Letter - Word', exe: 'winword', front: true }];
  const ask = async (text) => {
    await b.talk.submit(text);
    await b.idle();
    return b.captions.at(-1);
  };
  return Object.assign(b, { spotify, w: spotify.w, ask });
}

test('what is a wish for music, and what only sounds like one', () => {
  const list = (o) => ({ act: 'playlist', shuffle: false, service: '', ...o });
  for (const [say, want] of [
    ["what's playing", { act: 'title' }], ['what song is this?', { act: 'title' }], ['what is this song called', { act: 'title' }], ['who sings this', { act: 'artist' }], ["who's singing", { act: 'artist' }], ['who is this song by', { act: 'artist' }], ['what album is this from', { act: 'album' }], ["show me what's playing", { act: 'show' }],
    ['shuffle my gym playlist', list({ name: 'gym', shuffle: true })], ['play my chill playlist on Spotify', list({ name: 'chill', service: 'Spotify' })], ['put on the road trip playlist', list({ name: 'road trip' })], ['play my gym playlist on shuffle', list({ name: 'gym', shuffle: true })], ['play my gym playlist on spotify on shuffle', list({ name: 'gym', shuffle: true, service: 'Spotify' })],
    ['play the playlist called late night', list({ name: 'late night' })], ['play my running playlist on YouTube Music', list({ name: 'running', service: 'YouTube Music' })], ['shuffle my liked songs', list({ name: 'liked songs', liked: true, shuffle: true })],
    ['this is my gym playlist', { act: 'learn', name: 'gym' }], ['save this playlist as focus', { act: 'learn', name: 'focus' }], ['remember this link as my chill playlist', { act: 'learn', name: 'chill' }], ['forget my gym playlist', { act: 'forget', name: 'gym' }],
    ['play Yellow by Coldplay', { act: 'song', title: 'Yellow', artist: 'Coldplay', service: '' }], ['play blinding lights by the weeknd on spotify', { act: 'song', title: 'blinding lights', artist: 'the weeknd', service: 'Spotify' }],
  ]) assert.deepEqual(wish(say), want, say);
  for (const say of [
    'play the video in this folder', 'shuffle the slides', 'shuffle my deck', 'skip the meeting', 'play this playlist', 'play a playlist', 'play the next playlist', 'make a playlist for my wedding', 'delete my gym playlist', 'add this to my gym playlist', 'shuffle my biology flash cards playlist deck',
    'play the video by the window', 'play the clip by Ana', 'play chess by the rules', 'play it by ear', 'play the last one by hand', 'play something by Coldplay', 'who is this', 'who made this', 'what is this', "what's on", 'what is playing at the cinema tonight', 'who sings in the choir on Sunday', 'save this as budget', 'this is my report', 'save this as my gym plan', 'shuffle gym', 'play', 'start the presentation',
  ]) assert.equal(wish(say), null, say);
  // A name that is known already needs no "playlist".
  assert.deepEqual(wish('shuffle my gym music', (n) => n === 'gym').name, 'gym');
});

test('links: which ones are music, and nothing else is ever opened', () => {
  assert.equal(readLink(LINK(1)).link, `spotify:playlist:${ID(1)}`);
  assert.equal(readLink('https://www.youtube.com/watch?v=abcdefghijk&list=PLabcdefghijkl&index=2').link, 'https://www.youtube.com/watch?v=abcdefghijk&list=PLabcdefghijkl');
  for (const bad of ['', 'https://example.com/playlist?list=PLabcdefghijkl', `https://example.com/playlist/${ID(1)}`, 'https://www.youtube.com/watch?v=abcdefghijk', 'my gym playlist', `look: ${LINK(1)}`, 'file:///C:/x.exe', 'javascript:alert(1)']) assert.equal(readLink(bad), null, bad);
});

test('names: said in full, heard wrong, or a part of it when only one can be meant', () => {
  const all = [{ name: 'Gym 💪', link: 'a' }, { name: 'Road Trip 2024', link: 'b' }, { name: 'Road Trip 2025', link: 'c' }, { name: 'My Chill Evening Mix', link: 'd' }];
  assert.equal(choose(all, 'gym').hit.link, 'a');
  assert.equal(choose(all, 'Jim').hit.link, 'a');
  assert.equal(choose(all, 'chill evening').hit.link, 'd');
  assert.equal(choose(all, 'road trip').many.length, 2);
  assert.deepEqual(choose(all, 'jazz'), {});
  assert.equal(choose([{ name: 'gym', link: 'a' }, { name: 'gym girls', link: 'b' }], 'gym').hit.link, 'a');
});

test('the buttons say what they do: pausing never starts the music, and nothing is turned over by mistake', async (t) => {
  const b = await ready(t, { on: 'Gym 💪' });
  await b.ask('pause the music');
  assert.deepEqual([b.w.playing, b.w.log], [false, ['pause']]);
  assert.equal(await b.ask('pause the music'), 'It is paused already');
  assert.equal(b.w.playing, false);
  await b.ask('play the music');
  assert.equal(b.w.playing, true);
  await b.ask('turn shuffle on');
  assert.equal(b.w.shuffle, true);
  await b.ask('shuffle this');
  assert.equal(b.w.shuffle, true, 'Word is in front, but it has no piles to shuffle, so this one goes to the model');
  await b.ask('turn off shuffle');
  assert.equal(b.w.shuffle, false);
  await b.ask('repeat this song');
  assert.equal(b.w.repeat, 'one');
  await b.ask('stop repeating');
  assert.equal(b.w.repeat, 'off');
  b.w.log.length = 0;
  await b.ask('skip two songs and turn it up');
  assert.deepEqual(b.w.log, ['next', 'next']);
  assert.deepEqual(b.log.filter((l) => /^key/.test(l)), Array(5).fill('key volumeup'));
  b.w.at = 90000;
  await b.ask('go back to the start of the song');
  assert.equal(b.w.at, 0);
  // In the middle of a song a player would only begin it anew.
  const n = b.w.n;
  b.w.at = 90000;
  await b.ask('previous song');
  assert.equal(b.w.n, n - 1);
});

test('without Windows’ word on it the media keys do what they always did, and no more', async (t) => {
  const b = await ready(t, { deaf: true, on: 'Gym 💪' });
  await b.ask('pause the music');
  await b.ask('next song');
  assert.deepEqual(b.log.filter((l) => /^key/.test(l)), ['key playpause', 'key nexttrack']);
  await b.ask('turn shuffle on'); // there is no key for that
  assert.equal(b.requests.length, 1);
  await b.ask('who sings this');
  assert.equal(b.requests.length, 2);
});

test('what is playing, who sings it, and honest when it can’t be seen', async (t) => {
  const b = await ready(t, { on: 'Chill Evening' });
  assert.equal(await b.ask('What’s playing?'), 'Clair de Lune by Somebody, in Spotify.');
  assert.equal(await b.ask('who sings this?'), 'Somebody. The song is Clair de Lune.');
  b.w.playing = false;
  await sleep(1600);
  assert.equal(await b.ask('what song is this'), 'Clair de Lune by Somebody, in Spotify. It’s paused.');
  b.w.session = false;
  await sleep(10);
  assert.equal(await b.ask('what song is this'), 'I can’t see anything playing on this PC.');
  assert.equal(b.requests.length, 0);
});

test('a copied link gets a name, and from then on it starts at once, shuffled, on the first song too', async (t) => {
  const b = await ready(t, { on: 'Chill Evening' });
  assert.match(await b.ask('this is my gym playlist'), /^I need its link/);
  b.copied = LINK(1);
  assert.match(await b.ask('This is my gym playlist.'), /^Got it\. That’s your gym playlist on Spotify/);
  b.w.log.length = 0;
  assert.equal(await b.ask('Shuffle my gym playlist.'), 'Shuffling gym: Stronger by Somebody.');
  assert.deepEqual(b.w.log, ['shuffle true', `open spotify:playlist:${ID(1)}:play`, 'press Play']);
  assert.equal(b.requests.length, 0);
  // Again: it is on already. The button says "Pause", and that is left alone.
  b.w.log.length = 0;
  assert.equal(await b.ask('play my gym playlist'), 'gym is on already: Stronger by Somebody.');
  assert.ok(!b.w.log.some((l) => /press/.test(l)), b.w.log.join());
  assert.equal(b.w.playing, true);
  // By its name alone, and heard as another one.
  await b.ask('play my chill playlist');
  assert.match(await b.ask('shuffle my Jim playlist'), /^Shuffling gym/);
  assert.equal(await b.ask('forget my gym playlist'), 'Forgotten. I no longer know the link of your gym playlist. The playlist itself is still there.');
});

test('a version of Spotify that begins by itself is never paused by a second press', async (t) => {
  const b = await ready(t, { autoplay: true, on: 'Chill Evening' });
  b.copied = LINK(1);
  await b.ask('this is my gym playlist');
  await b.ask('play my gym playlist');
  await sleep(60);
  assert.ok(!b.w.log.some((l) => /press/.test(l)), b.w.log.join());
  assert.equal(b.w.playing, true);
});

test('a playlist he does not know yet is found in Spotify’s own list, kept, and quick the second time', async (t) => {
  const b = await ready(t, { open: true });
  assert.equal(await b.ask('play my gym playlist'), 'Playing Gym 💪: Eye of the Tiger by Somebody. I’ve kept its link, so it’s quicker next time.');
  let asked = 0;
  const { links } = b.ctx.uia;
  b.ctx.uia.links = (...a) => (asked++, links(...a));
  await b.ask('play my chill playlist');
  assert.equal(asked, 1);
  await b.ask('play my gym playlist');
  assert.equal(asked, 1, 'known by now');
  assert.deepEqual(b.music.list().map((p) => [p.name, p.how]), [['chill', 'found'], ['gym', 'found']]);
  assert.equal(b.requests.length, 0);
});

test('Spotify is started for it when it has to be, and liked songs need no link', async (t) => {
  const b = await ready(t, { open: false });
  assert.match(await b.ask('shuffle my liked songs'), /^Shuffling your liked songs: My Favourite/);
  assert.equal(b.w.log[0], 'open spotify:collection');
  const c = await ready(t, { open: false });
  assert.match(await c.ask('play the gym playlist'), /^Playing Gym/);
  assert.equal(c.w.log[0], 'open spotify:');
});

test('two that could be meant, or none, go to the model with what he knows, and he learns from its success', async (t) => {
  const b = await ready(t, { open: true });
  await b.ask('play my road trip playlist');
  assert.equal(b.requests.length, 1);
  assert.match(b.lastText(), /Several playlists could be “road trip”: Road Trip 2024, Road Trip 2025/);
  assert.deepEqual(b.music.list(), []);
  // Not in the list on the left, but the model finds it further down.
  const { links } = b.ctx.uia;
  b.ctx.uia.links = async () => [];
  b.script.push({ text: 'press Library\n' }, { text: 'done Playing it.\n' });
  const going = b.ask('shuffle my focus playlist');
  await sleep(90);
  b.ctx.uia.links = async (id) => [...(await links(id)), { name: 'Deep Focus', id: '', url: LINK(7) }];
  await going;
  await sleep(80);
  assert.deepEqual(b.music.list().map((p) => [p.name, p.title]), [['focus', 'Deep Focus']]);
});

test('a player that won’t shuffle is told as it is', async (t) => {
  const b = await ready(t, { shuffles: false });
  assert.match(await b.ask('shuffle my gym playlist'), /^Playing Gym 💪: .+ Spotify wouldn’t let me switch shuffle on, though\./);
});

test('a song by its singer: found by its exact name, or handed on', async (t) => {
  const b = await ready(t);
  assert.equal(await b.ask('play Bohemian Rhapsody by Queen'), 'Playing Bohemian Rhapsody by Somebody.');
  await b.ask('play Yellow by Coldplay');
  assert.equal(b.requests.length, 1);
  assert.match(b.lastText(), /search results for “Yellow” by Coldplay/);
});

test('a singer alone: the button that is called just that, or handed on', async (t) => {
  const b = await ready(t);
  assert.equal(await b.ask('put on some taylor swift'), 'Playing Cruel Summer by Somebody.');
  assert.match(await b.ask('put some music on'), /^It’s already playing: Cruel Summer/);
  for (const text of ['play The Weeknd', 'put some Adele on', 'play some smooth jazz', 'play Phoebe Bridgers on spotify']) assert.equal(wish(text)?.act, 'anyone', text);
  await b.ask('play Coldplay');
  assert.match(b.lastText(), /search results for “Coldplay”/);
  for (const text of ['play the video on this page', 'play devil’s advocate on my argument', 'play around with the layout', 'play dough recipe', 'play next', 'play hangman', 'play roblox', 'play peppa pig', 'put on some weight', 'put some headings on', 'play some chess', 'play some volleyball', 'play some sudoku', 'put on dave', 'play some games', 'play coldplay on youtube', 'play adele and close word', 'dave', 'queen', 'write a play about a shipwreck']) assert.equal(wish(text)?.act, undefined, text);
});

test('with a question before everything, a no is a no', async (t) => {
  const b = await ready(t, {}, { approval: 'always' });
  const going = b.talk.submit('play my gym playlist');
  await sleep(20);
  assert.match(b.questions.at(-1).question || JSON.stringify(b.questions.at(-1)), /Playing the playlist “gym”/);
  await b.talk.submit('no');
  await going;
  assert.equal(b.captions.at(-1), 'Okay, I won’t.');
  assert.deepEqual([b.w.log, b.requests.length], [[], 0]);
});

test('while a job runs only questions are answered, and a stop ends the search', async (t) => {
  const b = await ready(t, { on: 'Gym 💪' });
  b.script.push({ text: 'say On it.\n', ms: 60000 });
  b.talk.submit('format the letter nicely');
  await sleep(20);
  await b.talk.submit('what song is this');
  assert.equal(b.captions.at(-1), 'Eye of the Tiger by Somebody, in Spotify.');
  b.talk.submit('play my chill playlist');
  await sleep(30);
  assert.ok(!b.w.log.some((l) => /open/.test(l)));
  b.talk.stopEverything();
  await b.idle();
  const going = b.talk.submit('play my gym playlist');
  await sleep(15);
  b.talk.stopEverything();
  await going;
  assert.ok(!b.w.log.some((l) => /press/.test(l)), b.w.log.join());
});

test('the card: shown with what is on, kept up to date while it is there, and its buttons work', async (t) => {
  const b = await ready(t, { on: 'Gym 💪' });
  const put = [];
  let there = true;
  b.ctx.parts.widgets = { put: (kind, data, { key }) => (put.push([kind, data.title, data.playing, key]), 1), has: () => there };
  assert.equal(await b.ask('show me what’s playing'), 'Eye of the Tiger by Somebody, in Spotify.');
  await b.music.act('next');
  await b.music.act('pause');
  await sleep(1150);
  assert.deepEqual(put.at(-1), ['music', 'Stronger', false, 'music']);
  assert.equal((await b.music.act('shuffle')).shuffle, true);
  assert.equal(await b.music.act('format'), false);
  there = false;
  await b.music.act('next');
  await sleep(1100);
  const n = put.length;
  await sleep(1100);
  assert.equal(put.length, n, 'nobody listens any more');
});

test('names of programs, and a thread that dies or never answers', async () => {
  assert.deepEqual(['Spotify.exe', 'SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify', 'MSEdge', '308046B0AF4A39CB', 'Microsoft.ZuneMusic_8wekyb3d8bbwe!Microsoft.ZuneMusic', 'mpv.exe'].map(nameOf), ['Spotify', 'Spotify', 'Edge', 'Firefox', 'Media Player', 'mpv']);
  assert.equal(await Object.assign(new Player(), { make: null }).now(), undefined); // where Windows can't be asked
  let made = 0;
  const silent = new Player({ make: () => (made++, { on() {}, postMessage() {}, terminate() {} }) });
  const first = silent.now();
  silent.rest();
  assert.equal(await first, undefined);
  silent.now();
  assert.equal(made, 2);
  silent.rest();
});

test('what is kept: only links to music, his own word before what was found, and it survives a restart', async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bob-lists-')), 'playlists.json');
  const p = new Playlists(file);
  assert.equal(p.keep({ name: 'gym', link: 'https://example.com' }), null);
  p.keep({ name: 'gym', link: LINK(1), how: 'copied' });
  p.keep({ name: 'Gym', link: LINK(2) });
  assert.equal(p.items.length, 1);
  for (let i = 0; i < 100 && !(fs.existsSync(file) && fs.readFileSync(file, 'utf8').includes(ID(2))); i++) await sleep(50); // a busy PC writes it late
  const again = new Playlists(file);
  assert.equal(again.find('gym').hit.link, `spotify:playlist:${ID(1)}`);
  again.remove(again.items[0].id);
  assert.deepEqual(again.items, []);
});

test('"stop the music in 30 minutes": what is said, how it fades, and that nothing is ever started by it', async (t) => {
  const { read, laterSkill } = require('../src/main/music/later');
  const now = new Date(2026, 5, 10, 22, 30).getTime(), at = (text) => (read(text, now)?.at - now) / 6e4;
  for (const [text, min] of [['Stop the music in 30 minutes', 30], ['Bob, turn off Spotify in half an hour please', 30], ['in 45 minutes stop the music', 45], ['pause the music at 11 pm', 30], ['set a 20 minute music timer', 20], ['fade the music out after an hour', 60]]) assert.equal(at(text), min, text);
  for (const [text, act] of [['Stop the music after this song', 'after'], ['when this song ends, stop the music', 'after'], ['keep the music on', 'stay'], ['when will the music stop?', 'when']]) assert.equal(read(text, now)?.act, act, text);
  for (const text of ['stop the music', 'set a timer for 30 minutes', 'stop the recording in 5 minutes', 'play music at 7 am', 'stop the music at the party', 'pause the video in 5 minutes', 'stop the music in the hall']) assert.equal(read(text, now), null, text);

  for (const [text, want] of [['fade out the music', { act: 'fade' }], ['how much is left of this song?', { act: 'left', whole: false }], ['how long is this song', { act: 'left', whole: true }], ['when does this song end', { act: 'left', whole: false }], ['how long does this song have left', { act: 'left', whole: false }], ['how long is this video', null], ['fade out the picture', null]]) assert.deepEqual(read(text, now), want, text);

  const song = { title: 'Yellow', playing: true, at: 60e3, length: 260e3 }, log = [];
  let track = null;
  const music = { now: async () => ({ ...song }), act: async (deed) => (log.push(deed), (song.playing = deed === 'play')), onTrack: (fn) => ((track = fn), () => (track = null)) };
  const skill = laterSkill({ music, fade: async () => (log.push('quieter'), () => log.push('as loud as before')) }), say = async (text) => (await skill.match(text)?.run())?.answer;
  t.after(() => skill.close());
  assert.equal(skill.match('keep the music on'), null, 'there is nothing to call off');
  assert.equal(await say('how much is left of this song'), '3 minutes and 20 seconds of Yellow are left.');
  assert.equal(await say('how long is this song'), 'Yellow is 4 minutes and 20 seconds long.');
  assert.match(await say('stop the music in 30 minutes'), /^The music fades out in 30 minutes, at /);
  assert.match(await say('when will the music stop'), /in 30 minutes/);
  assert.equal(await say('keep the music on'), 'Okay, the music stays on.');
  assert.match(await say('stop the music after this song'), /after Yellow/);
  track({ title: 'Yellow', playing: true });
  assert.deepEqual(log, []);
  track({ title: 'Clocks', playing: true });
  assert.deepEqual([log, track], [['pause'], null]);
  log.length = 0;
  song.playing = true;
  await say('stop the music in 0.05 seconds');
  await sleep(700);
  assert.deepEqual(log, ['quieter', 'pause', 'as loud as before']);
  log.length = 0;
  await say('stop the music in 0.05 seconds');
  await sleep(120);
  assert.deepEqual(log, [], 'it was paused already');
  assert.match(await say('fade out the music'), /^Nothing is playing/);
  song.playing = true;
  assert.equal(await say('fade out the music'), 'Fading it out.');
  await sleep(700);
  assert.deepEqual(log, ['quieter', 'pause', 'as loud as before']);
});

test('a timed end of the music: Spotify gets quieter by itself, is paused, and is as loud as before the next time', async (t) => {
  const b = await ready(t, { on: 'Gym 💪' }), { mixer } = require('./pretend-pc')(), loud = [];
  const { setProgram } = mixer, level = () => mixer.programs().find((p) => p.exe === 'spotify').level;
  mixer.setProgram = (exes, exeOf, to) => (loud.push(to.level), setProgram(exes, exeOf, to));
  b.ctx.parts.pc = { inside: { mixer, exeOf: () => '', who: () => ({ name: 'the music', exes: ['spotify'] }) } };
  b.ctx.musicTimes.fade = 5;
  assert.match(await b.ask('stop the music in 1 second'), /^The music fades out in 1 second, at /);
  await sleep(1900);
  assert.deepEqual([b.w.playing, b.w.log], [false, ['pause']]);
  assert.equal(b.requests.length, 0);
  assert.ok(loud.length > 10 && loud.slice(0, 11).every((x, i) => i === 0 || x < loud[i - 1]), loud.join(' '));
  assert.equal(level(), 80);
});
