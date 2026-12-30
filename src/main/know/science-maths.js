'use strict';
// Graphs, formulas, molecules and circuits: Desmos, GeoGebra, Wolfram Alpha, ChemDraw, MolView, LTspice, Logisim.
const { inBrowser, asProgram } = require('./where');
const GRAPH = ['Graph a function', 'Add a slider', 'Show the tangent'];

const programs = [
  {
    key: 'desmos', page: /^Desmos\b|(?:^|[-–|] )Desmos$/i, said: /\bdesmos\b/i, ideas: GRAPH,
    guide: 'Desmos. Click an empty line of the list on the left; `paste` LaTeX, one expression a line, and each gets its own line: y=\\frac{1}{2}x^{2}. Typed by hand sqrt, pi, theta, <= turn into signs, / makes a fraction and ^ a power: the right arrow leaves them. An orange triangle at a line says what is wrong: read it. Angles are in radians. Deleting lines: confirm.',
    more: [
      [/\bzoom\b|\bwindow\b|\baxis\b|\baxes\b|\bdegrees\b|\bradians\b|\bgrid\b/i, 'The wrench at the top right has the range of both axes, their names, and radians or degrees; the house symbol goes back to the first view.'],
      [/\bsave|\bshare|\bpicture|\bexport|\bimage\b|\bprint/i, 'ctrl+s saves (the user has to be signed in). The share arrow at the top right gives a link, Export Image a PNG; a link shows it to everybody who has it: confirm.'],
    ],
    jobs: [
      [/\bsliders?\b|\bslide\b|\banimat/i, 'Slider: a letter without a value, y=a\\sin(bx), offers "add slider: all"; or give it a line of its own: a=1. Its ends are changed by clicking them (then step), the round arrow plays it. x, y, r, t and e are taken.'],
      [/\bregress|\bbest fit\b|\btrend ?line|\bfit a\b/i, 'Fit: the data in a table x_1, y_1, below it y_1~mx_1+b; a parabola y_1~ax_1^2+bx_1+c, growth y_1~ab^{x_1}. ~ instead of =. Under it stand the values and R²; do not make sliders for them.'],
      [/\btables?\b|\bdata\b|\bpoints\b/i, 'Table: in an empty line type table, or `paste` columns copied from a spreadsheet: it becomes a table by itself. Single points: (1,2). A long press on the colour circle has lines between the points.'],
      [/\bonly (?:for|from|between|where)\b|\brestrict|\bdomain\b|\bfrom .* to\b|\bbetween\b/i, 'Only a part: the limit stands behind it in braces, y=x^2 {0<x<3}. `paste` it as LaTeX: y=x^{2}\\left\\{0<x<3\\right\\}; typed by hand, press the right arrow after the power first, or the brace goes up into it.'],
      [/\bpiecewise|\botherwise\b/i, 'Piecewise, y={x<0: x^2, x>=0: 2x}: `paste` it as LaTeX, y=\\left\\{x<0:x^{2},x\\ge0:2x\\right\\}. What stands last without a condition holds for the rest.'],
      [/\binequalit|\bshade|\bregion\b|\barea\b/i, 'Shading: y>2x+1; between two curves f(x)<=y<=g(x){a<=x<=b}. The size: \\int_{0}^{2}f(x)dx (typed: int). < draws a dashed edge, <= a full one.'],
      [/\btangent\b|\bderivative|\bslope at\b/i, 'Tangent: f(x)=x^3, a=1, y=f\'(a)(x-a)+f(a); with the slider a it moves along. Derivative: g(x)=f\'(x) or \\frac{d}{dx}f(x).'],
      [/\bpolar\b|\bparametric|\bcardioid|\brose\b/i, 'Polar: r=1+\\cos(\\theta). Parametric: (\\cos(t),\\sin(t)), and below it the range of t, which begins as 0 to 1: set it to 0 and 2\\pi.'],
      [/\bfolder|\btidy|\borgani[sz]e|\bnotes?\b/i, 'Order: the plus on top has note, table and folder (typing folder in an empty line does it, too); or begin an empty line with " for a note. Lines are dragged into a folder by the number at their left.'],
      [/\bcolou?r|\bdashed|\bdotted|\bthick|\blabel/i, 'Look: a long press on the coloured circle of the line (or the gear on top, then the circle) has colour, thickness and dashes; for a point also Label.'],
      [/\bintersect|\bwhere .* (?:meet|cross)|\bzeros?\b|\broots?\b|\bmaximum|\bminimum/i, 'Special points: click the curve; grey dots mark zeros, highest and lowest points and crossings; a click on one shows its coordinates. They are rounded.'],
    ],
  },
  {
    key: 'geogebra', exe: ['geogebra', 'geogebracalculator', 'geogebragraphing', 'geogebrageometry', 'geogebracas'], page: /(?:^|[-–|] )GeoGebra(?: (?:Classic|Geometry|CAS|3D)(?: Calculator)?)?$|^GeoGebra\b/i, said: /\bgeo ?gebra\b/i, ideas: GRAPH,
    guide: 'GeoGebra. Work in the input bar (Input... in the list on the left): one command, enter, the next. f(x) = x^2 - 3x names a function, A = (1, 2) a point (capital letter), (x - 1)^2 + (y - 2)^2 = 25 a circle, y > 2x + 1 a region. Commands have round brackets and commas. ctrl+z takes back. Closing without saving loses the work: ask.',
    more: [
      [/\bsave|\bexport|\bpicture|\bpng\b|\bshare/i, 'The menu at the top right: Save (.ggb) keeps it editable, Download as or Export image gives PNG and SVG.'],
      [/\bzoom\b|\baxis\b|\baxes\b|\bgrid\b|\bwindow\b/i, 'Command ZoomIn(-2, -5, 8, 10) sets the view (x from, y from, x to, y to); a right click on the empty plane has axes, grid and Show All Objects.'],
    ],
    jobs: [
      [/\bsliders?\b|\banimat/i, 'Slider: a = Slider(-5, 5, 0.1), then f(x) = a x^2; between a letter and a letter write a space or *. Play: right-click it, Animation.'],
      [/\btangent\b/i, 'Tangent: f(x) = x^3, then Tangent(1, f) for x = 1; from a point P: Tangent(P, f), with a circle c Tangent(P, c).'],
      [/\bintegral|\barea\b|\bshade/i, 'Area: Integral(f, 0, 2) shades it and gives its size (below the axis counts as minus); between two: IntegralBetween(f, g, 0, 2). All of it as a function: Integral(f).'],
      [/\bderivative|\bdifferentiate/i, 'Derivative: f\'(x) or Derivative(f); the second: f\'\'(x).'],
      [/\bintersect|\bwhere .* (?:meet|cross)|\bzeros?\b|\broots?\b|\bmaximum|\bminimum|\bextrem/i, 'Special points: Intersect(f, g), Root(f) for polynomials (else Root(f, 0, 5) between 0 and 5), Extremum(f), InflectionPoint(f).'],
      [/\bregress|\bbest fit\b|\btrend ?line|\bfit\b/i, 'Fit: L = {(1, 2), (2, 3), (3, 5)}, then FitLine(L), FitPoly(L, 2), FitExp(L). Data from a sheet: view Spreadsheet, select, Create list of points.'],
      [/\bpiecewise|\bdomain\b|\bonly (?:for|from|between)\b|\brestrict/i, 'Pieces: f(x) = If(x < 0, x^2, 2x); only a part: f(x) = If(0 <= x <= 3, x^2).'],
      [/\btriangle|\bbisector|\bperpendicular|\bparallel|\bmidpoint|\bcircum|\bincircle|\bconstruct/i, 'Construct: Polygon(A, B, C), Midpoint(A, B), PerpendicularBisector(A, B), AngleBisector(A, B, C) (B is the corner), PerpendicularLine(P, g), Line(P, g) parallel, Circle(A, B, C) through three points, Incircle(A, B, C).'],
      [/\bcircle\b|\bpolygon|\bsquare\b|\bhexagon/i, 'Shapes: Circle((1, 2), 5), Circle(A, B) through B, Polygon(A, B, 4) is a square, Polygon(A, B, 6) a hexagon, Segment(A, B), Angle(A, B, C) (over 180: Angle(C, B, A)).'],
      [/\bpolar\b|\bparametric|\bcardioid/i, 'Parametric: Curve(cos(t), sin(t), t, 0, 2pi). Polar r = 1 + cos(θ): Curve((1 + cos(t)) cos(t), (1 + cos(t)) sin(t), t, 0, 2pi).'],
      [/\bsolve\b|\bexact\b|\bequation\b/i, 'Solve: Solve(x^2 = 2x + 3), NSolve(cos(x) = x) as a number; several: Solve({x + y = 3, x - y = 1}, {x, y}).'],
      [/\bcolou?r|\bdashed|\bthick|\blabel|\bname\b/i, 'Look: click the object, then the small style bar; or SetColor(f, "Red"), SetLineThickness(f, 7), ShowLabel(A, true).'],
      [/\b3d\b|\bsurface|\bsphere|\bplane\b/i, '3D: view 3D Graphics; z = x^2 - y^2 a surface, Sphere((0, 0, 0), 2), Cube(A, B), Plane(A, B, C).'],
    ],
  },
  {
    key: 'wolfram', page: /\bWolfram\s?\|?\s?Alpha\b/i, said: /\bwolfram(?: ?alpha)?\b/i, ideas: ['Solve this equation', 'Integrate this', 'Plot this function'],
    guide: 'Wolfram Alpha. Straight to the answer: open https://www.wolframalpha.com/input?i=WORDS (URL-encoded: + is %2B, ^ is %5E). Look first at "Input interpretation": that is how it was understood. Results are pictures: `read` may give little, then zoom. Step-by-step needs Pro. Give the exact form and the decimal number, with the unit.',
    jobs: [
      [/\bsolve\b|\bequation|\bintegra|\bderivative|\bdifferentiate|\blimit\b|\bmatrix|\bseries\b/i, 'It understands: solve x^2-5x+6=0, integrate x^2 sin(x) dx from 0 to pi, derivative of ln(x)/x, limit sin(x)/x as x->0, y\'\'+y=0, eigenvalues {{2,1},{1,2}}.'],
      [/\bplot\b|\bgraph\b/i, 'Plot: plot x^2 sin(x) from -10 to 10; two: plot sin x and cos x; in space: plot3d x^2-y^2.'],
      [/\bunits?\b|\bconvert\b|\bconstant|\bmolar mass/i, 'Units and facts: 5 miles in km, speed of light, molar mass of glucose, 0.1 mol NaCl in grams.'],
      [/\bsteps?\b|\bhow (?:did|do) (?:it|you|they) get\b/i, 'The steps cost money there. For free: work them out in the answer and use Wolfram Alpha only to check the result.'],
    ],
  },
  {
    key: 'chemdraw', exe: ['chemdraw'], said: /\bchem ?draw\b/i, ideas: ['Draw a molecule', 'Name this structure', 'Check this structure'],
    guide: 'ChemDraw. The quickest way to a structure is its name: `menu Structure > Convert Name to Structure`, type it in English, OK. Select it and `menu Structure > Clean Up Structure` sets it in order; red boxes mean a wrong valence. With the mouse over an atom a letter changes it: n, o, s, c. Compare formula and stereo centres with the source before it goes into a paper.',
    jobs: [
      [/\bname\b|\biupac/i, 'Its name: select the structure, `menu Structure > Convert Structure to Name`. Check centres (R/S) and double bonds (E/Z).'],
      [/\bsmiles\b|\binchi\b/i, 'SMILES: copy the text, `menu Edit > Paste Special > SMILES`; the other way `menu Edit > Copy As > SMILES`.'],
      [/\bmass\b|\bformula\b|\bmolecular weight|\banalysis/i, 'Mass and formula: select the structure, `menu View > Show Analysis Window`; Paste writes them under it.'],
      [/\bacs\b|\bjournal|\bpaper\b|\bstyle\b/i, 'For a paper: `menu File > Apply Document Settings from > ACS Document 1996` before drawing, or on all of it afterwards; it sets bond length, width and font.'],
      [/\bexport|\bpng\b|\btiff?\b|\bpicture|\bword\b/i, 'Out of it: `menu File > Save As`, type PNG or TIFF; copied into Word it stays a drawing that ChemDraw can open again.'],
      [/\bnmr\b|\bspectrum/i, 'NMR: select, `menu Structure > Predict 1H-NMR Shifts` (not in every edition). It is an estimate, no measurement: say so.'],
      [/\breaction|\barrow|\bmechanism/i, 'Reaction: arrows are in the tool bar (curved ones with the pen); `menu Structure > Check Structure` before it is done.'],
    ],
  },
  {
    key: 'molview', page: /(?:^|[-–|] )MolView$/i, said: /\bmol ?view\b/i, ideas: ['Show caffeine', 'Show it in 3D', 'Save the picture'],
    guide: 'MolView. Straight to a molecule: open https://molview.org/?q=caffeine, or ?smiles=CCO, ?cid=2519 (PubChem number), ?pdbid=4INS for a protein. The drawing is on the left, the model on the right; after a change to the drawing press 2D to 3D. Give the English name. Check that it is the right one: many names have several forms.',
    jobs: [
      [/\bsave|\bexport|\bpicture|\bpng\b|\bdownload/i, 'Pictures and files: `menu Tools > 3D model image` or Structural formula image; MOL file for other programs in the same menu.'],
      [/\bball|\bstick|\bspace.?fill|\bvan der waals|\bcartoon|\blook/i, 'Look: the Model menu has Ball and Stick, Stick, van der Waals Spheres, Wireframe; the Protein menu Ribbon and Cylinder and Plate.'],
    ],
  },
  {
    key: 'ltspice', exe: ['ltspice', 'xviix64', 'xviix86', 'scad3'], said: /\blt ?spice\b/i, ideas: ['Run the simulation', 'Plot the output', 'Sweep a value'],
    guide: 'LTspice. A circuit can be written as text, which is surer than drawing: a .cir file with one part a line, `R1 in out 1k`, `C1 out 0 100n`, `V1 in 0 SINE(0 1 1k)`, `.tran 5m`, `.end`; File, Open, then the running man starts it. 0 is ground and must be there. m and M both mean milli, a million is Meg. After a run click a wire for its voltage, a part for its current.',
    jobs: [
      [/\bdraw|\bplace|\bcomponent|\bwire\b|\bground\b|\bresistor|\bcapacitor/i, 'Drawing: the Edit menu has Component, Draw Wire, Place GND, Label Net; the keys differ between versions (24 has new ones), so go by the menu. Right-click a part for its value; ctrl+r turns it while it hangs on the mouse.'],
      [/\bfrequency|\bbode|\bcut.?off|\bfilter\b|\bac (?:analysis|sweep)/i, 'Frequency: give the source `AC 1` and use `.ac dec 100 10 1Meg`; the plot shows dB (solid) and phase (dotted). The cut-off is where it is 3 dB lower.'],
      [/\bsweep|\bstep\b|\bseveral values|\bdifferent values/i, 'Several values: the part gets {R}, and the sheet `.step param R 1k 10k 1k` or `.step param R list 1k 4.7k 10k`. A curve for each.'],
      [/\btran\b|\btransient|\btime\b|\brun\b|\bsimulat/i, 'Run: a directive such as `.tran 10m` (about five to ten periods), then the running man. `.op` gives the resting voltages, `.dc V1 0 5 0.1` a sweep of the source.'],
      [/\bmeasure|\bcursor|\brise time|\baverage|\brms\b/i, 'Measure: `.meas TRAN avg AVG V(out)`, `.meas TRAN pp PP V(out)`; the results are in the log (View, SPICE Error Log). Or click the name over the plot for a cursor; ctrl+click gives average and RMS.'],
      [/\berror|\bfloating|\bsingular|\btime ?step/i, 'Errors: "node is floating": no way to ground, add one (perhaps 10Meg). "Singular matrix": sources or coils in a loop. "Time step too small": give sources a rise time and parts a small resistance.'],
      [/\bexport|\bcsv\b|\bpicture/i, 'Data: with the plot in front `menu File > Export data as text`; a picture: `menu Tools > Copy bitmap to Clipboard`.'],
    ],
  },
  {
    key: 'logisim', exe: ['logisim', 'logisim-evolution'], said: /\blogisim\b/i, ideas: ['Make a half adder', 'Test this circuit', 'Start the clock'],
    guide: 'Logisim. Let it build what a table or a formula can say: `menu Window > Combinational Analysis`, name inputs and outputs, fill in the truth table or the Expression, press Build Circuit. The hand tool changes inputs, the arrow selects and draws wires. Bright green is 1, dark green 0, blue not connected, red a conflict, orange a wrong width. Writing over a circuit: confirm.',
    jobs: [
      [/\bclock\b|\btick|\bcounter|\bflip/i, 'Clock: ctrl+t is one tick, ctrl+k starts and stops it; its speed is in the Simulate menu. ctrl+r sets everything back.'],
      [/\btruth table|\btest\b|\bcheck\b|\banaly/i, 'Truth table of what is there: `menu Project > Analyze Circuit` (inputs and outputs need labels; no memory in it).'],
      [/\bsub ?circuit|\breuse|\bmodule/i, 'A part of its own: `menu Project > Add Circuit`, name it, draw it with labelled pins; then it can be placed from the list on the left.'],
      [/\bwidth|\bincompatible|\bbits?\b|\bsplitter|\bbus\b/i, 'Orange wires: both ends need the same Data Bits (in the table at the bottom left). A Splitter takes a bundle apart.'],
      [/\bexport|\bpicture|\bimage\b/i, 'Picture: `menu File > Export Image`, PNG, tick the circuits.'],
    ],
  },
];

module.exports = { programs };
