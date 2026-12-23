// What the bar says about his ears while he rests: a small light beside his face, in
// his own colour, that means “I hear my name”. Nothing blinks: it is there all day.
// Once he hears it, the light runs along the bar at once, before he is even awake.
export const ears = { state: 'off', sound: false, changed: () => {} };

const light = document.createElement('i');
light.className = 'ears';
light.title = 'Listening for “Hey Bob”, on this PC only';
Object.assign(light.style, {
  position: 'absolute', right: '10px', top: '50%', width: '4px', height: '4px', marginTop: '-2px', borderRadius: '50%',
  background: 'var(--bob)', opacity: '0', transition: 'opacity .4s', pointerEvents: 'none',
});
const glow = document.createElement('i');
Object.assign(glow.style, { position: 'absolute', inset: '0', borderRadius: 'inherit', pointerEvents: 'none', opacity: '0', boxShadow: 'inset 0 0 0 2px var(--bob), 0 0 18px 2px var(--bob)' });

/** @param resting is his bar the small one at the edge? */
export function showEars(slab, resting) {
  if (!light.isConnected) slab?.append(glow, light);
  light.style.opacity = resting && ears.state === 'on' ? '0.75' : '0';
}

export const restLine = () => ({ on: 'Say “Hey Bob”', broken: 'I can’t hear you. Click me' })[ears.state] || 'Wake Bob';

/** Two soft notes, a fifth of a second in all. Too quiet to be in the way of what they are saying. */
let room = null;
export function chime() {
  room ||= new AudioContext();
  room.resume();
  [659, 988].forEach((pitch, i) => {
    const at = room.currentTime + i * 0.07, note = new OscillatorNode(room, { frequency: pitch }), loud = new GainNode(room, { gain: 0 });
    loud.gain.setValueAtTime(0, at);
    loud.gain.linearRampToValueAtTime(0.045, at + 0.012);
    loud.gain.exponentialRampToValueAtTime(0.0001, at + 0.16);
    note.connect(loud).connect(room.destination);
    note.start(at);
    note.stop(at + 0.17);
  });
}

bobApi.on('ears', (state) => {
  if (state === 'called') {
    glow.animate([{ opacity: 0.95 }, { opacity: 0.6, offset: 0.35 }, { opacity: 0 }], { duration: 650, easing: 'ease-out' });
    if (ears.sound) chime();
    return;
  }
  ears.state = state;
  ears.changed();
});
bobApi.on('settings', (s) => (ears.sound = !!s.wakeSound));
