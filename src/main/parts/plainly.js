'use strict';
// Between his own rules and the large model: the wish once more in words he knows, see ../talk/plainly.js. What was
// understood that way and means the same tomorrow is kept, so that it is free and immediate from then on. It stops asking
// for a while when it hardly ever helps, since each question makes them wait.
const path = require('path');
const { worth, keeps, ask, leansOn } = require('../talk/plainly');
const { objection } = require('../learned/phrases');
const { read, writeSync } = require('../safe-file');
const { isSecret } = require('../memory/secrets');
const offRecord = require('../off-record');

const RECENT_MS = 3 * 60e3, WRONG_MS = 60e3, REST_MS = 24 * 3600e3, AHEAD_MS = 5000;
const MOST = 200, LAST = 12, LEAST = 3; // of the last twelve at least three have to have helped

module.exports = (ctx) => {
  const { app, talk, agent, settings } = ctx, file = path.join(app.getPath('userData'), 'plainly.json');
  let state = { pairs: [], tally: [], rest: 0 }, latest = null;
  try {
    const got = read(file);
    if (Array.isArray(got?.pairs)) state = { pairs: got.pairs.filter((p) => p && typeof p.text === 'string' && Array.isArray(p.lines) && (p.wrong || keeps(p.text, p.lines.map(String)))).slice(0, MOST), tally: (Array.isArray(got.tally) ? got.tally : []).slice(-LAST), rest: Number(got.rest) || 0 };
  } catch { /* nothing kept yet */ }
  const unsaid = offRecord(ctx);
  // What was said in a private session, or while they keep no history, is used until he is closed and never gets into the file.
  const loose = () => (unsaid() ? { loose: true } : {});
  const keep = ({ always = false } = {}) => {
    if (unsaid() && !always) return;
    try {
      writeSync(file, JSON.stringify({ ...state, pairs: state.pairs.filter((p) => !p.loose) }));
    } catch (e) {
      console.error('Plain words:', e.message);
    }
  };
  const NAMES = { winword: 'Word', msedge: 'Edge', powerpnt: 'PowerPoint', code: 'Visual Studio Code', explorer: 'File Explorer' };
  const title = (exe) => { const e = String(exe || '').replace(/\.exe$/i, '').toLowerCase(); return NAMES[e] || e.charAt(0).toUpperCase() + e.slice(1); };
  const exact = (text) => String(text).toLowerCase().replace(/[‘’]/g, "'").replace(/[^\p{L}\p{N}']+/gu, ' ').trim();
  const learns = () => settings.get('learning') !== false;
  // What is to be remembered belongs with what he knows, where codes are locked away, and not in here as well. The same for any long number.
  const keepable = (...said) => !said.some((s) => isSecret(s) || /^\W*(?:please |can you |could you )?(?:remember|note|memori[sz]e|keep in mind)\b|\d(?:[ -]?\d){3,}(?! ?(?:am|pm)\b)|\b(?:codes?|pins?|passwords?|passcodes?|combinations?)\b/i.test(s));

  // "No, that's wrong" right after it: these words are not read like that again.
  talk.on('asked', (text) => {
    if (!latest || Date.now() - latest.at > WRONG_MS || talk.by || latest.lines.includes(text)) return;
    if (objection(text) && keepable(latest.said)) {
      const { said } = latest;
      state.pairs = [{ id: `p${Date.now().toString(36)}`, text: said, lines: [], wrong: true, at: Date.now(), ...loose() }, ...state.pairs.filter((p) => exact(p.text) !== exact(said))].slice(0, MOST);
      if (learns()) keep();
    }
    latest = null;
  });

  const known = (lines) => lines.every((l) => talk.knows(l));

  // While he waits to be sure that they are done, the question is on its way already: a short wish of theirs then waits for nobody.
  let ahead = null;
  talk.wordsAhead = (text) => {
    if (ahead?.text === text && Date.now() - ahead.at < AHEAD_MS) return;
    ahead = worth(text, true) && talk.foresee(text, { leans: true }) === 'desk' ? { text, at: Date.now(), found: look(text).catch(() => null) } : null;
  };

  /** @returns the same wish in one to four sentences that are all understood here, or null */
  talk.inPlainWords = async (text, { signal } = {}) => {
    const early = ahead?.text === text && Date.now() - ahead.at < AHEAD_MS ? ahead : null;
    ahead = null;
    const got = await (early ? early.found : look(text, { signal }));
    if (!got) return null;
    const { lines, teaches } = got;
    if (teaches) {
      state.pairs = [{ id: `p${Date.now().toString(36)}`, text: String(text).slice(0, 200), lines, at: Date.now(), ...loose() }, ...state.pairs].slice(0, MOST);
      keep();
    }
    latest = { said: text, lines, at: Date.now() };
    return lines;
  };

  /** @returns { lines, teaches: whether it means the same tomorrow }, or null. Nothing of it is kept here. */
  async function look(text, { signal } = {}) {
    const now = Date.now(), had = state.pairs.find((p) => exact(p.text) === exact(text));
    if (had?.wrong) return null;
    if (had && known(had.lines)) return { lines: had.lines };
    const { thrift, history = [] } = agent, near = !!history.length && now - Math.max(talk.lastTalk || 0, agent.repliedAt || 0) < RECENT_MS;
    if (!thrift || thrift.refused.has('luna') || settings.pace().tier === 'fast' || state.rest > now || agent.spent >= agent.limit || !worth(text, near)) return null;
    // Only what is still fresh is what "it" could mean.
    const before = near ? history.slice(-6).map((h) => `${h.role === 'user' ? 'User' : 'Bob'}: ${String(h.text).replace(/\s+/g, ' ').slice(0, 200)}`).join('\n') : '';
    // Of the windows only which programs they belong to: titles are nobody's business here.
    const open = [...new Set((talk.windows?.() || []).map((w) => title(w.exe)).filter(Boolean))].slice(0, 8);
    const on = [open.length ? `Programs that are open, the front one first: ${open.join(', ')}` : '', ...(near ? [].concat(ctx.parts.hand?.lines?.(6) || []) : [])].filter(Boolean).join('\n').slice(0, 700);
    const lines = await ask(agent, text, { before, on, signal }), good = !!lines && keeps(text, lines, `${before} ${on}`) && known(lines);
    state.tally = [...state.tally, good ? 1 : 0].slice(-LAST);
    if (state.tally.length === LAST && state.tally.reduce((a, b) => a + b, 0) < LEAST) {
      Object.assign(state, { rest: now + REST_MS, tally: [] });
      keep();
    }
    // What leans on what was said before means something else tomorrow.
    return good ? { lines, teaches: learns() && keepable(text, ...lines) && !leansOn(text) && keeps(text, lines) } : null;
  }

  return {
    list: () => state.pairs.map((p) => ({ id: p.id, name: p.wrong ? `not to read “${p.text}” my own way` : `“${p.text}” means “${p.lines.join('” and “')}”`, at: p.at })),
    drop(id) {
      state.pairs = state.pairs.filter((p) => p.id !== id);
      keep({ always: true }); // what they delete is gone from the file as well
    },
  };
};
