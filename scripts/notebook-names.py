# Writes src/main/craft/notebook/names.json: what the code in a notebook may import and which names may stand behind a dot.
# Taken from the real libraries, so that ordinary analysis just works, without all that opens files, programs or the network.
# Run it with a Python that has the libraries:  python scripts/notebook-names.py
import importlib, inspect, json, os, re, sys, types, warnings
warnings.filterwarnings('ignore')

MODULES = '''math cmath statistics random datetime time calendar collections itertools functools re string textwrap decimal fractions json dataclasses typing warnings bisect heapq
numpy numpy.random numpy.linalg numpy.fft numpy.polynomial numpy.testing numpy.ma
pandas pandas.plotting pandas.api.types pandas.tseries.offsets
matplotlib matplotlib.pyplot matplotlib.ticker matplotlib.dates matplotlib.colors matplotlib.cm matplotlib.patches matplotlib.lines matplotlib.gridspec matplotlib.animation
seaborn
scipy scipy.stats scipy.optimize scipy.signal scipy.integrate scipy.interpolate scipy.linalg scipy.constants scipy.spatial scipy.spatial.distance scipy.cluster scipy.cluster.hierarchy scipy.special scipy.fft scipy.ndimage scipy.sparse
statsmodels statsmodels.api statsmodels.formula.api statsmodels.stats statsmodels.stats.multicomp statsmodels.stats.multitest statsmodels.stats.anova statsmodels.stats.power statsmodels.stats.proportion statsmodels.stats.diagnostic statsmodels.stats.outliers_influence statsmodels.stats.weightstats statsmodels.stats.contingency_tables statsmodels.stats.stattools statsmodels.tsa statsmodels.tsa.api statsmodels.tsa.stattools statsmodels.tsa.seasonal statsmodels.tsa.arima.model statsmodels.tsa.holtwinters statsmodels.graphics statsmodels.graphics.gofplots statsmodels.graphics.tsaplots statsmodels.nonparametric statsmodels.nonparametric.smoothers_lowess statsmodels.tools.tools
sklearn sklearn.linear_model sklearn.model_selection sklearn.metrics sklearn.preprocessing sklearn.pipeline sklearn.compose sklearn.impute sklearn.ensemble sklearn.tree sklearn.neighbors sklearn.svm sklearn.cluster sklearn.decomposition sklearn.naive_bayes sklearn.dummy sklearn.inspection sklearn.manifold sklearn.feature_selection sklearn.feature_extraction sklearn.feature_extraction.text sklearn.discriminant_analysis sklearn.neural_network
sympy
pingouin
lifelines lifelines.statistics'''.split()

# Nothing that reads, writes, starts, loads or runs text as code. The few that may read and write files are named below, and
# where they may do so is watched over while it runs.
NEVER = re.compile(r'^_|^(read_|to_(?!numeric|datetime|timedelta|list|dict|numpy|frame|period|timestamp|string|records|offset|rgba?|hex|rgba_array|coo|flat_index|pydatetime|markdown|latex|html|julian|pytimedelta|table|matrix|dense|array|sparse|native_types|excel|csv)|load|save|dump|fromfile|tofile|memmap|open|eval|exec|compile|system|popen|spawn|DataSource|fetch_|get_sample_data|get_file|cbook|getfile|urlopen|request|install|import_|ctypes|ctypeslib|f2py|distutils|get_include|get_rdataset|get_data|get_path|switch_backend|use$|lambdify$|sympify$|parse_expr|preview|plotting|init_session|HDFStore|ExcelFile|ExcelWriter|set_loglevel|webuse|cache_dir|run_module|runpy|test$|pickle|unpickle|set_printoptions_file|joblib|register_|option_context_file|get_option_file|rc_file|rc_params_from|matplotlib_fname|get_configdir|get_cachedir|ptp_file|breakpoint|input$|globals$|locals$|vars$|getattr|setattr|delattr|attrgetter|methodcaller|settrace|setprofile|modules$|path$|environ|argv|exit|quit)')
FILES = ['read_csv', 'read_excel', 'ExcelFile', 'sheet_names', 'read_table', 'loadtxt', 'genfromtxt', 'to_csv', 'to_excel', 'savefig', 'to_html', 'to_latex', 'to_markdown', 'to_string', 'loads', 'dumps', 'use']

names, modules, real = set(FILES), [], set()
def take(thing):
    for n in dir(thing):
        if NEVER.search(n): continue
        try: v = inspect.getattr_static(thing, n)
        except AttributeError: continue
        if isinstance(v, types.ModuleType): real.add(n); continue
        names.add(n)

objects = []
for m in MODULES:
    try: mod = importlib.import_module(m)
    except Exception as e: print('not here:', m, e, file=sys.stderr); continue
    modules.append(m)
    take(mod)
    for n in dir(mod):
        if n.startswith('_'): continue
        try: v = getattr(mod, n)
        except Exception: continue
        if isinstance(v, type) and v.__module__.split('.')[0] == m.split('.')[0]: objects.append(v)
import numpy as np, pandas as pd, matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt, scipy.stats as st, statsmodels.api as sm, statsmodels.formula.api as smf
for c in objects: take(c)
for c in (str, int, float, list, dict, set, tuple, complex, bytes, slice, range, Exception): take(c)
rng = np.random.default_rng(0)
d = pd.DataFrame({'x': rng.normal(size=60), 'g': list('abc') * 20, 't': pd.date_range('2020', periods=60)})
d['y'] = d.x * 2 + rng.normal(size=60); d['b'] = (d.y > 0).astype(int)
fig, axs = plt.subplots(1, 2); ax = axs[0]; ax.plot([1, 2], label='a'); axs[1].bar([1, 2], [1, 2])
fit = smf.ols('y ~ x + C(g)', d).fit()
logit = smf.logit('b ~ y', d.assign(b=rng.integers(0, 2, 60))).fit(disp=0)
from statsmodels.stats.multicomp import pairwise_tukeyhsd
import sklearn.linear_model as lm, sympy
for o in (d, d.x, d.g.str, d.t.dt, d.g.astype('category').cat, d.groupby('g'), d.groupby('g').x, d.x.rolling(3), d.x.expanding(), d.x.ewm(3), d.set_index('t').x.resample('ME'), d.plot, d.style, d.iloc, d.dtypes, d.columns, pd.Timestamp('2020'), pd.Timedelta('1D'), pd.Period('2020'), d.set_index('t').index, d.t.dt.isocalendar(),
          fig, ax, ax.xaxis, ax.yaxis, ax.lines[0], axs[1].patches[0], ax.title, ax.legend(), ax.spines, ax.spines['top'], axs[1].containers[0], ax.transData, fig.canvas, ax.figure, plt.rcParams, ax.scatter([1], [1]), ax.imshow([[1]]), fig.colorbar(ax.images[0]), plt.style, plt.cm, plt.boxplot([1, 2]),
          st.ttest_ind([1, 2, 3], [2, 3, 5]), st.ttest_ind([1, 2, 3], [2, 3, 5]).confidence_interval(), st.shapiro(d.x), st.levene(d.x, d.y), st.f_oneway(d.x, d.y), st.linregress(d.x, d.y), st.pearsonr(d.x, d.y), st.spearmanr(d.x, d.y), st.chi2_contingency([[3, 4], [5, 6]]), st.fisher_exact([[3, 4], [5, 6]]), st.mannwhitneyu(d.x, d.y), st.wilcoxon(d.x, d.y), st.kruskal(d.x, d.y), st.bootstrap((d.x,), np.mean, n_resamples=20), st.norm, st.norm(0, 1), st.t, st.binom, st.gaussian_kde(d.x), st.tukey_hsd(d.x, d.y), st.friedmanchisquare(d.x, d.y, d.b), st.describe(d.x), st.permutation_test((d.x, d.y), lambda a, b: np.mean(a) - np.mean(b), n_resamples=20), st.binomtest(3, 10), st.binomtest(3, 10).proportion_ci(), st.anderson(d.x), st.kstest(d.x, 'norm'), st.goodness_of_fit(st.norm, d.x, n_mc_samples=20),
          fit, fit.summary(), fit.model, fit.get_prediction(), logit, logit.summary(), pairwise_tukeyhsd(d.y, d.g), sm.stats, sm.graphics, sm.families, sm.tsa, sm.nonparametric, sm.tsa.seasonal_decompose(d.set_index('t').x, period=7), fit.outlier_test(), fit.get_influence(), smf.mixedlm('y ~ x', d, groups=d.g).fit(),
          sympy.symbols('x') ** 2 + 1, sympy.Eq(sympy.symbols('x'), 1), sympy.Matrix([[1, 2], [3, 4]]), sympy.Rational(1, 2), lm.LinearRegression().fit(d[['x']], d.y), lm.LogisticRegression().fit(d[['x']], [0, 1] * 30), np.zeros(3), np.zeros(3).flat, np.float64(1), np.random, rng, np.r_, np.linalg.svd(np.eye(2)), np.unique_counts([1]) if hasattr(np, 'unique_counts') else 1, re.compile('a'), re.match('a', 'a'), __import__('scipy.optimize').optimize.curve_fit, __import__('scipy.optimize').optimize.minimize(lambda x: x[0] ** 2, [1.0]), __import__('scipy.integrate').integrate.solve_ivp(lambda t, y: -y, [0, 1], [1.0])):
    take(o)
    if hasattr(o, '_results'): take(o._results)
    if hasattr(o, 'model'): take(o.model)
real |= {m.split('.')[-1] for m in modules}
allowed_modules = {m.split('.')[-1] for m in modules} | {m.split('.')[0] for m in modules} | {'fft', 'linalg', 'random', 'stats', 'graphics', 'tsa', 'families', 'nonparametric', 'style', 'cm', 'plotting', 'api', 'types', 'links', 'distance', 'hierarchy'}
stdlib = set(sys.stdlib_module_names)
names = sorted(n for n in names if n not in stdlib - allowed_modules - {'code', 'copy', 'select', 'types', 'string', 'token', 'signal', 'queue', 'profile', 'statistics', 'site', 'struct'})  # a name that is a function in one place and a module in another, such as var, stays: what lies behind it is checked as well
print('also modules:', ' '.join(n for n in names if n in real and n not in allowed_modules))
names = sorted((set(names) | allowed_modules | set('copy code select statistic pvalue df correlation slope intercept rvalue stderr params rsquared bse sum mean std n success message sol nit nfev root converged effectsize simplify evalf free_symbols lhs rhs doit is_real n_iter_ linkage dendrogram'.split())) - {'writers', 'testing'})
out = os.path.join(os.path.dirname(__file__), '..', 'src', 'main', 'craft', 'notebook', 'names.json')
json.dump({'modules': sorted(modules), 'names': ' '.join(names)}, open(out, 'w'))
print(len(modules), 'modules', len(names), 'names', os.path.getsize(out))
