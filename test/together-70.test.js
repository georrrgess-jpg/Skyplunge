'use strict';
// The seven new pieces of Bob 7.0 beside each other and beside all that was there before: who takes a sentence that
// several of them know, in the moments in which it means something different.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { everyone } = require('./all-parts');
const { INSTALLED } = require('./corpus/world');
const { Apps } = require('../src/main/apps');
const { STYLES } = require('../src/main/pen/styles');
const { understand } = require('../src/main/self/understand');
const outside = require('./play-rig');

const list = (said) => said.split('|').map((s) => s.trim());
/** [the moment, { who takes it: what is said }]. 'here' is the instant lane, 'agent' the paid model. */
const SAID = [
  ['nothing goes on', {
    self: 'turn off the sounds | make yourself blue | be blue | make yourself bigger | type faster | type slower | no typos | come to this screen | follow me | open your settings | be louder | turn your volume down | never ask me before you click | stop asking me | start with Windows | reset your settings',
    'live-typing': 'open the typing controls | show me the typing panel | where are the typing controls | let me control the typing | typing controls',
    notice: 'tell me when it’s done | tell me when this page changes | tell me when it says Approved | tell me when this window closes',
    browserlink: 'connect my browser | install the browser extension | disconnect the browser | is the browser extension working',
    here: 'undo that | go back | go forward | jump to the second tab | next tab | close this tab | reopen the tab | search youtube for lofi | turn the volume down | mute | pause | resume | next song | scroll down | move this window to the left | snap this to the right | switch to word | go to gmail | minimize this',
    speech: 'talk faster | speak slower', bar: 'get out of the way', easier: 'less motion | turn on captions', wake: 'go to sleep', undo: 'what did you change',
    pc: 'turn on dark mode | mute yourself | what’s using my memory | what is using my memory | what is taking up all my memory | why is my memory so full | is something eating my memory | free up memory | free up some ram | how full is my memory | is my ram full | how much memory do I have left | am I running out of memory',
    stop: 'stop | be quiet | stop talking | stop typing | never mind', around: 'go on | faster | yes', finish: 'finish it',
    agent: 'move to the left | search for lofi | close it | make it bigger | sit down | go home | I’ve signed in | stop watching | don’t talk',
  }],
  ['a job runs', {
    jobs: 'faster | slower | go on | continue | pause | wait | wait a second | resume | tell me when it’s done | nice work | I’ve signed in | I’m done | done | okay | are you done',
    times: 'how long will it take | how far are you',
    self: 'turn off the sounds | make yourself blue | never ask me before you click', 'live-typing': 'open the typing controls', here: 'turn the volume down | next song', stop: 'stop | hold on | stop typing | stop talking',
    speech: 'talk faster', bar: 'get out of the way', agent: 'close it | undo that | go back | search for lofi | jump to the second tab | move to the left | close this tab | I’ll press send myself | don’t send it',
  }],
  ['he types live', {
    'live-typing': `faster | type faster | a bit faster | type slower | type more slowly | hurry up | take your time | 80 words a minute | twice as fast | go on | continue | resume | keep going | pause | wait | wait a second | hang on | give me a moment
      | no typos | more typos | fewer slips | use the calm style | type calmly | finish it | finish the rest | paste the rest | skip to the end | go back | go back one sentence | undo the last sentence | change the ending to see you soon | show me the controls`,
    stop: 'stop | stop it | stop typing | stop writing | don’t type any more | cancel the typing | that’s enough', self: 'turn off the sounds | make yourself blue', speech: 'talk faster', jobs: 'tell me when it’s done | are you done',
    here: 'turn the volume down | next song', agent: 'close it | jump to the second tab | move to the left | scroll down | make it bold', bar: 'get out of the way',
  }],
  ['he is out on the desktop', {
    play: `come here | come to this screen | go home | go back to your bar | sit down | sit on this window | sit on Word | stay there | go to the left | go to the other monitor | jump | jump down | climb up | dance | wave | spin | sleep | follow me
      | follow the mouse | hide | get out of the way | out of the way | go away | walk around | do a trick | where are you | you can go`,
    here: 'undo that | go back | go forward | jump to the second tab | next tab | close this tab | move this window to the left | go to the top | go to gmail | pause | scroll down | minimize this', self: 'make yourself blue | turn off the sounds | make yourself bigger',
    stop: 'stop | be quiet | that’s enough', wake: 'go to sleep', notice: 'tell me when it’s done', around: 'faster | go on', agent: 'move to the left | close it | search for lofi | go to the next page | look at this',
  }],
  ['he asks whether he may', {
    approval: 'yes | no | yes do it | send it | go ahead | okay | sure | don’t | stop | wait | later | never mind | stop asking me',
    quick: 'tell me when it’s done | let me know when you’re finished',
    agent: 'close it | I’ll do it myself | undo that | turn off the sounds | make yourself blue | never ask me again | go home | move to the left | go back | change it to Dana | yes but make it shorter',
  }],
  ['YouTube is in front', {
    here: 'play | pause | close this | go back | search for lofi on youtube | jump to the second tab | rewind 10 seconds | full screen | make it louder | turn it down | mute | scroll down', 'in-front': 'search for lofi | search lofi beats | look for lofi here | search here for lamps',
    notice: 'tell me when it’s over | tell me when it’s done', self: 'turn off the sounds', agent: 'make it bigger | move to the left | skip the ad', video: 'what is this video about | skip the introduction',
  }],
];

async function who(t, moment, said) {
  const typing = moment === 'he types live', out = moment === 'he is out on the desktop';
  const b = await everyone(t, { busy: typing || moment === 'a job runs', approval: moment === 'he asks whether he may', without: out ? ['play'] : [] });
  const apps = Object.assign(new Apps(), { list: INSTALLED.map((name) => ({ name, cmd: ['x'] })) }), { pen } = b.parts['live-typing'];
  Object.assign(b.apps, { list: apps.list, find: (n, least) => apps.find(n, least) });
  b.input.idle = 0;
  let took = '';
  if (moment === 'YouTube is in front') b.input.windows = [{ id: 1, title: 'Lofi beats - YouTube - Google Chrome', exe: 'chrome', front: true }, { id: 2, title: 'Letter - Word', exe: 'winword', front: false }];
  if (typing) {
    const how = { ...STYLES.natural };
    Object.assign(pen, { now: { how }, steer: () => true, tell() {}, view: () => ({ speed: 70, state: 'types', left: 10, all: 20, how, why: '' }) });
  }
  if (out) {
    const r = outside.rig(), match = (text) => (r.talk.play.match(text) ? { care: 'certain', run: async () => !!(took = 'play') } : null);
    r.settled();
    assert.ok(r.api.view().visible);
    b.talk.play = { match };
  }
  try {
    const got = await b.route(said, { wait: 5 });
    return took ? [took] : [got.who, ...got.tried];
  } finally {
    if (typing) pen.now = null;
    b.talk.stopEverything();
    b.talk.end();
    b.quit();
  }
}

for (const [moment, all] of SAID) {
  test(`who takes what while ${moment}`, { timeout: 160000 }, async (t) => {
    const rows = Object.entries(all).flatMap(([part, said]) => list(said).map((s) => [s, part])), wrong = [];
    let i = 0;
    await Promise.all(Array.from({ length: 8 }, async () => {
      for (let row; (row = rows[i++]);) {
        const got = await who(t, moment, row[0]).catch((e) => [`broken: ${e.message}`]);
        if (!got.includes(row[1])) wrong.push(`${row[0]}: ${got.join(', ')} instead of ${row[1]}`);
      }
    }));
    assert.deepEqual(wrong, []);
  });
}

test('there are enough of them to say something', () => {
  assert.ok(SAID.flatMap(([, all]) => Object.values(all).flatMap(list)).length >= 200);
});

test('a sentence that only names one of his settings is none about it, and stops nobody else from hearing it', () => {
  // The word was looked for behind the name, where there was nothing, and the whole sentence was lost.
  for (const s of ['don’t talk', 'nice work', 'talk', 'speak', 'read', 'work', 'your voice', 'talk please', 'don’t speak']) for (const how of [{}, { here: true }, { talking: true }]) assert.doesNotThrow(() => understand(s, how), s);
});
