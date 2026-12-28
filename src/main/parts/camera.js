'use strict';
// The camera stays in the sandboxed home window. Even the main process gets no pixels until Send.
const { tidy } = require('../language');
const { ask } = require('../camera/ask');
const { protect } = require('../private-view');

const OPEN = [
  /^(?:open|show|use|bring up) (?:me )?(?:(?:the|my|your|bob's) )?(?:camera|web ?cam)(?: page)?$/i,
  /^(?:take|snap|capture) (?:a |one )?(?:still |web ?cam )?(?:picture|photo|snapshot)(?: of (?:this|that|me|(?:this|my) (?:homework|circuit|receipt|error)))?(?: (?:with|using) (?:the |my |your )?(?:camera|web ?cam))?$/i,
  /^(?:look at|explain|read|check|ask about|help me with) (?:this|my|a) (?:photo|photograph|web ?cam picture)$/i,
  /^(?:look at|explain|read|check|help me with) (?:this|my)(?: homework| circuit| receipt| error)? (?:through|with|using|on) (?:the |my |your )?(?:camera|web ?cam)$/i,
  /^(?:look at|explain) what i(?:'m| am) holding up(?: to (?:the |my |your )?(?:camera|web ?cam))?$/i,
  /^(?:import|choose) (?:a |my |a phone )?photo$/i,
];

module.exports = (ctx) => {
  const { talk, home, speaker } = ctx;
  let next = 0, page = null;
  const front = () => page && page.win === home.window() && page.win.isVisible() && page.win.isFocused();
  const current = (id) => {
    if (!page || page.id !== id) throw new Error('Open Pictures again.');
    return page;
  };
  function clear() {
    if (!page) return;
    page.until = 0;
    page.preview = false;
    page.work?.abort();
    page.work = null;
  }
  function leave(id) {
    if (!page || id !== page.id) return;
    clear();
    const { win, closed, release } = page;
    page = null;
    release();
    win.removeListener('closed', closed);
    if (win.isDestroyed()) return;
    win.webContents.removeListener('render-process-gone', closed);
  }
  function cancel() {
    if (!page) return;
    clear();
    home.tell('camera', { cancel: true });
  }
  talk.on('stopped', cancel);
  ctx.onQuit?.(() => clear());

  home.page('camera', {
    here() {
      const win = home.window();
      if (!win) throw new Error('Open Pictures again.');
      if (page) leave(page.id);
      // Keep even an unrelated desktop task's screenshots from including a local preview.
      const id = ++next, closed = () => leave(id);
      page = { id, win, closed, release: protect(win) };
      win.once('closed', closed);
      win.webContents.once('render-process-gone', closed);
      return id;
    },
    leave,
    arm(id) {
      const p = current(id);
      if (!front()) throw new Error('Bring Pictures to the front to take a photo.');
      clear();
      p.until = Date.now() + 10000;
      p.requested = false;
    },
    off(id) { if (page?.id === id) page.until = 0; },
    preview(id) { current(id).preview = true; },
    cancel(id) { if (page?.id === id) clear(); },
    async send(data) {
      const p = current(data?.id);
      if (!front() || !p.preview || p.work) throw new Error('Check the photo in Pictures before you send it.');
      const work = p.work = new AbortController();
      try {
        const { agent } = ctx;
        if (agent.spent >= agent.limit) {
          if (!talk.active || agent.running || agent.approval) throw new Error('I reached the session limit. Check Pace and cost before sending the photo.');
          const allowed = await agent.withinBudget();
          if (!agent.running) talk.setState('ready');
          if (!allowed || work.signal.aborted || !front()) throw new Error('The photo stayed on your PC.');
        }
        return await ask(ctx, data, work.signal);
      } finally {
        if (p.work === work) p.work = null;
      }
    },
    read({ id, answer }) {
      if (current(id).preview && front() && typeof answer === 'string') speaker.say(answer.slice(0, 4000), { as: 'windows' });
    },
  });

  talk.use({
    order: 8.2, // before a lesson about what a camera is
    match(text, info = {}) {
      if (info.wasAsked || info.practice) return null;
      const words = tidy(text);
      if (front()) {
        if (/^(?:cancel|discard|clear) (?:this |the |my )?(?:photo|snapshot)$/i.test(words)) return { care: 'now', run: () => (cancel(), true) };
        const question = /^camera question[,\s:]+(.+)$/i.exec(words);
        if (question && page.preview) return { care: 'soon', run: () => {
          home.tell('camera', { question: question[1].slice(0, 1200) });
          return { answer: 'Check your question, then press Send.' };
        } };
      }
      if (!OPEN.some((pattern) => pattern.test(words))) return null;
      return { care: 'soon', run: () => {
        if (page) page.win.show(), page.win.focus();
        else home.open('camera');
        return { answer: 'Choose Take photo or Import photo. I’ll wait for you to press Send.' };
      } };
    },
  });
  return {
    // Checks can occur more than once while Chromium brings one request up.
    permits(wc, request) {
      if (!front() || wc !== page.win.webContents || !(Date.now() < page.until)) return false;
      if (request && page.requested) return false;
      if (request) page.requested = true;
      return true;
    },
  };
};
