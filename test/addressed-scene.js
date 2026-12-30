'use strict';
// For addressed-bench.js: tells this Bob what he would have noticed of the room by then, the way he notices it himself.
exports.scene = ({ talk }, x) => {
  const { ears } = talk;
  if (!ears) return;
  ears.lines = [];
  for (const l of x.before || []) ears.note(l.by, l.text, Date.now() - l.ago * 1000);
  ears.room = () => ({ sound: x.sound, call: x.call, over: x.overlap });
  ears.voices = [0, 1, 2].map(() => ({ loud: -30, tone: 0 }));
};
exports.voice = ({ talk }, x) => talk.sounded({ quiet: 260, sinks: 3, bends: -1.5, fades: 6, held: 0, ...(x.level !== null && { loud: -30 + x.level }), ...(x.tone !== null && { tone: x.tone }), over: x.overlap });
