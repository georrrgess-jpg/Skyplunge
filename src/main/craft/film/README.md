# What the parts of the film tool hand to each other

`edit.js` reads the edit list that the model wrote (JSON), checks it and makes a **cut** of it. Everything else only reads a cut:
`render.js` (ffmpeg), `timelines.js` (FCPXML, xmeml, OTIO, EDL, SRT, VTT), `resolve.js` (a script for DaVinci Resolve).

All places on the timeline (`at`, `frames`, `cross.frames`, `fadeIn`, `fadeOut`) are whole frames of the timeline from 0. Places in a
source (`from`) are seconds from the start of the file. Gains are dB.

```js
cut = {
  title: 'Beach day', width: 1920, height: 1080, fps: 29.97, rate: [30000, 1001], frames: 900,
  media: { c1: { id: 'c1', path: 'C:\\Users\\…\\IMG 1.mp4', name: 'IMG 1.mp4', kind: 'video' /* audio, image */, seconds: 12.5,
                 width: 1920, height: 1080, rate: [30, 1], channels: 2 /* 0: no sound */, hz: 48000, tc: 0 /* start timecode in seconds, as its numbers read */, df: false /* drop-frame timecode */ } },
  // Track V1 with its sound on A1, in order and without gaps. With a `cross` a clip begins that many frames BEFORE the one before it
  // ends (they overlap, as in ffmpeg's xfade). In an editor that is a transition centred on the cut at + cross.frames / 2.
  video: [{ id: 'v1', media: 'c1', from: 2.0, at: 0, frames: 120, speed: 1, gain: 0 /* null: silent */, fit: 'fill' /* fit, blur */,
            focus: [0.5, 0.5], zoom: [1, 1.08] /* from, to */, cross: null /* { kind: 'dissolve' | 'dip' | 'wipe', frames: 15 } */,
            sound: null /* { media: 'm2', from: 5.4 }: the sound comes from another file, such as a separate microphone, from that second on */, look: null /* or as below */, note: '' }],
  over: [ /* V2, pictures over it: as video, may leave gaps, no cross, gain null as a rule */ ],
  titles: [{ text: 'Beach day', sub: '', at: 0, frames: 90, place: 'centre' /* lower, top */, colour: '#ffffff' }],
  music: [{ media: 'm1', from: 0, at: 0, frames: 900, gain: -14, fadeIn: 15, fadeOut: 60, duck: true }],
  captions: [{ from: 1.2, to: 3.4, text: 'Two lines\nat most' }], // seconds on the timeline
  markers: [{ at: 120, name: 'Best wave', note: '', colour: 'blue' /* red, green, yellow, purple, cyan, pink */ }],
  look: { brightness: 0, contrast: 1, saturation: 1, warmth: 0, lut: '' /* path of a .cube */ }, // for everything; a clip's own comes on top
  fadeIn: 0, fadeOut: 15, loudness: -14,
}
```

A clip can also have `steady: true` (the camera is held still) and `turn: 90 | 180 | 270`. Only the finished film has these; the timelines leave them to the editor.
