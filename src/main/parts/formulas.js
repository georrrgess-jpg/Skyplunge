'use strict';
// Mathematics by voice, free and on this PC: one formula as LaTeX to paste, a graph for Desmos or GeoGebra from what was said,
// and flashcards that Bob has made put straight into an Anki that is open.
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { voice } = require('../daily/common');

const DESMOS = 'https://www.desmos.com/calculator', GEOGEBRA = 'https://www.geogebra.org/classic', FRESH_MS = 30 * 60e3;
const ANKI = /^(?:(?:please|ok(?:ay)?|now|and|bob|yes)[, ]+)*(?:(?:can|could) you (?:please )?)?(?:put|send|import|add|load|move|get) (them|it|those|these|(?:the|my|those|these)(?: new)? (?:flash ?)?(?:cards|deck))(?: all)?(?: straight| right| directly)? (?:in|into|to|in to) (?:my )?anki(?: now| for me| please)*[.!?]*$/i;

module.exports = (ctx) => {
  const { app, agent, talk, settings, shell } = ctx, given = ctx.formulas || {};
  const graph = () => require('../craft/study/graph'), phrases = () => require('../craft/study/phrases');
  const copy = async (text) => { try { await ctx.clipboard.writeText(text); return true; } catch { return false; } };
  const visit = (url) => (ctx.openLink || ((u) => shell.openExternal(u)))(url);
  /** Whether a program on this PC opens .ggb files; without one Windows would only ask with what to open it. */
  const known = given.known || (() => new Promise((done) => (process.platform === 'win32' ? execFile('reg', ['query', 'HKCR\\.ggb'], { windowsHide: true, timeout: 3000 }, (e) => done(!e)) : done(false))));

  async function formula(f) {
    const there = await copy(f.latex), about = f.name ? `${f.name[0].toUpperCase()}${f.name.slice(1)}` : 'It', notes = f.notes.join(' ');
    const said = there ? `${about} is copied as LaTeX.` : 'Here it is as LaTeX.';
    return { answer: `${said}\n\n\`${f.latex}\`${notes ? `\n\n${notes}` : ''}`, voice: `${said}${notes ? ` ${notes}` : ''}` };
  }

  async function draw(text) {
    const g = graph(), made = g.expressions(text);
    if (!made) return null;
    const what = made.items.map((i) => i.what).join(', '), notes = made.notes.length ? ` ${made.notes.join(' ')}` : '';
    if (/\bgeo ?gebra\b/i.test(text)) return geogebra(g, made, what, notes);
    const lines = g.pasteDesmos(made.items), there = await copy(lines);
    await visit(DESMOS);
    const many = made.items.length > 1, said = there ? `Desmos is opening. Click into the first line and press Ctrl+V, and ${many ? 'the lines are' : 'the graph is'} there.${notes}` : `Desmos is opening. Type ${many ? 'these lines' : 'this'} in.${notes}`;
    return { answer: `${said}\n\n${what}\n\n\`\`\`\n${lines}\n\`\`\``, voice: said };
  }

  async function geogebra(g, made, what, notes) {
    const home = path.join(app.getPath('documents'), 'Bob'), title = (made.items.find((i) => i.kind !== 'slider') || made.items[0]).what;
    fs.mkdirSync(home, { recursive: true });
    const base = `Graph ${title.replace(/[^\p{L}\p{N} =+-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40).trim()}`;
    const undo = ctx.parts.undo?.inside, book = undo?.beside?.(`Graph of ${title}`);
    let file = '', n = 1;
    const go = async () => {
      for (;;) {
        file = path.join(home, `${base}${n > 1 ? ` ${n}` : ''}.ggb`);
        try { fs.writeFileSync(file, g.ggb(made.items, title, made.view), { flag: 'wx' }); return; } catch (e) { if (e.code !== 'EEXIST' || n++ > 200) throw e; }
      }
    };
    try {
      await (book ? book.run(go) : go());
      if (book) await undo.journal.step(book.job, { op: 'made', how: 'formulas', time: Date.now(), to: file, stamp: await require('../undo/hands').stamp(file) });
    } finally { book?.over({ said: file ? 'Made a GeoGebra file' : '', outcome: file ? 'done' : 'failed', usd: 0, turns: 0 }); }
    const where = `It’s in Documents, in Bob\\${path.basename(file)}.`, lines = g.typeGeogebra(made.items);
    const failed = !(await known()) || (await shell.openPath(file));
    if (failed) await visit(GEOGEBRA);
    const said = failed ? `I made the graph, and GeoGebra is opening in your browser. Choose Open in its menu and take the file.${notes}` : `The graph is opening in GeoGebra.${notes}`;
    return { answer: `${said} ${where}\n\n${what}\n\nOr type into the input bar, one after the other:\n\n\`\`\`\n${lines.join('\n')}\n\`\`\``, voice: said };
  }

  /** The deck that is meant: by “them” only one that was just made. */
  const deck = (said) => {
    const last = (ctx.parts.craft?.list?.() || []).filter((p) => p.tool === 'cards' && p.files.some((f) => /\.apkg$/i.test(f.path)))[0];
    return last && (/card|deck/i.test(said) || Date.now() - last.at < FRESH_MS) ? last : null;
  };
  async function anki(project) {
    const connect = given.connect || require('../craft/cards/connect'), file = project.files.find((f) => /\.apkg$/i.test(f.path)).path;
    if (!fs.existsSync(file)) return { answer: 'The deck isn’t where I put it any more.' };
    const can = await connect.there();
    if (!can.ok) return { answer: can.why };
    if (settings.get('approval') !== 'never') {
      const { yes } = await agent.askApproval(`Put the cards “${project.title}” into your Anki?`);
      if (!yes) return { answer: 'Okay, Anki stays as it is.' };
    }
    return { answer: (await connect.importInto(file)).said };
  }

  voice(talk, 'formulas', {
    order: 7.1545, brief: 'write a spoken formula as LaTeX, graph a function in Desmos or GeoGebra',
    match(text, info = {}) {
      if (info.practice || info.wasAsked) return null;
      const t = String(text || '').trim();
      if (/\bla ?tex\b|\btex\b/i.test(t)) { const f = phrases().understand(t); return f ? { care: 'certain', run: () => formula(f) } : null; }
      if (/\bdesmos\b|\bgeo ?gebra\b/i.test(t)) return graph().wants(t) && graph().expressions(t) ? { care: 'certain', run: () => draw(t) } : null;
      const m = ANKI.exec(t), project = m && deck(m[1]);
      return project ? { care: 'certain', run: () => anki(project) } : null;
    },
  });
  return { formula, draw, anki };
};
