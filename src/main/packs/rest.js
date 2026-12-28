'use strict';
// `rest`: goes on with the lines that a failed step left undone, see steps/rest.js. A report says when there are some, so the
// instructions do not mention it. By the time a line gets here it has not been replaced by any, so nothing is left.
module.exports = {
  order: 11,
  ops: {
    rest: {
      quiet: true,
      parse: () => ({}),
      describe: () => '',
      run: async () => {
        throw new Error('nothing is left over from before; write the steps out');
      },
    },
  },
};
