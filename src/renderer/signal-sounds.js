// Five short sounds for what is otherwise only to be seen: he has heard you, he asks, he is done, it went wrong, he is
// muted. Each goes its own way, up, down or level, so that they can be told apart without knowing music.
const SOUNDS = {
  heard: [[880, 0, 0.09]],
  question: [[587, 0, 0.12], [880, 0.13, 0.22]], // up, as a question goes
  done: [[659, 0, 0.1], [784, 0.1, 0.1], [1047, 0.2, 0.26]],
  error: [[392, 0, 0.16], [294, 0.17, 0.3]], // down
  muted: [[330, 0, 0.09], [330, 0.13, 0.12]], // twice the same
  timer: [[880, 0, 0.12], [1175, 0.14, 0.2]],
};
export const SIGNALS = Object.keys(SOUNDS);
let audio;

/** @param loudness 0.3 to 1.5, as his voice */
export function signal(kind, loudness = 1) {
  const notes = SOUNDS[kind];
  if (!notes) return;
  audio ||= new AudioContext();
  const start = audio.currentTime + 0.02;
  for (const [hz, at, long] of notes) {
    const tone = audio.createOscillator(), gain = audio.createGain();
    tone.type = kind === 'error' || kind === 'muted' ? 'triangle' : 'sine';
    tone.frequency.value = hz;
    gain.gain.setValueAtTime(0, start + at);
    gain.gain.linearRampToValueAtTime(0.16 * Math.min(1.5, loudness), start + at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + at + long + 0.12);
    tone.connect(gain).connect(audio.destination);
    tone.start(start + at);
    tone.stop(start + at + long + 0.14);
  }
}
