'use strict';
// Pictures: painted by the image model, drawn by Bob himself, or drawn with the
// mouse in a program such as Paint. How it is done is up to ../art/studio.js.

const studio = (agent) => {
  if (!agent.studio) throw new Error('pictures are not available');
  return agent.studio;
};
/** Tells the model what became of it. */
function report(r, batch) {
  if (r.refused) return batch.notes.push('The user did not want to spend that on a picture. Do not try again.');
  if (r.stopped) {
    if (r.error?.name === 'Aborted') throw r.error; // they took the mouse: the agent knows what to do then
    return;
  }
  if (r.note || r.text) batch.notes.push(r.ok ? r.note : r.note || r.text);
}

const OWN = /\b(?:this|that|it|my|these|copied|clipboard|selected|selection|photo|picture|image|screenshot|selfie|drawing)\b/i;
const FLAG = /(?:^|\s)\+(copied|screen|free|in:[\d.,]+)(?=\s|$)/g;

module.exports = {
  order: 45,
  when: /\b(?:draw|paint|sketch|doodle|illustrat\w*|pictures?|images?|photos?|drawings?|paintings?|logos?|posters?|icons?|stickers?|wallpapers?|artwork|art|cartoons?|comics?|colou?ring|visuals?|visuali[sz]\w*|portraits?|scenes?|patterns?|cards?|banners?|cover|repaint)\b/i,
  brief: `
picture WISH           makes any picture (drawing, painting, photo, logo, poster) on the board, from what they said in full: picture a fox in the snow, watercolour. End with +screen to lay it on their screen, +copied to start from the picture they copied, +in:X1,Y1,X2,Y2 to draw it by mouse on the empty canvas there, as in Paint
repaint CHANGE         changes the last picture: repaint make the sky darker`,
  ops: {
    picture: {
      quiet: true,
      parse: (rest) => {
        const cmd = { wish: rest.replace(FLAG, ' ').replace(/\s+/g, ' ').trim() };
        for (const [, flag] of rest.matchAll(FLAG)) {
          if (!flag.startsWith('in:')) cmd[flag] = true;
          else {
            const n = flag.slice(3).split(',').map(Number);
            if (n.length !== 4 || n.some((v) => !Number.isFinite(v)) || n[2] <= n[0] || n[3] <= n[1]) throw new Error('+in: needs the corners of the canvas: +in:X1,Y1,X2,Y2');
            Object.assign(cmd, { box: { x: n[0], y: n[1], x2: n[2], y2: n[3] } });
          }
        }
        if (!cmd.wish) throw new Error('picture needs to know what to show');
        return cmd;
      },
      describe: (cmd) => `Drawing ${cmd.wish.slice(0, 48)}${cmd.wish.length > 48 ? '…' : ''}`,
      run: async (agent, cmd, { batch, signal, at }) => {
        const s = studio(agent);
        s.asked = cmd.wish;
        // A picture of theirs leaves the computer only because they asked for something to be done with it, never because a page says so.
        if (cmd.copied && !agent.history.filter((h) => h.role === 'user').slice(-3).some((h) => OWN.test(h.text))) throw new Error('+copied is only for when the user asks for something to be done with a picture of theirs');
        if (cmd.copied) return report(await s.fromCopied({ change: cmd.wish, style: s.styleIn(cmd.wish) }, { signal }), batch);
        let box = null;
        if (cmd.box) {
          await agent.yieldToUser(signal);
          const a = at(cmd.box.x, cmd.box.y), b = at(cmd.box.x2, cmd.box.y2);
          box = { x: Math.round(a.x), y: Math.round(a.y), w: Math.round(b.x - a.x), h: Math.round(b.y - a.y) };
          batch.touched = true;
        }
        report(await s.create(`${cmd.wish}${cmd.free ? ', keep it free' : ''}`, { signal, box, screen: !!cmd.screen, hand: /^(?:draw|sketch|paint|doodle)\b|\b(?:drawing|sketch|doodle)\b/i.test(cmd.wish) }), batch);
      },
    },
    repaint: {
      quiet: true,
      parse: (rest) => {
        if (!rest.trim()) throw new Error('repaint needs the change');
        return { change: rest.trim() };
      },
      describe: () => 'Changing the picture',
      run: async (agent, cmd, { batch, signal }) => {
        const s = studio(agent);
        report(await s.follow(s.meaning(cmd.change), { signal }), batch);
      },
    },
    // Explained only in the note that asks for it, so that it costs nothing otherwise.
    scene: {
      quiet: true,
      parse: (rest) => {
        if (!rest.trim()) throw new Error('scene needs a title and items with | between them');
        return { text: rest.trim() };
      },
      describe: () => 'Drawing it',
      run: async (agent, cmd, { batch, signal }) => report(await studio(agent).scene(cmd.text, { signal }), batch),
    },
  },
};
