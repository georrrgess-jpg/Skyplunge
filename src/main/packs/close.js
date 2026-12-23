'use strict';
// `close`: a window goes for certain, with nothing to aim at.
const { findWindow } = require('../apps');
const { short } = require('../outline');
const closing = () => require('../closing');

const HERE = /^(?:(?:the|this|that|current|whole|front)\s+)*(?:window|app|application|program|one|it|this)?$/i;

module.exports = {
  order: 21,
  brief: 'close NAME             closes that window and checks that it is gone; "close window" the one in front. Never click a window\'s X',
  ops: {
    close: {
      hands: true,
      parse(rest) {
        const name = rest.trim().replace(/^["'“]|["'”]$/g, '');
        if (/^(?:the |this |current )?tabs?\b/i.test(name)) throw new Error('that is `tab close`, or `tab close NAME`');
        return { name: HERE.test(name) ? '' : name.replace(/^the /i, '').replace(/ (?:window|app)$/i, '') };
      },
      describe: ({ name }) => (name ? `Closing ${short(name, 34)}` : 'Closing the window'),
      async run(bob, { name }, { batch }) {
        const list = bob.input.listWindows(), w = name ? findWindow(list, name) : list.find((x) => x.front);
        if (!w) throw Object.assign(new Error(name ? `no open window is called "${name}"${list.length ? `; open are ${list.slice(0, 8).map((x) => `"${short(x.title, 40)}"`).join(', ')}` : ''}` : 'no window is in front'), { missing: true, waited: true });
        const r = await closing().shutWindow(bob, w, batch.signal);
        batch.notes.push(r.note);
      },
    },
  },
};
