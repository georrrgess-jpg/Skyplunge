'use strict';
// The commands of the hand that works in windows behind the user's own, one on each line of its reply.
const { parse, OPS, withRest, need } = require('../web/commands');
const office = require('../packs/office');
const photoshop = require('../packs/photoshop');
const disk = require('../undo/disk');

const unescape = (s) => s.replace(/\\(n|t|\\)/g, (_, c) => (c === 'n' ? '\n' : c === 't' ? '\t' : '\\'));
const bare = (s) => s.replace(/^["“]([^]*)["”]$/, '$1').trim();
const inside = (name) => (rest) => ({ op: 'office', name, cmd: office.ops[name].parse(rest, unescape) });

const COMMANDS = {
  windows: () => ({}),
  use: (rest) => ({ title: bare(need(rest, 'use')) }),
  open: (rest) => ({ target: bare(need(rest, 'open')) }),
  click: OPS.click,
  fill: (rest) => {
    const { n, text } = withRest(rest, 'fill');
    return { n, text: unescape(text.replace(/^[“"]([^]*)[”"]$/, '$1')) };
  },
  choose: OPS.choose,
  scroll: OPS.scroll,
  more: OPS.more, read: OPS.read, find: OPS.find, wait: OPS.wait, picture: OPS.picture, note: OPS.note, user: OPS.user,
  close: () => ({}),
  word: inside('word'), excel: inside('excel'), slides: inside('slides'), outlook: inside('outlook'),
  photoshop: (rest) => ({ op: 'office', name: 'photoshop', cmd: photoshop.ops.photoshop.parse(rest, unescape) }),
  disk: (rest) => ({ cmd: disk.parse(rest, unescape) }),
  craft: (rest) => {
    const m = /^\s*([\w-]{2,24})\s*:\s*([^]{3,})$/.exec(rest);
    if (!m) throw new Error('craft needs a tool, a colon and what is wanted');
    return { tool: m[1].toLowerCase(), text: m[2].trim().slice(0, 2000) };
  },
};
const ENDS = new Set(['done', 'hands']);

module.exports = { parse: (reply) => parse(reply, COMMANDS, ENDS) };
