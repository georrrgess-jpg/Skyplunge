'use strict';
// A checkpoint only reads. Never click a second time, dismiss a dialog or ask
// the model to work around a missing label. A later step may depend on it.
const { sleep, Aborted } = require('../input');

const normal = (s) => String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
const limits = { wait: 8000, every: 240 };

function parse(rest) {
  const names = rest.split('|').map((n) => n.trim().replace(/^["“]|["”]$/g, ''));
  if (names.length > 5 || names.some((n) => !normal(n) || n.length > 240)) throw new Error('Give one to five short labels for this checkpoint.');
  return { names };
}

/** Only a complete title or a single visible label in the same foreground window counts. */
async function visible(agent, names, signal) {
  const { input, uia } = agent, wanted = names.map(normal);
  const end = Date.now() + limits.wait;
  do {
    if (signal.aborted) throw new Aborted();
    const win = input.foreground(), title = input.foregroundTitle();
    if (win && wanted.includes(normal(title))) return true;
    const hit = win && await uia.find(win, names, { exact: true });
    if (signal.aborted) throw new Aborted();
    if (hit && !hit.away && !hit.near && !hit.many && wanted.includes(normal(hit.name)) &&
        String(input.foreground()) === String(win) && input.foregroundTitle() === title) return true;
    if (Date.now() >= end) break;
    await sleep(Math.min(limits.every, end - Date.now()));
  } while (Date.now() < end);
  return false;
}

function stop(agent, batch, at, reason) {
  if (agent.halted || batch.signal.aborted) return;
  batch.halt();
  agent.halt();
  const where = Number.isInteger(at) ? ` at step ${at + 1}` : '';
  agent.emit('caption', { kind: 'error', text: `I stopped${where}. ${reason} Check the window and the steps in Skills before running again.` });
}

const checkpoint = {
  quiet: true,
  parse,
  describe: ({ names }) => `Checking for “${names[0].slice(0, 36)}”`,
  async run(agent, { names }, { batch, signal }) {
    let found = false;
    try {
      found = await visible(agent, names, signal);
    } catch (e) {
      if (signal.aborted || e instanceof Aborted) throw e;
    }
    if (!found) {
      stop(agent, batch, batch.skillStep ?? batch.at, `I couldn’t verify “${names[0].slice(0, 64)}”.`);
      throw new Aborted();
    }
    batch.proof = true;
    batch.home = agent.inFrontNow();
  },
};

const guarded = (lines) => lines.some((l) => /^checkpoint\s/i.test(l));

module.exports = { checkpoint, limits, guarded, stop };
