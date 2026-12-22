// What the bar says about his ears while he rests: a small light beside his face, in
// his own colour, that means “I hear my name”. Nothing blinks: it is there all day.
export const ears = { state: 'off', changed: () => {} };

const light = document.createElement('i');
light.className = 'ears';
light.title = 'Listening for “Hey Bob”, on this PC only';
Object.assign(light.style, {
  position: 'absolute', right: '10px', top: '50%', width: '4px', height: '4px', marginTop: '-2px', borderRadius: '50%',
  background: 'var(--bob)', opacity: '0', transition: 'opacity .4s', pointerEvents: 'none',
});

/** @param resting is his bar the small one at the edge? */
export function showEars(slab, resting) {
  if (!light.isConnected) slab?.append(light);
  light.style.opacity = resting && ears.state === 'on' ? '0.75' : '0';
}

export const restLine = () => ({ on: 'Say “Hey Bob”', broken: 'I can’t hear you. Click me' })[ears.state] || 'Wake Bob';

bobApi.on('ears', (state) => {
  ears.state = state;
  ears.changed();
});
