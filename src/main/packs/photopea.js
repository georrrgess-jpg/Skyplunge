'use strict';
// Opens Photopea ready to work: with an empty picture of the right size, or a picture from the web. A file of the user's own
// goes in only by the open dialog and after a yes, since Photopea is a web page, see ../craft/picture/photopea.js.
const { late } = require('../late');
const photopea = late(() => require('../craft/picture/photopea'));
const { FILE } = require('../craft/picture/files');
const { Aborted } = require('../input');

const LOCAL = /^file\s+"?(.+?)"?$/i;

module.exports = {
  order: 74,
  when: /\bphoto ?pea\b/i,
  section: `photopea new 1080x1350 | text "Sale" size=120 color=#cc2200 at=top   opens Photopea in the browser with an empty picture; also a size by name (new story). Or photopea open https://…/a.png for a picture on the web. After | come first steps: resize, crop, canvas, rotate, flip, text; all else you do in its window.
photopea file "C:\\…\\a.jpg"   for a file on their PC: asks them, opens Photopea; then ctrl+o there and choose the file yourself.`,
  ops: {
    photopea: {
      quiet: true,
      parse(rest) {
        const said = rest.trim(), local = LOCAL.exec(said);
        if (local) { if (!FILE.test(local[1])) throw new Error('photopea file needs the whole path of a file'); return { local: local[1], url: photopea.home() }; }
        // A | within quotes belongs to the words.
        const wish = photopea.read(said.replace(/"[^"]*"|\s*\|\s*/g, (m) => (m[0] === '"' ? m : '\n')));
        return { url: photopea.address(wish), files: wish.files };
      },
      describe: () => 'Opening Photopea',
      run: async (agent, { url, local, files = [] }, { batch, signal = batch.signal }) => {
        // Photopea fetches them, so their addresses can carry something away as much as one that is opened.
        for (const target of files) await agent.carries?.({ op: 'open', target }, signal);
        if (local) {
          const question = `Open “${local.split(/[\\/]/).pop()}” in Photopea? It’s a web page that works on your PC; it says that opened files never leave it.`;
          const { yes, why } = await agent.consent(question);
          if (batch.signal?.aborted) throw new Aborted();
          if (!yes) return batch.deny(question, why);
        }
        await agent.openUrl(url);
        batch.opened = true;
        batch.notes.push(local ? `Photopea is opening. Once it is there: ctrl+o, then ${local} in the dialog.` : 'Photopea is opening. If a picture from the web stays away, its site does not let other pages fetch it.');
      },
    },
  },
};
