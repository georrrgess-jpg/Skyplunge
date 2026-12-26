// Things that travel along the lines of a diagram: a light runs from each stage to
// the next, and the stage lights up when it arrives. For a few rounds, or for as
// long as a scene of an explanation is on.
const NS = 'http://www.w3.org/2000/svg';
const COLOUR = /^#[0-9a-f]{3,8}$/i;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

export class Motion {
  constructor() {
    this.turn = 0;
    this.dots = new Set();
  }

  stop() {
    this.turn++;
    this.dots.forEach((d) => d.remove());
    this.dots.clear();
  }

  /**
   * @param view the SceneView  @param moves [{ on, d, from, to, at }], those with the same `at` go together
   * @param loop all of them at once, again and again  @param after milliseconds before it begins
   */
  async play(view, all, { loop = false, after = 0, rounds = 2, done } = {}) {
    const moves = all.filter((m) => !m.quiet); // where drops run in the line itself
    if (!moves.length) return void this.stop();
    this.stop();
    const mine = this.turn, on = () => mine === this.turn && view.svg.isConnected;
    await wait(after);
    if (loop) {
      while (on()) {
        moves.forEach((m, i) => setTimeout(() => on() && this.send(view, m, 1500), (i % 3) * 160));
        await wait(1050);
      }
      return;
    }
    const steps = [...new Set(moves.map((m) => m.at))].sort((a, b) => a - b).map((at) => moves.filter((m) => m.at === at));
    // A large diagram is run through more quickly, so that it never takes long.
    const ms = Math.max(260, Math.min(820, 9000 / steps.length));
    for (let r = 0; r < rounds && on(); r++) {
      for (const some of steps) {
        if (!on()) return;
        some.forEach((m) => this.pulse(view, m.from));
        await Promise.all(some.map((m) => this.send(view, m, ms, true)));
      }
      if (on()) steps.at(-1)?.forEach((m) => this.pulse(view, m.to));
      await wait(500);
    }
    if (on()) done?.();
  }

  /** A light along one line. */
  send(view, m, ms, trail = false) {
    const it = view.items.get(m.on), d = String(m.d).replace(/[^\w\s.,+-]/g, '');
    if (!it || document.hidden) return wait(ms);
    const line = it.spec.els.find((e) => COLOUR.test(e.stroke || '')), colour = line?.stroke || '#ffffff', k = Number(it.spec.k) || 1;
    const run = (r, o, delay) => {
      const dot = document.createElementNS(NS, 'circle');
      dot.setAttribute('r', (r / Math.sqrt(k)).toFixed(2));
      Object.assign(dot.style, { fill: colour, opacity: 0, offsetPath: `path("${d}")`, offsetRotate: '0deg', pointerEvents: 'none' });
      it.g.append(dot);
      this.dots.add(dot);
      return dot.animate([{ offsetDistance: '0%', opacity: 0 }, { opacity: o, offset: 0.12 }, { opacity: o, offset: 0.86 }, { offsetDistance: '100%', opacity: 0 }], { duration: ms, delay, easing: 'cubic-bezier(0.45, 0.05, 0.55, 0.95)' }).finished.catch(() => {}).then(() => {
        dot.remove();
        this.dots.delete(dot);
      });
    };
    run(10, 0.22, 0);
    if (trail) run(3.4, 0.5, 70);
    return run(5, 1, 0);
  }

  /** A stage lights up. */
  pulse(view, id) {
    const it = view.items.get(id);
    if (!it || view.lit.length) return;
    const b = it.inner.getBBox(), x = b.x + b.width / 2, y = b.y + b.height / 2, at = (k) => `translate(${x * (1 - k)}px, ${y * (1 - k)}px) scale(${k})`;
    it.inner.animate([{ transform: at(1), filter: 'brightness(1)' }, { transform: at(1.07), filter: 'brightness(1.08)', offset: 0.35 }, { transform: at(1), filter: 'brightness(1)' }], { duration: 620, easing: 'ease-out' });
  }
}
