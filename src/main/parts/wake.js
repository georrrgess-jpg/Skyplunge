'use strict';
// Lets him be called by his name while he rests. See ../wake.js.
const { powerMonitor } = require('electron');
const { Wake } = require('../wake');

module.exports = ({ settings, talk, agent, windows, send, listen, onSettings, wake, rest }) => {
  const w = new Wake({
    settings, talk, agent, wake, rest,
    capture: (channel, data) => send(windows().capture, channel, data),
    bar: (channel, data) => send(windows().island, channel, data),
    typing: () => !!windows().island?.isFocusable(), // only while its text box is open
    power: powerMonitor,
  });
  const capture = () => windows().capture, island = () => windows().island;
  listen(capture, 'mic:called', () => w.called());
  listen(capture, 'mic:error', () => w.broken());
  listen(capture, 'capture:ready', () => ((w.told = ''), w.update()));
  listen(island, 'island:ready', () => w.show(w.ears || 'off'));
  onSettings(() => w.update());
  return w;
};
