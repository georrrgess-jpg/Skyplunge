'use strict';
// Ableton Live. A set (.als) is a format of Live's own that is described nowhere, and one that is not quite right can make Live
// close, so Bob writes none: the stems and the MIDI file are made to be dropped in, and these are the steps.
const STEPS = [
  'In Live choose File > New Live Set and type the tempo at the top left.',
  'Press Tab for the Arrangement View. Select all files in the folder Stems and drag them in at bar 1; hold Ctrl while you let go, so that each gets its own track.',
  'If a stem drifts from the grid, double-click its clip and switch Warp off: the stems already are in the right tempo.',
  'For the notes, drag the .mid file (or single ones from the folder MIDI) onto a MIDI track, or use the Create menu > Import MIDI File. Then drop an instrument on each track.',
];

module.exports = { STEPS };
