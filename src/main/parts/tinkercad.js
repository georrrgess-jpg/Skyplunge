'use strict';
// Lets the line `tinker` in ../packs/tinkercad.js know what Bob has made last, so that it can be built again in Tinkercad.
const pack = require('../packs/tinkercad');

module.exports = (ctx) => {
  pack.last = (tool) => (ctx.parts.craft?.list?.() || []).filter((p) => p.tool === tool).sort((a, b) => b.at - a.at)[0] || null;
  return {};
};
