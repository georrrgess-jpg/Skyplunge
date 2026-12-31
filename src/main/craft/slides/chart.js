'use strict';
// Charts, twice: as a real chart of PowerPoint, whose numbers can be opened in Excel, and as a drawing for the PDF and the
// pictures. Both follow one plan, so that they show the same. Few inks: what is marked has the colour, all else steps back.
const { xlsx } = require('../../office/paper');
const { contrast } = require('./themes');
const { width, faceOf } = require('./type');

const esc = (s) => String(s ?? '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const KINDS = ['column', 'bar', 'stacked column', 'stacked bar', 'line', 'area', 'pie', 'doughnut', 'scatter', 'scatter line', 'scatter trend'];
const BEFORE = /^(?:[$€£¥₹]|US\$)$/;

/** Steps for the axis that people count in. */
function ticks(lo, hi, want = 5) {
  const span = hi - lo || Math.abs(hi) || 1, raw = span / want, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= raw * 0.999) || 10 * p;
  const from = Math.floor(lo / step + 1e-9) * step, to = Math.ceil(hi / step - 1e-9) * step;
  return { from, to, step, all: Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => Number((from + i * step).toPrecision(12))) };
}

/** What both drawings hold to. */
function plan(e) {
  const kind = KINDS.includes(e.kind) ? e.kind : KINDS.find((k) => e.kind.includes(k)) || 'column', stacked = /stacked/.test(kind), round = /pie|doughnut/.test(kind), bars = /column|bar/.test(kind), n = e.series.length, points = n * e.cats.length;
  const all = e.series.flat().filter((v) => v !== null), sums = stacked ? e.cats.map((_, i) => e.series.reduce((s, r) => s + Math.max(0, r[i] || 0), 0)) : all, lo = Math.min(...sums, bars || kind === 'area' ? 0 : Infinity), hi = Math.max(...sums, bars || kind === 'area' ? 0 : -Infinity);
  // Lines may begin above nothing where their ups and downs would not be seen otherwise; bars never.
  const near = !bars && kind !== 'area' && lo > 0 && lo < (hi - lo) * 1.2 ? 0 : lo, axis = ticks(near, hi, e.h < 220 ? 4 : 5);
  const labels = round || (bars ? points <= (/bar/.test(kind) ? 14 : e.w > 700 ? 14 : 10) : false), ends = kind === 'line' && n <= 4, begin = ends && new Set(e.series.map((s) => s.find((v) => v !== null))).size === n, fat = bars && e.cats.length <= 3 ? 1.35 : bars && e.cats.length <= 5 ? 0.8 : 0.55;
  const quiet = { ...e.c.soft, alpha: 0.42 }, accents = ['a1', 'a2', 'a3', 'a4', 'a5'].map((k) => e.c[k]);
  const ofSeries = e.series.map((_, i) => (n > 1 && e.mark >= 0 ? (i === e.mark ? accents[0] : { ...e.c.soft, alpha: [0.75, 0.5, 0.35, 0.25][(i > e.mark ? i - 1 : i) % 4] }) : accents[i % 5]));
  const ofPoint = round ? e.cats.map((_, i) => (e.mark >= 0 ? (i === e.mark ? accents[0] : { ...e.c.soft, alpha: Math.max(0.2, 0.55 - 0.1 * (i > e.mark ? i - 1 : i)) }) : accents[i % 5])) : n === 1 && e.mark >= 0 && bars ? e.cats.map((_, i) => (i === e.mark ? accents[0] : quiet)) : null;
  const unit = e.unit.trim(), short = unit.length <= 4 || /^%/.test(unit), before = BEFORE.test(unit), zero = `#,##0${e.places ? `.${'0'.repeat(e.places)}` : ''}`, code = !unit || !short ? zero : before ? `"${unit}"${zero}` : `${zero}"${/^[%°]/.test(unit) ? '' : ' '}${unit}"`;
  const show = (v, places = e.places) => { const t = Number(v).toLocaleString((e.lang || 'en').startsWith('en') ? 'en-US' : e.lang, { minimumFractionDigits: places, maximumFractionDigits: places }); return !unit || !short ? t : before ? unit + t : `${t}${/^[%°]/.test(unit) ? '' : '\u00a0'}${unit}`; };
  const stepPlaces = Math.max(0, Math.min(3, (String(axis.step).split('.')[1] || '').length));
  return { kind, stacked, round, bars, across: /bar/.test(kind) && !/column/.test(kind), n, axis, labels, ends, begin, fat, ofSeries, ofPoint, code, tickCode: code.replace(/0(?:\.0+)?(?=$|")/, `0${stepPlaces ? `.${'0'.repeat(stepPlaces)}` : ''}`), show, stepPlaces, legend: n > 1 || kind === 'doughnut', lines: kind === 'line' || kind === 'scatter line', trend: kind === 'scatter trend' };
}

/** Black or white on a piece of a stack, whichever can be read. */
const over = (e, fill) => { const back = fill.alpha < 1 ? blend(fill, e.c.ground) : fill.hex; return contrast(e.c.bg.hex, back) >= contrast(e.c.ink.hex, back) ? e.c.bg : e.c.ink; };
const blend = (c, g) => [0, 2, 4].map((i) => Math.round(parseInt(c.hex.slice(i, i + 2), 16) * c.alpha + parseInt(g.hex.slice(i, i + 2), 16) * (1 - c.alpha)).toString(16).padStart(2, '0')).join('').toUpperCase();

/** The straight line that lies nearest to all points: [slope, start] */
function trend(xs, ys) {
  const p = xs.map((x, i) => [x, ys[i]]).filter(([x, y]) => x !== null && y !== null), mx = p.reduce((s, q) => s + q[0], 0) / p.length, my = p.reduce((s, q) => s + q[1], 0) / p.length;
  const k = p.reduce((s, q) => s + (q[0] - mx) * (q[1] - my), 0) / (p.reduce((s, q) => s + (q[0] - mx) ** 2, 0) || 1);
  return [k, my - k * mx];
}

// --- For PowerPoint ----------------------------------------------------------------------------------------------------------
const letter = (i) => String.fromCharCode(65 + i);
/** How many decimals a number has, at most two. */
const needs = (v) => Math.min(2, (/\.(\d+)$/.exec(String(Math.round(v * 100) / 100))?.[1] || '').length);

/** @param clr writes a colour, see ./pptx.js  @returns { xml, book } */
function chartXml(e, clr) {
  const p = plan(e), { cats, names, series } = e, rows = cats.length, xs = e.xy ? cats.map((c) => Number(String(c).replace(',', '.'))) : null, fill = (c) => `<a:solidFill>${clr(c)}</a:solidFill>`, stroke = (c, w) => `<a:ln w="${Math.round(w * 12700)}" cap="rnd">${fill(c)}<a:round/></a:ln>`, none = '<a:ln><a:noFill/></a:ln>';
  const words = (c, size = e.size, b = 0) => `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${Math.round(size * 100)}" b="${b}">${fill(c)}<a:latin typeface="+mn-lt"/></a:defRPr></a:pPr><a:endParaRPr lang="en-US"/></a:p></c:txPr>`;
  const flags = (val, cat = 0, pct = 0) => `<c:showLegendKey val="0"/><c:showVal val="${val}"/><c:showCatName val="${cat}"/><c:showSerName val="0"/><c:showPercent val="${pct}"/><c:showBubbleSize val="0"/>`;
  const strings = (ref, all) => `<c:strRef><c:f>${ref}</c:f><c:strCache><c:ptCount val="${all.length}"/>${all.map((t, i) => `<c:pt idx="${i}"><c:v>${esc(t)}</c:v></c:pt>`).join('')}</c:strCache></c:strRef>`;
  const numbers = (ref, all) => `<c:numRef><c:f>${ref}</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${all.length}"/>${all.map((v, i) => (v === null || Number.isNaN(v) ? '' : `<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>`)).join('')}</c:numCache></c:numRef>`;
  // Where only the ends of a line are named, each has the decimals that it needs: "100 mg" at the start and "12.5 mg" at the end.
  const own = (v) => `<c:numFmt formatCode="${esc(p.code.replace(/0\.0+/, (z) => (needs(v) ? z.slice(0, 2 + needs(v)) : '0')))}" sourceLinked="0"/><c:spPr><a:noFill/>${none}</c:spPr>`;
  const format = `<c:numFmt formatCode="${esc(p.code)}" sourceLinked="0"/><c:spPr><a:noFill/>${none}</c:spPr>`;
  const ser = series.map((v, i) => {
    const c = p.ofSeries[i], look = p.lines ? `<c:spPr>${stroke(c, i === e.mark || p.n === 1 ? 3.5 : 2.5)}</c:spPr>` : e.xy ? `<c:spPr><a:ln w="19050"><a:noFill/></a:ln></c:spPr>` : p.round ? '' : `<c:spPr>${fill(p.kind === 'area' ? { ...c, alpha: c.alpha * (p.n > 1 ? 0.92 : 0.85) } : c)}${none}</c:spPr>`;
    const mark = p.lines || e.xy ? `<c:marker><c:symbol val="${rows > 14 && !e.xy ? 'none' : 'circle'}"/>${rows > 14 && !e.xy ? '' : `<c:size val="${e.xy && !p.lines ? 9 : 7}"/><c:spPr>${fill(c)}${none}</c:spPr>`}</c:marker>` : '';
    const pts = p.ofPoint ? p.ofPoint.map((q, k) => `<c:dPt><c:idx val="${k}"/>${p.round ? '' : '<c:invertIfNegative val="0"/>'}<c:bubble3D val="0"/><c:spPr>${fill(q)}${p.round ? `<a:ln w="25400">${fill(e.c.ground)}</a:ln>` : none}</c:spPr></c:dPt>`).join('') : '';
    let labels = '';
    if (p.kind === 'pie') labels = `<c:dLbls>${format}${words(e.c.ink, e.size)}<c:dLblPos val="outEnd"/>${flags(1, 1)}<c:separator>\n</c:separator><c:showLeaderLines val="0"/></c:dLbls>`;
    else if (p.kind === 'doughnut') labels = `<c:dLbls>${p.ofPoint.map((q, k) => `<c:dLbl><c:idx val="${k}"/>${format}${words(over(e, q), e.size, 1)}${flags(1)}</c:dLbl>`).join('')}${format}${words(e.c.ink)}${flags(1)}<c:showLeaderLines val="0"/></c:dLbls>`;
    else if (p.labels) labels = `<c:dLbls>${format}${words(p.stacked ? over(e, c) : e.c.ink, e.size, p.stacked ? 0 : 1)}<c:dLblPos val="${p.stacked ? 'ctr' : 'outEnd'}"/>${flags(1)}</c:dLbls>`;
    else if (p.ends) { const last = v.findLastIndex((x) => x !== null), first = v.findIndex((x) => x !== null); labels = `<c:dLbls>${[...new Set(p.begin ? [first, last] : [last])].sort((a, b) => a - b).map((k) => `<c:dLbl><c:idx val="${k}"/>${own(v[k])}${words(c.alpha < 1 ? e.c.soft : c, e.size, 1)}<c:dLblPos val="t"/>${flags(1)}</c:dLbl>`).join('')}${flags(0)}</c:dLbls>`; }
    const line = p.trend ? `<c:trendline><c:spPr>${stroke(e.c.a2, 2)}</c:spPr><c:trendlineType val="linear"/><c:dispRSqr val="0"/><c:dispEq val="0"/></c:trendline>` : '';
    const col = letter(i + 1), at = `$A$2:$A$${rows + 1}`, vals = `$${col}$2:$${col}$${rows + 1}`;
    return `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx>${strings(`Sheet1!$${col}$1`, [names[i] || 'Value'])}</c:tx>${look}${p.bars ? '<c:invertIfNegative val="0"/>' : ''}${mark}${pts}${labels}${line}${e.xy ? `<c:xVal>${numbers(`Sheet1!${at}`, xs)}</c:xVal><c:yVal>${numbers(`Sheet1!${vals}`, v)}</c:yVal><c:smooth val="0"/>` : `<c:cat>${strings(`Sheet1!${at}`, cats)}</c:cat><c:val>${numbers(`Sheet1!${vals}`, v)}</c:val>${p.kind === 'line' ? '<c:smooth val="0"/>' : ''}`}</c:ser>`;
  }).join('');
  const ax = '<c:axId val="111111"/><c:axId val="222222"/>', hideValues = p.labels && !p.stacked || (p.stacked && p.labels);
  const body = p.kind === 'pie' ? `<c:pieChart><c:varyColors val="1"/>${ser}<c:firstSliceAng val="0"/></c:pieChart>` : p.kind === 'doughnut' ? `<c:doughnutChart><c:varyColors val="1"/>${ser}<c:firstSliceAng val="0"/><c:holeSize val="58"/></c:doughnutChart>`
    : e.xy ? `<c:scatterChart><c:scatterStyle val="lineMarker"/><c:varyColors val="0"/>${ser}${ax}</c:scatterChart>`
      : p.bars ? `<c:barChart><c:barDir val="${p.across ? 'bar' : 'col'}"/><c:grouping val="${p.stacked ? 'stacked' : 'clustered'}"/><c:varyColors val="0"/>${ser}<c:gapWidth val="${p.n > 1 && !p.stacked ? 70 : Math.round((p.across ? Math.min(0.8, p.fat) : p.fat) * 100)}"/><c:overlap val="${p.stacked ? 100 : p.n > 1 ? -4 : 0}"/>${ax}</c:barChart>`
        : p.kind === 'area' ? `<c:areaChart><c:grouping val="standard"/><c:varyColors val="0"/>${ser}${ax}</c:areaChart>` : `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${ser}<c:marker val="1"/>${ax}</c:lineChart>`;
  const xt = e.xy ? ticks(Math.min(...xs), Math.max(...xs), 6) : null, scale = (t) => `<c:scaling><c:orientation val="minMax"/><c:max val="${t.to}"/><c:min val="${t.from}"/></c:scaling>`;
  const base = `<c:spPr>${stroke({ ...e.c.soft, alpha: 0.7 }, 1)}</c:spPr>`, ends = '<c:majorTickMark val="none"/><c:minorTickMark val="none"/>';
  const catAx = e.xy ? `<c:valAx><c:axId val="111111"/>${scale(xt)}<c:delete val="0"/><c:axPos val="b"/><c:numFmt formatCode="General" sourceLinked="0"/>${ends}<c:tickLblPos val="low"/>${base}${words(e.c.soft)}<c:crossAx val="222222"/><c:crosses val="min"/><c:crossBetween val="midCat"/><c:majorUnit val="${xt.step}"/></c:valAx>`
    : `<c:catAx><c:axId val="111111"/><c:scaling><c:orientation val="${p.across ? 'maxMin' : 'minMax'}"/></c:scaling><c:delete val="0"/><c:axPos val="${p.across ? 'l' : 'b'}"/><c:numFmt formatCode="General" sourceLinked="0"/>${ends}<c:tickLblPos val="low"/>${base}${words(p.across ? e.c.ink : e.c.soft)}<c:crossAx val="222222"/><c:crosses val="autoZero"/><c:auto val="0"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="1"/></c:catAx>`;
  const valAx = `<c:valAx><c:axId val="222222"/>${scale(p.axis)}<c:delete val="${hideValues ? 1 : 0}"/><c:axPos val="${p.across ? 'b' : 'l'}"/>${hideValues ? '' : `<c:majorGridlines><c:spPr>${stroke({ ...e.c.soft, alpha: 0.25 }, 0.75)}</c:spPr></c:majorGridlines>`}<c:numFmt formatCode="${esc(p.tickCode)}" sourceLinked="0"/>${ends}<c:tickLblPos val="${p.axis.from < 0 ? 'low' : 'nextTo'}"/><c:spPr>${none}</c:spPr>${words(e.c.soft)}<c:crossAx val="111111"/><c:crosses val="${p.across ? 'autoZero' : 'autoZero'}"/><c:crossBetween val="${p.kind === 'area' ? 'midCat' : e.xy ? 'midCat' : 'between'}"/><c:majorUnit val="${p.axis.step}"/></c:valAx>`;
  const legend = p.legend ? `<c:legend><c:legendPos val="${p.round ? 'r' : 't'}"/><c:overlay val="0"/>${words(e.c.ink, e.size)}</c:legend>` : '';
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:date1904 val="0"/><c:roundedCorners val="0"/><c:chart><c:autoTitleDeleted val="1"/><c:plotArea><c:layout/>${body}${p.round ? '' : catAx + valAx}<c:spPr><a:noFill/>${none}</c:spPr></c:plotArea>${legend}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart><c:spPr><a:noFill/>${none}</c:spPr>${words(e.c.ink)}<c:externalData r:id="rId1"><c:autoUpdate val="0"/></c:externalData></c:chartSpace>`;
  const book = xlsx({ title: 'Sheet1', table: { head: [e.xy ? 'x' : ' ', ...names.map((t) => t || 'Value')], rows: cats.map((c, i) => ({ cells: [String(c), ...series.map((v) => (v[i] === null ? '' : String(v[i])))] })) } });
  return { xml, book };
}

// --- As a drawing ------------------------------------------------------------------------------------------------------------
const f1 = (n) => Math.round(n * 10) / 10;
/** @param css a colour as CSS  @returns SVG of e.w by e.h */
function chartSvg(e, css) {
  const p = plan(e), S = e.size, up = faceOf(e.face).up * 0.36 * S, out = [], w = (t, b = false, size = S) => width(t, { font: e.face, size, bold: b });
  const text = (t, x, y, { a = 'start', c = e.c.soft, b = false } = {}) => out.push(`<text x="${f1(x)}" y="${f1(y)}" text-anchor="${a}" fill="${css(c)}"${b ? ' font-weight="700"' : ''}>${esc(t)}</text>`), fill = (d, c, more = '') => out.push(`<path d="${d}" fill="${css(c)}"${more}/>`), line = (x1, y1, x2, y2, c, k = 1, more = '') => out.push(`<line x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}" stroke="${css(c)}" stroke-width="${k}"${more}/>`);
  let top = 8, left = 0, right = e.w, bottom = e.h;
  const names = p.kind === 'doughnut' ? e.cats : e.names, colors = p.kind === 'doughnut' ? p.ofPoint : p.ofSeries;
  if (p.legend && !p.round) {
    let x = Math.max(0, (e.w - names.reduce((s, t) => s + w(t) + 42, -24)) / 2);
    names.forEach((t, i) => { out.push(p.lines ? `<line x1="${x}" y1="${10}" x2="${x + 16}" y2="${10}" stroke="${css(colors[i])}" stroke-width="3"/>` : `<rect x="${x + 3}" y="${5}" width="10" height="10" fill="${css(colors[i])}"/>`); text(t, x + 20, 10 + up, { c: e.c.ink }); x += w(t) + 42; });
    top += S * 2;
  }
  if (p.round) {
    const v = e.series[0].map((x) => Math.max(0, x || 0)), all = v.reduce((a, b) => a + b, 0) || 1, ring = p.kind === 'doughnut', wide = ring ? Math.max(...names.map((t) => w(t))) + 40 : 0, R = ring ? Math.min(e.h, e.w - wide) * 0.46 : Math.min(e.h * 0.36, e.w * 0.28), cx = (e.w - wide) / 2, cy = e.h / 2;
    let a = -Math.PI / 2;
    v.forEach((x, i) => {
      const z = a + (x / all) * 2 * Math.PI - 1e-4, big = z - a > Math.PI ? 1 : 0, pt = (t, r) => `${f1(cx + r * Math.cos(t))} ${f1(cy + r * Math.sin(t))}`, mid = (a + z) / 2, r0 = R * 0.58;
      fill(ring ? `M${pt(a, R)}A${R} ${R} 0 ${big} 1 ${pt(z, R)}L${pt(z, r0)}A${r0} ${r0} 0 ${big} 0 ${pt(a, r0)}Z` : `M${cx} ${cy}L${pt(a, R)}A${R} ${R} 0 ${big} 1 ${pt(z, R)}Z`, p.ofPoint[i], ` stroke="${css(e.c.ground)}" stroke-width="2"`);
      if (ring) { if (x / all > 0.045) text(p.show(x), cx + R * 0.79 * Math.cos(mid), cy + R * 0.79 * Math.sin(mid) + up, { a: 'middle', c: over(e, p.ofPoint[i]), b: true }); } else {
        const X = cx + (R + 12) * Math.cos(mid), Y = cy + (R + 14) * Math.sin(mid), side = Math.cos(mid) > 0.25 ? 'start' : Math.cos(mid) < -0.25 ? 'end' : 'middle', dy = Math.sin(mid) < -0.6 ? -S * 1.1 : Math.sin(mid) > 0.6 ? S * 0.7 : -S * 0.25;
        text(e.cats[i], X, Y + dy, { a: side, c: e.c.ink }); text(p.show(x), X, Y + dy + S * 1.2, { a: side, c: e.c.ink, b: true });
      }
      a = z + 1e-4;
    });
    if (ring) names.forEach((t, i) => { const y = cy + (i - (names.length - 1) / 2) * S * 1.7; out.push(`<rect x="${e.w - wide + 8}" y="${y - 5}" width="10" height="10" fill="${css(colors[i])}"/>`); text(t, e.w - wide + 26, y + up, { c: e.c.ink }); });
    return svg(e, out);
  }
  const { from, to, all: marks } = p.axis, hide = p.labels, value = (v) => (v - from) / (to - from || 1), place = p.stepPlaces;
  if (p.across) {
    left = Math.min(e.w * 0.42, Math.max(...e.cats.map((c) => w(c))) + 14);
    right = e.w - (hide ? w(p.show(to), true) + 10 : 14);
    if (!hide) bottom -= S * 1.8;
    const X = (v) => left + value(v) * (right - left), step = (bottom - top) / e.cats.length, bar = step / (1 + Math.min(0.8, p.fat));
    if (!hide) for (const v of marks) { line(X(v), top, X(v), bottom, { ...e.c.soft, alpha: 0.25 }, 0.75); text(p.show(v, place), X(v), bottom + S * 1.4, { a: 'middle' }); }
    e.cats.forEach((c, i) => {
      const y0 = top + i * step + (step - bar) / 2;
      wrapped(c, left - 14, 2).forEach((t, k, a) => text(t, left - 10, y0 + bar / 2 + up + (k - (a.length - 1) / 2) * S * 1.15, { a: 'end', c: e.c.ink }));
      let at = 0;
      e.series.forEach((s, k) => {
        const v = s[i];
        if (v === null) return;
        const high = p.stacked ? bar : bar / p.n, y = p.stacked ? y0 : y0 + k * high, a = p.stacked ? X(at) : X(Math.max(0, from)), z = p.stacked ? X(at + v) : X(v), c2 = p.ofPoint?.[i] || p.ofSeries[k];
        fill(`M${f1(a)} ${f1(y)}H${f1(z)}v${f1(high - (p.stacked ? 0 : p.n > 1 ? 2 : 0))}H${f1(a)}Z`, c2);
        if (hide) { if (p.stacked) { if (z - a > w(p.show(v)) + 4) text(p.show(v), (a + z) / 2, y + high / 2 + up, { a: 'middle', c: over(e, c2) }); } else text(p.show(v), Math.max(z, a) + 6, y + high / 2 + up, { c: e.c.ink, b: true }); }
        at += v;
      });
    });
    line(left, top, left, bottom, { ...e.c.soft, alpha: 0.7 });
    return svg(e, out);
  }
  if (!hide) left = Math.max(...marks.map((v) => w(p.show(v, place)))) + 10;
  const xs = e.xy ? e.cats.map((c) => Number(String(c).replace(',', '.'))) : null, xt = xs && ticks(Math.min(...xs), Math.max(...xs), 6);
  if (p.ends || e.xy) right -= 26;
  const step = (right - left) / e.cats.length, two = !e.xy && e.cats.some((c) => w(c) > step - 6);
  bottom -= S * (two ? 2.9 : 1.7);
  if (hide) top += S * 1.3;
  const Y = (v) => bottom - value(v) * (bottom - top), X = e.xy ? (i) => left + ((xs[i] - xt.from) / (xt.to - xt.from || 1)) * (right - left) : (i) => (p.kind === 'area' ? left + (i / Math.max(1, e.cats.length - 1)) * (right - left - 8) : left + (i + 0.5) * step);
  if (!hide) for (const v of marks) { line(left, Y(v), right, Y(v), { ...e.c.soft, alpha: 0.25 }, 0.75); text(p.show(v, place), left - 8, Y(v) + up, { a: 'end' }); }
  if (e.xy) for (const v of xt.all) text(String(v), left + ((v - xt.from) / (xt.to - xt.from)) * (right - left), bottom + S * 1.4, { a: 'middle' });
  else { const every = Math.ceil(e.cats.length / Math.max(1, Math.floor((right - left) / (Math.max(...e.cats.map((c) => Math.min(w(c), step > 40 ? step : 999))) + 8)))); e.cats.forEach((c, i) => { if (i % every === 0) wrapped(c, Math.max(step - 6, 30), 2).forEach((t, k) => text(t, X(i), bottom + S * (1.35 + 1.15 * k), { a: 'middle', c: i === e.mark && p.n === 1 ? e.c.ink : e.c.soft, b: i === e.mark && p.n === 1 })); }); }
  const zero = Y(Math.max(from, Math.min(to, 0)));
  if (p.bars) {
    const all = step / (1 + (p.n > 1 && !p.stacked ? 0.7 / p.n : p.fat)), bar = p.stacked ? all : all / p.n, sum = e.cats.map(() => 0);
    e.series.forEach((s, k) => s.forEach((v, i) => {
      if (v === null) return;
      const x = X(i) - all / 2 + (p.stacked ? 0 : k * bar), a = p.stacked ? Y(sum[i]) : zero, z = p.stacked ? Y(sum[i] + v) : Y(v), c = p.ofPoint?.[i] || p.ofSeries[k];
      fill(`M${f1(x)} ${f1(a)}V${f1(z)}h${f1(bar - (p.n > 1 && !p.stacked ? 2 : 0))}V${f1(a)}Z`, c);
      if (hide) p.stacked ? Math.abs(a - z) > S * 1.2 && text(p.show(v), x + bar / 2, (a + z) / 2 + up, { a: 'middle', c: over(e, c) }) : text(p.show(v), x + bar / 2, v < 0 ? z + S * 1.2 : z - S * 0.45, { a: 'middle', c: e.c.ink, b: true });
      sum[i] += v;
    }));
  } else e.series.forEach((s, k) => {
    const c = p.ofSeries[k], pts = s.map((v, i) => (v === null ? null : [X(i), Y(v), v])), there = pts.filter(Boolean), d = pts.map((q, i) => (q ? `${i && pts[i - 1] ? 'L' : 'M'}${f1(q[0])} ${f1(q[1])}` : '')).join('');
    if (p.kind === 'area') { fill(`${d}L${f1(there.at(-1)[0])} ${f1(zero)}L${f1(there[0][0])} ${f1(zero)}Z`, { ...c, alpha: c.alpha * (p.n > 1 ? 0.92 : 0.85) }); return; }
    if (p.lines) out.push(`<path d="${d}" fill="none" stroke="${css(c)}" stroke-width="${k === e.mark || p.n === 1 ? 3.5 : 2.5}" stroke-linejoin="round" stroke-linecap="round"/>`);
    if (e.xy || e.cats.length <= 14) for (const q of there) out.push(`<circle cx="${f1(q[0])}" cy="${f1(q[1])}" r="${e.xy && !p.lines ? 4.5 : 3.5}" fill="${css(c)}"/>`);
    if (p.trend) { const [m, b] = trend(xs, s), lo = Math.min(...xs), hi = Math.max(...xs), at = (x) => left + ((x - xt.from) / (xt.to - xt.from)) * (right - left); line(at(lo), Y(m * lo + b), at(hi), Y(m * hi + b), e.c.a2, 2); }
    if (p.ends) for (const q of new Set(p.begin ? [there[0], there.at(-1)] : [there.at(-1)])) text(p.show(q[2], needs(q[2])), q[0], q[1] - 9, { a: 'middle', c: c.alpha < 1 ? e.c.soft : c, b: true });
  });
  line(left, e.xy ? bottom : zero, right, e.xy ? bottom : zero, { ...e.c.soft, alpha: 0.7 });
  return svg(e, out);

  function wrapped(t, room, most) {
    const lines = [''];
    for (const word of String(t).split(/\s+/)) { const next = `${lines.at(-1)} ${word}`.trim(); if (w(next) <= room || !lines.at(-1)) lines[lines.length - 1] = next; else lines.push(word); }
    return lines.length > most ? [...lines.slice(0, most - 1), `${lines[most - 1]}…`] : lines;
  }
}
const svg = (e, out) => `<svg overflow="visible" width="${e.w}pt" height="${e.h}pt" viewBox="0 0 ${e.w} ${e.h}" font-size="${e.size}">${out.join('')}</svg>`;

module.exports = { chartXml, chartSvg, plan, ticks, KINDS, esc };
