'use strict';
// A text without its tables, code and links, so that only what is written in sentences is looked at. Its headings, points and
// paragraphs stay.
const toPlain = (text) => String(text || '').replace(/\r\n?/g, '\n').replace(/^[ \t]*(`{3,})[^]*?^[ \t]*\1[ \t]*$/gm, '').replace(/^[ \t]*\|.*\|[ \t]*$/gm, '').replace(/!\[[^\]]*\]\([^)\s]*\)/g, '').replace(/\[([^\]]+)\]\((?:https?:|mailto:)[^)\s]*\)/g, '$1').replace(/\n{3,}/g, '\n\n').trim();
module.exports = { toPlain };
