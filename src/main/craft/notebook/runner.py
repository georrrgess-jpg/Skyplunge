# Runs the cells of a notebook for Bob, one after the other, as Jupyter would, and writes down what each has shown.
# First everything is checked against a list of what is allowed. Then, while it runs, the interpreter itself refuses the network,
# other programs, and every file outside the folder it works in. The list is the rule, the watch is the second wall.
import ast, builtins, io, json, os, sys, time, traceback, warnings, base64

work, task, told = sys.argv[1], sys.argv[2], sys.argv[3]
sys.path.pop(0)  # this script's own folder is nobody's library
with open(task, encoding='utf-8') as f:
    job = json.load(f)
os.chdir(work)
os.environ['MPLBACKEND'] = 'Agg'
warnings.filterwarnings('ignore', category=DeprecationWarning)
warnings.filterwarnings('ignore', category=PendingDeprecationWarning)


# These names are what Python itself stands on: a notebook may not put anything else in their place.
GROUND = {'__builtins__', '__import__', '__build_class__', '__loader__', '__spec__', '__name__'}


def finish(**what):
    with real_open(told, 'w', encoding='utf-8') as f:
        json.dump(what, f)
    sys.stdout.flush()
    os._exit(0)


real_open = open
MODULES, NAMES = set(job['modules']), set(job['names']) - {'Formatter', 'get_field', 'vformat'}  # string.Formatter takes any attribute by its name
BUILTINS = set('''abs all any ascii bin bool bytes bytearray callable chr complex dict divmod enumerate filter float format frozenset hash hex id int isinstance issubclass iter len list map max min next object oct ord pow print property range repr reversed round set slice sorted staticmethod classmethod str sum super tuple type zip
True False None Ellipsis NotImplemented ArithmeticError AssertionError AttributeError Exception FileNotFoundError IndexError KeyError LookupError NameError NotImplementedError OverflowError RuntimeError StopIteration TypeError ValueError Warning UserWarning FutureWarning RuntimeWarning DeprecationWarning ZeroDivisionError'''.split())
FILE_NAMES = {'read_csv', 'read_excel', 'read_table', 'loadtxt', 'genfromtxt', 'to_csv', 'to_excel', 'savefig', 'to_html', 'to_latex', 'to_markdown'}
DUNDER = {'__init__', '__name__', '__repr__', '__str__', '__len__', '__call__', '__post_init__', '__eq__', '__add__', '__mul__', '__version__'}


def check(trees, columns):
    """What is not allowed, with the cell and the line, in words that help to put it right."""
    bad, own, bound = [], set(), set()
    for _, tree in trees:
        for n in ast.walk(tree):
            if isinstance(n, ast.ClassDef):
                own |= {m.name for m in n.body if isinstance(m, (ast.FunctionDef,))} | {m.target.id for m in n.body if isinstance(m, ast.AnnAssign) and isinstance(m.target, ast.Name)}
            if isinstance(n, ast.Attribute) and isinstance(n.value, ast.Name) and n.value.id == 'self':
                own.add(n.attr)
            if isinstance(n, ast.Name) and isinstance(n.ctx, (ast.Store, ast.Del)):
                bound.add(n.id)
            if isinstance(n, (ast.FunctionDef, ast.ClassDef)):
                bound.add(n.name)
            if isinstance(n, ast.arg):
                bound.add(n.arg)
            if isinstance(n, ast.alias):
                bound.add((n.asname or n.name).split('.')[0])
            if isinstance(n, ast.ExceptHandler) and n.name:
                bound.add(n.name)
    never = set(sys.stdlib_module_names if hasattr(sys, 'stdlib_module_names') else ()) - NAMES
    global COLUMNS
    COLUMNS = {c for c in columns if c.isidentifier()}
    fine = NAMES | {c for c in columns if c.isidentifier() and c not in never and not c.startswith('_')} | {a for a in own if a not in never and not a.startswith('__')}
    for cell, tree in trees:
        def no(node, text):
            bad.append('cell %d, line %d: %s' % (cell, getattr(node, 'lineno', 1), text))
        for n in ast.walk(tree):
            made = [n.name] if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef, ast.ExceptHandler)) else [n.asname or n.name] if isinstance(n, ast.alias) else [n.arg] if isinstance(n, ast.arg) else n.names if isinstance(n, (ast.Global, ast.Nonlocal)) else [n.name] if type(n).__name__ in ('MatchAs', 'MatchStar') else [n.rest] if type(n).__name__ == 'MatchMapping' else []
            for name in made:
                if name in GROUND: no(n, '%s is not allowed' % name)
            if type(n).__name__ == 'MatchClass':  # it reads attributes without a dot
                no(n, 'a pattern with a class is not allowed; use isinstance()')
            if isinstance(n, ast.Import):
                for a in n.names:
                    if a.name not in MODULES:
                        no(n, 'import %s is not allowed here. Allowed are numpy, pandas, matplotlib, seaborn, scipy, statsmodels, sklearn, sympy and simple parts of the standard library' % a.name)
            elif isinstance(n, ast.ImportFrom):
                if n.level or n.module not in MODULES:
                    no(n, 'from %s import … is not allowed here' % (n.module or '.'))
                for a in n.names:
                    if a.name != '*' and a.name not in NAMES and '%s.%s' % (n.module, a.name) not in MODULES:
                        no(n, '%s from %s is not on the list of what may be used' % (a.name, n.module))
                    if a.name == '*' and n.module != 'sympy':
                        no(n, 'import names one by one, not *')
            elif isinstance(n, ast.Attribute):
                if n.attr.startswith('__') and n.attr not in DUNDER:
                    no(n, '.%s is not allowed' % n.attr)
                elif n.attr not in fine and n.attr not in DUNDER and not (n.attr.endswith('_') and not n.attr.startswith('_')):  # coef_ and its like: what a model of sklearn has learned
                    no(n, '.%s is not on the list of what may be used. If it is a column, write [%r]; otherwise use another function' % (n.attr, n.attr))
            elif isinstance(n, ast.Name) and isinstance(n.ctx, ast.Load):
                if n.id.startswith('__') and n.id not in DUNDER:
                    no(n, '%s is not allowed' % n.id)
                elif hasattr(builtins, n.id) and n.id not in BUILTINS and n.id not in bound:
                    no(n, '%s() is not allowed here' % n.id)
            elif isinstance(n, ast.Name) and n.id in GROUND:
                no(n, '%s is not allowed' % n.id)
            elif isinstance(n, ast.Call):
                name = n.func.attr if isinstance(n.func, ast.Attribute) else n.func.id if isinstance(n.func, ast.Name) else ''
                if name in FILE_NAMES:
                    first = n.args[0] if n.args else next((k.value for k in n.keywords if k.arg in ('filepath_or_buffer', 'io', 'fname', 'path_or_buf', 'excel_writer', 'buf')), None)
                    if isinstance(first, ast.Constant) and isinstance(first.value, str) and ('/' in first.value or '\\' in first.value or ':' in first.value):
                        no(n, '%s takes only the plain name of a file in this folder' % name)
                if name == 'query' and not (n.args and isinstance(n.args[0], (ast.Constant, ast.JoinedStr))):
                    no(n, 'query() needs its text written out')
        # A formula and a query are little programs of their own.
        for n in ast.walk(tree):
            if isinstance(n, ast.Constant) and isinstance(n.value, str):
                s = n.value
                if '__' in s and any(w in s for w in ('__import__', '__builtins__', '__class__', '__globals__', '__subclasses__', '__getattribute__')):
                    no(n, 'that text is not allowed')
                if ('~' in s and '(' in s) or '@' in s:
                    import re
                    for w in re.findall(r'\.\s*([A-Za-z_]\w*)\s*\(', s) + re.findall(r'[A-Za-z_]\w*\s*\.\s*([A-Za-z_]\w*)', s if '~' in s else ''):
                        if w not in fine:
                            no(n, '.%s inside a formula is not allowed' % w)
                    if '~' not in s and re.search(r'@\s*\w+\s*[.(\[]', s):
                        no(n, 'in query() only a plain variable may stand behind @')
    return bad


cells, trees = job['cells'], []
for c in cells:
    lines = c['code'].split('\n')
    # what only Jupyter understands is left out here; anything but the harmless ones is no Python and is told as such
    c['run'] = '\n'.join('' if l.strip().startswith(('%matplotlib inline', '%config InlineBackend')) else l for l in lines)
    try:
        trees.append((c['n'], ast.parse(c['run'])))
    except SyntaxError as e:
        finish(ok=False, kind='syntax', error='Cell %d, line %s: %s\n%s' % (c['n'], e.lineno, e.msg, (e.text or '').rstrip()))
wrong = check(trees, job.get('columns', []))
if wrong:
    finish(ok=False, kind='list', error='Not allowed in a notebook that is run here:\n- ' + '\n- '.join(dict.fromkeys(wrong[:10])))

# What it needs is loaded before the watch begins, as libraries look around themselves while they start.
wanted = {a.name for _, t in trees for n in ast.walk(t) if isinstance(n, ast.Import) for a in n.names} | {n.module for _, t in trees for n in ast.walk(t) if isinstance(n, ast.ImportFrom)}
import importlib
for name in sorted(wanted):
    try:
        importlib.import_module(name)
    except ModuleNotFoundError as e:
        finish(ok=False, kind='missing', missing=(e.name or name).split('.')[0], error='%s is not installed in this Python. Do without it.' % (e.name or name).split('.')[0])
    except Exception as e:
        finish(ok=False, kind='missing', missing=name, error='%s cannot be loaded here: %s' % (name, e))
plt = None
if any(m.split('.')[0] in ('matplotlib', 'seaborn', 'pandas', 'statsmodels', 'pingouin', 'lifelines') for m in wanted):
    try:
        import matplotlib
        matplotlib.use('Agg')
        import matplotlib.pyplot as plt
        plt.show = lambda *a, **k: flush()  # shown and closed, as in Jupyter, so that the next chart begins on a new sheet
        plt.figure().text(0, 0, 'x'); plt.gcf().canvas.draw(); plt.close('all')  # the fonts are found now
    except Exception:
        plt = None
try:
    from PIL import Image
except Exception:
    Image = None
try:
    import pandas as pd
except Exception:
    pd = None

here = os.path.realpath(work)
norm = lambda p: os.path.normcase(os.path.realpath(p))
inside = lambda p, d: p == d or p.startswith(d.rstrip(os.sep) + os.sep)
WORK = norm(here)
READ = [norm(d) for d in {*[p for p in sys.path if p], sys.prefix, sys.base_prefix, sys.exec_prefix, os.path.dirname(os.__file__), *( [matplotlib.get_cachedir(), matplotlib.get_configdir()] if plt else []), os.path.join(os.environ.get('WINDIR', 'C:\\Windows'), 'Fonts'), '/usr/share', '/usr/lib', '/usr/local/share', '/etc/localtime', '/proc/cpuinfo', '/proc/meminfo', '/sys/devices/system/cpu', '/sys/fs/cgroup', '/dev/urandom', '/dev/null'}]
STOP = ('socket.', 'subprocess.', 'os.system', 'os.exec', 'os.posix_spawn', 'os.spawn', 'os.startfile', 'os.fork', 'pty.', 'urllib.', 'http.', 'ftplib.', 'smtplib.', 'imaplib.', 'poplib.', 'telnetlib.', 'webbrowser.', 'winreg.', 'shutil.', 'os.remove', 'os.rename', 'os.rmdir', 'os.mkdir', 'os.link', 'os.symlink', 'os.truncate', 'os.chmod', 'os.chown', 'os.kill', 'os.putenv', 'os.unsetenv', 'os.add_dll_directory', 'signal.', 'code.', 'msvcrt.', '_winapi.CreateProcess', '_winapi.CreateFile', '_winapi.CreateNamedPipe', '_winapi.CreateJunction', 'sqlite3.', 'mmap.', 'pickle.',
        'ctypes.', 'gc.', 'os.mkfifo', 'os.mknod', '_winapi.CopyFile2', '_winapi.OpenProcess', '_winapi.TerminateProcess', '_winapi.CreateFileMapping')
FULL, MANY = 300 << 20, 300  # so much, and so many files, may a notebook write
wrote = [0]


WINDOWS = os.name == 'nt'
def far(p):
    """Windows signs in to another computer as soon as a path there is looked at, so such a one is never even resolved."""
    q = p.replace('/', '\\').lstrip(' ')
    return WINDOWS and q.startswith('\\\\') and not (q[2:4] == '?\\' and q[5:7] == ':\\')


def asks(f):
    """Whether a file is there can be asked without the watch hearing of it, and libraries ask before they open."""
    def ask(*args, **more):
        p = args[0] if args else more.get('path')
        if p is not None and not isinstance(p, int):
            p = exact(os.fspath(p))
            if args: args = (p,) + args[1:]
            else: more['path'] = p
        return f(*args, **more)
    return ask


def exact(p):
    """The path as the system will read it. A text of the notebook's own making could tell this watch another one."""
    if isinstance(p, bytes): p = bytes.join(b'', [p])
    elif isinstance(p, str): p = str.__str__(p)
    if type(p) in (str, bytes):
        if far(os.fsdecode(p)): raise PermissionError('This notebook may only use the files in its own folder, not those of another computer')
        return p
    raise PermissionError('This notebook may only use files by their name')


def text_ok(source, name):
    """Libraries turn texts into code: a formula, a type that is written as a text, a term for sympy. The list holds for them too."""
    if name.startswith(OWN_TEXT) or os.path.isabs(name) and any(inside(norm(name), d) for d in READ): return
    try: tree = ast.parse(source, OWN_TEXT)
    except (SyntaxError, ValueError): return  # then it is no code for the one who asked either
    no = lambda bad: PermissionError('%s is not allowed inside a text that is run as code' % bad)
    def look(n, known):
        if isinstance(n, (ast.FunctionDef, ast.Lambda)):  # what it is given has these names inside of it, and only there
            body = n.body if isinstance(n.body, list) else [n.body]
            inner = known | {a.arg for a in ast.walk(n.args) if isinstance(a, ast.arg)}
            for x in ast.iter_child_nodes(n): look(x, inner if any(x is y for y in body) else known)
            return
        if isinstance(n, ast.Name) and (n.id in GROUND or n.id not in known and n.id in vars(builtins) and n.id not in BUILTINS): raise no(n.id)
        if isinstance(n, ast.Attribute) and not (n.attr in NAMES or n.attr in COLUMNS or n.attr in DUNDER or n.attr in ('__setattr__', '__delattr__', '__qualname__') or isinstance(n.value, ast.Name) and (n.value.id in ('self', 'other') or n.value.id.startswith('__dataclass_'))): raise no('.' + n.attr)
        if isinstance(n, ast.Import) and any(a.name not in MODULES | {'mpmath'} for a in n.names) or isinstance(n, ast.ImportFrom) and n.module not in MODULES | {'mpmath'}: raise no('import')
        for x in ast.iter_child_nodes(n): look(x, known)
    look(tree, frozenset())


def watch(event, args):
    if event == 'compile':
        source, name = (tuple(args) + ('', ''))[:2]
        if isinstance(source, (str, bytes)): text_ok(bytes.join(b'', [source]) if isinstance(source, bytes) else str.__str__(source), str.__str__(name) if isinstance(name, str) else '')
        return
    if event == 'open':
        file, mode, flags = (tuple(args) + (None, None, None))[:3]
        if not isinstance(file, (str, bytes, os.PathLike)):
            return
        at = norm(os.fsdecode(exact(file)))
        writes = bool((flags or 0) & (os.O_WRONLY | os.O_RDWR | os.O_CREAT | os.O_TRUNC | os.O_APPEND)) or (isinstance(mode, str) and any(m in mode for m in 'wax+'))
        if inside(at, WORK):
            if writes:
                wrote[0] += 1
                if wrote[0] > MANY or sum(f.stat().st_size for f in os.scandir(WORK) if f.is_file()) > FULL: raise PermissionError('This notebook writes too much')
            return
        if not writes and any(inside(at, d) for d in READ):
            return
        raise PermissionError('This notebook may only use the files in its own folder, not %s' % os.path.basename(at))
    if event in ('os.listdir', 'os.scandir'):
        at = norm(os.fsdecode(exact(args[0]))) if args and isinstance(args[0], (str, bytes, os.PathLike)) else WORK
        if not inside(at, WORK) and not any(inside(at, d) for d in READ):
            raise PermissionError('This notebook may only look into its own folder')
        return
    if event.startswith(STOP) and event not in ('pickle.find_class', 'socket.gethostname'):
        raise PermissionError('This notebook runs without the internet and without other programs (%s)' % event)


if pd is not None: pd.set_option('display.width', 180, 'display.max_columns', 24)
outputs, figures, code_no = [], [], 0
MOST_OUT = 400  # outputs of one cell that are kept


class Out(io.TextIOBase):
    def __init__(self, name): self.name_ = name
    def writable(self): return True
    def write(self, s):
        s = str.__str__(s)
        if s:
            last = outputs[-1] if outputs else None
            if last and last['type'] == 'stream' and last['name'] == self.name_:
                if len(last['text']) < 60000: last['text'] += s[:60000]
            elif len(outputs) < MOST_OUT: outputs.append({'type': 'stream', 'name': self.name_, 'text': s[:60000]})
        return len(s)


def bundle(v):
    data = {}
    fig = type(v).__module__.startswith('matplotlib') and type(v).__name__ == 'Figure'
    if fig: return None
    for mime, name in (('text/html', '_repr_html_'), ('text/latex', '_repr_latex_')):
        f = getattr(type(v), name, None)
        try:
            got = f and f(v)
            if isinstance(got, str): data[mime] = str.__str__(got)[:400000]
        except Exception: pass
    data['text/plain'] = repr(v)[:60000]
    return data


def display(*values, **_):
    for v in values:
        if len(outputs) >= MOST_OUT: return
        data = bundle(v)
        if data is None: show(v)
        else: outputs.append({'type': 'display', 'data': data})


def about(fig):
    """What can be measured of a chart, for whoever judges it."""
    rows = []
    fig.canvas.draw()
    r = fig.canvas.get_renderer()
    for ax in fig.axes:
        if ax.get_label() == '<colorbar>' or not ax.get_visible() or not ax.axison and not ax.images and not ax.patches: continue
        bars = [c for c in ax.containers if type(c).__name__ == 'BarContainer']
        hist = bool(bars) and all(len(c) > 5 and abs(c[0].get_x() + c[0].get_width() - c[1].get_x()) < 1e-9 * max(1, abs(c[1].get_x())) + 1e-6 for c in bars if len(c) > 1)
        low, high = ax.get_ylim()
        side = bool(bars) and all(getattr(c, 'orientation', 'vertical') == 'horizontal' for c in bars)
        if side: low, high = ax.get_xlim()
        boxes = [t.get_window_extent(r) for t in ax.get_xticklabels() if t.get_text() and t.get_visible()]
        boxes = [b for b in boxes if b.width > 0 and ax.bbox.x0 - 2 <= (b.x0 + b.x1) / 2 <= ax.bbox.x1 + 2]
        turned = any(t.get_rotation() % 180 for t in ax.get_xticklabels())
        over = 0 if turned else sum(1 for a, b in zip(boxes, boxes[1:]) if a.x1 > b.x0 + 1 and a.y0 < b.y1 and b.y0 < a.y1)
        # Turned names lie on each other when they are closer than a line is high, and so do the names on the other axis.
        if turned: over = sum(1 for a, b in zip(boxes, boxes[1:]) if abs((a.x1 if a.width > a.height else a.x0) - (b.x1 if b.width > b.height else b.x0)) < ax.xaxis.get_ticklabels()[0].get_size() * fig.dpi / 72 * 0.8)
        rises = sorted((b.y0, b.y1) for b in (t.get_window_extent(r) for t in ax.get_yticklabels() if t.get_text() and t.get_visible()) if ax.bbox.y0 - 2 <= (b.y0 + b.y1) / 2 <= ax.bbox.y1 + 2)
        over = max(over, sum(1 for a, b in zip(rises, rises[1:]) if a[1] > b[0] + 2))
        leg = ax.get_legend()
        hidden = 0  # how much of the data the legend covers, in parts of a hundred
        if leg:
            q, spots = leg.get_window_extent(r), []
            for l in ax.lines: spots += [tuple(p) for p in l.get_transform().transform(l.get_xydata())]
            for c in ax.collections:
                if type(c).__name__ == 'PathCollection': spots += [tuple(p) for p in c.get_offset_transform().transform(c.get_offsets())]
            if spots: hidden = round(100 * sum(1 for x, y in spots if q.x0 < x < q.x1 and q.y0 < y < q.y1) / len(spots))
        # Words written into the chart: do they lie on each other, or across its frame?
        words = [(t.get_text().strip(), t.get_window_extent(r)) for t in ax.texts if t.get_visible() and t.get_text().strip()]
        clash = [f'{a} / {b}' for i, (a, p) in enumerate(words) for b, q in words[i + 1:] if min(p.x1, q.x1) - max(p.x0, q.x0) > 2 and min(p.y1, q.y1) - max(p.y0, q.y0) > 3]
        drawn = lambda side: side not in ax.spines or ax.spines[side].get_visible()  # where no line is, a name at the end of a curve may stand across it
        clash += [f'{a} / the frame' for a, p in words if p.y0 < ax.bbox.y1 - 1 < p.y1 - 2 and drawn('top') or p.x0 < ax.bbox.x1 - 1 < p.x1 - 2 and drawn('right')]
        rows.append({'title': ax.get_title() or ax.get_title('left') or ax.get_title('right'), 'x': ax.get_xlabel(), 'y': ax.get_ylabel(), 'bars': sum(len(c) for c in bars) if not hist else 0, 'hist': hist, 'low': float(min(low, high)), 'high': float(max(low, high)), 'log': ax.get_yscale() == 'log', 'pie': sum(type(p).__name__ == 'Wedge' for p in ax.patches), 'lines': len(ax.lines), 'points': sum(len(c.get_offsets()) for c in ax.collections if type(c).__name__ == 'PathCollection'), 'images': len(ax.images), 'legend': len(leg.get_texts()) if leg else 0, 'overlap': over, 'hidden': hidden, 'clash': clash[:4], 'three': ax.name == '3d', 'empty': not ax.has_data(), 'xticks': [t.get_text() for t in ax.get_xticklabels() if t.get_text()][:12], 'errorbars': any(type(c).__name__ == 'ErrorbarContainer' for c in ax.containers), 'shared': bool(ax.get_shared_x_axes().get_siblings(ax)[1:] or ax.get_shared_y_axes().get_siblings(ax)[1:])})
    return {'axes': rows, 'title': fig._suptitle.get_text() if getattr(fig, '_suptitle', None) else ''}


def show(fig):
    try: facts = about(fig)
    except Exception as e: facts = {'axes': [], 'title': '', 'error': str(e)}
    buf = io.BytesIO()
    fig.savefig(buf, format='png', dpi=max(140, min(200, fig.dpi)), bbox_inches='tight', facecolor='white')
    b = buf.getvalue()
    figures.append({'cell': code_no, 'png': base64.b64encode(b).decode(), **facts})
    outputs.append({'type': 'display', 'data': {'image/png': figures[-1]['png'], 'text/plain': '<Figure>'}})


def flush():
    if not plt: return
    for n in plt.get_fignums(): show(plt.figure(n))
    plt.close('all')


def bring(name, globals=None, locals=None, fromlist=(), level=0):
    # A library's compiled part asks here too when a cell calls it, always with a list; an import that is written in a cell has a tuple or nothing.
    if type(fromlist) is list and not level: return __import__(name, globals, locals, fromlist)
    if level or name not in MODULES: raise ImportError('import %s is not allowed here' % name)
    return importlib.import_module(name) if fromlist else __import__(name)


MRO, DICT = type.__dict__['__mro__'].__get__, type.__dict__['__dict__'].__get__
def own(thing, name):
    """An attribute that is only known because the notebook has it in a class of its own, or its table as a column: it is there, and nowhere else."""
    kind = type(thing)
    line = MRO(thing) if isinstance(thing, type) else MRO(kind)
    if kind is super:
        line = MRO(thing.__self_class__)
        line = line[line.index(thing.__thisclass__) + 1:]
    ours = [c for c in line if DICT(c).get('__module__') == '__main__']
    first = next((c for c in line if name in DICT(c)), None)
    try: held = object.__getattribute__(thing, '__dict__')
    except AttributeError: held = {}
    if (first in ours if first else ours) or ours and kind is not super and name in held: return getattr(thing, name)
    if not first and name in COLUMNS and str(DICT(kind).get('__module__')).split('.')[0] == 'pandas': return getattr(thing, name)
    if isinstance(thing, tuple) and name in getattr(kind, '_fields', ()): return getattr(thing, name)
    raise AttributeError('.%s is not on the list of what may be used on a %s' % (name, kind.__name__))


class Look(ast.NodeTransformer):
    """Puts own() where a name behind a dot is not on the list itself."""
    def visit_Attribute(self, n):
        self.generic_visit(n)
        if not isinstance(n.ctx, ast.Load) or n.attr in NAMES or n.attr in DUNDER or n.attr.endswith('_') and not n.attr.startswith('_'): return n
        at = lambda x: ast.copy_location(x, n)
        return at(ast.Call(at(ast.Name('.own', ast.Load())), [n.value, at(ast.Constant(n.attr))], []))


# The notebook has a module of its own, with only those builtins that are allowed: names of this file are not to be had from there.
import types, secrets
OWN_TEXT = '<bob %s>' % secrets.token_hex(8)
here_too, sys.modules['__main__'] = sys.modules['__main__'], types.ModuleType('__main__')
scope = sys.modules['__main__'].__dict__
scope.update(__builtins__={**{n: getattr(builtins, n) for n in BUILTINS}, '__build_class__': __build_class__, '__import__': bring, '.own': own}, display=display)
trees = [(n, ast.fix_missing_locations(Look().visit(t))) for n, t in trees]
done, started = [], time.time()
out, err = Out('stdout'), Out('stderr')
keep = sys.stdout, sys.stderr
# Excel files need Python's list of file types, which it takes from the system (on Windows from the registry): read it before the wall stands.
import mimetypes
try: mimetypes.init()
except Exception: pass
# Pillow brings in its kinds of files only when the first chart is saved, and writes types as texts there.
if Image:
    try: Image.init()
    except Exception: pass
# scikit-learn looks once which number libraries are loaded and how many cores there are, in ways that the wall refuses.
if any('sklearn' in c['code'] for c in cells):
    try:
        import sklearn.utils.parallel
        for api in ('blas', 'openmp'):  # what it calls in them later is looked up now
            with sklearn.utils.parallel._get_threadpool_controller().limit(limits=1, user_api=api): pass
        import joblib, warnings
        with warnings.catch_warnings():
            warnings.simplefilter('ignore')
            joblib.cpu_count(only_physical_cores=True)
    except Exception: pass
if os.name == 'nt':
    import nt, genericpath
    for m in (nt, os, os.path, genericpath):
        for name in ('stat', 'lstat', 'access', 'readlink', '_getfinalpathname', '_getvolumepathname', '_findfirstfile', '_getdiskusage', '_path_exists', '_path_lexists', '_path_isdir', '_path_isfile', '_path_islink', '_path_isjunction', '_path_isdevdrive', 'exists', 'lexists', 'isdir', 'isfile', 'islink', 'isjunction', 'ismount', 'realpath'):
            if callable(vars(m).get(name)): setattr(m, name, asks(vars(m)[name]))
# Before it warns of a copy, pandas looks through Python's memory, which the wall refuses, so that a plain df["a"] = … failed. Without the warning it does not look.
if 'pandas' in sys.modules:
    try: sys.modules['pandas'].set_option('mode.chained_assignment', None)
    except Exception: pass
sys.addaudithook(watch)
allow = os.path.dirname(os.path.realpath(told))
failed = None
for c, (n, tree) in zip(cells, trees):
    outputs, code_no, began = [], n, time.time()
    sys.stdout, sys.stderr = out, err
    try:
        last = tree.body.pop() if tree.body and isinstance(tree.body[-1], ast.Expr) and not c['run'].rstrip().endswith(';') else None
        where = '<cell %d>' % n
        exec(compile(tree, where, 'exec'), scope)
        if last is not None:
            value = eval(compile(ast.Expression(last.value), where, 'eval'), scope)
            if value is not None:
                data = bundle(value)
                if data is None: pass  # a figure is shown at the cell's end
                else: outputs.append({'type': 'result', 'data': data})
        flush()
    except BaseException as e:
        tb = [f for f in traceback.extract_tb(e.__traceback__) if f.filename.startswith('<cell')]
        line = tb[-1].lineno if tb else 0
        code = c['run'].split('\n')
        failed = 'Cell %d%s: %s: %s\n%s' % (n, ', line %d' % line if line else '', type(e).__name__, str(e)[:1500], code[line - 1].strip() if 0 < line <= len(code) else '')
        # Which columns and names there are helps more than the whole trail.
        if pd is not None:
            frames = ['%s has the columns %s' % (k, ', '.join('%s (%s)' % (x, t) for x, t in v.dtypes.items())[:700]) for k, v in scope.items() if isinstance(v, pd.DataFrame) and not k.startswith('_')]
            failed += ''.join('\n' + f for f in frames[:4])
    finally:
        sys.stdout, sys.stderr = keep
    done.append({'n': n, 'outputs': outputs, 'ms': round((time.time() - began) * 1000)})
    if failed: break
sheets = []
if Image and len(figures) > 2:  # many charts are looked at together, four to a sheet
    for i in range(0, min(len(figures), 8), 4):
        few = [Image.open(io.BytesIO(base64.b64decode(f['png']))).convert('RGB') for f in figures[i:i + 4]]
        few = [f.resize((800, max(1, round(f.height * 800 / f.width)))) for f in few]
        rows = [few[k:k + 2] for k in range(0, len(few), 2)]
        page = Image.new('RGB', (1620, sum(max(f.height for f in r) + 20 for r in rows)), 'white')
        y = 0
        for r in rows:
            for x, f in enumerate(r): page.paste(f, (x * 820, y))
            y += max(f.height for f in r) + 20
        b = io.BytesIO(); page.save(b, 'png'); sheets.append(base64.b64encode(b.getvalue()).decode())
versions = {m: getattr(sys.modules.get(m), '__version__', '') for m in ('numpy', 'pandas', 'matplotlib', 'scipy', 'statsmodels', 'seaborn', 'sklearn') if m in sys.modules}
result = json.dumps({'ok': not failed, 'kind': 'run' if failed else '', 'error': failed or '', 'cells': done, 'figures': figures, 'sheets': sheets, 'versions': versions, 'python': sys.version.split()[0], 'ms': round((time.time() - started) * 1000)})
WORK = norm(allow)  # its own report is the one file written outside
MANY = FULL = float('inf')
with real_open(told, 'w', encoding='utf-8') as f:
    f.write(result)
os._exit(0)
