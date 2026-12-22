// Two or three soft bells, so that something is heard before it is spoken.
const TUNES = { reminder: [[659, 0], [988, 0.13], [1319, 0.26]], timer: [[880, 0], [1175, 0.12], [880, 0.42], [1175, 0.54], [880, 0.84], [1175, 0.96]], tick: [[1319, 0]], all: [[784, 0], [988, 0.09], [1319, 0.18]] };
let audio;
export function chime(kind, loudness = 1) {
  audio ||= new AudioContext();
  const start = audio.currentTime + 0.03;
  for (const [hz, at] of TUNES[kind] || TUNES.reminder) {
    for (const [times, loud] of [[1, 0.13], [2.76, 0.028]]) {
      const tone = audio.createOscillator(), gain = audio.createGain();
      tone.frequency.value = hz * times;
      gain.gain.setValueAtTime(0, start + at);
      gain.gain.linearRampToValueAtTime(loud * loudness, start + at + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + at + 0.9 / times);
      tone.connect(gain).connect(audio.destination);
      tone.start(start + at);
      tone.stop(start + at + 1);
    }
  }
}
