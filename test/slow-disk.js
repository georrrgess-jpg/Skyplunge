'use strict';
// Loaded before a program of the tests: a disk that takes its time to say what is in a folder, as on a busy PC.
const fs = require('node:fs'), { readdir } = fs.promises, ms = Number(process.env.BOB_SLOW_DISK) || 0;
fs.promises.readdir = async (...args) => {
  await new Promise((r) => setTimeout(r, ms));
  return readdir.apply(fs.promises, args);
};
