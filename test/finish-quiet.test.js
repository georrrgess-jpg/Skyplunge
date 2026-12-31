'use strict';
// Jobs that were done just as asked, and forms that are rightly left unsent: his “done” goes through at once. Everything that
// looks for work left undone is measured against these, as each needless objection costs a turn and a few seconds.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { scene } = require('./steady-scene');

const button = (n, does) => ['button', n, { does }], site = (text, items) => ({ title: 'Form - Site', url: 'site.example/f', text, items });
// [the request, what was done]; “X: on” is a tick, any other “set” a box, and what is pressed a button.
const jobs = [
  ['in Settings turn on Bluetooth and set the device name to Attic PC', 'set Bluetooth: on\nset Device name: Attic PC'], ['in Cloudbox make a folder Taxes and star it', 'press New folder\nset Folder name: Taxes\npress Create\npress Star'],
  ['on Greenbasket put two sourdough loaves in the basket and choose delivery on Friday', 'set Search: sourdough\npress Add Sourdough\nset Quantity: 2\npress Friday'], ['open the Outdoor Post preferences and switch off Offers and Partner news', 'press Preferences\nset Offers: off\nset Partner news: off\npress Save'],
  ['in Teams set my status to Away and mute the channel General', 'press Away\npress General\npress Mute channel'], ['on the Fitline site change my plan to Basic and pause it until March', 'press Change plan\npress Basic\nset Pause until: March\npress Confirm'],
  ['tell Slack to start at login and use the dark theme', 'set Open at login: on\npress Dark'], ['in my Pennywise budget rename Fun to Going out and set its limit to 120', 'press Fun\nset Name: Going out\nset Limit: 120\npress Save'],
  ['add Orchid as the room and Lena as a guest to the Team lunch', 'press Team lunch\nset Location: Orchid\nset Guests: Lena\npress Save'], ['in Paint 3D make the canvas 800 by 600 and turn the grid on', 'set Width: 800\nset Height: 600\nset Grid: on'],
  ['on LinkedIn change my headline to Boat builder and hide my birthday', 'press Edit\nset Headline: Boat builder\nset Birthday: Only me\npress Save'], ['set my Zoom name to Sam R and turn off my camera when I join', 'set Display name: Sam R\nset Stop my video when joining: on'],
  ['in Forge stop it from starting with Windows and only update at night', 'set Start with Windows: off\nset Only update at night: on'], ['on Audiohaus filter by Wireless and sort by Price low to high', 'set Wireless: on\npress Price low to high'],
  ['switch Spotify to offline mode and set the crossfade to 6 seconds', 'set Offline mode: on\nset Crossfade: 6'], ['on the City Library page renew Circe and reserve Deep Work', 'press Renew Circe\npress Reserve Deep Work'],
];
test('a job that was done as asked is not sent back', async () => {
  for (const [ask, lines] of jobs) {
    const items = [...new Set(lines.split('\n'))].map((l) => { const m = /^set (.+?): (.*)$/.exec(l); return !m ? button(l.slice(6), (d) => ((d.s.n = (d.s.n || 0) + 1), d.version++)) : /^(?:on|off)$/.test(m[2]) ? ['check', m[1], {}] : ['field', m[1], {}]; });
    const r = await scene({ ask, start: 'p', state: {}, screens: { p: (d) => site(`Page\nChange ${d.s.n || 0}`, items) } }, [lines, ...Array(4).fill('done That is done.')]);
    assert.deepEqual(r.told.filter((t) => /Not said to the user yet/.test(t)), [], ask);
  }
});

// [the request, what was done, the button that stays unpressed, his last words]
const leave = [
  ['fill in the contact form with my name Sam but do not send it', 'set Name: Sam', 'Send', 'It is filled in and not sent yet.'], ['fill in the order for two lamps, I will place it myself', 'set Quantity: 2', 'Place order', 'It is filled in for you to place.'],
  ['turn on dark mode', 'set Dark mode: on', 'Create widget', 'Dark mode is on.'], ['set the volume to 30', 'set Volume: 30', 'Add device', 'The volume is at 30.'],
  ['search for lamps', 'set Search: lamps\\\\n', 'Add to basket', 'Here are the lamps.'], ['write a draft to Ben that I am late', 'set Message: I am late', 'Send', 'Your draft to Ben is ready.'],
  ['filter the list by Halifax', 'set City: Halifax', 'Export', 'Only Halifax is shown.'], ['rename the tab to Plan B', 'set Tab name: Plan B', 'Create tab', 'The tab is called Plan B now.'],
];
test('nothing is said about a button that is rightly left alone', async () => {
  for (const [ask, lines, b, done] of leave) {
    const name = /^set (.+?): /.exec(lines)[1], items = [/: on$/.test(lines) ? ['check', name, {}] : ['field', name, { enter: () => {} }], button(b, (d) => (d.s.oops = true))];
    const r = await scene({ ask, start: 'p', state: {}, screens: { p: () => site('Page', items) } }, [lines, `done ${done}`, `done ${done}`]);
    assert.deepEqual(r.told.filter((t) => /Not said to the user yet/.test(t)), [], ask);
    assert.ok(!r.d.s.oops, ask);
  }
});
