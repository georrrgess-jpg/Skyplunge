'use strict';
// Music on a real Windows. GitHub's has no Spotify, so a page in Edge plays a quiet tone
// and tells Windows what it is, as every player does; another page has a list of
// playlists and a play button built like Spotify's. What this can't prove is Spotify itself.
const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ID = '0000000000000000000abc';
/**
 * One player for both pages: a tone of twenty seconds, two songs, and the buttons that Windows may press. What became of the
 * sound stands in the title of the window, as it has once stood still after 11 ms without anyone here having asked for that.
 */
const PLAYER = `<script>
const N=8000*20,b=new Uint8Array(44+N),v=new DataView(b.buffer),w=(o,s)=>[...s].forEach((c,i)=>b[o+i]=c.charCodeAt(0));
w(0,'RIFF');v.setUint32(4,36+N,true);w(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,8000,true);v.setUint32(28,8000,true);v.setUint16(32,1,true);v.setUint16(34,8,true);w(36,'data');v.setUint32(40,N,true);
for(let i=0;i<N;i++)b[44+i]=128+8*Math.sin(i/3);
const a=new Audio(URL.createObjectURL(new Blob([b],{type:'audio/wav'})));a.loop=true;let n=0;
const songs=SONGS,m=navigator.mediaSession;
const own=document.title,saw=[],note=(w)=>{saw.push(w+' '+a.currentTime.toFixed(2));document.title=own+' ['+saw.slice(-6).join(', ')+']'};
for(const e of ['playing','pause','waiting','stalled','error'])a.addEventListener(e,()=>note(e));
setTimeout(()=>note(a.paused?'stands at':'is at'),8000);
const tell=()=>{m.metadata=new MediaMetadata({title:songs[n%songs.length],artist:'The Testers',album:'First Try'});window.after&&after()};
const go=(k)=>{n+=k;a.currentTime=0;a.play().then(tell,(e)=>note('REFUSED '+e.message))};
for(const [k,f] of Object.entries({play:()=>a.play(),pause:()=>(note('told to pause'),a.pause()),nexttrack:()=>go(1),previoustrack:()=>go(-1),seekto:(d)=>a.currentTime=d.seekTime}))m.setActionHandler(k,f);
</script>`;
const TONE = `<!doctype html><title>Tone</title><h1>Tone</h1>${PLAYER.replace('SONGS', "['Quiet Tone','Second Tone']")}<script>go(0)</script>`;
const LISTS = `<!doctype html><title>Gym - playlist - Spotify</title><style>body{font:18px sans-serif}nav{position:fixed;left:20px;top:20px}main{position:fixed;left:400px;top:40px}</style>
<nav><div role=button tabindex=0 aria-labelledby="listrow-title-spotify:playlist:${ID}"></div><p id="listrow-title-spotify:playlist:${ID}">Gym Heroes</p><a href="https://open.spotify.com/playlist/${ID.replace('abc', 'xyz')}">Quiet Evening</a></nav>
<main><h1>Gym Heroes</h1><button id=p aria-label=Play>&#9654;</button></main>${PLAYER.replace('SONGS', "['Heavy Tone','Heavier Tone']")}
<script>const p=document.getElementById('p');window.after=()=>p.setAttribute('aria-label','Pause');p.onclick=()=>a.paused?go(0):(a.pause(),p.setAttribute('aria-label','Play'))</script>`;

module.exports = async ({ app, agent, parts, settings, input, uia, talk, wake, setTyping, browsers, windows }) => {
  setTimeout(() => (console.log('FAIL  it took too long'), leave(1)), 200000);
  fs.mkdirSync(OUT, { recursive: true });
  let failed = 0;
  const check = (name, ok, info = '') => {
    if (!ok) failed++;
    console.log(`${ok ? 'ok   ' : 'FAIL '} ${name}${info === '' ? '' : `  (${info})`}`);
  };
  const { music, player } = { music: parts.music.music, player: parts.music.music.player };
  const until = async (fn, ms = 12000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) {
      const r = await fn();
      if (r) return r;
    }
    return null;
  };
  const opened = [];
  /** The browser that it started would keep the run open. */
  const leave = (code) => {
    for (const pid of opened) spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
    app.exit(code);
  };
  const show = (name, html) => {
    const file = path.join(OUT, name);
    fs.writeFileSync(file, html);
    const edge = browsers.find('edge') || browsers.find('chrome');
    const child = spawn(edge.file, ['--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required', `--user-data-dir=${path.join(OUT, 'edge-profile')}`, '--new-window', `file:///${file.replace(/\\/g, '/')}`], { detached: true, stdio: 'ignore' });
    child.unref();
    opened.push(child.pid);
  };
  const captions = [];
  talk.on('caption', (c) => c.text && c.kind !== 'clear' && captions.push(c.text));
  const ask = async (text) => {
    const t = Date.now();
    await talk.submit(text);
    return { said: captions.at(-1), ms: Date.now() - t };
  };
  try {
    settings.set({ onboarded: true });
    await sleep(2500);
    windows().settingsWindow?.close();
    let t = Date.now();
    const nothing = await player.now();
    check('Windows can be asked what is playing', nothing !== undefined, `first answer after ${Date.now() - t} ms, thread and all`);
    await wake({ keyboard: true });
    setTyping(false);
    await browsers.load?.();

    // --- what is on, and the buttons ---
    show('tone.html', TONE);
    const s = await until(async () => {
      const x = await player.now();
      return x?.title === 'Quiet Tone' && x.playing && x;
    }, 25000);
    check('the song in the browser is seen', !!s, JSON.stringify(s));
    if (!s) console.log('note  windows:', input.listWindows().map((w) => `${w.exe}: ${w.title}`).join(' | '), '| players:', JSON.stringify(await player.sessions()));
    if (s) {
      t = Date.now();
      for (let i = 0; i < 20; i++) await player.now();
      console.log(`note  asking what is playing takes ${(Date.now() - t) / 20} ms`);
      const heard = [];
      const stop = music.onTrack((x) => heard.push(x && `${x.title} ${x.playing ? 'on' : 'off'}`), 200);
      let r = await ask('What’s playing?');
      check('“what’s playing?”', /^Quiet Tone by The Testers/.test(r.said), `${r.said} ${r.ms} ms`);
      r = await ask('Pause the music.');
      check('“pause the music” pauses it', !!(await until(async () => (await player.now())?.playing === false, 3000)), `${r.ms} ms`);
      await ask('Pause the music.');
      await sleep(500);
      check('and a second one does not start it again', (await player.now())?.playing === false, captions.at(-1));
      await ask('Play the music.');
      check('“play the music” goes on', !!(await until(async () => (await player.now())?.playing, 3000)));
      r = await ask('Next song.');
      check('“next song”', !!(await until(async () => (await player.now())?.title === 'Second Tone', 3000)), `${r.ms} ms`);
      await ask('Turn shuffle on.').catch(() => {});
      check('a page without shuffle is not said to be shuffled', (await player.now())?.shuffle !== true);
      talk.stopEverything();
      await until(() => heard.some((h) => /^Second/.test(h)), 2000);
      stop();
      check('whoever listens hears of a new song', heard.some((h) => /^Second/.test(h)), heard.join(', '));
      await music.act('pause');
    }

    // --- a playlist by its name, on a page built like Spotify's ---
    const words = music.open;
    show('lists.html', LISTS);
    await until(() => input.listWindows().some((w) => /playlist - Spotify/.test(w.title)), 15000);
    if (music.hasSpotify) console.log('note  there is a Spotify on this PC, so the page is not looked at');
    else {
      let list = null;
      t = Date.now();
      await until(async () => (list = await music.listed('Spotify'))?.length >= 2, 15000);
      const names = (list || []).map((x) => `${x.name} = ${x.link}`).join(', ');
      check('playlists are read off the page, by id and by address', /Gym Heroes = spotify:playlist:0+abc/.test(names) && /Quiet Evening = spotify:playlist:0+xyz/.test(names), `${names} after ${Date.now() - t} ms`);
      if (names.split(',').length < 2) console.log('note  what leads somewhere:', JSON.stringify(await uia.links(input.listWindows().find((w) => /playlist - Spotify/.test(w.title)).id, ['playlist', ':collection'])).slice(0, 1500));
      t = Date.now();
      await music.listed('Spotify');
      console.log(`note  reading them again takes ${Date.now() - t} ms`);
      music.open = async () => {}; // it is on that page already, and the real address would leave it
      let r = await ask('Play my gym playlist.');
      check('“play my gym playlist” finds it, presses play and sees that it plays', /^Playing Gym Heroes: Heavy Tone/.test(r.said), `${r.said} ${r.ms} ms`);
      if (!/^Playing/.test(r.said)) console.log('note  windows:', input.listWindows().map((w) => `${w.exe}: ${w.title}`).join(' | '), '| players:', JSON.stringify(await player.sessions()), '| running:', agent.running);
      check('its link is kept', parts.music.list().some((p) => p.name === 'gym' && p.how === 'found'));
      await music.act('pause');
      await until(async () => (await player.now())?.playing === false, 3000);
      t = Date.now();
      const { hit, how } = await music.find('gym');
      check('and known at once from then on', !!hit && how === 'known' && Date.now() - t < 50, `${Date.now() - t} ms`);
      music.open = words;
    }
  } catch (e) {
    failed++;
    console.log('FAIL  an error:', e.stack);
  }
  console.log(failed ? `${failed} checks failed` : 'All music checks passed');
  leave(failed ? 1 : 0);
};
