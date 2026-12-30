'use strict';
// Opens a compressed recording with the real browser engine, which the logic tests can't have. Run by hand, on any system:
//   npx electron test/electron-sound.js [files]        (on Linux without a screen: xvfb-run -a npx electron --no-sandbox …)
const fs = require('fs');
const path = require('path');
const { app } = require('electron');
const { decode, drop } = require('../src/main/craft/music/decode');
const { study } = require('../src/main/craft/music/study');
const wav = require('../src/main/craft/music/wav');

app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const given = process.argv.slice(2).filter((f) => /\.\w+$/.test(f) && f !== __filename && !/electron-sound\.js$/.test(f)); let bad = 0;
  for (const file of given.length ? given : [path.join(__dirname, '../reports/90-music/trap.ogg')]) {
    try {
      const as = await decode(file), { channels, rate, seconds } = wav.read(as), loud = Math.max(...channels[0].subarray(0, rate * 5).map(Math.abs));
      drop(as);
      if (!(seconds > 1 && loud > 0.01) || fs.existsSync(as)) throw new Error(`${seconds} s, peak ${loud}`);
      console.log(`ok ${path.basename(file)}: ${seconds.toFixed(2)} s, ${channels.length} channels; ${(await study(file)).words.split('\n')[0]}`);
    } catch (e) { bad++; console.log(`not ok ${path.basename(file)}: ${e.message}`); }
  }
  app.exit(bad ? 1 : 0);
});
