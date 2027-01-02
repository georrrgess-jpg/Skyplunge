'use strict';
// Was that said to Bob? ../talk/for-him.js decides, sentence by sentence. This part tells it what goes on around them:
// what this PC plays, how loud, and whether another program has the microphone, which is a call or dictation. Windows
// says so in a few milliseconds, and only while somebody speaks. It is names of programs and a loudness, no sound.
// It also keeps what he has learned from "I wasn't talking to you" and "yes, you": a dozen numbers in one file, no words
// and no voice. "Forget what you learned about when I talk to you" deletes it.
const path = require('node:path');
const { isBrowser } = require('../apps');
const { known, matchGame } = require('../sidekick/games');
const { Habits } = require('../addressed');
const saved = require('../safe-file');

const FRESH_MS = 12e3; // what was seen longer ago says nothing about now
const BEAT_MS = 700; // how often it is looked at while somebody speaks
const HEARD = 0.004; // softer than that nobody hears it, and no microphone either
const LOUD = 0.12; // so loud that the microphone can take it for a voice
const CALLS = /^(?:zoom|cpthost|ms-?teams|msteams|teams|discord|slack|webex\w*|ciscocollabhost|skype\w*|whatsapp\w*|signal|telegram|facetime|viber|wechat|line|gotomeeting|ringcentral|messenger|element|jitsi\w*|3cx\w*|teamspeak\w*|ts3client\w*|mumble|phoneexperiencehost|yourphone\w*)$/i;
const RECORDS = /^(?:audacity|tenacity|fl64|fl|ableton\w*|live|reaper|cubase\w*|nuendo\w*|studio ?one|protools|lmms|ardour\w*|cakewalk|bitwig\w*|adobe ?audition\w*|audition|ocenaudio|soundrecorder|voicerecorder|wavelab\w*|reason|waveform\w*|mixcraft\w*|obs(?:32|64)?)$/i; // what is said is for the recording, while its window is in front
const TAKE_MS = 60e3;
const DICTATION = /^(?:textinputhost|voiceaccess|speechux\w*|sapisvr|natspeak|dragon\w*|wispr\w*|talon|winword|onenote|notion|chatgpt|claude|copilot|m365copilot)$/i; // their words are for that program
const MUSIC = /^(?:spotify|applemusic|itunes|tidal|deezer|amazon music|foobar2000|winamp|musicbee|aimp|cider|fl64|fl|ableton live.*|audacity|reaper|cubase\w*|studio one)$/i, TUNES = /\b(?:spotify|youtube music|soundcloud|apple music|deezer|tidal|bandcamp|lo-?fi|playlist|official (?:audio|video|music video)|lyrics)\b/i;
const FORGET = /^(?:(?:please|bob|ok(?:ay)?)[\s,]+)*(?:forget|delete|erase|reset|clear) (?:all |everything )?(?:(?:that |what )?you(?:'ve| have)? (?:learned|learnt|noted|know) )?(?:about )?(?:when (?:i(?:'m| am)?|we(?:'re)?) (?:talk(?:ing)?|speak(?:ing)?|mean)(?: to)? you|who i(?:'m| am)? (?:talk(?:ing)?|speak(?:ing)?)(?: to)?|(?:my|our) (?:talking|speaking|listening) habits|whether (?:i|we) mean you)[\s.!]*$/i;

module.exports = (ctx) => {
  const { app, talk, input } = ctx, mixer = ctx.mixer || (process.platform === 'win32' ? require('../pc/mixer') : null);
  const own = path.basename(process.execPath).replace(/\.exe$/i, '').toLowerCase(), exeOf = mixer?.exeOf || (() => '');
  const file = path.join(app.getPath('userData'), 'addressed.json');
  const habits = new Habits(file, { read: (f) => JSON.stringify(saved.read(f)) });
  let seen = null, looks = 0, loud = 0, timer = null;

  /** @returns 'music', 'video', 'game' or '' for a program that can be heard */
  function kindOf(exe, windows) {
    if (MUSIC.test(exe)) return 'music';
    const mine = windows.filter((w) => String(w.exe).toLowerCase() === exe), top = mine.find((w) => w.front) || mine[0];
    if (top && (known(top) || matchGame(top))) return 'game';
    if (mine.some((w) => TUNES.test(w.title)) && !mine.some((w) => w.front && !TUNES.test(w.title))) return 'music';
    return top || isBrowser({ exe }) ? 'video' : '';
  }
  function look() {
    if (!mixer?.around) return;
    const now = mixer.around(exeOf);
    if (!now) return void (seen = null);
    const windows = input.listWindows?.() || input.windows || [], plays = now.plays.filter((p) => p.exe !== own && p.peak >= HEARD).sort((a, b) => b.peak - a.peak);
    const kinds = plays.map((p) => kindOf(p.exe, windows)).filter(Boolean), calls = now.listens.some((exe) => exe !== own && (CALLS.test(exe) || DICTATION.test(exe) || isBrowser({ exe })));
    looks++;
    if (plays[0]?.peak >= LOUD) loud++;
    seen = { at: Date.now(), sound: ['video', 'game', 'music'].find((k) => kinds.includes(k)) || '', call: calls, records: now.listens.some((exe) => RECORDS.test(exe) && windows.some((w) => w.front && String(w.exe).toLowerCase() === exe)) };
    if (seen.records) talk.softUntil = Math.max(talk.softUntil || 0, Date.now() + TAKE_MS); // and nothing that is over meanwhile is told into the recording
  }
  const safely = () => {
    try {
      look();
    } catch (e) {
      seen = null;
      clearInterval(timer);
      ctx.note?.(`Ears: ${e.message}`);
    }
  };

  // Only while somebody speaks. The end of the sentence and what is weighed after it use what was seen then.
  talk.on('hearing', (on) => {
    clearInterval(timer);
    if (!on || !mixer?.around) return;
    looks = loud = 0;
    setImmediate(safely); // the first block of sound goes first
    timer = setInterval(safely, BEAT_MS);
    timer.unref?.();
  });
  ctx.onQuit?.(() => clearInterval(timer));

  talk.ears.habits = habits;
  talk.ears.room = () => (seen && Date.now() - seen.at < FRESH_MS ? { sound: seen.sound, call: seen.call, ...(seen.records ? { records: true } : {}), over: looks ? loud / looks : 0 } : {});
  ctx.listen?.(() => ctx.windows().island, 'island:maybe', (yes) => (yes === true ? talk.ears.yes() : talk.ears.no()));

  const forget = () => {
    habits.forget();
    saved.drop(file);
    saved.forget(file); // and what was left beside it
  };
  talk.use({
    order: 19.45, // before the list of jobs, which can forget what it learned as well
    match: (text) => (FORGET.test(String(text).replace(/’/g, "'").trim()) ? { care: 'soon', run: async () => {
      const had = habits.times;
      forget();
      return { answer: had ? 'Done. I start afresh with telling when you mean me.' : 'I haven’t learned anything about that yet.' };
    } } : null),
  });
  return { habits, look: safely, forget, list: () => (habits.times ? [{ id: 'addressed', name: 'what I learned about when you talk to me' }] : []), drop: forget };
};
