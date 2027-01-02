'use strict';
// How a text reads: its level, its dialect, how its sentences are built, and whether its facts are still those of the
// text before. The model writes, the PC measures, and this is where it does. Nothing here asks a model or knows of Bob's
// other parts: the rewriter, the live typing, the card and the page all ask this one. See docs/100/DESIGN-wording.md, 4.1.
const lists = require('./lists');
const { read, deceives, PROGRAMS } = require('./read');
const { spans } = require('./spans');
const { level, against, moved } = require('./levels');
const { dialect, swap } = require('./dialects');
const { faults } = require('./sentences');
const { facts } = require('./facts');
const { judge, brief, tells, restore, keptOf } = require('./judge');

module.exports = { ...lists, PROGRAMS, read, deceives, spans, level, against, moved, dialect, swap, faults, facts, restore, judge, brief, tells, keptOf };
