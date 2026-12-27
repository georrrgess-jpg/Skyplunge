'use strict';
// Offline recognition with every listening part on the same pretend PC as heard-bench.
// Run node test/crew-routing-bench.js before and after a change. No requests are executed.
require('./own-home');
const { bench, RIGHT } = require('./heard-bench');

async function measure() {
  const after = [];
  try {
    const { talk } = await bench({ after: (fn) => after.push(fn) });
    const lines = RIGHT();
    for (const line of lines.slice(0, 120)) talk.heardAs(line);
    let passes = 0, brief = 0;
    const { skillsFor } = talk;
    talk.skillsFor = function* (text, options) {
      passes++;
      if (options?.brief) brief++;
      yield* skillsFor.call(this, text, options);
    };
    const times = [];
    for (const line of lines) {
      const from = performance.now();
      talk.heardAs(line);
      times.push(performance.now() - from);
    }
    times.sort((a, b) => a - b);
    const total = times.reduce((sum, n) => sum + n, 0);
    console.log(`${lines.length} sentences, ${passes} skill scans including ${brief} brief scans`);
    console.log(`Recognition only, ${Math.round(total)} ms total, ${times[Math.floor(times.length * 0.95)].toFixed(2)} ms at p95`);
    // A final dispatch tries the skills even when recognition already found a shortcut.
    const everyday = require('./corpus/everyday.json');
    passes = brief = 0;
    const start = performance.now();
    for (const [text] of everyday) talk.skillFor(text);
    console.log(`${everyday.length} everyday requests, ${passes} skill scans including ${brief} brief scans, ${Math.round(performance.now() - start)} ms for skill matching only`);
  } finally {
    for (const fn of after) await fn();
  }
}

measure().then(() => process.exit(0), (e) => (console.error(e), process.exit(1)));
