'use strict';
// Whether a file is right before it is handed over, found out on this PC and without a model. check(name, text, { files })
// picks the checker by the name and gives lines like "line 4: what is wrong, and what to write instead". It says nothing
// where it is not sure: a wrong alarm sends a right file back. "Better:" is advice only, "Careful:" is about lost data.
const { at, shift, filesOf, tidy } = require('./common');
const json = require('./json');
const html = require('./html');
const css = require('./css');
const js = require('./js');
const yaml = require('./yaml');
const ci = require('./ci');
const compose = require('./compose');
const dockerfile = require('./dockerfile');
const cron = require('./cron');
const regex = require('./regex');
const sql = require('./sql');
const vscode = require('./vscode');
const others = require('./others');

const KINDS = [ // the first that fits
  [/(^|\/)package\.json$/i, 'package'],
  [/(^|\/)(\.vscode\/)?(launch|tasks)\.json$|(^|\/)\.vscode\/(settings|extensions)\.json$/i, 'vscode'],
  [/(^|\/)\.gitlab-ci[^/]*\.ya?ml$|(^|\/)\.github\/workflows\/[^/]+\.ya?ml$/i, 'ci'],
  [/(^|\/)(docker-)?compose[^/]*\.ya?ml$/i, 'compose'],
  [/(^|\/)(dockerfile|containerfile)([.-](?![\w.-]*\.?(?:js|ts|py|md|json|txt|sh|template|tmpl|j2|erb)$)[\w.-]+)?$|\.dockerfile$/i, 'dockerfile'],
  [/(^|\/)crontab$|\.(cron|crontab)$|(^|\/)cron\.d\/[^/]+$/i, 'cron'],
  [/(^|\/)requirements[^/]*\.txt$/i, 'requirements'],
  [/(^|\/)\.(git|docker|npm|prettier|eslint)ignore$/i, 'gitignore'],
  [/(^|\/)\.env(\.[\w.-]+)?$|\.env$/i, 'env'],
  [/\.(json|jsonc|webmanifest|geojson|code-workspace)$|(^|\/)\.(eslintrc|babelrc|swcrc|jshintrc|prettierrc\.json)$/i, 'json'],
  [/\.(html?|xhtml)$/i, 'html'], [/\.css$/i, 'css'], [/\.[cm]?js$/i, 'js'], [/\.ya?ml$/i, 'yaml'], [/\.sql$/i, 'sql'], [/\.toml$/i, 'toml'], [/\.(ini|cfg|editorconfig)$/i, 'ini'], [/\.(md|markdown)$/i, 'markdown'],
];
const kindOf = (name) => { const n = String(name || '').replace(/\\/g, '/'); return KINDS.find(([re]) => re.test(n))?.[1] || ''; };

/** Ids that a script looks for, but that stand nowhere else in any file: the button that does nothing. */
function lostIds(list, all, page = '') {
  if (!list.length || !all || [...all.values()].some((t) => t === null)) return [];
  const pages = [...all].filter(([n]) => /\.html?$/i.test(n)).map(([, t]) => t).concat(page);
  if (!pages.join('')) return [];
  const every = [...all.values(), page].join('\n').replace(/getElementById\(\s*(['"`])[\w-]+\1\s*\)|querySelector\(\s*(['"`])#[\w-]+\2\s*\)/g, ' '), told = new Set();
  const made = /\bid\s*=\s*\\?["'`]?[^\s>"'`]*(\$\{|["'`]\s*\+)|\.id\s*=\s*[^'"\s]|setAttribute\(\s*['"]id['"]\s*,\s*[^'"\s]/.test(every); // ids that are put together
  return list.filter((w) => { if (told.has(w.id) || new RegExp(`(?<![\\w-])${w.id}(?![\\w-])`).test(every) || made) return false; told.add(w.id); return true; })
    .map((w) => at(w.line, `The script looks for the id "${w.id}", but nothing on the page has it. Give it to the right element, or change the name here.`));
}

const CHECK = {
  json: (t, o) => json.check(t, o),
  package: (t, o) => others.packageJson(t, o),
  vscode: (t, o) => vscode.check(t, o),
  html(t, o) {
    const read = html.tokens(t), out = [...html.check(t, o)], all = filesOf(o.files);
    if (/\{\{|\{%|<%|<\?(php|=)/.test(t.replace(/<(script|style)\b[^]*?<\/\1/gi, ''))) return out;
    for (const p of html.pieces(t, read)) {
      const by = p.line - 1;
      // Styles and scripts of one page see each other, so each piece is told about the whole page.
      if (p.kind === 'css') out.push(...shift(css.check(p.text, { ...o, files: all ? new Map([...all, [tidy(o.name), t]]) : new Map([[tidy(o.name), t], ...(html.refs(t, read).some((r) => /^(style|script|module)$/.test(r.how)) ? [['?', null]] : [])]) }).filter((x) => all || !/ is not there\. Write it too/.test(x)), by));
      else if (p.kind === 'json') out.push(...shift(json.check(p.text, { name: '' }), by));
      else { out.push(...shift(js.check(p.text, { ...o, module: p.kind === 'module' }), by)); out.push(...shift(lostIds(js.idsWanted(p.text), all || (html.refs(t, read).some((r) => /script|module/.test(r.how)) ? null : new Map([[tidy(o.name), t]])), t), by)); }
    }
    return out;
  },
  css: (t, o) => css.check(t, o),
  js(t, o) { const all = filesOf(o.files); return [...js.check(t, o), ...lostIds(js.idsWanted(t), all && new Map([...all, [tidy(o.name), t]]))]; },
  yaml: (t) => yaml.check(t),
  ci: (t, o) => ci.check(t, o),
  compose: (t, o) => compose.check(t, o),
  dockerfile: (t, o) => dockerfile.check(t, o),
  cron: (t, o) => cron.check(t, o),
  sql: (t, o) => sql.check(t, o),
  toml: (t) => others.toml(t), ini: (t) => others.ini(t), env: (t) => others.env(t), requirements: (t) => others.requirements(t), gitignore: (t) => others.gitignore(t), markdown: (t, o) => others.markdown(t, o),
};
const MOST = 2000000; // letters; a file beyond that was not written by hand

/**
 * @param name the file with its folders  @param text what stands in it
 * @param o { files: names, or { name: text }, or a Map of all files that belong to it; dialect: for SQL }
 * @returns ['line 4: …'], in the order of the lines; [] when all is well or the kind is not known
 */
function check(name, text, o = {}) {
  const kind = kindOf(name), run = Object.hasOwn(CHECK, kind) && CHECK[kind];
  if (!run || typeof text !== 'string' || text.length > MOST) return [];
  try {
    const n = (s) => Number(/^line (\d+)/.exec(s)?.[1]) || 0;
    return [...new Set(run(text, { ...o, name: String(name).replace(/\\/g, '/') }))].map((s, i) => [s, i]).sort((a, b) => n(a[0]) - n(b[0]) || a[1] - b[1]).map(([s]) => s).slice(0, 40);
  } catch { return []; } // a checker that stumbles has nothing to say
}

module.exports = { check, kindOf, json, html, css, js, yaml, ci, compose, dockerfile, cron, regex, sql, vscode, others };
