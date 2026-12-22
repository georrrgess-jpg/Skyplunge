'use strict';
// Gives what Bob learns about doing jobs a place on disk.
const path = require('path');

module.exports = ({ app, agent }) => {
  agent.routines.load(path.join(app.getPath('userData'), 'routines.json'));
  return { routines: agent.routines };
};
