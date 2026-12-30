// The voice entry stays small. No itinerary is loaded at start on a PC without trips.
'use strict';
const { voice, page } = require('../daily/common');
const path = require('node:path');
const fs = require('node:fs');
module.exports = (ctx, deps) => {
  const { talk } = ctx;
  let loaded, first;
  const keeper = () => loaded ||= require('../trips/keeper').keeper(ctx, deps);
  const actions = ['view', 'parse', 'file', 'search', 'import', 'save', 'load', 'watch', 'follow', 'check', 'quote', 'delete', 'cancel'];
  const visit = page(ctx, 'trips', Object.fromEntries(actions.map((op) => [op, (data, check) => keeper().act(op, data, check)])),
    () => loaded?.close());
  voice(talk, 'trips', {
    order: 6.85, brief: 'show a trip or the travel plan for a day',
    match(text, info = {}) {
      if (info.wasAsked || info.practice || info.direct === null || !/\b(?:trips?|itinerary|travel|journey|plan|flight|hotel|ticket|train)\b/i.test(text)) return;
      if (!require('../trips/plan').command(text)) return;
      return { care: 'certain', run() {
        try {
          const answer = keeper().spoken(text);
          // The private caption includes times. Neither booking codes nor trip details are sent for speech.
          talk.emit('local-caption', { kind: 'done', text: answer, read: info.direct === 'spoken' });
          return true;
        } catch { return { answer: 'Open Trip Keeper outside private mode to check your plan.', voice: '' }; }
      } };
    },
  });
  const exists = () => fs.existsSync(path.join(ctx.app.getPath('userData'), 'trips-private.json'));
  function resume() {
    first = setTimeout(() => {
      if (!exists()) return;
      try { keeper().poll().catch(() => {}); } catch {}
    }, 30000);
    first.unref?.();
  }
  function stop() {
    clearTimeout(first);
    visit.close();
    loaded?.stop();
    loaded = undefined;
  }
  resume();
  talk.on('account-changed', () => { stop(); resume(); });
  talk.on('stopped', () => loaded?.close());
  ctx.onQuit?.(stop);
  return { list: () => loaded || exists() ? keeper().list() : [], drop: (id) => keeper().drop(id) };
};
