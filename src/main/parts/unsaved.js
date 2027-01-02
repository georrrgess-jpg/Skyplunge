'use strict';
// A program that is to close and asks whether the work in it should be saved. He passes the question on in his own words
// and presses Save when they say yes. "Don't save" is never pressed here: that only happens when they said so themselves,
// see `discard` in ./handy.js.
const SAVE = ['Save', 'Speichern', 'Enregistrer', 'Guardar', 'Salva', 'Salvar', 'Opslaan'];
const NOT = /don['’]?t save|nicht speichern|ne pas enregistrer|no guardar|non salvare|n[ãa]o salvar|niet opslaan|discard/i;
const IS_SAVE = new RegExp(`(?:^|, )(?:${SAVE.join('|')})(?:,|$)`, 'i');
const SHOW_MS = 100, TURNS = 30;
const nap = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = (ctx) => {
  const { talk, agent, input, uia } = ctx;
  const windows = () => input.listWindows?.() || [];
  const there = (id) => windows().find((w) => String(w.id) === String(id));
  const program = (w) => (w?.title || '').split(/\s[-–—|]\s/).slice(1).at(-1)?.trim() || 'It';

  /** They have said yes: its own Save, and then whether it is really gone. */
  async function save(id, name, what) {
    if (!there(id)) return { answer: `“${name}” is closed already.` };
    for (const box of [...(input.popupsOver?.(id) || []), id]) {
      const button = await uia.find?.(box, SAVE, { exact: true }).catch(() => null);
      if (!button) continue;
      await uia.pressIn(box, button);
      for (let i = 0; i < TURNS; i++, await nap(SHOW_MS)) if (!there(id)) return { answer: `Your changes are saved, and “${name}” is closed.` };
      return { answer: `I pressed Save, and ${what} is still open. It may want to know a name or a place for the file. Have a look.` };
    }
    return { answer: `I don’t find its Save button any more. Have a look at ${what}.` };
  }

  talk.asksToSave = (name, asks, id) => {
    if (!id || !IS_SAVE.test(asks) || !NOT.test(asks)) return '';
    const w = there(id), what = program(w), paper = (w?.title || '').split(/\s[-–—|]\s/)[0].replace(/^\*|\*$/g, '').trim(), about = paper && paper !== what ? ` to “${paper}”` : '', question = 'Shall I save them?';
    agent.offered = { question, request: 'save the changes', at: Date.now(), run: () => save(id, paper || name || what, what) };
    return `${what} asks whether to save your changes${about}. ${question}`;
  };
  return {};
};
