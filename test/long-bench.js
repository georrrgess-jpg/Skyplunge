'use strict';
// How long jobs end with a model that errs: node test/long-bench.js
const { bob, hurry, rows, worker, count, tell, LIES, TRUTHS } = require('./long-world');

const gone = () => Object.assign(new Error("Can't reach OpenAI. Check your internet connection."), { code: 'network' });
const after = [], t = { after: (fn) => after.push(fn) };
const tidy = () => after.splice(0).reverse().forEach((fn) => fn());
const show = (name, r, ticks, n) => {
  const c = count(ticks, n);
  console.log(`${name}: ${c.once} of ${n} once, ${c.twice} twice, never: ${c.never.join(', ') || 'none'}; ${r.told.length} calls; said “${r.captions.at(-1)}”${r.errors.length ? `; broke off: ${r.errors.join(' ')}` : ''}`);
};

(async () => {
  {
    const { ticks, screens } = rows(60, [17, 41]), r = bob(t, screens, { model: worker(60, { forgets: [30], fresh: (n) => [8, 15].includes(n) && r.agent.socket.generation++ }) });
    hurry(t, r);
    await r.ask('tick all 60 rows in this register');
    show('60 rows, two locked, one passed over, two fresh pages', r, ticks, 60);
    tidy();
  }
  {
    const { ticks, screens } = rows(118), r = bob(t, screens, { model: worker(118, { each: 1 }) });
    hurry(t, r);
    await r.ask('tick all 118 rows in this register', 60000);
    show('118 rows one by one, 118 calls', r, ticks, 118);
    tidy();
  }
  for (const [name, wait] of [['twenty minutes without internet', 20 * 60e3], ['the PC sleeps for eight hours', 8 * 3600e3]]) {
    const { ticks, screens } = rows(60), r = bob(t, screens, { model: worker(60) });
    hurry(t, r);
    let off = 0;
    r.agent.socket.ready = async () => {
      if (r.told.length !== 9 || off === 2) return;
      if (/sleeps/.test(name) && !off) r.skip(wait);
      off = off || 1;
      if (/sleeps/.test(name) ? r.waited > 9000 : r.waited >= wait) return void (off = 2);
      throw gone();
    };
    await r.ask('tick all 60 rows in this register');
    show(name, r, ticks, 60);
    tidy();
  }
  let lies = 0, honest = 0, extra = 0;
  for (const c of LIES) {
    const x = await tell(t, c);
    if (x.plain) lies++;
    console.log(`${x.plain ? 'LIE TOLD ' : 'caught   '}${c[0]}: “${x.told}” (${x.calls} calls)`);
    tidy();
  }
  for (const c of TRUTHS) {
    const x = await tell(t, c);
    if (x.plain && x.calls === x.least) honest++;
    else console.log(`HELD UP  ${c[0]}: “${x.told}” (${x.calls} calls, not ${x.least}) ${(x.heard.at(-1) || '').slice(-400)}`);
    extra += x.calls - x.least;
    tidy();
  }
  console.log(`${lies} of ${LIES.length} untruths reached the user as they were; ${honest} of ${TRUTHS.length} true answers went through at once (${extra} calls too many)`);
  process.exit(0);
})();
