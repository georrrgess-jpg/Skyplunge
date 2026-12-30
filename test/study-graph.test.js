'use strict';
// Graphs for Desmos and GeoGebra from what is said. Each line that comes out is read again and worked out, and compared with
// the function written down here by hand; what is not clear has to give nothing.
const test = require('node:test');
const assert = require('node:assert/strict');
const { expressions, check, evaluate, pasteDesmos, typeGeogebra, ggb, wants } = require('../src/main/craft/study/graph');
const { book } = require('../src/main/rules/pages');

const { sin, cos, tan, PI, E, sqrt, abs, log, log10 } = Math, IN = (x, a, b, v) => (x >= a && x <= b ? v : NaN);
const XS = [-4.2, -2, -1, -0.3, 0, 0.4, 1, 1.7, 2.5, 3, 5.5];
const like = (a, b, why) => assert.ok((!Number.isFinite(a) && !Number.isFinite(b)) || abs(a - b) <= 1e-7 * Math.max(1, abs(b)), `${why}: ${a}, not ${b}`);
/** All that a line needs from the others: the sliders and the functions. */
const world = (r) => Object.fromEntries(r.items.flatMap((i) => (i.kind === 'slider' ? [[i.name, i.value]] : i.kind === 'function' ? [[i.name, i]] : [])));
const of = (text) => { const r = expressions(text); assert.ok(r, `nothing for: ${text}`); assert.deepEqual(check(r.items), [], text); return r; };

const FUNCTIONS = [
  ['graph y equals x squared minus 3x plus 2', (x) => x * x - 3 * x + 2],
  ['Graph sine of two x from zero to two pi in Desmos', (x) => IN(x, 0, 2 * PI, sin(2 * x))],
  ['a parabola with vertex (2, -3) through the origin', (x) => 0.75 * (x - 2) ** 2 - 3],
  ['line through (1,2) and (3,8)', (x) => 3 * x - 1],
  ['the line through (0, 1) and (3, 3)', (x) => (2 / 3) * x + 1],
  ['line with slope minus 2 through (1, 4)', (x) => -2 * x + 6],
  ['line with slope 2 and y-intercept 3', (x) => 2 * x + 3],
  ['y = a sin(b x + c)', (x) => sin(x + 1)],
  ['y = a sin(bx + c) with sliders for a, b and c', (x) => sin(x + 1)],
  ['y = mx + b with m = 2 and b = 3', (x) => 2 * x + 3],
  ['piecewise: x squared for x < 0, 2x for x >= 0', (x) => (x < 0 ? x * x : 2 * x)],
  ['x squared when x is less than 0 and 2x otherwise', (x) => (x < 0 ? x * x : 2 * x)],
  ['y = {x < 0: -1, x >= 0: 1}', (x) => (x < 0 ? -1 : 1)],
  ['exponential decay starting at 100 with a half-life of 5', (x) => (x < 0 ? NaN : 100 * 0.5 ** (x / 5))],
  ['exponential decay starting at 200 losing 5 percent per year', (x) => (x < 0 ? NaN : 200 * 0.95 ** x)],
  ['exponential growth starting at 50 doubling every 3 hours', (x) => (x < 0 ? NaN : 50 * 2 ** (x / 3))],
  ['normal curve with mean 1 and standard deviation 2', (x) => Math.exp(-(((x - 1) / 2) ** 2) / 2) / (2 * sqrt(2 * PI))],
  ['e to the minus x squared', (x) => Math.exp(-x * x)],
  ['y equals e to the 2 x plus 1', (x) => E ** (2 * x) + 1],
  ['one over x', (x) => 1 / x],
  ['y = 1/(x-2)', (x) => 1 / (x - 2)],
  ['log base 2 of x', (x) => log(x) / log(2)],
  ['the natural log of x', (x) => log(x)],
  ['y = log x', (x) => log10(x)],
  ['sketch a sine wave with amplitude 3 and period pi', (x) => 3 * sin(2 * x)],
  ['a cosine wave with amplitude 2 and period 4', (x) => 2 * cos((PI * x) / 2)],
  ['f of x equals x cubed minus 4 x', (x) => x ** 3 - 4 * x],
  ['the absolute value of x', (x) => abs(x)],
  ['y = |x - 2|', (x) => abs(x - 2)],
  ['y equals open bracket x plus one close bracket squared', (x) => (x + 1) ** 2],
  ['y equals negative one half x plus four', (x) => -0.5 * x + 4],
  ['sine squared x', (x) => sin(x) ** 2],
  ['parabola through (0,1), (1,3) and (2,9)', (x) => 2 * x * x + 1],
  ['a parabola with roots 1 and 3', (x) => (x - 1) * (x - 3)],
  ['y = sqrt(x) for x between 0 and 9', (x) => IN(x, 0, 9, sqrt(x))],
  ['h(t) = -5t^2 + 20t for t from 0 to 4', (x) => IN(x, 0, 4, -5 * x * x + 20 * x)],
  ['cosine of x minus sine of x', (x) => cos(x) - sin(x)],
  ['y equals tangent of x', (x) => tan(x)],
  ['y = xe^(-x)', (x) => x * Math.exp(-x)],
  ['the cube root of x', (x) => Math.cbrt(x)],
  ['y equals zero point five x cubed minus two point two five', (x) => 0.5 * x ** 3 - 2.25],
  ['y = \\frac{x^2}{4} - 1', (x) => (x * x) / 4 - 1],
  ['y = −2x² + 3', (x) => -2 * x * x + 3],
  ['y = arctan(x)', (x) => Math.atan(x)],
  ['y equals 2 x to the third power', (x) => 2 * x ** 3],
  ['x to the one third', (x) => Math.cbrt(x)],
  ['open bracket x minus 1 close bracket squared', (x) => (x - 1) ** 2],
  ['sine of x times cosine of x', (x) => sin(x) * cos(x)],
  ['y = 1 + 2max(x, 0)', (x) => 1 + 2 * Math.max(x, 0)],
  ['the line y = 3', () => 3],
  ['Graph x squared in Desmos!', (x) => x * x],
  ['y equals 2 to the minus x', (x) => 2 ** -x],
  ['y = x - (-2x)', (x) => 3 * x],
  ['y equals two thirds x minus one', (x) => (2 / 3) * x - 1],
];
test('a line for Desmos and one for GeoGebra, both worth what was said', () => {
  assert.ok(FUNCTIONS.length >= 30);
  for (const [text, f] of FUNCTIONS) {
    const r = of(text), item = r.items.find((i) => i.kind === 'function'), at = world(r);
    for (const x of XS) {
      like(evaluate(item.latex, x, at), f(x), `${text}, Desmos, x = ${x}`);
      like(evaluate(item.geogebra, x, at), f(x), `${text}, GeoGebra, x = ${x}`);
      like(evaluate(item, x, at), f(x), `${text}, x = ${x}`);
    }
  }
});

test('exactly the form that Desmos takes', () => {
  for (const [text, lines] of [
    ['graph y equals x squared minus 3x plus 2', ['y=x^{2}-3x+2']],
    ['sine of two x from zero to two pi', ['y=\\sin\\left(2x\\right)\\left\\{0\\le x\\le2\\pi\\right\\}']],
    ['circle with centre 1 2 and radius 5', ['\\left(x-1\\right)^{2}+\\left(y-2\\right)^{2}=25']],
    ['r = 1 + cos theta', ['r=1+\\cos\\left(\\theta\\right)']],
    ['y > 2x + 1', ['y>2x+1']],
    ['piecewise: x squared for x < 0, 2x for x >= 0', ['y=\\left\\{x<0:x^{2},x\\ge0:2x\\right\\}']],
    ['y = a x^2 with a slider for a', ['a=1', 'y=ax^{2}']],
    ['points (1,2), (2,3), (3,5) and a line of best fit', ['x_{1}=\\left[1,2,3\\right]', 'y_{1}=\\left[2,3,5\\right]', '\\left(x_{1},y_{1}\\right)', 'y_{1}\\sim mx_{1}+b']],
    ['tangent to x cubed at x = 1', ['f\\left(x\\right)=x^{3}', 'y=3x-2', '\\left(1,f\\left(1\\right)\\right)']],
  ]) assert.deepEqual(pasteDesmos(of(text).items).split('\n'), lines, text);
});

test('curves that are no functions, and regions', () => {
  const on = (text, points) => { const r = of(text), item = r.items.find((i) => ['equation', 'region'].includes(i.kind)); for (const [x, y, yes] of points) for (const line of [item, item.latex]) assert.equal(evaluate(line, x, { ...world(r), y }), yes, `${text}: ${x}, ${y}`); };
  on('draw a circle with centre 1 2 and radius 5', [[6, 2, true], [1, 7, true], [4, 6, true], [0, 0, false]]);
  on('circle centered at the origin through (3, 4)', [[5, 0, true], [4, 4, false]]);
  on('an ellipse with width 6 and height 4', [[3, 0, true], [0, 2, true], [2, 2, false]]);
  on('x^2/4 + y^2/9 = 1', [[2, 0, true], [0, 3, true]]);
  on('y is greater than or equal to x squared minus 4', [[0, 0, true], [0, -4, true], [3, 0, false]]);
  on('x squared plus y squared less than or equal to 4', [[1, 1, true], [2, 1, false]]);
  on('vertical line at x = 2', [[2, 9, true], [1, 0, false]]);
  on('line through (3, 1) and (3, 5)', [[3, 0, true], [1, 1, false]]);
});

test('polar and parametric curves, all the way round', () => {
  const r = of('r equals 2 sine of 3 theta').items[0];
  for (const q of [0, 0.3, 1.2, 3]) like(evaluate(r.latex, q), 2 * sin(3 * q), 'polar');
  like(r.to, 2 * PI, 'all of it');
  assert.equal(of('rose with 8 petals').items[0].latex, 'r=\\cos\\left(4\\theta\\right)');
  const c = of('x = 3 cos(t), y = 2 sin(t) for t from 0 to pi').items[0];
  for (const t of [0, 1, 2]) evaluate(c, t).forEach((v, i) => like(v, [3 * cos(t), 2 * sin(t)][i], 'parametric'));
  // Desmos goes from 0 to 1: at 0.5 it has to be in the middle.
  evaluate(c.latex, 0.5).forEach((v, i) => like(v, [0, 2][i], 'the middle'));
  evaluate(c.latex, 1).forEach((v, i) => like(v, [-3, 0][i], 'the end'));
});

test('tangents, derivatives, integrals and areas', () => {
  const t = of('tangent to sin x at pi over 3'), line = t.items.find((i) => i.kind === 'tangent');
  for (const x of XS) like(evaluate(line.latex, x), 0.5 * (x - PI / 3) + sin(PI / 3), 'tangent');
  assert.match(line.geogebra, /^t1: Tangent\(pi \/ 3, f\)$/);
  const d = of('x cubed minus x and its derivative'), g = d.items[1];
  for (const x of XS) { like(evaluate(g, x), 3 * x * x - 1, 'by hand'); assert.ok(abs(evaluate(g.latex, x, world(d)) - (3 * x * x - 1)) < 1e-4); }
  const i = of('graph x^2 and its integral');
  for (const x of [-1, 0.5, 2]) like(evaluate(i.items[1].latex, x, world(i)), x ** 3 / 3, 'integral');
  for (const [text, size, from, to] of [['area between x squared and 2x', 4 / 3, 0, 2], ['the integral of x squared from 0 to 2', 8 / 3, 0, 2], ['area under sin x from 0 to pi', 2, 0, PI], ['area between x^3 and x', 0.5, -1, 1], ['area between x squared and 2x from 0 to 1', 2 / 3, 0, 1]]) {
    const r = of(text), region = r.items.find((x) => x.kind === 'region'), v = r.items.find((x) => x.kind === 'value');
    like(v.value, size, text);
    like(evaluate(v.latex, 0, world(r)), size, text);
    const [f, h] = r.items.filter((x) => x.kind === 'function'), mid = from + (to - from) * 0.7, y = (evaluate(f, mid) + (h ? evaluate(h, mid) : 0)) / 2;
    assert.equal(evaluate(region.latex, mid, { ...world(r), y }), true, text);
    assert.ok(!evaluate(region.latex, to + 1, { ...world(r), y }), text);
  }
});

test('points and what fits them best', () => {
  const at = (text, f) => { const r = of(text), fit = r.items.find((i) => i.kind === 'fit'); for (const x of [0, 1, 2.5]) assert.ok(abs(evaluate(fit, x) - f(x)) < 1e-5, `${text}: ${evaluate(fit, x)}`); };
  at('plot the points (1,2), (2,3), (3,5) and a line of best fit', (x) => 1.5 * x + 1 / 3);
  at('table with x 1, 2, 3, 4 and y 1, 4, 9, 16 with a quadratic regression', (x) => x * x);
  at('points (1,2) (2,4) (3,8) with an exponential regression', (x) => 2 ** x);
  assert.deepEqual(of('plot the points (1, 2) and (-3, 0.5)').items[0].points, [[1, 2], [-3, 0.5]]);
});

test('what is not clear gives no graph', () => {
  for (const text of ['', 'x minus 1 squared', 'y = x!', 'y = 2.5e3x', 'y = 3 x 4', 'y = f(x)', 'y equals x times x minus 1', 'sine of 3 x over 2', 'draw a house', 'graph my grades', 'y equals x plus 1 over x minus 2', 'x plus 1 over 2', 'absolute value of x minus 2', 'square root of x plus 1', 'log of x plus 1', 'y = 1/2x', 'y = e^2x', 'the population of France', 'graph this', 'sine of x plus pi over 3', 'a sine of b x plus c', 'sine of x over 2',
    'a circle', 'a line through (1,2)', 'line through (1,2) and (1,2)', 'piecewise x squared and 2x', 'piecewise: x squared for x < 2, 2x for x > 0', 'tangent to x squared at (1, 5)', 'tangent to 1/x at 0', 'x squared plus 3 x equals 10', 'y = foo(x)', 'y = x^2 +', 'y = (x + 1', 'y = ', 'e to the x over 2',
    'y equals x squared but shifted to the left', 'graph the data in my file', 'normal curve with mean 100', 'exponential decay starting at 100', 'table with x 1 2 3 and y 1 2', '2x with sliders', 'area between x squared and x squared plus 1', 'points', 'plot x squared in red', 'rose with 6 petals',
    'y = x^2 from 3 to 1', 'graph sales from January to March', 'draw a line under the title', 'circle the right answer', 'graph x for me and my friends', 'y = 2x and something else', 'parabola with vertex (1, 2) through (1, 5)', 'y = x^2 with a = 3', 'a triangle with corners (0,0), (1,0) and (0,1)', 'draw a line from (0,0) to (1,1)', null, 7]) assert.equal(expressions(text), null, String(text));
});

test('how a spoken line was read is told where it matters', () => {
  assert.match(of('y equals e to the 2 x plus 1').notes.join(), /ended the power/);
  assert.match(of('sine of x plus 1').notes.join(), /ended the function/);
  assert.match(of('normal curve with mean 100 and standard deviation 15').notes.join(), /outside of what is shown/);
  assert.deepEqual(of('graph y = 2x + 1').notes, []);
});

test('mistakes in a line are found', () => {
  assert.deepEqual(check('y=\\sin\\left(2x\\right)'), []);
  for (const [line, says] of [['y=\\sin\\left(2x', /missing/], ['y=x^{2', /missing/], ['y=ax^{2}', /a has no value.*a=1/], ['y=\\sinc\\left(x\\right)', /does not know/], ['y=', /./], ['y=g\\left(x\\right)', /g is not a function/], ['', /nothing/]]) assert.match(check(line).join(), says, line);
  assert.deepEqual(check([{ kind: 'slider', name: 'a', latex: 'a=1' }, { kind: 'function', name: 'f', latex: 'f\\left(x\\right)=ax' }]), []);
});

test('a file for GeoGebra: a zip with a construction in it', () => {
  for (const [text] of [...FUNCTIONS, ['area between x squared and 2x'], ['tangent to x cubed at x = 1'], ['points (1,2), (2,3), (3,5) and a line of best fit'], ['circle with centre 1 2 and radius 5'], ['y > 2x + 1'], ['r = 1 + cos theta']]) {
    const r = of(text), file = ggb(r.items, 'Tom & "Jerry" <1>', r.view), zip = book(file), xml = zip.get('geogebra.xml');
    assert.equal(file.readUInt32LE(0), 0x04034b50);
    assert.deepEqual(zip.names, ['geogebra.xml']);
    assert.match(xml, /^<\?xml version="1\.0"[^>]*\?>\s*<geogebra format="5\.0"/);
    assert.match(xml, /<construction title="Tom &amp; &quot;Jerry&quot; &lt;1&gt;"/);
    const open = []; // every tag is closed, in order
    for (const [, end, name, , self] of xml.replace(/<\?.*?\?>/, '').matchAll(/<(\/?)([\w]+)((?:"[^"]*"|[^">])*?)(\/?)>/g)) { if (end) assert.equal(open.pop(), name, text); else if (!self) open.push(name); }
    assert.deepEqual(open, [], text);
    assert.doesNotMatch(xml, /NaN|undefined|Infinity|null/, text);
    const labels = [...xml.matchAll(/<element type="[a-z]+" label="(\w+)"/g)].map((m) => m[1]);
    assert.equal(new Set(labels).size, r.items.filter((i) => i.xml).length, text);
    for (const [, l] of xml.matchAll(/<(?:expression label|output a0)="(\w+)"/g)) assert.ok(labels.includes(l), `${text}: ${l}`);
  }
  assert.ok(typeGeogebra(of('y = mx + b with m = 2 and b = 3').items).includes('SetValue(m, 2)'));
});

test('only a plain request for a graph there is taken', () => {
  for (const t of ['Graph sine of two x in Desmos', 'please plot y = x^2 in GeoGebra', 'open Desmos and graph x squared', 'In GeoGebra, draw a circle with centre 1 2 and radius 5', 'show me y = 2x + 1 in Desmos', 'Bob, sketch the parabola with vertex (2, 1) in geo gebra', 'plot something with the function from before in Desmos', 'type y = 2x in Desmos']) assert.ok(wants(t), t);
  for (const t of ['open Desmos', 'graph y = x^2', 'how do I plot a function in Desmos', 'what is Desmos', 'draw a house in GeoGebra', 'make the graph bigger in Desmos', 'share my graph from Desmos', 'write an essay about Desmos', 'delete the graph in GeoGebra', 'export this graph from Desmos', 'show me the news about GeoGebra', 'make a presentation about Desmos', '', null]) assert.equal(wants(t), false, String(t));
});
