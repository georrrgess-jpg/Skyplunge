'use strict';
// CSS without a browser: braces, a forgotten semicolon that swallows the next line, a property written wrongly, a variable
// that nobody sets, and the files it asks for. What a browser would skip without a word is found here.
const { at, liner, near, filesOf, target, there } = require('./common');

const KNOWN = new Set(`accent-color align-content align-items align-self alignment-baseline all anchor-name anchor-scope animation animation-composition animation-delay
animation-direction animation-duration animation-fill-mode animation-iteration-count animation-name animation-play-state animation-range
animation-range-end animation-range-start animation-timeline animation-timing-function animation-trigger app-region appearance aspect-ratio azimuth
backdrop-filter backface-visibility background background-attachment background-blend-mode background-clip background-color background-image
background-origin background-position background-position-x background-position-y background-repeat background-size baseline-shift baseline-source
behavior block-size border border-block border-block-color border-block-end border-block-end-color border-block-end-style border-block-end-width
border-block-start border-block-start-color border-block-start-style border-block-start-width border-block-style border-block-width border-bottom
border-bottom-color border-bottom-left-radius border-bottom-right-radius border-bottom-style border-bottom-width border-collapse border-color
border-end-end-radius border-end-start-radius border-image border-image-outset border-image-repeat border-image-slice border-image-source
border-image-width border-inline border-inline-color border-inline-end border-inline-end-color border-inline-end-style border-inline-end-width
border-inline-start border-inline-start-color border-inline-start-style border-inline-start-width border-inline-style border-inline-width border-left
border-left-color border-left-style border-left-width border-radius border-right border-right-color border-right-style border-right-width border-shape
border-spacing border-start-end-radius border-start-start-radius border-style border-top border-top-color border-top-left-radius
border-top-right-radius border-top-style border-top-width border-width bottom box-decoration-break box-flex box-shadow box-sizing break-after
break-before break-inside buffered-rendering caption-side caret-animation caret-color caret-shape clear clip clip-path clip-rule color
color-interpolation color-interpolation-filters color-profile color-rendering color-scheme column-count column-fill column-gap column-height
column-rule column-rule-break column-rule-color column-rule-inset column-rule-inset-cap column-rule-inset-cap-end column-rule-inset-cap-start
column-rule-inset-end column-rule-inset-junction column-rule-inset-junction-end column-rule-inset-junction-start column-rule-inset-start
column-rule-style column-rule-visibility-items column-rule-width column-span column-width column-wrap columns composes contain
contain-intrinsic-block-size contain-intrinsic-height contain-intrinsic-inline-size contain-intrinsic-size contain-intrinsic-width container
container-name container-type content content-visibility corner-block-end-shape corner-block-start-shape corner-bottom-left-shape
corner-bottom-right-shape corner-bottom-shape corner-end-end-shape corner-end-start-shape corner-inline-end-shape corner-inline-start-shape
corner-left-shape corner-right-shape corner-shape corner-start-end-shape corner-start-start-shape corner-top-left-shape corner-top-right-shape
corner-top-shape counter-increment counter-reset counter-set cue cursor cx cy d direction display dominant-baseline dynamic-range-limit elevation
empty-cells enable-background field-sizing fill fill-opacity fill-rule filter flex flex-basis flex-direction flex-flow flex-grow flex-line-count
flex-shrink flex-wrap float flood-color flood-opacity font font-family font-feature-settings font-kerning font-language-override font-optical-sizing
font-palette font-size font-size-adjust font-smooth font-stretch font-style font-synthesis font-synthesis-small-caps font-synthesis-style
font-synthesis-weight font-variant font-variant-alternates font-variant-caps font-variant-east-asian font-variant-emoji font-variant-ligatures
font-variant-numeric font-variant-position font-variation-settings font-weight forced-color-adjust frame-sizing gap grid grid-area grid-auto-columns
grid-auto-flow grid-auto-rows grid-column grid-column-end grid-column-gap grid-column-start grid-gap grid-row grid-row-end grid-row-gap grid-row-start
grid-template grid-template-areas grid-template-columns grid-template-rows hanging-punctuation height hyphenate-character hyphenate-limit-chars
hyphens image-orientation image-rendering initial-letter inline-size inset inset-block inset-block-end inset-block-start inset-inline inset-inline-end
inset-inline-start interactivity interest-delay interest-delay-end interest-delay-start interpolate-size isolation justify-content justify-items
justify-self kerning left letter-spacing lighting-color line-break line-clamp line-height list-style list-style-image list-style-position
list-style-type margin margin-block margin-block-end margin-block-start margin-bottom margin-inline margin-inline-end margin-inline-start margin-left
margin-right margin-top margin-trim marker marker-end marker-mid marker-start mask mask-border mask-border-outset mask-border-repeat mask-border-slice
mask-border-source mask-border-width mask-clip mask-composite mask-image mask-mode mask-origin mask-position mask-repeat mask-size mask-type
math-depth math-shift math-style max-block-size max-height max-inline-size max-width min-block-size min-height min-inline-size min-width
mix-blend-mode object-fit object-position object-view-box offset offset-anchor offset-distance offset-path offset-position offset-rotate opacity order
orphans outline outline-color outline-offset outline-style outline-width overflow overflow-anchor overflow-block overflow-clip-margin overflow-inline
overflow-wrap overflow-x overflow-y overlay overscroll-behavior overscroll-behavior-block overscroll-behavior-inline overscroll-behavior-x
overscroll-behavior-y padding padding-block padding-block-end padding-block-start padding-bottom padding-inline padding-inline-end
padding-inline-start padding-left padding-right padding-top page page-break-after page-break-before page-break-inside page-margin-safety
page-orientation page-policy paint-order pause perspective perspective-origin pitch place-content place-items place-self pointer-events position
position-anchor position-area position-try position-try-fallbacks position-try-order position-visibility print-color-adjust quotes r reading-flow
reading-order resize richness right rotate row-gap row-rule row-rule-break row-rule-color row-rule-inset row-rule-inset-cap row-rule-inset-cap-end
row-rule-inset-cap-start row-rule-inset-end row-rule-inset-junction row-rule-inset-junction-end row-rule-inset-junction-start row-rule-inset-start
row-rule-style row-rule-visibility-items row-rule-width ruby-align ruby-overhang ruby-position rule rule-break rule-color rule-inset rule-inset-cap
rule-inset-end rule-inset-junction rule-inset-start rule-overlap rule-style rule-visibility-items rule-width rx ry scale scroll-axis-lock
scroll-behavior scroll-initial-target scroll-margin scroll-margin-block scroll-margin-block-end scroll-margin-block-start scroll-margin-bottom
scroll-margin-inline scroll-margin-inline-end scroll-margin-inline-start scroll-margin-left scroll-margin-right scroll-margin-top scroll-marker-group
scroll-padding scroll-padding-block scroll-padding-block-end scroll-padding-block-start scroll-padding-bottom scroll-padding-inline
scroll-padding-inline-end scroll-padding-inline-start scroll-padding-left scroll-padding-right scroll-padding-top scroll-snap-align scroll-snap-stop
scroll-snap-type scroll-target-group scroll-timeline scroll-timeline-axis scroll-timeline-name scrollbar-3dlight-color scrollbar-base-color
scrollbar-color scrollbar-face-color scrollbar-gutter scrollbar-track-color scrollbar-width shape-image-threshold shape-margin shape-outside
shape-rendering size speak src stop-color stop-opacity stroke stroke-dasharray stroke-dashoffset stroke-linecap stroke-linejoin stroke-miterlimit
stroke-opacity stroke-width tab-size table-layout text-align text-align-last text-anchor text-autospace text-box text-box-edge text-box-trim
text-combine-upright text-decoration text-decoration-color text-decoration-inset text-decoration-line text-decoration-skip text-decoration-skip-ink
text-decoration-style text-decoration-thickness text-emphasis text-emphasis-color text-emphasis-position text-emphasis-style text-fit text-indent
text-justify text-orientation text-overflow text-rendering text-shadow text-size-adjust text-spacing-trim text-transform text-underline-offset
text-underline-position text-wrap text-wrap-mode text-wrap-style timeline-scope timeline-trigger timeline-trigger-activation-range
timeline-trigger-activation-range-end timeline-trigger-activation-range-start timeline-trigger-active-range timeline-trigger-active-range-end
timeline-trigger-active-range-start timeline-trigger-name timeline-trigger-source top touch-action transform transform-box transform-origin
transform-style transition transition-behavior transition-delay transition-duration transition-property transition-timing-function translate
trigger-scope unicode-bidi user-select vector-effect vertical-align view-timeline view-timeline-axis view-timeline-inset view-timeline-name
view-transition-class view-transition-group view-transition-name view-transition-scope visibility volume white-space white-space-collapse widows width
will-change window-drag word-break word-spacing word-wrap writing-mode x y z-index zoom`.split(/\s+/));
const UNITS = 'px|rem|em|vh|vw|vmin|vmax|dvh|svh|ch|deg|ms|fr';

/** Text of the same length without comments and with nothing in the strings, so that no brace in them counts. */
function plain(css, problems, line) {
  const out = css.split('');
  const wipe = (a, b) => { for (let k = a; k < b; k++) if (out[k] !== '\n') out[k] = ' '; };
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === '\\') { i++; continue; }
    if (c === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      if (end < 0) { problems.push(at(line(i), 'This comment is never closed, so that all after it is lost. Write */ at its end.')); wipe(i, css.length); break; }
      wipe(i, end + 2);
      i = end + 1;
    } else if (c === '"' || c === '\'') {
      let k = i + 1;
      while (k < css.length && css[k] !== c && css[k] !== '\n') k += css[k] === '\\' ? 2 : 1;
      if (css[k] !== c) { problems.push(at(line(i), `This text is not closed. A ${c} is missing at its end.`)); wipe(i + 1, k); i = k; continue; }
      for (let j = i + 1; j < k; j++) if (out[j] !== '\n') out[j] = '_';
      i = k;
    } else if (/u/i.test(c) && /^url\(\s*[^"'\s)]/i.test(css.slice(i, i + 40))) { // an address without quotes may hold ; and {
      const open = css.indexOf('(', i), end = css.indexOf(')', open);
      if (end > 0) { for (let j = open + 1; j < end; j++) if (out[j] !== '\n') out[j] = '_'; i = end; }
    }
  }
  return out.join('');
}

/** Reads the sheet. @returns { problems, rules: [{ head, line, depth }], declarations: [{ name, value, line, inside }] } */
function read(text) {
  const css = String(text), line = liner(css), problems = [], s = plain(css, problems, line), rules = [], declarations = [], open = [];
  let from = 0, round = 0;
  const first = (a) => { while (a < s.length && /\s/.test(s[a])) a++; return a; };
  const column = (pos) => pos - (s.lastIndexOf('\n', pos - 1) + 1);
  const declared = (a, b) => {
    const start = first(a), raw = s.slice(start, b), m = /^((?:[-\w]|\\.|[^\x00-\x7f])+)(\s*:\s*)([^]*)$/.exec(raw);
    if (!raw.trim() || raw.trim()[0] === '@') return;
    if (!m) { if (/^[*_]/.test(raw)) return; problems.push(at(line(start), `“${css.slice(start, b).trim().split('\n')[0].slice(0, 50)}” is neither a rule nor “property: value;”.`)); return; }
    const value = m[3], swallowed = /\n[ \t]*(--[\w-]+|[a-z][a-z-]+)\s*:/i.exec(value);
    if (swallowed && !m[1].startsWith('--') && (KNOWN.has(swallowed[1]) || swallowed[1].startsWith('--'))) problems.push(at(line(start), `A semicolon is missing after “${css.slice(start, start + m[1].length + m[2].length + swallowed.index).trim().slice(0, 60)}”, so that ${swallowed[1]} is lost.`));
    declarations.push({ name: m[1], value: css.slice(b - value.length, b).trim(), clean: value.trim(), line: line(start), inside: open.at(-1)?.head || '' });
  };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '\\') { i++; continue; }
    if (c === '(' || c === '[') round++;
    else if (c === ')' || c === ']') round = Math.max(0, round - 1);
    else if (c === '{') {
      const start = first(from), head = css.slice(start, i).trim().replace(/\s+/g, ' ');
      const lost = open.length && /^([a-z][a-z-]+)\s*:\s[^]*\n/i.exec(s.slice(start, i));
      if (lost && KNOWN.has(lost[1])) problems.push(at(line(start), `A semicolon is missing after “${css.slice(start, i).split('\n')[0].trim().slice(0, 60)}”.`));
      if (round) { problems.push(at(line(start), `A ) is missing in “${head.slice(0, 60)}”.`)); round = 0; }
      rules.push({ head, line: line(start), depth: open.length });
      open.push({ pos: i, start, head });
      from = i + 1;
    } else if (c === '}') {
      if (round) { problems.push(at(line(first(from)), `A ) is missing in “${css.slice(first(from), i).trim().split('\n')[0].slice(0, 60)}”.`)); round = 0; }
      if (!open.length) { problems.push(at(line(i), 'This } closes nothing. Take it out, or look above for a rule that was closed too early.')); from = i + 1; continue; }
      declared(from, i);
      open.pop();
      from = i + 1;
    } else if (c === ';' && !round) {
      if (open.length) declared(from, i);
      from = i + 1;
    }
  }
  if (open.length) {
    // The rule that was forgotten is the first one that holds a rule which stands no further in than itself.
    const o = open.find((x, k) => open[k + 1] && column(open[k + 1].start) <= column(x.start)) || open[0];
    problems.push(at(line(o.start), `“${o.head.slice(0, 60)}” is never closed. A } is missing.`));
  } else if (s.slice(from).trim() && !/^\s*@/.test(s.slice(from))) problems.push(at(line(first(from)), `“${css.slice(first(from)).trim().split('\n')[0].slice(0, 50)}” has no { }.`));
  return { problems, rules, declarations };
}

/** Files that the sheet asks for: [{ ref, line, how }] */
function refs(text) {
  const css = String(text).replace(/\/\*[^]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')), line = liner(css), out = [];
  for (const m of css.matchAll(/url\(\s*(?:"([^"\n]*)"|'([^'\n]*)'|([^"'()\s]+))\s*\)|@import\s+(?:"([^"\n]*)"|'([^'\n]*)')/gi)) {
    const ref = m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[5];
    if (ref) out.push({ ref, line: line(m.index), how: /^@import/i.test(m[0]) || /@import\s+$/i.test(css.slice(Math.max(0, m.index - 20), m.index)) ? 'import' : 'url' });
  }
  return out;
}

const SETS = /(?<![\w-])(--[\w-]+)["']?\s*[:,]|@property\s+(--[\w-]+)/g; // in a sheet, a style="", setProperty('--x', …) or { '--x': … }
/** The variables that a text sets, whatever kind of file it is. */
const sets = (text) => new Set([...String(text).matchAll(SETS)].map((m) => m[1] || m[2]).filter(Boolean));

function check(text, { name = '', files = null } = {}) {
  const css = String(text), all = filesOf(files), { problems, declarations } = read(css), out = [...problems];
  if (/\{\{|\{%|<%/.test(css)) return [];
  const own = sets(css), known = new Set(own), others = all ? [...all.values()].filter(Boolean) : [];
  for (const t of others) for (const v of sets(t)) known.add(v);
  // Without all files at hand a variable may come from anywhere, so nothing is said about it.
  const whole = (all && [...all.values()].every((t) => t !== null) && !refs(css).some((r) => r.how === 'import' && !target(name, r.ref))) || false;
  const made = others.some((t) => /--\$\{|['"`]--[\w-]*['"`]\s*\+|`--[\w-]*\$\{/.test(t));
  const told = new Set();
  for (const d of declarations) {
    const prop = d.name.toLowerCase();
    if (!prop.startsWith('-') && !KNOWN.has(prop) && !/^@(property|counter-style|font-feature|font-palette|color-profile|view-transition|page)/i.test(d.inside)) {
      const meant = near(prop, KNOWN);
      if (meant) out.push(at(d.line, `There is no property “${d.name}”. Write ${meant}.`));
    }
    if (!prop.startsWith('--')) {
      const hex = /#([\da-f]+)\b(?![\w-])/gi;
      if (/color|background|border|shadow|fill|stroke|outline/.test(prop)) for (const m of d.clean.matchAll(hex)) if (![3, 4, 6, 8].includes(m[1].length) && !/url\(/i.test(d.clean)) out.push(at(d.line, `${m[0]} is not a color. After # come 3, 4, 6 or 8 digits.`));
      const gap = new RegExp(`(?:^|[\\s(,])(-?\\d*\\.?\\d+) +(${UNITS})(?![\\w-])`).exec(d.clean);
      if (gap && !/^(content|grid-area|animation-name|font-family|will-change)$/.test(prop)) out.push(at(d.line, `“${gap[1]} ${gap[2]}” does not count with a space in it. Write ${gap[1]}${gap[2]}.`));
      if (!d.clean) out.push(at(d.line, `${d.name} has no value.`));
    }
    for (const m of d.clean.matchAll(/var\(\s*(--[\w-]+)\s*(\)|,)/g)) {
      if (m[2] === ',' || known.has(m[1]) || told.has(m[1]) || made) continue;
      const meant = near(m[1], own);
      if (!whole) continue;
      told.add(m[1]);
      out.push(at(d.line, `${m[1]} is used but never set. ${meant ? `Did you mean ${meant}?` : `Set it in :root { ${m[1]}: …; }, or give a fallback: var(${m[1]}, …).`}`));
    }
  }
  if (all) for (const r of refs(css)) { const t = target(name, r.ref); if (t !== null && !there(all, t)) out.push(at(r.line, `The file ${r.ref} is not there. Write it too, or take this out.`)); }
  return out;
}

module.exports = { read, check, refs, sets, KNOWN };
