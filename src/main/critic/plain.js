'use strict';
// A text without its tables, code and links, so that only what is written in sentences is looked at. Its headings, points and
// paragraphs stay.
const { fenced } = require('./fenced');

const toPlain = (text) => fenced(String(text || '').replace(/\r\n?/g, '\n'), () => '').replace(/^[ \t]*\|.*\|[ \t]*$/gm, '').replace(/!\[[^\]]*\]\([^)\s]*\)/g, '').replace(/\[([^\]]{1,500})\]\((?:https?:|mailto:)[^)\s]*\)/g, '$1').replace(/\n{3,}/g, '\n\n').trim();
module.exports = { toPlain };
