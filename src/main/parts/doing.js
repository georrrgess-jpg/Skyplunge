'use strict';
// Tells Bob's face, in the bar and in his window, what he is busy with. What that is, is decided in ../doing.js.
const { Doing } = require('../doing');

module.exports = ({ agent, talk, input, home, windows, send, onQuit }) => {
  const front = () => {
    try {
      return { title: input.foregroundTitle(), exe: input.foregroundExe?.() || '' };
    } catch {
      return null; // no window at all is in front
    }
  };
  const doing = new Doing({ front, stuck: () => agent.stuck || 0 });
  doing.on('show', (what) => {
    const { island, overlay } = windows();
    send(island, 'doing', what);
    if (overlay) send(overlay, 'doing', what && { name: what.name, at: what.at, of: what.of });
    home?.tell('home', { doing: what });
  });
  talk.on('asked', (text) => doing.asked(text));
  talk.on('state', (s) => doing.state(s));
  talk.on('caption', (c) => doing.caption(c));
  talk.on('plan', (p) => doing.stages(p));
  agent.on('begin', (job) => doing.begin(job));
  agent.on('op', (cmd) => doing.op(cmd));
  onQuit?.(() => doing.rest());
  return { doing };
};
