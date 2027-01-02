'use strict';
// How Chromium makes the patterns ready with which he understands what is said. There are some five thousand, each is
// looked at a few times for a sentence, and the sentences are short. Of itself Chromium makes each of them ready twice,
// first to try and then thoroughly for long texts, and that took longer than all the looking: two seconds of his start
// and thirty megabytes that were kept. So each is made once, and simply. A long text is searched a little slower for it.
// This comes before anything else is loaded, as what he keeps of his own files fits only the same settings.
const v8 = require('v8');

for (const flag of ['--no-regexp-tier-up', '--no-regexp-optimization']) v8.setFlagsFromString(flag);
