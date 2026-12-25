'use strict';
// The jobs of ./crew-jobs-more.js: what somebody who paid for research, for several jobs at once and for work in Office
// programs would expect of each. ./crew-jobs.js runs the same with those on rough web pages, and counts.
const test = require('node:test');
const assert = require('node:assert/strict');

for (const [name, fn] of require('./crew-jobs-more')) test(name, async () => assert.ok(await fn()));
