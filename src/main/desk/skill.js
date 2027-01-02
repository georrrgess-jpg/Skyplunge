'use strict';
// The instant lane for monitors, windows and tabs: a sentence that phrases.js understands is
// done here, in well under a tenth of a second when nothing has to be opened first.
const { understand } = require('./phrases');
const { cap } = require('./mover');

const UNDO_MS = 5 * 60e3;
const LOOKS = new Set(['where', 'whichmain', 'whereis', 'list', 'identify', 'name', 'unname', 'setmain']); // these touch nothing of theirs
const CHAINED = new Set(['put', 'split', 'swap', 'swapscreens', 'gather', 'size', 'tabout', 'tabgo', 'tabjoin', 'tabside', 'grid', 'only', 'putaway', 'closethese', 'share', 'exact', 'top']); // may be a part of a longer request
const DOING = { grid: 'Laying out your windows', only: 'Putting the others away', putaway: 'Putting them away', closethese: 'Closing them', closerest: 'Closing the others', share: 'Making room', exact: 'Setting its size', top: 'Changing what is on top', split: 'Putting them side by side', swap: 'Swapping them', swapscreens: 'Swapping the windows', gather: 'Moving your windows', tabout: 'Moving the tab', tabjoin: 'Moving the tab', tabside: 'Putting the tabs side by side', tabgo: 'Looking for the tab', undo: 'Putting it back' };

class DeskSkill {
  constructor({ desk, talk, agent, env }) {
    Object.assign(this, { desk, talk, agent, env });
    this.order = 7; this.brief = this.spot = true; // before the setups, whose "put it back" is older than a window that was just moved
    this.at = -9; // the request that moved something last
    this.did = null; // and what that was, for the half sentence after it
  }

  context() {
    const { talk, desk } = this, { last } = desk.mover, since = (talk.request || 0) - this.at;
    return Object.assign(this.env(), {
      names: desk.monitors.kept.names.map((n) => n.name), pinned: (w) => !!w.id && !!desk.top?.is?.(w.id),
      lately: this.did && since <= 1 && Date.now() - this.did.at < 90e3 ? this.did : null,
      moved: !!last && since <= 1 && Date.now() - last.at < 60e3,
      undoable: !!last?.was.length && since <= 2 && Date.now() - last.at < UNDO_MS,
    });
  }

  match(text, { running = false } = {}) {
    const r = understand(text, this.context());
    if (r && this.elsewhere(r)) return null;
    // Right after a setup has been opened, "close everything else" means all that is not of it.
    if (r?.act === 'closerest' && r.keep.length && r.keep.every((k) => k.here) && this.setup?.()) return null;
    if (!r || (running && !LOOKS.has(r.act))) return null; // with a job going on it is a word to that
    if (r.act === 'dismissmenu') r.window = this.desk.input.foreground();
    return { care: r.act === 'tabs' || /^close/.test(r.act) ? 'certain' : 'soon', run: () => ((this.heard = text), this.run(r)) };
  }

  /** "On the TV" with no TV among the monitors may be about casting to it. */
  elsewhere(r) {
    return [r.to, ...(r.things || []).map((t) => t.to)].some((to) => to?.by === 'tv' && this.desk.monitors.resolve(to).problem);
  }

  async run(r) {
    const { talk, agent, desk } = this, signal = talk.stopped?.signal, epoch = talk.epoch;
    try {
      // A monitor that is not there is said before anything is opened.
      for (const t of r.things || []) if (t.open && t.to) desk.monitor(t.to);
      const doing = this.doing(r);
      if (!LOOKS.has(r.act)) await agent.vet(doing);
      if (epoch !== talk.epoch) return true;
      if (r.things?.some((t) => t.open)) talk.emit('caption', { kind: 'say', along: true, text: `${doing}.`, stock: true });
      if (!LOOKS.has(r.act)) talk.setState?.('acting', doing);
      const told = await desk.run(r, signal);
      if (epoch !== talk.epoch) return true;
      if (!LOOKS.has(r.act) && r.act !== 'undo' && r.act !== 'dismissmenu') (this.at = talk.request || 0), (this.did = { act: r.act, things: r.things || (r.what ? [r.what] : []), at: Date.now() });
      // A sign-in or welcome screen may be in the way of the page, as with any other that is opened.
      const page = r.things?.length === 1 && r.things[0].open, target = page && (page.orOpen || page.target);
      if (/^https?:/.test(target || '')) talk.clearTheWay?.({ target, browser: page.browser }, page.title || target)?.catch(() => {});
      return told;
    } catch (e) {
      if (epoch !== talk.epoch || e.name === 'Aborted') {
        if (epoch === talk.epoch && !agent.running) talk.setState?.('ready');
        return true;
      }
      if (e.refused) return { answer: 'Okay, I won’t.', voice: '' };
      if (e.told) return { answer: e.message, voice: e.message };
      agent.note(`A shortcut for this did not work: ${e.message}. Do it the normal way`);
      return null;
    }
  }

  doing(r) {
    if (r.act === 'dismissmenu') return 'Closing the open menu';
    const opens = (r.things || []).filter((t) => t.open);
    if (opens.length) return `Opening ${opens.map((t) => t.name).join(' and ')}`;
    if (r.act === 'put') return `Moving ${r.things.map((t) => t.name || 'the window').join(' and ')}`;
    if (r.act === 'size') return `Making ${r.what.name || 'the window'} ${r.way}`.replace(/ restore$/, ' its usual size');
    if (r.act === 'tabs') return { others: 'Closing the other tabs', duplicates: 'Closing tabs that are open twice', move: 'Moving the tab' }[r.how] || cap(`${r.how.replace(/e$/, '').replace(/n$/, 'nn')}ing the tab`);
    return DOING[r.act] || '';
  }

  /** A part of a longer request, as a step of ../local.js. */
  step(text) {
    const r = understand(text, this.context());
    if (!r || !CHAINED.has(r.act) || this.elsewhere(r)) return null;
    const doing = this.doing(r);
    // Not before the sentence is over: what follows may still say where.
    return [{ kind: 'desk', does: r, name: text.toLowerCase(), doing, note: doing, late: true }];
  }

  async perform(step) {
    this.heard = step.name;
    const { answer } = await this.desk.run(step.does, this.talk.stopped?.signal);
    this.at = this.talk.request || 0;
    step.note = answer.replace(/\.$/, '');
  }
}

module.exports = { DeskSkill };
