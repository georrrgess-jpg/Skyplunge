'use strict';
// Maths as it is spoken, to LaTeX. Each line that begins with = is sure, with ~ it is the usual reading and a note says how else
// it could be meant. All of them were set once with the real LaTeX (amsmath, mhchem) and looked at.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { toLatex, FAMOUS } = require('../src/main/craft/study/equation');

const SAID = String.raw`
integral from zero to pi of sine x squared
~ \int_0^{\pi} \sin\left(x^2\right)\,dx
integral from zero to pi of sine squared x d x
= \int_0^{\pi} \sin^2 x\,dx
a over b plus c
~ \frac{a}{b} + c
a plus b over c
= a + \frac{b}{c}
the quantity a plus b over c
= \frac{a + b}{c}
a plus b all over c
= \frac{a + b}{c}
a plus b all over c plus d
~ \frac{a + b}{c + d}
x equals negative b plus or minus the square root of b squared minus four a c all over two a
= x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}
square root of x plus one
~ \sqrt{x + 1}
square root of two over two
= \frac{\sqrt{2}}{2}
square root of g over l
~ \sqrt{\frac{g}{l}}
cube root of eight
= \sqrt[3]{8}
one half m v squared
= \frac{1}{2}mv^2
E equals m c squared
= E = mc^2
X squared plus Y squared equals Z squared
= x^2 + y^2 = z^2
x squared plus y squared equals r squared
= x^2 + y^2 = r^2
the quantity x plus y squared
~ \left(x + y\right)^2
x plus y quantity squared
= \left(x + y\right)^2
x sub i
= x_i
a sub i j
= a_{ij}
x sub n plus one equals two x sub n
~ x_{n+1} = 2x_n
sum from i equals 1 to n of i squared
= \sum_{i=1}^n i^2
sum from k equals zero to infinity of x to the k over k factorial
= \sum_{k=0}^{\infty} \frac{x^k}{k!}
product from i equals one to n of x sub i
= \prod_{i=1}^n x_i
sum over i of p sub i log p sub i
= \sum_i p_i \log p_i
limit as x approaches zero of sine x over x
= \lim_{x \to 0} \frac{\sin x}{x}
limit as x approaches zero from the right of one over x
= \lim_{x \to 0^+} \frac{1}{x}
limit as n goes to infinity of the quantity one plus one over n end quantity to the n
= \lim_{n \to \infty} \left(1 + \frac{1}{n}\right)^n
d y d x equals two x
= \frac{dy}{dx} = 2x
dy/dx = 3x^2
= \frac{dy}{dx} = 3x^2
d squared y d x squared
= \frac{d^2y}{dx^2}
d squared y over d x squared plus omega squared y equals zero
= \frac{d^2y}{dx^2} + \omega^2y = 0
d by d x of sine x
= \frac{d}{dx} \sin x
derivative of x cubed with respect to x
= \frac{d}{dx} x^3
partial f partial x
= \frac{\partial f}{\partial x}
partial squared f partial x partial y
= \frac{\partial^2 f}{\partial x\,\partial y}
partial derivative of f with respect to y
= \frac{\partial f}{\partial y}
second derivative of f with respect to x
= \frac{d^2f}{dx^2}
f prime of x equals two x
= f'(x) = 2x
f double prime of x
= f''(x)
f of x plus h minus f of x all over h
~ \frac{f(x+h) - f(x)}{h}
f of x equals x squared plus three x minus five
= f(x) = x^2 + 3x - 5
f of x comma y equals x squared plus y squared
= f(x, y) = x^2 + y^2
f of x plus g of x
= f(x) + g(x)
e to the i pi plus one equals zero
= e^{i\pi} + 1 = 0
e to the minus x squared over two
~ e^{-\frac{x^2}{2}}
e to the x plus one
~ e^x + 1
x to the n minus one
~ x^{n-1}
two to the n
= 2^n
x to the one half
= x^{\frac{1}{2}}
x to the third
= x^3
integral from negative infinity to infinity of e to the minus x squared d x
= \int_{-\infty}^{\infty} e^{-x^2}\,dx
integral of x squared d x
= \int x^2\,dx
integral of one over x d x equals natural log of the absolute value of x plus c
= \int \frac{1}{x}\,dx = \ln \left|x\right| + c
double integral over D of f of x comma y d a
= \iint_D f(x, y)\,dA
integral from zero to one of integral from zero to x of x y d y d x
= \int_0^1 \int_0^x xy\,dy\,dx
matrix with rows one two and three four
= \begin{pmatrix} 1 & 2 \\ 3 & 4 \end{pmatrix}
two by two matrix a b c d
= \begin{pmatrix} a & b \\ c & d \end{pmatrix}
three by three identity matrix
= I_3
column vector one two three
= \begin{pmatrix} 1 \\ 2 \\ 3 \end{pmatrix}
vector v dot vector w equals zero
= \vec{v} \cdot \vec{w} = 0
a cross b
= a \times b
gradient of f
= \nabla f
divergence of F equals zero
= \nabla \cdot F = 0
curl of F
= \nabla \times F
laplacian of u
= \nabla^2 u
A transpose A
= A^{\mathsf{T}}A
A inverse
= A^{-1}
determinant of A
= \det\left(A\right)
norm of x
= \left\|x\right\|
the l2 norm of x
= \left\|x\right\|_2
absolute value of x less than delta
= \left|x\right| < \delta
n choose k
= \binom{n}{k}
n factorial over k factorial times the quantity n minus k end quantity factorial
~ \frac{n!}{k!\left(n - k\right)!}
expected value of X
= \mathbb{E}\left[X\right]
expected value of x squared minus the square of the expected value of x
~ \mathbb{E}\left[x^2\right] - \mathbb{E}\left[x\right]^2
variance of X
= \operatorname{Var}\left(X\right)
probability of A given B
= \mathbb{P}\left(A \mid B\right)
P of A given B equals P of B given A times P of A over P of B
= P\left(A \mid B\right) = \frac{P\left(B \mid A\right)\,P\left(A\right)}{P\left(B\right)}
for all epsilon greater than zero there exists delta greater than zero such that absolute value of x minus a less than delta implies absolute value of f of x minus L less than epsilon
= \forall \varepsilon > 0\; \exists \delta > 0 : \left|x - a\right| < \delta \implies \left|f(x) - L\right| < \varepsilon
for all x in the real numbers x squared is greater than or equal to zero
= \forall x \in \mathbb{R} :\; x^2 \geq 0
x is in the real numbers
= x \in \mathbb{R}
the set of all x such that x is greater than zero
= \left\{ x \mid x > 0 \right\}
A union B
= A \cup B
A intersect B equals the empty set
= A \cap B = \emptyset
A is a subset of B
= A \subseteq B
a is congruent to b mod n
= a \equiv b \pmod{n}
alpha plus beta equals gamma
= \alpha + \beta = \gamma
delta x over delta t
= \frac{\Delta x}{\Delta t}
capital delta x
= \Delta x
sigma squared
= \sigma^2
theta equals ninety degrees
= \theta = 90^{\circ}
sine of two x equals two sine x cosine x
= \sin\left(2x\right) = 2\sin x \cos x
sine squared theta plus cosine squared theta equals one
= \sin^2 \theta + \cos^2 \theta = 1
log base two of eight equals three
= \log_2 8 = 3
log base 10 of x
= \log_{10} x
natural log of x y equals natural log of x plus natural log of y
= \ln\left(xy\right) = \ln x + \ln y
tangent of theta equals sine theta over cosine theta
= \tan \theta = \frac{\sin \theta}{\cos \theta}
arc tangent of y over x
~ \arctan\left(\frac{y}{x}\right)
pi r squared
= \pi r^2
two pi r
= 2\pi r
four thirds pi r cubed
= \frac{4}{3}\pi r^3
x hat
= \hat{x}
x bar equals one over n sum from i equals one to n of x sub i
= \bar{x} = \frac{1}{n}\sum_{i=1}^n x_i
two H two plus O two yields two H two O
= \ce{2H2 + O2 -> 2H2O}
C H four plus two O two yields C O two plus two H two O
= \ce{CH4 + 2O2 -> CO2 + 2H2O}
N two plus three H two is in equilibrium with two N H three
= \ce{N2 + 3H2 <=> 2NH3}
H two S O four
= \ce{H2SO4}
methane plus oxygen yields carbon dioxide and water
~ \ce{CH4 + O2 -> CO2 + H2O}
N a plus plus C l minus yields N a C l
= \ce{Na^+ + Cl^- -> NaCl}
hbar over two
= \frac{\hbar}{2}
i h bar
= i\hbar
negative one half
= -\frac{1}{2}
x is not equal to y
= x \neq y
x is approximately equal to three point one four
= x \approx 3.14
one over the square root of two pi
= \frac{1}{\sqrt{2\pi}}
one over two pi
~ \frac{1}{2\pi}
a x squared plus b x plus c equals zero
= ax^2 + bx + c = 0
F equals G m sub one m sub two over r squared
= F = \frac{Gm_1m_2}{r^2}
y equals m x plus b
= y = mx + b
write the equation a squared plus b squared equals c squared
= a^2 + b^2 = c^2
floor of x
= \left\lfloor x \right\rfloor
x mod n
= x \bmod n
two x plus three y is less than or equal to twelve
= 2x + 3y \leq 12
integral of sine of x d x
= \int \sin x\,dx
integral from a to b of f of x d x equals capital F of b minus capital F of a
= \int_a^b f(x)\,dx = F(b) - F(a)
cosine of the quantity x plus y
= \cos\left(x + y\right)
cosine of open paren x plus y close paren
= \cos\left(x + y\right)
open parenthesis x plus one close parenthesis open parenthesis x minus one close parenthesis
= \left(x + 1\right)\left(x - 1\right)
r equals the square root of x squared plus y squared
= r = \sqrt{x^2 + y^2}
square root of x plus square root of y
= \sqrt{x} + \sqrt{y}
a sub one plus a sub two plus dot dot dot plus a sub n
= a_1 + a_2 + \cdots + a_n
v equals d x d t
= v = \frac{dx}{dt}
F equals m d v d t
= F = m\frac{dv}{dt}
maximum over x of f of x
= \max_x f(x)
contour integral over C of f of z d z
= \oint_C f(z)\,dz
sine of pi over two equals one
= \sin\left(\frac{\pi}{2}\right) = 1
sine of x over x
= \frac{\sin x}{x}
cosine x over two
~ \frac{\cos x}{2}
probability that X equals 3
~ \mathbb{P}\left(X = 3\right)
x is in the real numbers to the n
= x \in \mathbb{R}^n
one plus x squared all to the n
= \left(1 + x^2\right)^n
the fourth root of sixteen
= \sqrt[4]{16}
two times three equals six
= 2 \times 3 = 6
two times pi times r
= 2\pi \cdot r
x over two times y
~ \frac{x}{2} \cdot y
second partial derivative of u with respect to t
= \frac{\partial^2 u}{\partial t^2}
partial u partial t equals alpha partial squared u partial x squared
= \frac{\partial u}{\partial t} = \alpha\frac{\partial^2 u}{\partial x^2}
integral from zero to infinity of x to the n e to the minus x d x equals n factorial
= \int_0^{\infty} x^ne^{-x}\,dx = n!
the integral of e to the x d x equals e to the x plus c
= \int e^x\,dx = e^x + c
sum from n equals one to infinity of one over n squared equals pi squared over six
= \sum_{n=1}^{\infty} \frac{1}{n^2} = \frac{\pi^2}{6}
the limit as h approaches zero of f of x plus h minus f of x all over h
~ \lim_{h \to 0} \frac{f(x+h) - f(x)}{h}
log of x plus one
~ \log x + 1
there exists an x such that x squared equals two
= \exists x : x^2 = 2
if x is greater than zero then x squared is greater than zero
= \text{if } x > 0 \text{ then } x^2 > 0
x equals one or x equals two
= x = 1 \text{ or } x = 2
A sub i j equals zero
= A_{ij} = 0
vector F equals m vector a
= \vec{F} = m\vec{a}
F equals q the quantity E plus v cross B
= F = q\left(E + v \times B\right)
the set of one, two, three
= \left\{ 1, 2, 3 \right\}
three x squared minus two x plus one
= 3x^2 - 2x + 1
two thirds x
= \frac{2}{3}x
x squared over a squared plus y squared over b squared equals one
= \frac{x^2}{a^2} + \frac{y^2}{b^2} = 1
minus x
= -x
i squared equals negative one
= i^2 = -1
epsilon sub zero
= \varepsilon_0
rho g h
= \rho gh
p equals h over lambda
= p = \frac{h}{\lambda}
one over f equals one over u plus one over v
= \frac{1}{f} = \frac{1}{u} + \frac{1}{v}
u dot v equals norm of u times norm of v times cosine theta
= u \cdot v = \left\|u\right\| \cdot \left\|v\right\| \cdot \cos \theta
C a two plus plus C O three two minus yields C a C O three
= \ce{Ca^2+ + CO3^2- -> CaCO3}
F e two O three plus three C O yields two F e plus three C O two
= \ce{Fe2O3 + 3CO -> 2Fe + 3CO2}
H 2 O
= \ce{H2O}
twenty five percent
= 25\%
y prime prime plus y equals zero
= y'' + y = 0
d x over d t equals negative k x
= \frac{dx}{dt} = -kx
the square root of open parenthesis x plus one close parenthesis over two
= \frac{\sqrt{x + 1}}{2}
integral from 1 to 2 of 3x^2 dx = 7
= \int_1^2 3x^2\,dx = 7
x² + y² = z²
= x^2 + y^2 = z^2
the quantity x plus one end quantity times the quantity x minus one
= \left(x + 1\right)\left(x - 1\right)
b squared minus four a c
= b^2 - 4ac
sigma equals the square root of the variance of X
= \sigma = \sqrt{\operatorname{Var}\left(X\right)}
covariance of X and Y
= \operatorname{Cov}\left(X, Y\right)
P of A or B equals P of A plus P of B minus P of A and B
= P\left(A \cup B\right) = P\left(A\right) + P\left(B\right) - P\left(A \cap B\right)
a times the quantity b plus c equals a b plus a c
= a\left(b + c\right) = ab + ac
lambda sub max
= \lambda_{\text{max}}
v sub zero squared over two g
~ \frac{v_0^2}{2g}
write x squared
= x^2
the derivative of sine x is cosine x
= \frac{d}{dx} \sin x = \cos x
three choose two equals three
= \binom{3}{2} = 3
integral over C of F dot d r
= \int_C F \cdot dr
norm of x plus y is less than or equal to norm of x plus norm of y
= \left\|x + y\right\| \leq \left\|x\right\| + \left\|y\right\|
absolute value of x y equals absolute value of x times absolute value of y
= \left|xy\right| = \left|x\right| \cdot \left|y\right|
P of the quantity A given B
= P\left(A \mid B\right)
f of g of x
= f(g(x))
f of x equals one over the quantity one plus e to the minus x end quantity
= f(x) = \frac{1}{1 + e^{-x}}
the quantity x squared plus y squared over two
~ \frac{x^2 + y^2}{2}
the quantity x squared plus one squared
~ \left(x^2 + 1^2\right)
sine of x plus cosine of x
= \sin x + \cos x
sine of omega t plus phi
~ \sin\left(\omega t\right) + \varphi
A e to the i k x
= Ae^{ikx}
integral of cosine squared of x d x
= \int \cos^2 x\,dx
triple integral over V of rho d v
= \iiint_V \rho\,dV
y equals a sine of b x plus c
~ y = a \sin\left(bx\right) + c
the square root of three over two
= \frac{\sqrt{3}}{2}
one over the square root of one minus v squared over c squared
= \frac{1}{\sqrt{1 - \frac{v^2}{c^2}}}
gamma equals one over the square root of one minus v squared over c squared
= \gamma = \frac{1}{\sqrt{1 - \frac{v^2}{c^2}}}
x to the two n plus one
~ x^{2n+1}
sum from n equals zero to infinity of x to the n equals one over the quantity one minus x
= \sum_{n=0}^{\infty} x^n = \frac{1}{1 - x}
five factorial equals one hundred twenty
= 5! = 120
A times B
= A \cdot B
log base a of x
= \log_a x
limit of f of x as x approaches zero
= \lim_{x \to 0} f(x)
eleven thirds
= \frac{11}{3}
F of x
= F(x)
T sub one minus T sub two
= T_1 - T_2
for all x there exists y such that x plus y equals zero
= \forall x\; \exists y : x + y = 0
x squared plus two x y plus y squared equals x plus y quantity squared
= x^2 + 2xy + y^2 = \left(x + y\right)^2
minus b over two a
~ -\frac{b}{2a}
ten to the minus three
= 10^{-3}
six point oh two times ten to the twenty three
= 6.02 \cdot 10^{23}
six point zero two times ten to the 23
= 6.02 \cdot 10^{23}
k T over q
= \frac{kT}{q}
R one R two over R one plus R two
~ \frac{R_1R_2}{R_1} + R_2
two to the ten equals one thousand twenty four
= 2^{10} = 1024
column vector x one y two
= \begin{pmatrix} x \\ 1 \\ y \\ 2 \end{pmatrix}
x plus y all over x minus y
~ \frac{x + y}{x - y}
the derivative of x squared plus three x
~ \frac{d}{dx} \left(x^2 + 3x\right)
the square root of the quantity x plus one end quantity
= \sqrt{x + 1}
partial derivative of the quantity x squared y plus z with respect to x
= \frac{\partial \left(x^2y + z\right)}{\partial x}
two thirds plus one sixth equals five sixths
= \frac{2}{3} + \frac{1}{6} = \frac{5}{6}
a over the quantity b plus c
= \frac{a}{b + c}
f of x equals sine of x over x
= f(x) = \frac{\sin x}{x}
nine hundred and ninety nine thousand nine hundred and ninety nine plus one
= 999999 + 1
x is in A
= x \in A
x in A union B
= x \in A \cup B
`.trim().split('\n');
const NOT = `
what is the weather
open the window
a
photosynthesis is great
x plus
make me a sandwich
two and two
Rn maps
hello how are you
I think so
what time is it
play a song
set a timer for five minutes
the product of x and y
one two three
root mean square
the integral from a to b of f of x d x is the area
x is a vector
x equals five or
three hundred sixty five days
not equal
a DJ
a b c
N H S
type 40
And so on.
two hundred and fifty
type 12 in 5
integral
square root of
x equals equals two
sum of the parts
the limit is reached
it is over
make the text bigger
matrix one two three
P plus
`.trim().split('\n');

test(`${SAID.length / 2} formulas as they are spoken`, () => {
  const wrong = [];
  assert.ok(SAID.length >= 240);
  for (let i = 0; i < SAID.length; i += 2) {
    const got = toLatex(SAID[i]), is = got ? `${got.sure ? '=' : '~'} ${got.latex}` : 'null';
    if (is !== SAID[i + 1]) wrong.push([SAID[i], SAID[i + 1], is]);
    if (got) assert.equal(got.sure, !got.notes.length);
  }
  assert.deepEqual(wrong, []);
});

test('what is no formula, or not understood to the last word, is none', () => {
  assert.deepEqual(NOT.map((t) => [t, toLatex(t)]).filter(([, x]) => x), []);
  for (const t of ['', null, undefined, 'x '.repeat(400)]) assert.equal(toLatex(t), null);
});

test('the note says how the other reading is said', () => {
  assert.match(toLatex('integral from zero to pi of sine x squared').notes.join(), /sine squared x/);
  assert.match(toLatex('a over b plus c').notes.join(), /over the quantity/);
  assert.match(toLatex('hydrogen plus oxygen yields water').notes.join(), /isn’t balanced: 2 O before, 1 after/);
  assert.equal(toLatex('hydrogen plus oxygen yields water').latex, '\\ce{H2 + O2 -> H2O}');
});

test('formulas by their name', () => {
  assert.ok(FAMOUS.length >= 40);
  for (const [t, re] of [['the quadratic formula', /4ac/], ['write the quadratic formula please', /4ac/], ['Bayes’ theorem', /P\(B \\mid A\)/], ['Bayes theorem', /mid/], ['Schrödinger equation', /hbar/], ['schrodinger’s equation', /hbar/], ['Euler\'s identity', /\\pi/], ['the ideal gas law', /nRT/], ['Heisenberg uncertainty principle', /Delta x/], ['the formula for the area of a circle', /r\^2/]]) {
    const got = toLatex(t);
    assert.ok(got?.sure && re.test(got.latex) && got.name, t);
  }
  for (const t of ['who found the quadratic formula', 'explain Bayes theorem', 'the chain rule is hard']) assert.equal(toLatex(t), null, t);
  for (const f of FAMOUS) {
    assert.ok(toLatex(f.say.replace(/\(\?:.*/, '')) || /\(/.test(f.say), f.say);
    let deep = 0;
    for (const c of f.latex.replace(/\\[{}]/g, '')) { deep += c === '{' ? 1 : c === '}' ? -1 : 0; assert.ok(deep >= 0, f.name); }
    assert.equal(deep, 0, f.name);
  }
});
