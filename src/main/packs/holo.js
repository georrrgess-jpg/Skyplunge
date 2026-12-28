'use strict';
// Holograms that Bob does not know by heart: the model writes the parts, a line each, and they
// appear as they are written. Those he knows never get this far, see ../parts/holo.js.
const need = (agent) => {
  if (!agent.holo) throw new Error('holograms are not available');
  return agent.holo;
};
const DO = { apart: ['apart', 1], together: ['apart', 0], open: ['open', 1], shut: ['open', 0], blueprint: ['look', 'blueprint'], light: ['look', 'light'], real: ['look', 'real'], close: ['close'], tour: ['tour'] };

module.exports = {
  order: 41,
  when: /\b(?:holograms?|holographic|(?:in|with|using) 3-?d|3-?d (?:model|view|version|explanation|explainer|tour|lesson|demo\w*|walk-?through)|three dimensions)\b/i,
  noScreen: /\bhologram of (?!(?:this|that|these|it|what|my screen)\b)/i,
  section: `# Holograms
A model in space over their desktop, which they can turn, take apart, cut open and change by voice. Build it from many parts, 15 to 40, true to how the thing is made, inside too, with real proportions and materials.
hologram TITLE
| about: one surprising sentence
| Body: turned 0 3, 1 2.5, 1.2 0, 0 0 white shiny - What it does, in a few words
| Wheel: ring 0.5 0.15 at 1 0 0 turned 0 0 90 black x4 around y spins y 3s - Note
| (Bolt): tube 0.1 0.3 at 1 2 0 steel x3 along 0 0.4 0
| Room: box 4 2 3 plaster hollow 0.1
| Door hole: box 0.8 1.6 1 at 0 -0.2 1.5 cut from Room
| Left arm: limb 1 2 0 0.3, 1.6 1 0 0.2, 1.5 0 0.4 0.15 mirror x - Note
| view: open
x right, y up, z to the viewer; "at" is the middle of a part, "turned" degrees round x y z. What belongs together touches. A name in brackets gets no sign: for repeats and details.
Shapes: ball r (or rx ry rz), shell R r, box w h d, tube r h (top r2: tapers), pipe r h hole, cone r h, ring R thick, disc r h, dome r, capsule r h, helix r h turns thick, gear r h teeth, wedge w h d (a gable roof), pyramid w h, star r h, arrow long r, dots r n; tubes stand, rings lie flat. By points: path THICK x y z, x y z; limb x y z r, x y z r (swells: legs, branches, necks); strip W THICK x y z, x y z; turned r y, r y (spun round y); blob x y z r, x y z r (melts together: bodies, organs); slab x y, x y thick T (an outline; hole x y r).
After that: a colour or #hex; metal glass glow rough shiny wood cloth; earth moon mars rock marble; bevel B; hollow T; x6 around y; in PART; spins y 4s; orbits PART 4 10s
To explain something: the 5 to 9 parts that matter get notes, in the order to tell them; Bob reads "about" and the notes aloud. No explain command with it.
It is not in the screenshot, but it is there: never build it twice.
"view: open" when the inside is the point. Then only: hologram apart, together, open, shut, blueprint, light, real, tour, close`,
  ops: {
    hologram: {
      quiet: true,
      parse(rest) {
        const title = rest.trim().replace(/^["“]|["”]$/g, '').slice(0, 80);
        if (!title) throw new Error('hologram needs a title, and parts under it, each line starting with "| "');
        return DO[title.toLowerCase()] ? { todo: DO[title.toLowerCase()] } : { title, end: title === 'end' };
      },
      describe: (cmd) => (cmd.todo || cmd.end ? '' : `Building ${cmd.title} in 3D`),
      async run(agent, cmd, { batch }) {
        const holo = need(agent);
        if (cmd.todo) {
          if (!holo.current()) throw new Error('there is no hologram on the screen');
          return void holo.act({ act: cmd.todo[0], value: cmd.todo[1] });
        }
        if (!cmd.end) return holo.start(cmd.title);
        if (!holo.writing()) return;
        let problems;
        try {
          problems = holo.finish();
        } catch (e) {
          batch.failed = true;
          throw Object.assign(new Error(`The hologram could not be built: ${e.message}`), { pushedBack: true });
        }
        const m = holo.current();
        if (m) agent.remember('bob', `(Built a hologram: ${m.title}, with ${m.parts.filter((p) => !p.quiet).map((p) => p.name).slice(0, 20).join(', ')})`);
        if (problems.length) batch.notes.push(`Some lines of the hologram were left out: ${problems.slice(0, 4).join('; ')}.`);
        if (!agent.steps && m) batch.outcome = 'done';
        else if (m) batch.notes.push(`The hologram "${m.title}" is up, over their screen. It is not in the screenshot; do not build it again.`);
      },
    },
  },
};
