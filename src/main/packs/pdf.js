'use strict';
// What else `kit` can do with a PDF: lines for the model of their own, since most work with files needs none of them.
// The command itself is in toolkit.js. What needs a look or a yes opens on the page of ../parts/pdf.js, and nothing is signed from here.
module.exports = {
  order: 64.6,
  when: /\bpdfs?\b.*\b(?:sign|signature|black|redact|fill|chang|replac|edit|word|docx|straight|crooked|search|stamp|hidden|author)|\b(?:sign|signature|black|redact|fill|chang|replac|edit|convert|straight|crooked|search|stamp|hidden|author)\w*\b.*\b(?:pdfs?|scans?|contract|lease)\b/i,
  section: `# PDFs
kit edit FILE => sign   or black out my address, change Monday to Friday, fill in, or nothing: opens the PDF in Bob's window, where they look and decide. Say that it is open, not that it is done
kit convert FILE => docx. kit straighten FILE: crooked scans. kit searchable FILE: words of scans`,
  ops: {},
};
