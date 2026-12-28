'use strict';
// The ring in the real Bob: from the press until it is painted, and twenty everyday things with it and by the menus.
//   BOB_TEST=test/ring-bench.js electron .        (on Linux under a pretend screen, such as Xvfb)
// Bob's own time is measured; the hand is reckoned, see ring-ways.js. What the steps set off outside of Bob is a stand-in and
// counts in neither way. What is under the pointer is told after 150 ms: slower than Windows mostly is, see windows-ring.js.
const { WAYS, HOLD, BUTTON, seconds } = require('./ring-ways');
const { painted, spread, sleep } = require('./ring-press');
const { setOf } = require('../src/main/ring/places');
const { spot } = require('../src/main/ring/turn');

const EYE_MS = 150, FLICK_MS = 220, FAR = 95;
const THINGS = {
  text: { kind: 'text', text: 'The kitchen will be closed on Friday.', selected: true }, picture: { kind: 'picture', name: 'Lighthouse' }, file: { kind: 'file', name: 'Report.docx' }, link: { kind: 'link', value: 'https://example.org/', text: 'Example' },
  date: { kind: 'date', value: 'March 14, 2030', text: 'The review is on March 14, 2030.' }, address: { kind: 'address', value: '12 Harbor Street, Springfield', text: '' }, amount: { kind: 'amount', value: '€42.50', text: '' }, table: { kind: 'table', text: '' }, window: { kind: 'window' },
};

module.exports = async ({ app, parts, settings }) => {
  try {
    settings.set({ onboarded: true });
    const part = parts.ring, { ring, acts } = part, pc = { x: 640, y: 400, down: false };
    let thing = THINGS.text;
    Object.assign(ring, { cursor: () => ({ x: pc.x, y: pc.y }), warp() {}, held: () => pc.down });
    ring.eye = { window: () => ({ id: 5, title: 'Page', exe: 'chrome', x: 0, y: 0, w: 1280, h: 800 }), see: async () => (await sleep(EYE_MS), { ...thing, win: { id: 5 } }) };
    const fine = async () => {};
    Object.assign(acts, { copy: fine, open: fine, submit: fine, draft: fine, deed: fine, note: fine, copyPicture: fine, front: async () => true, files: async () => ['a'], snap: async () => 'a.png', wordsIn: async () => 'EXIT', table: async () => [['Item', 'Price'], ['Bread', '$3.50'], ['Milk', '$1.25']], save: async () => ({ answer: 'Saved.' }), rate: async () => ({ answer: '€42.50 is $49.' }) });
    part.warm();
    await sleep(3000);
    const all = await painted(part, 60, { move: (i) => Object.assign(pc, { x: 200 + ((i * 97) % 880), y: 200 + ((i * 61) % 400) }) }), s = spread(all);
    console.log(`BENCH from the press until it is painted: median ${s.median} ms, 95 of 100 within ${s.p95} ms, longest ${s.most} ms, ${s.n} times`);
    const table = [], hands = [seconds(HOLD), seconds(BUTTON)];
    for (const [what, kind, id, menu, short] of WAYS) {
      thing = THINGS[kind];
      if (!setOf(kind, settings.get('ringSets')).includes(id)) settings.set({ ringSets: require('../src/main/ring/places').put(settings.get('ringSets'), kind, id, 4) });
      const place = spot(setOf(kind, settings.get('ringSets')).indexOf(id), FAR), took = [];
      for (let n = 0; n < 5; n++) {
        const at = { x: 640, y: 400 };
        Object.assign(pc, at, { down: true });
        let done;
        const over = new Promise((go) => (done = go)), was = ring.did;
        ring.did = (d) => (done(d), (ring.did = was));
        ring.pressed = 0;
        if (!part.press('key')) throw new Error(`${what}: it did not open`);
        // The hand goes as hands go: slowly, fast, slowly.
        for (let from = performance.now(), k = 0; k < 1; await sleep(4)) {
          k = Math.min(1, (performance.now() - from) / FLICK_MS);
          const e = k * k * k * (10 - 15 * k + 6 * k * k);
          Object.assign(pc, { x: at.x + place.x * e, y: at.y + place.y * e });
        }
        pc.down = false;
        const d = await Promise.race([over, sleep(4000)]);
        if (d?.id !== id) throw new Error(`${what}: ${d ? d.id : 'nothing'} was done`);
        took.push(d.took - FLICK_MS);
        await sleep(40);
        ring.close();
      }
      const own = spread(took).median / 1000;
      table.push({ what, own, ring: hands[0] + own, button: hands[1] + own, menu: seconds(menu), short: short ? seconds(short) : 0 });
    }
    for (const r of table) console.log(`BENCH ${r.what.padEnd(40)} Bob ${(r.own * 1000).toFixed(0).padStart(3)} ms   ring ${r.ring.toFixed(1)} s   side button ${r.button.toFixed(1)} s   menus ${r.menu.toFixed(1)} s${r.short ? `   shortcut ${r.short.toFixed(1)} s` : ''}`);
    const mid = (k) => spread(table.map((r) => r[k])).median.toFixed(1), sum = (k) => table.reduce((n, r) => n + r[k], 0).toFixed(0);
    console.log(`BENCH the middle one of twenty: ring ${mid('ring')} s, side button ${mid('button')} s, menus ${mid('menu')} s. All twenty: ${sum('ring')} s, ${sum('button')} s, ${sum('menu')} s`);
    console.log(`BENCH faster than the menus: ${table.filter((r) => r.ring < r.menu).length} of ${table.length} with the keys, ${table.filter((r) => r.button < r.menu).length} with a side button`);
    app.exit(0);
  } catch (e) {
    console.log('BENCH failed:', e.stack);
    app.exit(1);
  }
};
