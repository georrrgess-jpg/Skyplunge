'use strict';
// Where the camera goes when they want more of an explanation, see renderer/canvas-camera.js: into a part of the picture,
// beside it, or a step back. And what is known here of a part already, so that nobody has to be asked for it.
const { inside } = require('./inside');

const HOW = { deeper: 'in', why: 'in', steps: 'in', exam: 'in', example: 'beside', compare: 'beside', analogy: 'beside', whatif: 'beside', simpler: 'up', lost: 'up', another: 'up', on: 'on' };

/** @param o { name: the part, i: the scene or -1, about, title: of what they are looking at, ids: of the items that are the part }
 *  @returns { how, ids, name, title, key: the same wish has the same one } */
function wayOf(kind, { name = '', i = -1, about = '', title = '', ids = [] } = {}) {
  return { how: HOW[kind] || 'in', ids: (ids || []).filter((id) => /^(?:n:|figure|l:)/.test(id)).slice(0, 12), name, title, key: [kind, name.toLowerCase(), name ? '' : i, String(about).toLowerCase()].join('|') };
}
/** What is told and drawn here already. @returns { title, lines } or null */
const readyFor = (kind, name, { fine = false, ...story } = {}) => (kind === 'deeper' && name && !fine ? inside(name, story) : null);

module.exports = { wayOf, readyFor };
