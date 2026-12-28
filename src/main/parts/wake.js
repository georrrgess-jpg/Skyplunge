'use strict';
// Lets him be called by his name while he rests. See ../wake.js.
const { powerMonitor } = require('electron');
const { Wake } = require('../wake');

module.exports = ({ settings, talk, agent, windows, home, send, listen, onSettings, wake, rest, mic }) => {
  const w = new Wake({
    settings, talk, agent, wake, rest, mic,
    capture: (channel, data) => send(windows().capture, channel, data),
    bar: (channel, data) => send(windows().island, channel, data),
    typing: () => !!windows().island?.isFocusable(), // only while its text box is open
    power: powerMonitor,
  });
  const capture = () => windows().capture, island = () => windows().island;
  listen(capture, 'mic:called', (call) => w.called(call || {}));
  listen(capture, 'mic:tried', (what) => w.trying?.(what));
  listen(capture, 'mic:error', (why) => w.broken(why));
  listen(capture, 'capture:ready', () => ((w.told = ''), w.update()));
  listen(island, 'island:ready', () => w.show(w.ears || 'off'));
  let doze = settings.get('doze');
  onSettings(() => {
    if (doze !== (doze = settings.get('doze'))) doze > 0 ? w.watch() : w.stir();
    w.update();
  });
  // No page of its own: the test stands in the settings and in the welcome, see renderer/wake-try.js.
  home?.page('wake', { try: (on) => w.try(on === true ? (what) => home.tell('wake', what) : null) }, { of: 'settings#s-wake' });
  return w;
};
