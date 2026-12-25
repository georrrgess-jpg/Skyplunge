// The microphone in the welcome: does it hear? The sound goes nowhere, only how loud it is gets looked at, here.
// When it does not, he says which of the reasons it is and offers the place in Windows that mends it, and goes on by
// himself once it is mended.
const AGAIN = 2000; // ms until a microphone that would not open is tried again
const QUIET = 6000; // ms of nothing before he says so
const WHY = {
  NotAllowedError: ['Windows is blocking the microphone. Switch on “Let desktop apps access your microphone” and I hear you at once.', 'micprivacy', 'Open that setting'],
  NotFoundError: ['I find no microphone. Plug one in and I hear you at once. You can also go on and type to me.', 'sound', 'Open sound settings'],
  NotReadableError: ['The microphone doesn’t start. Another program may be holding it, such as a call. I keep trying.', 'sound', 'Open sound settings'],
};
const DEAD = ['The microphone is on, but sends nothing at all. Look for a mute switch on it or on its cable, or choose another one.', 'sound', 'Open sound settings'];
const FAINT = ['I hear hardly anything. Speak up a little, or see whether Windows listens to the right microphone.', 'sound', 'Open sound settings'];

/**
 * @param bars the little lights of the meter  @param say(words, { help, label }) what is told, with the press that helps
 * @param loud(level) how loud it is, 0 to 1  @returns a way to stop
 */
export function listen(bars, say, loud) {
  let stream, room, timer, next, over = false, told = '';
  const tell = ([words, help, label]) => words !== told && ((told = words), say(words, help ? { help, label } : undefined));
  const off = () => {
    clearInterval(timer);
    clearTimeout(next);
    stream?.getTracks().forEach((t) => t.stop());
    room?.close();
    stream = room = null;
  };
  async function open() {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      if (over) return;
      tell(WHY[e.name] || WHY.NotReadableError);
      next = setTimeout(open, AGAIN);
      return;
    }
    if (over) return off();
    if (told) tell(['Say something. The bar should move with your voice.']);
    stream.getTracks()[0]?.addEventListener?.('ended', () => over || (off(), open()));
    room = new AudioContext();
    const meter = room.createAnalyser(), wave = new Float32Array((meter.fftSize = 1024));
    room.createMediaStreamSource(stream).connect(meter);
    let level = 0, heard = 0, most = 0, began = performance.now();
    timer = setInterval(() => {
      meter.getFloatTimeDomainData(wave);
      const now = Math.min(1, Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length) * 7);
      most = Math.max(most, now);
      level = Math.max(now, level * 0.82);
      loud(level);
      [...bars.children].forEach((b, i) => {
        const lit = i / bars.children.length < level;
        b.classList.toggle('on', lit);
        b.style.scale = `1 ${lit ? 0.35 + 0.65 * Math.abs(Math.sin(i * 1.7 + level * 9)) : 0.12}`;
      });
      if (level > 0.22 && ++heard === 6) tell(['I hear you, loud and clear.']);
      else if (heard < 6 && performance.now() - began > QUIET) tell(most ? FAINT : DEAD);
    }, 50);
  }
  open();
  return () => ((over = true), off());
}
