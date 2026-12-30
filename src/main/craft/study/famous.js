'use strict';
// Formulas that are asked for by their name, for ./equation.js: "the quadratic formula", "Bayes' theorem". Each stands here in its
// usual textbook form.
const F = String.raw;
/** [names, separated by |, LaTeX, the name as it is told] */
const FAMOUS = [
  ['quadratic formula|abc formula|midnight formula', F`x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}`, 'the quadratic formula'],
  ['pythagorean theorem|pythagoras theorem|theorem of pythagoras', F`a^2 + b^2 = c^2`, 'the Pythagorean theorem'],
  ['law of cosines|cosine rule|cosine law', F`c^2 = a^2 + b^2 - 2ab\cos\gamma`, 'the law of cosines'],
  ['law of sines|sine rule|sine law', F`\frac{a}{\sin\alpha} = \frac{b}{\sin\beta} = \frac{c}{\sin\gamma}`, 'the law of sines'],
  ['eulers identity', F`e^{i\pi} + 1 = 0`, 'Euler’s identity'],
  ['eulers formula', F`e^{ix} = \cos x + i\sin x`, 'Euler’s formula'],
  ['de moivres (?:formula|theorem)', F`(\cos x + i\sin x)^n = \cos(nx) + i\sin(nx)`, 'de Moivre’s formula'],
  ['binomial theorem|binomial formula', F`(x + y)^n = \sum_{k=0}^{n} \binom{n}{k} x^{n-k} y^k`, 'the binomial theorem'],
  ['fundamental theorem of calculus', F`\int_a^b f(x)\,dx = F(b) - F(a), \quad F' = f`, 'the fundamental theorem of calculus'],
  ['integration by parts(?: formula)?', F`\int u\,dv = uv - \int v\,du`, 'integration by parts'],
  ['product rule', F`(fg)' = f'g + fg'`, 'the product rule'],
  ['quotient rule', F`\left(\frac{f}{g}\right)' = \frac{f'g - fg'}{g^2}`, 'the quotient rule'],
  ['chain rule', F`(f \circ g)'(x) = f'(g(x))\,g'(x)`, 'the chain rule'],
  ['definition of (?:the|a) derivative|difference quotient|limit definition of (?:the|a) derivative', F`f'(x) = \lim_{h \to 0} \frac{f(x+h) - f(x)}{h}`, 'the definition of the derivative'],
  ['taylor series|taylor expansion|taylors (?:theorem|formula)', F`f(x) = \sum_{n=0}^{\infty} \frac{f^{(n)}(a)}{n!}(x-a)^n`, 'the Taylor series'],
  ['maclaurin series', F`f(x) = \sum_{n=0}^{\infty} \frac{f^{(n)}(0)}{n!}x^n`, 'the Maclaurin series'],
  ['fourier transform', F`\hat{f}(\xi) = \int_{-\infty}^{\infty} f(x)\, e^{-2\pi i x \xi}\,dx`, 'the Fourier transform'],
  ['fourier series', F`f(x) = \frac{a_0}{2} + \sum_{n=1}^{\infty} \left(a_n \cos(nx) + b_n \sin(nx)\right)`, 'the Fourier series, for period 2π'],
  ['laplace transform', F`\mathcal{L}\{f\}(s) = \int_0^{\infty} f(t)\, e^{-st}\,dt`, 'the Laplace transform'],
  ['geometric series(?: formula)?|sum of a geometric series', F`\sum_{n=0}^{\infty} ar^n = \frac{a}{1-r}, \quad |r| < 1`, 'the geometric series'],
  ['gaussian integral', F`\int_{-\infty}^{\infty} e^{-x^2}\,dx = \sqrt{\pi}`, 'the Gaussian integral'],
  ['stokes theorem', F`\oint_{\partial S} \vec{F} \cdot d\vec{r} = \iint_S (\nabla \times \vec{F}) \cdot d\vec{S}`, 'Stokes’ theorem'],
  ['divergence theorem|gauss(?:s|es)? theorem', F`\iiint_V (\nabla \cdot \vec{F})\,dV = \iint_{\partial V} \vec{F} \cdot d\vec{S}`, 'the divergence theorem'],
  ['greens theorem', F`\oint_{\partial D} (P\,dx + Q\,dy) = \iint_D \left(\frac{\partial Q}{\partial x} - \frac{\partial P}{\partial y}\right) dA`, 'Green’s theorem'],
  ['cauchys integral formula|cauchy integral formula', F`f(a) = \frac{1}{2\pi i} \oint_{\gamma} \frac{f(z)}{z - a}\,dz`, 'Cauchy’s integral formula'],
  ['cauchy schwarz inequality|cauchy schwarz', F`\left|\langle u, v \rangle\right| \leq \left\|u\right\| \left\|v\right\|`, 'the Cauchy–Schwarz inequality'],
  ['triangle inequality', F`\left\|x + y\right\| \leq \left\|x\right\| + \left\|y\right\|`, 'the triangle inequality'],
  ['bayes(?:s|es)?(?: theorem| rule| law| formula)', F`P(A \mid B) = \frac{P(B \mid A)\,P(A)}{P(B)}`, 'Bayes’ theorem'],
  ['normal distribution|gaussian distribution|bell curve', F`f(x) = \frac{1}{\sigma\sqrt{2\pi}}\, e^{-\frac{(x-\mu)^2}{2\sigma^2}}`, 'the density of the normal distribution'],
  ['binomial distribution', F`P(X = k) = \binom{n}{k} p^k (1-p)^{n-k}`, 'the binomial distribution'],
  ['poisson distribution', F`P(X = k) = \frac{\lambda^k e^{-\lambda}}{k!}`, 'the Poisson distribution'],
  ['(?:sample )?standard deviation(?: formula)?', F`s = \sqrt{\frac{1}{n-1} \sum_{i=1}^{n} (x_i - \bar{x})^2}`, 'the sample standard deviation; for a whole population it is n instead of n − 1'],
  ['compound interest(?: formula)?', F`A = P\left(1 + \frac{r}{n}\right)^{nt}`, 'compound interest'],
  ['schrodinger equation|schrodingers equation|time dependent schrodinger equation', F`i\hbar \frac{\partial}{\partial t} \Psi(\mathbf{r}, t) = \left(-\frac{\hbar^2}{2m}\nabla^2 + V(\mathbf{r}, t)\right) \Psi(\mathbf{r}, t)`, 'the time-dependent Schrödinger equation'],
  ['time independent schrodinger equation|stationary schrodinger equation', F`-\frac{\hbar^2}{2m}\nabla^2 \psi(\mathbf{r}) + V(\mathbf{r})\,\psi(\mathbf{r}) = E\,\psi(\mathbf{r})`, 'the time-independent Schrödinger equation'],
  ['mass energy equivalence|einsteins equation|einsteins famous (?:equation|formula)', F`E = mc^2`, 'mass–energy equivalence'],
  ['einstein field equations?|einsteins field equations?', F`R_{\mu\nu} - \frac{1}{2} R\, g_{\mu\nu} + \Lambda g_{\mu\nu} = \frac{8\pi G}{c^4} T_{\mu\nu}`, 'the Einstein field equations'],
  ['newtons second law', F`\vec{F} = m\vec{a}`, 'Newton’s second law'],
  ['newtons law of (?:universal )?gravitation|law of gravitation|law of universal gravitation', F`F = G \frac{m_1 m_2}{r^2}`, 'Newton’s law of gravitation'],
  ['coulombs law', F`F = \frac{1}{4\pi\varepsilon_0} \frac{q_1 q_2}{r^2}`, 'Coulomb’s law'],
  ['ohms law', F`U = RI`, 'Ohm’s law; in English books often V = IR'],
  ['ideal gas law|ideal gas equation', F`pV = nRT`, 'the ideal gas law'],
  ['maxwells equations|maxwell equations', F`\begin{aligned} \nabla \cdot \mathbf{E} &= \frac{\rho}{\varepsilon_0} & \nabla \cdot \mathbf{B} &= 0 \\ \nabla \times \mathbf{E} &= -\frac{\partial \mathbf{B}}{\partial t} & \nabla \times \mathbf{B} &= \mu_0 \mathbf{J} + \mu_0 \varepsilon_0 \frac{\partial \mathbf{E}}{\partial t} \end{aligned}`, 'Maxwell’s equations'],
  ['navier stokes equations?', F`\rho \left(\frac{\partial \mathbf{u}}{\partial t} + (\mathbf{u} \cdot \nabla)\mathbf{u}\right) = -\nabla p + \mu \nabla^2 \mathbf{u} + \mathbf{f}, \quad \nabla \cdot \mathbf{u} = 0`, 'the Navier–Stokes equations, for an incompressible fluid'],
  ['wave equation', F`\frac{\partial^2 u}{\partial t^2} = c^2 \nabla^2 u`, 'the wave equation'],
  ['heat equation|diffusion equation', F`\frac{\partial u}{\partial t} = \alpha \nabla^2 u`, 'the heat equation'],
  ['(?:heisenberg )?uncertainty principle|heisenbergs uncertainty principle', F`\Delta x\, \Delta p \geq \frac{\hbar}{2}`, 'the uncertainty principle'],
  ['(?:special relativity )?lorentz factor', F`\gamma = \frac{1}{\sqrt{1 - \frac{v^2}{c^2}}}`, 'the Lorentz factor'],
  ['bernoullis equation|bernoulli equation', F`p + \frac{1}{2}\rho v^2 + \rho g h = \text{const.}`, 'Bernoulli’s equation'],
  ['nernst equation', F`E = E^{\circ} - \frac{RT}{zF} \ln Q`, 'the Nernst equation'],
  ['arrhenius equation', F`k = A e^{-\frac{E_a}{RT}}`, 'the Arrhenius equation'],
  ['henderson hasselbalch(?: equation)?', F`\mathrm{pH} = \mathrm{p}K_a + \log_{10} \frac{[\mathrm{A}^-]}{[\mathrm{HA}]}`, 'the Henderson–Hasselbalch equation'],
  ['michaelis menten(?: equation| kinetics)?', F`v = \frac{V_{\max} [S]}{K_M + [S]}`, 'the Michaelis–Menten equation'],
  ['gibbs free energy(?: equation)?', F`\Delta G = \Delta H - T \Delta S`, 'the Gibbs free energy'],
  ['photosynthesis(?: equation| reaction)', F`\ce{6CO2 + 6H2O -> C6H12O6 + 6O2}`, 'photosynthesis'],
  ['softmax(?: function)?', F`\operatorname{softmax}(z)_i = \frac{e^{z_i}}{\sum_{j=1}^{K} e^{z_j}}`, 'the softmax function'],
  ['(?:logistic|sigmoid) function', F`\sigma(x) = \frac{1}{1 + e^{-x}}`, 'the logistic function'],
  ['area of a circle', F`A = \pi r^2`, 'the area of a circle'],
  ['volume of a sphere', F`V = \frac{4}{3}\pi r^3`, 'the volume of a sphere'],
  ['eigenvalue equation|definition of (?:an )?eigenvalues?', F`A\vec{v} = \lambda \vec{v}`, 'the eigenvalue equation'],
].map(([names, latex, name]) => ({ re: new RegExp(`^(?:${names})$`), latex, name, say: names.split('|')[0] }));

/** The formula with that name, when nothing else was said. */
function famous(text) {
  const t = String(text).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f'’‘]/g, '').replace(/[^a-z\d ]+/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^(?:(?:please|bob|can you|write|type|insert|add|give me|show me|put|down|in|here|for|formula|equation|latex|of|a|an|the) )+/, '').replace(/ (?:please|here|in latex|as latex|in)$/g, '');
  return FAMOUS.find((f) => f.re.test(t) || f.re.test(t.replace(/ (?:formula|equation)$/, ''))) || null;
}

module.exports = { famous, FAMOUS };
