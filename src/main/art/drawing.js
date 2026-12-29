'use strict';
// The studio hears wishes immediately. Load the drawing vocabulary and
// shapes only for an actual drawing, never to decide who handles a sentence.
const compose = (...args) => require('./compose').compose(...args);
const alter = (...args) => require('./compose').alter(...args);
const paint = (...args) => require('./scene').paint(...args);
const count = (...args) => require('./scene').count(...args);
const guide = () => require('./scene').GUIDE;
module.exports = { compose, alter, paint, count, guide };
