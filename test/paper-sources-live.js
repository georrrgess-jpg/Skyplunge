'use strict';
// Which of the news sites behind the interests answer today: node test/paper-sources-live.js
// Asks each of them once, as Bob does for a paper. It is no part of the test suite, since that must not depend on the internet.
const { SOURCES } = require('../src/main/daily/sources'), { collect } = require('../src/main/daily/feeds');

(async () => {
  let good = 0;
  await Promise.all(SOURCES.map(async (s) => {
    const said = await collect(s.url, AbortSignal.timeout(20000)).then((all) => {
      if (!all.length) return 'nothing in it';
      const newest = Math.max(...all.map((x) => x.date || 0)), old = (Date.now() - newest) / 86400e3;
      if (newest && old > 14) return `its newest story is ${Math.round(old)} days old`;
      good++;
      return `ok, ${all.length} stories, ${all.filter((x) => x.picture).length} with a picture`;
    }, (e) => `NO: ${e.message}`);
    console.log(`${s.interest.padEnd(10)}${s.name.padEnd(34)}${said}`);
  }));
  console.log(`\n${good} of ${SOURCES.length} answer.`);
})();
