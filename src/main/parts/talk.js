'use strict';
// Talking as if on the phone: the setting for it, what it may cost, the sign on the bar, and the
// one time that he offers it. How such a conversation goes is in ../talk/call.js.
const path = require('path');
const { Call } = require('../talk/call');
const { Allowance } = require('../talk/allowance');
const { PER_MINUTE } = require('../talk/line');

const OFFER_AFTER = 5; // things asked by voice, so that they know him a little
const OFFER_QUIET = 10e3; // with nothing going on

const ON = /^(?:(?:please|bob|let's|can we|can you|could we|i want to|switch(?: over)? to|turn on|start|use|go to|do) )*(?:(?:a |the )?natural (?:conversations?|talking|mode)|(?:talk|speak|have a conversation|chat)(?: (?:to|with) (?:me|you))?(?: (?:more )?naturally| like (?:on the phone|a phone call|a real conversation)))(?: (?:on|please|bob|mode))*$/;
const OFF = /^(?:(?:please|bob|let's|can we|can you|switch(?: back)?(?: over)? to|turn on|use|go back to|back to) )*(?:the )?quick (?:conversations?|talking)(?: (?:please|mode|bob))*$|^(?:please )?(?:turn off|stop|end|no more) (?:the )?natural (?:conversations?|talking|mode)(?: please)?$/;
const LEFT = /^how (?:much|many minutes of|long)(?: (?:of )?(?:the )?)?(?: ?natural)? ?(?:conversation|talking)(?: time)? (?:is|are|do i have|do we have|have we got)(?: still)? ?left(?: (?:for )?today)?$/;
const READ_ON = /^(?:(?:ok|okay|yes|sure|and|please|bob) )*(?:go on|keep (?:going|reading)|carry on|continue(?: reading)?|read (?:on|more|the rest|it all|all of it|me the rest)|(?:tell me |what is |what's )?the rest)(?: please| bob)*$/;
const flat = (t) => t.toLowerCase().replace(/[‘’]/g, "'").replace(/[.,!?]+/g, ' ').replace(/\s+/g, ' ').trim();

const minutes = (n) => (n < 1.5 ? 'about a minute' : `about ${Math.round(n)} minutes`);
const cents = (usd) => `${Math.round(usd * 100)}¢`;

module.exports = (ctx) => {
  const { app, talk, agent, speaker, settings, windows, send, listen } = ctx;
  const allowance = new Allowance(path.join(app.getPath('userData'), 'talk.json'), () => Math.max(0.05, Number(settings.get('talkLimit')) || 1));
  const call = (talk.live = new Call({ talk, agent, speaker, settings, allowance }));

  call.on('cost', (usd, session) => talk.addCost(usd, true, null, 'call', session));
  call.on('show', (s) => send(windows().island, 'call', s));
  call.on('notice', ({ text, aloud }) => talk.active && talk.emit('caption', { kind: 'say', text, ...(aloud ? {} : { voice: '' }) }));
  talk.stt.on('lost', () => call.missed());
  listen(() => windows().capture, 'mic:firm', () => call.firm());
  listen(() => windows().capture, 'mic:hint', (on) => talk.active && !talk.muted && send(windows().island, 'soften', !!on));

  let key = settings.key(), how = settings.get('conversation');
  ctx.onSettings(() => {
    const now = settings.key();
    // However it was switched on: a line that was refused before is tried again, and he need not offer it any more.
    if (how !== (how = settings.get('conversation')) && how === 'natural') {
      call.denied = false;
      allowance.mark({ offered: true });
    }
    call.changed({ key: now !== key });
    key = now;
  });
  ctx.onQuit(() => call.quit());

  // --- by asking -------------------------------------------------------------------
  const prefer = (conversation) => talk.emit('prefer', { conversation });
  /** Why natural conversation can't be had now. @param voice the one that is being switched on along with it */
  function cannot({ voice = settings.get('voice') } = {}) {
    if (settings.sessionSaver) return 'I go the cheapest way today, so we talk in turns. Say “back to normal today” for natural conversation.';
    return voice !== 'natural' && settings.get('conversation') !== 'natural' ? 'That needs my natural voice. You can switch it on under Voice in the settings.' : '';
  }
  function natural() {
    const why = cannot();
    if (!settings.sessionSaver) allowance.mark({ offered: true });
    if (why) return why;
    if (settings.get('conversation') === 'natural') return 'We already talk that way. Just speak whenever you like, also while I do.';
    prefer('natural');
    return `Okay. From your next sentence on, just talk, also while I do. It’s ${cents(PER_MINUTE)} a minute while the line is open, and I stop at $${allowance.limit().toFixed(2)} a day.`;
  }
  talk.use({
    order: 46,
    match(text) {
      const t = flat(text);
      if (ON.test(t)) return { care: 'soon', run: async () => ({ answer: natural() }) };
      if (OFF.test(t)) return { care: 'soon', run: async () => (prefer('quick'), { answer: 'Okay, the quick way again.' }) };
      if (LEFT.test(t)) return { care: 'soon', run: async () => ({ answer: settings.get('conversation') === 'natural' ? `There’s ${minutes(allowance.minutes(call.running()))} left for today.` : 'We talk the quick way, so there’s nothing to run out.' }) };
      return null;
    },
  });

  // --- a long answer, of which he has only read the beginning -----------------------
  talk.use({ order: 12.01, match: (text, { wasAsked } = {}) => (!wasAsked && READ_ON.test(flat(text)) && talk.readOn?.({ look: true }) ? { care: 'soon', run: async () => talk.readOn() } : null) });
  listen(() => windows().island, 'island:readon', () => talk.readOn?.());

  // --- offered once ------------------------------------------------------------------
  let timer = null;
  const wanted = () => !settings.sessionSaver && !allowance.kept.offered && settings.get('conversation') === 'quick' && settings.get('voice') === 'natural' && !!settings.key();
  const free = () => talk.active && talk.state === 'ready' && !talk.muted && !(agent.running || agent.approval || talk.asked || talk.speaking || talk.busy > 0 || talk.held || agent.offered || speaker.talking());
  talk.on('asked', () => {
    clearTimeout(timer);
    if (!wanted() || speaker.mode() !== 'natural') return;
    allowance.mark({ asked: allowance.kept.asked + 1 });
    if (allowance.kept.asked >= OFFER_AFTER) later();
  });
  function later(tries = 6) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!wanted() || !talk.active) return;
      if (!free()) return tries > 0 ? later(tries - 1) : undefined;
      allowance.mark({ offered: true });
      talk.emit('caption', {
        kind: 'say', voice: '',
        text: `We could also talk like on the phone: you can cut in, and I answer right away. That costs ${cents(PER_MINUTE)} a minute while we talk, up to $${allowance.limit().toFixed(2)} a day. Would you like to try it?`,
        acts: [{ label: 'Try it', send: 'island:natural', data: true }, { label: 'No, thanks', send: 'island:natural', data: false }],
      });
    }, OFFER_QUIET);
    timer.unref?.();
  }
  listen(() => windows().island, 'island:natural', (yes) => {
    if (yes === true) talk.emit('caption', { kind: 'done', text: natural() });
  });

  return { call, allowance, cannot };
};
