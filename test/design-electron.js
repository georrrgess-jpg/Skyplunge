'use strict';
// The design desk in real Electron, as on the user's PC: a hidden page, transparent layers, a PDF, and no way out to the network.
//   xvfb-run -a node_modules/.bin/electron --no-sandbox test/design-electron.js FOLDER
const { app } = require('electron');
const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');

app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  try {
    const out = process.argv.at(-1), { make } = require('./designs-run'), stages = require('../src/main/craft/picture/stage'), png = require('../src/main/craft/picture/png');
    for (const n of ['11-wedding.txt', '03-thumbnail.txt', '02-coffee-logo.txt']) {
      const at = Date.now(), r = await make(n, path.join(out, n.slice(0, 2)), true);
      assert.deepEqual(r.wrong, []);
      assert.equal(r.local.findings.filter((f) => f.grave).length, 0, JSON.stringify(r.local.findings));
      console.log(`${n} ${Date.now() - at} ms ${r.made.files.map((f) => `${path.basename(f.path)} ${fs.statSync(f.path).size}`).join(', ')}`);
    }
    // Even a page with a script and an address in it, which the reader of the source would never let through.
    const heard = [], server = require('http').createServer((q, a) => { heard.push(q.url); a.end(); });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const stage = await stages.open();
    await stage.show(`<body style="background:#f00"><script>document.body.style.background='#0f0'</script><img src="http://127.0.0.1:${server.address().port}/x"><script src="http://127.0.0.1:${server.address().port}/y"></script>`, { w: 40, h: 40 });
    await new Promise((r) => setTimeout(r, 500));
    const { data } = png.decode(await stage.shot());
    console.log('pixel', [...data.subarray(39 * 4 * 40 + 156, 39 * 4 * 40 + 160)], 'asked for', heard);
    assert.deepEqual(heard, []);
    await stage.close();
    // And with the policy that every design carries, a script does not even begin.
    const { read, html } = require('../src/main/craft/picture/page'), { sizeOf } = require('../src/main/craft/picture/sizes'), d = read('<page ground="#ff0000">a</page>'), second = await stages.open();
    await second.show(html(d, d.pages[0], sizeOf('square')).replace('</body>', "<script>document.title='ran'</script></body>"), { w: 40, h: 40 });
    await new Promise((r) => setTimeout(r, 300));
    assert.notEqual(await second.ask('document.title'), 'ran');
    await second.close();
    console.log('all fine');
    app.exit(0);
  } catch (e) { console.error(e.stack); app.exit(1); }
});
