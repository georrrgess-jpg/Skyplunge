'use strict';
// Pictures: painted by the image model, drawn by Bob himself, or drawn with the
// mouse in a program such as Paint. How it is done is up to ../art/studio.js.

const { fromReference } = require('../art/reference');
const { designed } = require('../craft/wish');
const crafts = require('./craft');

const studio = (agent) => {
  if (!agent.studio) throw new Error('pictures are not available');
  return agent.studio;
};
/** Tells the model what became of it. */
function report(r, batch) {
  if (r.refused) return batch.notes.push(r.note || 'The user did not want to spend that on a picture. Do not try again.');
  if (r.stopped) {
    if (r.error?.name === 'Aborted') throw r.error; // they took the mouse: the agent knows what to do then
    return;
  }
  if (r.note || r.text) batch.notes.push(r.ok ? r.note : r.note || r.text);
}

// They speak of the clipboard, or of a picture as one that they have. "Draw it" or "a picture of a cat" is neither.
const OWN = /\b(?:copied|clipboard|pasted?|selected|selection)\b|\b(?:this|that|these|those|my|our|the) (?:[\w'-]+ ){0,3}?(?:photos?|pictures?|images?|pics?|screenshots?|selfies?|drawings?|paintings?|sketch(?:es)?|logos?|portraits?|scans?)\b/i;
const FLAG = /(?:^|\s)\+(copied|screen|free)(?=\s|$)/g;
const DRAWN = /^(?:draw|sketch|paint|doodle)\b|\b(?:drawing|sketch|doodle)\b/i;
const short = (s) => (s.length > 48 ? `${s.slice(0, 48)}…` : s);

/** "a fox in the snow +screen" */
function wish(rest) {
  const cmd = { wish: rest.replace(FLAG, ' ').replace(/\s+/g, ' ').trim() };
  for (const [, flag] of rest.matchAll(FLAG)) cmd[flag] = true;
  if (!cmd.wish) throw new Error('picture needs to know what to show');
  return cmd;
}

module.exports = {
  order: 45,
  brief: `
picture WISH           a picture without words (drawing, photo, scene) on the board, from all they said: picture a fox in the snow, watercolour. +screen lays it on their screen, +copied starts from the one they copied (+free: by hand)
canvas WISH  draws it by mouse in Paint; elsewhere canvas X1 Y1 X2 Y2 WISH
repaint CHANGE         changes the last picture: repaint make the sky darker`,
  ops: {
    picture: {
      quiet: true,
      parse: wish,
      describe: (cmd) => `Drawing ${short(cmd.wish)}`,
      run: async (agent, cmd, { batch, signal }) => {
        // Whoever paints is told to write no words: an invitation would come back without its date, and it would be paid for.
        if (!cmd.copied && !cmd.free && !cmd.screen && !DRAWN.test(cmd.wish) && designed(cmd.wish) && crafts.craft?.here().some((t) => t.key === 'picture')) throw new Error(`a painted picture carries no words, dates or figures, and this needs them: craft picture: ${cmd.wish}`);
        const s = studio(agent);
        s.asked = cmd.wish;
        const said = agent.history.filter((h) => h.role === 'user').slice(-3).map((h) => h.text);
        // A picture of theirs leaves the computer only because they asked for something to be done with it, never because a page says so.
        if (cmd.copied && !said.some((t) => OWN.test(t))) throw new Error('+copied is only for when the user asks for something to be done with a picture of theirs');
        if (cmd.copied && cmd.free) {
          const how = fromReference(cmd.wish), ref = await s.held();
          if (!ref) throw new Error('there is no picture on the clipboard');
          return report(await s.byStrokes(ref, { medium: how?.medium || s.nearest(cmd.wish), detail: how?.detail || 1, bold: 1, colour: how?.colour !== false }, { signal }), batch);
        }
        if (cmd.copied) return report(await s.fromCopied({ change: cmd.wish, style: s.styleIn(cmd.wish) }, { signal }), batch);
        report(await s.create(`${cmd.wish}${cmd.free ? ', keep it free' : ''}`, { signal, screen: !!cmd.screen, hand: DRAWN.test(cmd.wish) }), batch);
      },
    },
    // Hundreds of strokes with their mouse: this goes through the same checks as a stroke of the model's own.
    canvas: {
      hands: true,
      parse: (rest) => {
        if (!/^-?[\d.]+[ ,]+-?[\d.]+[ ,]/.test(rest.trim())) return wish(rest);
        const [, x, y, x2, y2, what] = /^(-?[\d.]+)[ ,]+(-?[\d.]+)[ ,]+(-?[\d.]+)[ ,]+(-?[\d.]+)\s+(.+)$/s.exec(rest.trim()) || [], n = [x, y, x2, y2].map(Number);
        if (!what || n.some((v) => !Number.isFinite(v)) || n[2] <= n[0] || n[3] <= n[1]) throw new Error('canvas needs the corners of the canvas and a wish: canvas X1 Y1 X2 Y2 a cat');
        return { ...wish(what), points: [{ x: n[0], y: n[1] }, { x: n[2], y: n[3] }] };
      },
      describe: (cmd) => `Drawing ${short(cmd.wish)} with your mouse`,
      run: async (agent, cmd, { batch, signal, at }) => {
        const s = studio(agent);
        if (!cmd.points) {
          const ref = cmd.copied ? await s.held() : null;
          if (cmd.copied && !ref) throw new Error('there is no picture on the clipboard');
          if (!s.planner) throw new Error('canvas needs the corners of the canvas as well: canvas X1 Y1 X2 Y2 a cat');
          s.asked = cmd.wish;
          return report(await s.create(`${cmd.wish}${cmd.free ? ', keep it free' : ''}`, { signal, ref, paint: true }), batch);
        }
        const [a, b] = cmd.points.map((p) => at(p.x, p.y)), ref = cmd.copied ? await s.held() : null;
        if (cmd.copied && !ref) throw new Error('there is no picture on the clipboard');
        s.asked = cmd.wish;
        // A canvas pointed out wrongly: say where the window is, in the numbers of the screenshot that the model knows.
        const { shot } = batch, o = at(0, 0), end = at(shot.w, shot.h);
        const seen = (x, y) => [[x, o.x, end.x, shot.w], [y, o.y, end.y, shot.h]].map(([v, from, to, all]) => Math.max(0, Math.min(all, Math.round(((v - from) / (to - from)) * all)))).join();
        const told = (e) => { if (e.area) e.message += `. The inside of the window in front is ${seen(e.area.x, e.area.y)} to ${seen(e.area.x + e.area.w, e.area.y + e.area.h)}`; throw e; };
        report(await s.create(`${cmd.wish}${cmd.free ? ', keep it free' : ''}`, { signal, ref, box: { x: Math.round(a.x), y: Math.round(a.y), w: Math.round(b.x - a.x), h: Math.round(b.y - a.y) } }).catch(told), batch);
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
