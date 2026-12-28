'use strict';
// Two markings of each text in marks-texts.js, made before the first line of the chooser was written and not changed since.
// Honestly: NOT by two people. The same AI read every text twice, once as somebody in a hurry who wants the gist (a), once
// as somebody who has to decide or sign and looks for what binds, costs or speaks against it (b). Real readers may differ more.
// The numbers are those of src/main/marker/sentences.js; `of` is how many there are, so that a changed cut is noticed.
module.exports = {
  // articles
  kanban: { of: 46, a: [3, 16, 26, 28], b: [3, 18, 26, 28, 36] },
  purchase: { of: 42, a: [1, 14, 16, 17], b: [1, 6, 14, 17, 39, 42] },
  child: { of: 29, a: [2, 6, 14, 21], b: [1, 14, 22, 23] },
  court: { of: 34, a: [8, 9, 18, 31], b: [8, 14, 27, 31] },
  compliance: { of: 39, a: [5, 8, 13, 22, 29], b: [5, 8, 13, 14, 35] },
  mobile: { of: 30, a: [2, 13, 20, 29], b: [2, 13, 17, 20, 30] },
  login: { of: 29, a: [3, 10, 12, 22], b: [3, 14, 22, 25, 28] },
  https: { of: 36, a: [5, 10, 11, 19], b: [8, 10, 11, 29, 32] },
  small: { of: 44, a: [6, 27, 28, 39], b: [10, 28, 39, 40, 42] },
  crime: { of: 36, a: [2, 5, 8, 23], b: [2, 7, 21, 23, 24, 27] },
  // contracts
  cloud: { of: 46, a: [4, 16, 21, 34], b: [4, 11, 16, 27, 29] },
  uptime: { of: 42, a: [4, 16, 20, 33, 36], b: [18, 20, 30, 33, 36] },
  nda: { of: 38, a: [11, 12, 24, 25], b: [5, 12, 24, 25, 37] },
  data: { of: 35, a: [3, 9, 21, 33], b: [3, 10, 12, 18, 33] },
  design: { of: 50, a: [5, 10, 19, 35], b: [10, 19, 20, 42, 49] },
  partner: { of: 48, a: [3, 6, 40, 43], b: [7, 13, 40, 43, 47] },
  license: { of: 43, a: [5, 16, 22, 39], b: [8, 16, 22, 34, 39] },
  services: { of: 53, a: [17, 21, 31, 48], b: [15, 17, 21, 31, 49] },
  terms: { of: 50, a: [10, 15, 20, 45], b: [15, 16, 17, 33, 45] },
  personal: { of: 33, a: [3, 6, 11, 21], b: [6, 11, 14, 21, 28] },
  // papers
  ripser: { of: 33, a: [4, 6, 9], b: [8, 9, 11, 25] },
  yellowbrick: { of: 35, a: [8, 10, 11], b: [8, 9, 10, 18, 20] },
  arviz: { of: 39, a: [5, 17, 22], b: [5, 12, 17, 22, 32] },
  momepy: { of: 24, a: [7, 9, 11], b: [6, 7, 10, 20] },
  pooch: { of: 31, a: [10, 11, 12, 17], b: [8, 11, 12, 24, 29, 30] },
  bids: { of: 26, a: [2, 10, 11, 15], b: [10, 11, 13, 14, 15] },
  mlr: { of: 32, a: [2, 4, 13], b: [2, 4, 14, 17, 30] },
  correlation: { of: 37, a: [3, 4, 32], b: [3, 4, 27, 32] },
  altair: { of: 24, a: [2, 5, 11], b: [2, 5, 9, 12] },
  pyvista: { of: 24, a: [5, 6, 7], b: [3, 6, 10, 17] },
};
