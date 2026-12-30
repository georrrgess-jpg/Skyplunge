'use strict';
// What of a project never leaves this PC, and what Bob never changes in it: files that hold keys, and keys that stand in the
// middle of ordinary code. ../memory/secrets.js is made for sentences and would blot half of a program that has the word
// "password" in it, so here only values count that are written out.
const path = require('path');

const GONE = '[left out]';
const FILES = [
  /^\.env(?:\..+)?$/i, /^(?:.+\.)?env\.(?:local|prod|production)$/i, /^id_(?:rsa|dsa|ecdsa|ed25519)(?:\..*)?$/i, /\.(?:pem|key|p12|pfx|jks|keystore|kdbx|ppk|asc|gpg|ovpn|tfvars|tfstate)$/i,
  /^\.(?:npmrc|netrc|pypirc|git-credentials|pgpass|htpasswd|dockercfg)$/i, /^_netrc$/i, /^(?:credentials?|secrets?)(?:\.\w+)?$/i, /^(?:service[-_]?account|client[-_]?secret|firebase-adminsdk).*\.json$/i,
];
const EXAMPLE = /\.(?:example|sample|template|dist|defaults?)$/i;
/** Whether this is a file of keys, by its name. An example of one, which is made to be shared, is none. */
const secretFile = (file) => {
  const name = path.basename(String(file).replace(/\\/g, '/')).replace(/[. ]+$/, ''); // Windows opens “.env.” as “.env”
 return !EXAMPLE.test(name) && FILES.some((re) => re.test(name));
};

const KEYS = /\b(?:(?:sk|pk|rk)[-_][-_A-Za-z0-9]{14,}|(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{14,}|github_pat_\w{14,}|glpat-[-\w]{14,}|xox[abeprs]-[-\w]{10,}|A[KS]IA[0-9A-Z]{16}|AIza[-_A-Za-z0-9]{20,}|npm_[A-Za-z0-9]{20,}|SG\.[-\w]{16,}\.[-\w]{16,}|eyJ[-_A-Za-z0-9]{8,}\.[-_A-Za-z0-9]{8,}\.[-_A-Za-z0-9]{8,})/g;
const PEM = /(-----BEGIN [A-Z0-9 ]{0,40}PRIVATE KEY(?: BLOCK)?-----)([^]*?)(-----END [A-Z0-9 ]{0,40}PRIVATE KEY(?: BLOCK)?-----|$)/g;
const LOGIN = /(\b[a-z][a-z0-9+.-]{1,20}:\/\/[^\s:/@"'`]{0,80}:)([^\s@/"'`]{1,200})(@)/gi; // https://user:pass@host
// The lengths are bounded, or a long line made for it would keep Bob busy for hours.
const NAME = '(?:pass(?:word|wd|phrase)?|pwd|secret|token|api[-_]?key|private[-_]?key|access[-_]?key|client[-_]?secret|auth[-_]?key|credentials?)';
const WRITTEN = new RegExp(`(["'\`]?\\b[\\w.-]{0,60}${NAME}\\w{0,60}["'\`]?\\s*(?::=|=>|[:=])\\s*)(["'\`])([^"'\`\\n]{4,400})\\2`, 'gi'); // apiKey: "…"
const PLAIN = new RegExp(`^([ \\t+-]*(?:export\\s+)?[A-Z][A-Z0-9_]{0,80}(?:PASS(?:WORD)?|SECRET|TOKEN|KEY)[A-Z0-9_]{0,80}\\s{0,20}=\\s{0,20})(?!["'\`]?(?:\\$|process\\.|os\\.|env\\b))([^\\s"'\`();{}]{6,})(\\s*)$`, 'gm'); // API_KEY=…
// What stands there is a word for the user, a name of a setting or a place where the real one goes.
const HARMLESS = /^(?:\$\{?|<|%|\{\{|your|xxx|\*{3}|changeme|example|test$|password$|secret$|token$)|\s|^[a-z]+(?:[-_.][a-z]+)*$|^(?:bearer|basic)$|^[A-Z][A-Z0-9_]*$/i;

/** The same text, with as many lines, without the keys in it. */
const hide = (text) => String(text)
  .replace(PEM, (_, a, body, z) => `${a}${body.replace(/[^\n]+/g, GONE)}${z}`)
  .replace(LOGIN, `$1${GONE}$3`)
  .replace(KEYS, GONE)
  .replace(WRITTEN, (all, before, q, value) => (HARMLESS.test(value) && !/\d.*\d/.test(value) ? all : `${before}${q}${GONE}${q}`))
  .replace(PLAIN, `$1${GONE}$3`);

module.exports = { secretFile, hide, GONE };
