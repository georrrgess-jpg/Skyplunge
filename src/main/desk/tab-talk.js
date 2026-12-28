'use strict';
// Said about tabs, and done without the model: "close the tab with the invoice", "close all YouTube tabs", the answer
// to "which one?", and "undo that" when it was the wrong one. The work is done by sure-tabs.js.
const { sure, tellOf, told, FEW } = require('./sure-tabs');
const { closing, takesBack } = require('./tab-words');
const { short } = require('../outline');

const UNDO_MS = 5 * 60e3;

class TabTalk {
  constructor({ talk, agent }) {
    Object.assign(this, { talk, agent, tabs: sure(agent) });
    this.tabs.now = () => talk.request || 0;
    this.order = 6.9; // just before the desk, whose "which one?" is answered here
  }

  match(text, { running = false, wasAsked = false, practice = false } = {}) {
    if (running || wasAsked) return null;
    const { talk, tabs } = this, open = tabs.open;
    const picked = open && tabs.answer(text);
    if (picked) return { care: 'certain', run: () => ((tabs.open = null), this.picked(open, picked, text)) };
    if (open && !practice) tabs.open = null; // they have gone on with something else
    const wish = closing(text);
    if (wish) return { care: 'certain', run: () => this.close(wish, text) };
    if (this.brings(text)) return { care: 'soon', run: () => this.doing('Bringing the tab back', async (signal) => this.back(await tabs.reopen({ signal }))) };
    return null;
  }

  /** Whether this is about the tab that he has just closed: "undo that", "no, the wrong one". */
  brings(text) {
    const { talk, tabs } = this, last = tabs.closed.at(-1);
    return !!last && (talk.request || 0) - tabs.at <= 1 && Date.now() - last.at < UNDO_MS && takesBack(text);
  }

  async doing(what, work) {
    const { talk, agent, tabs } = this, signal = talk.stopped?.signal, { epoch } = talk;
    if (!agent.running) agent.halted = false; // an earlier stop is over
    try {
      await agent.vet(what);
      if (epoch !== talk.epoch) return true;
      talk.setState?.('acting', what);
      const answer = await work(signal);
      if (epoch !== talk.epoch) return true;
      if (answer) agent.note(`Bob did this by himself just now: ${answer}`);
      return answer ? { answer, voice: answer.length > 90 ? undefined : answer } : null;
    } catch (e) {
      if (epoch !== talk.epoch || e.name === 'Aborted') {
        if (epoch === talk.epoch && !agent.running) talk.setState?.('ready');
        return true;
      }
      if (e.refused) return { answer: 'Okay, I leave it as it is.', voice: '' };
      if (e.many) return { answer: tabs.asks('close', `“${e.about}”`, e.tabs) };
      if (e.told) return { answer: e.message };
      // It may be a word in the page and not in the name of its tab. That takes eyes.
      agent.note(`A shortcut for this did not work: ${e.message}. Do it the normal way`);
      return null;
    }
  }

  close({ name, all }, text) {
    const { talk, tabs } = this;
    return this.doing(all ? `Closing the ${name} tabs` : `Closing the ${name} tab`, async (signal) => {
      const r = await tabs.close({ name, all, signal, review: talk.review, said: text }).catch((e) => {
        if (all && e.none && e.seen.length) throw told(`No tab here is called ${name}.`);
        throw Object.assign(e, { about: name });
      });
      return r && this.said(r);
    });
  }

  picked({ act }, picked, text) {
    const { talk, tabs } = this;
    if (!picked.length) return { answer: act === 'close' ? 'Okay, they stay open.' : 'Okay.', voice: '' };
    if (act === 'go') return this.doing('Going to that tab', async (signal) => `Here is “${short((await tabs.show(picked[0], signal)).name, 60)}”.`);
    return this.doing(picked.length > 1 ? 'Closing them' : 'Closing that tab', async (signal) => {
      const r = await tabs.close({ tabs: picked, signal, review: picked.length > FEW ? talk.review : null, said: text });
      return r && this.said(r);
    });
  }

  said(r) {
    return `${tellOf(r).note}.`.replace(/([.?!])\.$/, '$1');
  }

  back(r) {
    if (!r) return 'The browser has been asked to bring the tab back. Have a look whether it is the right one.';
    if (!r.back.length) return `The browser brought back “${short(r.other, 50)}”, which is not the one I closed.`;
    const names = r.back.map((n) => `“${short(n, 50)}”`);
    return r.other ? `That brought back “${short(r.other, 50)}”, so I opened ${names[0]} again as well.` : names.length > 1 ? `Those ${names.length} tabs are back.` : `${names[0]} is back.`;
  }
}

module.exports = { TabTalk };
