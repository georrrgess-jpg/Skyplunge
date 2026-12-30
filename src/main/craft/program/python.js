'use strict';
// Python for small programs: whether each file can be read by it, and whether its tests can be run without a question. Without
// one only what reckons and nothing else is run: each module and each member it uses has to be on the list below. What wants
// files is run after a yes, in a folder of Bob's own with made-up files. In both cases a watchman stands beside it, which
// Python itself calls before anything touches a file, the network or another program, and which ends it on the spot.
const find = {
  key: 'python',
  find: {
    places: ['%LOCALAPPDATA%\\Programs\\Python\\Python3*\\python.exe', '%ProgramFiles%\\Python3*\\python.exe', '%LOCALAPPDATA%\\Python\\pythoncore-3*\\python.exe', '%USERPROFILE%\\scoop\\apps\\python\\current\\python.exe', '%USERPROFILE%\\miniconda3\\python.exe', '%USERPROFILE%\\anaconda3\\python.exe'],
    path: ['python3', 'python'],
  },
};
/** The file named python.exe that only opens the Microsoft Store is none. */
const real = (found) => (found && !/\\WindowsApps\\/i.test(found.file) ? found.file : '');

// What these modules can do is reckon. A member that leads out of them again, as random._os does, is not on the list.
const LIST = {
  math: '*', cmath: '*', random: 'random randint randrange choice choices shuffle sample uniform gauss seed Random triangular betavariate expovariate normalvariate',
  statistics: 'mean fmean median mode stdev pstdev variance pvariance quantiles median_low median_high multimode StatisticsError', decimal: 'Decimal getcontext localcontext ROUND_HALF_UP ROUND_HALF_EVEN ROUND_DOWN ROUND_UP ROUND_FLOOR ROUND_CEILING InvalidOperation DivisionByZero Context',
  fractions: 'Fraction', datetime: 'datetime date time timedelta timezone UTC', time: 'time perf_counter monotonic strftime localtime gmtime', calendar: 'monthrange isleap month_name day_name month_abbr day_abbr Calendar monthcalendar timegm',
  re: 'compile match search fullmatch split sub subn findall finditer escape error IGNORECASE I MULTILINE M DOTALL S VERBOSE X ASCII A Pattern Match', string: 'ascii_letters ascii_lowercase ascii_uppercase digits punctuation whitespace printable hexdigits octdigits capwords Template',
  textwrap: 'dedent wrap fill shorten indent', itertools: '*', functools: 'lru_cache cache reduce partial wraps total_ordering cached_property cmp_to_key', collections: 'Counter defaultdict deque OrderedDict namedtuple ChainMap abc',
  'collections.abc': 'Awaitable Coroutine AsyncIterable AsyncIterator AsyncGenerator Hashable Iterable Iterator Generator Reversible Sized Container Callable Collection Set MutableSet Mapping MutableMapping MappingView KeysView ItemsView ValuesView Sequence MutableSequence ByteString Buffer', heapq: 'heappush heappop heapify heappushpop heapreplace nlargest nsmallest merge', bisect: 'bisect bisect_left bisect_right insort insort_left insort_right', copy: 'copy deepcopy', enum: 'Enum IntEnum Flag IntFlag StrEnum auto unique',
  dataclasses: 'dataclass field asdict astuple replace fields', typing: 'Any Optional Union List Dict Tuple Set FrozenSet Iterable Iterator Sequence Mapping Callable NamedTuple TypedDict Literal Final ClassVar TypeVar Generic Protocol Self TextIO Generator Hashable Annotated cast overload TYPE_CHECKING MutableMapping Type NoReturn',
  json: 'dumps loads JSONDecodeError', hashlib: 'sha256 sha1 md5 sha512 blake2b', secrets: 'choice token_hex randbelow token_urlsafe compare_digest', uuid: 'uuid4 uuid5 UUID NAMESPACE_DNS', operator: 'add sub mul truediv floordiv mod pow neg itemgetter lt gt le ge eq ne and_ or_ not_ xor',
  argparse: 'ArgumentParser Namespace ArgumentTypeError ArgumentDefaultsHelpFormatter RawDescriptionHelpFormatter ArgumentError', sys: 'argv exit stderr stdout stdin version_info maxsize', io: 'StringIO BytesIO', contextlib: 'contextmanager redirect_stdout redirect_stderr suppress',
  unittest: 'TestCase main skip skipIf subTest', doctest: 'testmod DocTestSuite ELLIPSIS NORMALIZE_WHITESPACE IGNORE_EXCEPTION_DETAIL', abc: 'ABC abstractmethod', numbers: 'Number Real Integral Rational Complex', unicodedata: 'normalize category name combining', difflib: 'SequenceMatcher get_close_matches unified_diff ndiff', html: 'escape unescape', csv: 'reader writer DictReader DictWriter QUOTE_MINIMAL QUOTE_ALL', array: 'array', struct: 'pack unpack calcsize', base64: 'b64encode b64decode urlsafe_b64encode urlsafe_b64decode b32encode b32decode', '__future__': '*',
};

const READ = `
import ast, doctest, json, sys
LIST = json.loads(${JSON.stringify(JSON.stringify(Object.fromEntries(Object.entries(LIST).map(([k, v]) => [k, v === '*' ? v : v.split(' ')]))))})
files = json.load(sys.stdin)
own = {n[:-3].replace('/', '.') for n in files} | {n.split('/')[-1][:-3] for n in files} | {n.split('/')[0] for n in files if '/' in n}
NAMES = {'open','exec','eval','compile','__import__','globals','locals','vars','getattr','setattr','delattr','breakpoint','help','memoryview','__builtins__','__loader__','__spec__'}
DUNDER = {'__init__','__str__','__repr__','__eq__','__lt__','__le__','__gt__','__ge__','__hash__','__len__','__iter__','__next__','__getitem__','__setitem__','__delitem__','__contains__','__add__','__radd__','__sub__','__rsub__','__mul__','__rmul__','__truediv__','__floordiv__','__mod__','__neg__','__abs__','__bool__','__int__','__float__','__enter__','__exit__','__call__','__post_init__','__name__','__doc__','__format__','__pow__','__and__','__or__','__xor__','__missing__','__ne__','__version__','__all__','__author__','__index__','__reversed__','__round__'}
out = {'wrong': [], 'wants': []}
tested = any('doctest' in t for t in files.values())
def want(x):
    if x not in out['wants']: out['wants'].append(x)
for name, text in files.items():
    try:
        tree = ast.parse(text, name)
        compile(text, name, 'exec', dont_inherit=True)
    except (SyntaxError, ValueError) as e:
        out['wrong'].append('%s line %s: %s%s' % (name, getattr(e, 'lineno', '?'), getattr(e, 'msg', e), (': ' + e.text.strip()[:100]) if getattr(e, 'text', None) else ''))
        continue
    mods, own_nodes = {}, set(ast.walk(tree))
    for n in ast.walk(tree):
        if isinstance(n, ast.Import):
            for a in n.names:
                if a.name.split('.')[0] in own: mods[a.asname or a.name] = None
                elif a.name in LIST: mods[a.asname or a.name] = a.name
                else: want(a.name)
        elif isinstance(n, ast.ImportFrom):
            m = n.module or ''
            if n.level or m.split('.')[0] in own: continue
            if m not in LIST: want(m); continue
            for a in n.names:
                if a.name == '*' or (LIST[m] != '*' and a.name not in LIST[m]): want(m + '.' + a.name)
    std = set(getattr(sys, 'stdlib_module_names', ())) | {'os', 'sys', 'subprocess', 'socket', 'shutil'}
    kept = {n.id for n in ast.walk(tree) if isinstance(n, ast.Name)}
    nodes = list(ast.walk(tree))
    # doctest runs what stands in the descriptions, so that is read like the rest, and none may be made while it runs.
    if tested:
        for n in list(nodes):
            if isinstance(n, ast.Constant) and isinstance(n.value, str) and '>>>' in n.value:
                try: nodes += [x for e in doctest.DocTestParser().get_examples(n.value) for x in ast.walk(ast.parse(e.source))]
                except (SyntaxError, ValueError): want('an example that cannot be read')
            if isinstance(n, ast.Name) and n.id in ('__doc__', '__test__') and not isinstance(n.ctx, ast.Load): want(n.id)
            if isinstance(n, ast.Attribute) and n.attr in ('__doc__', '__test__') and not isinstance(n.ctx, ast.Load): want(n.attr)
            if isinstance(n, ast.keyword) and n.arg in ('doc', '__doc__', '__test__'): want('a made description')
            if isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and ((n.func.id == 'type' and len(n.args) > 1) or n.func.id == 'property'): want('a made description')
        for n in nodes:
            if isinstance(n, (ast.Import, ast.ImportFrom)) and n not in own_nodes and any(a.name.split('.')[0] not in own for a in n.names) and (getattr(n, 'module', None) or '').split('.')[0] not in own: want('an import in an example')
    for n in nodes:
        if isinstance(n, ast.Name) and (n.id in NAMES or (n.id.startswith('__') and n.id.endswith('__') and n.id not in DUNDER and n.id != '__file__')): want(n.id)
        if isinstance(n, ast.Attribute):
            # super().__new__(cls, …) and int.__new__ only make a number or a text of their own kind.
            made = n.attr == '__new__' and ((isinstance(n.value, ast.Call) and isinstance(n.value.func, ast.Name) and n.value.func.id == 'super') or (isinstance(n.value, ast.Name) and n.value.id in ('int', 'float', 'str', 'tuple', 'object')))
            if n.attr.startswith('_') and n.attr not in DUNDER and not made and not (isinstance(n.value, ast.Name) and n.value.id in ('self', 'cls', 'other')): want(n.attr)
            if n.attr.startswith('__') and n.attr not in DUNDER and not made: want(n.attr)
            if n.attr in ('format_map', 'gi_frame', 'cr_frame', 'tb_frame', 'f_globals', 'f_builtins', 'mro', 'loadTestsFromName'): want(n.attr)
            if isinstance(n.value, ast.Name) and mods.get(n.value.id):
                m = mods[n.value.id]
                if LIST[m] != '*' and n.attr not in LIST[m] and (m + '.' + n.attr) not in LIST: want(m + '.' + n.attr)
        # A module that is handed around under another name could be asked for anything.
        if isinstance(n, (ast.Assign, ast.Return, ast.Call, ast.List, ast.Tuple, ast.Dict, ast.NamedExpr, ast.Yield)):
            for c in ast.iter_child_nodes(n):
                if isinstance(c, ast.Name) and mods.get(c.id): want('a module as a value')
print(json.dumps(out))
`;

// The watchman stands in the same Python as the program, which can put other things in the place of `any`, `os.fspath` or
// `os.getcwd`. So he brings along copies of all that he needs, is nowhere to be found from outside, and never calls anything
// of the program's: what is no plain text or number is not asked for its name but refused.
const WATCHMAN = String.raw`
import sys, os, types, genericpath
F = types.FunctionType
def copied(ns, more={}):
    new = dict(ns)
    new.update(more)
    new['__builtins__'] = __builtins__
    for k, v in list(new.items()):
        if type(v) is F:
            new[k] = F(v.__code__, new, k, v.__defaults__, v.__closure__)
            new[k].__kwdefaults__ = v.__kwdefaults__
    return new
paths = copied({**vars(genericpath), **vars(os.path)}, {'os': types.SimpleNamespace(**copied(vars(os)))})
real, norm, sep, write, leave = paths['realpath'], paths['normcase'], os.sep, os.write, os._exit
WRITES = os.O_WRONLY | os.O_RDWR | os.O_CREAT | os.O_TRUNC | os.O_APPEND
BAD = ('subprocess.', 'os.system', 'os.exec', 'os.posix_spawn', 'os.spawn', 'os.fork', 'os.startfile', 'socket.', 'ctypes.', 'winreg.', 'urllib.', 'http.', 'ftplib.', 'smtplib.', 'webbrowser.', 'pty.', '_winapi.', 'msvcrt.open_osfhandle', 'code.__new__', 'os.kill', 'signal.', 'os.putenv', 'sqlite3.enable', 'sqlite3.load', 'gc.', 'sys.remote_exec', 'os.add_dll_directory')
PATHS = ('os.remove', 'os.rename', 'os.rmdir', 'os.mkdir', 'os.link', 'os.symlink', 'os.truncate', 'os.chmod', 'os.chown', 'os.utime', 'os.setxattr', 'shutil.', 'os.listdir', 'os.scandir', 'os.walk', 'os.chdir', 'pathlib.', 'glob.', 'tempfile.', 'sqlite3.connect')
def text(p):
    if type(p) is str: return p
    if type(p) is bytes: return bytes.decode(p, 'utf-8', 'surrogateescape')
    if issubclass(type(p), str): return str.__str__(p)
    return None
home = norm(real(os.getcwd()))
lib = tuple(norm(real(p)) for p in {sys.prefix, sys.base_prefix, os.path.dirname(os.__file__)})
windows = os.name == 'nt'
def far(p):
    # Windows signs in to another computer as soon as a path there is looked at, so such a one is never even resolved.
    if not windows or type(p) is not str: return False
    q = p.replace('/', '\\').lstrip(' ')
    return q.startswith('\\\\') and not (q[2:4] == '?\\' and q[5:7] == ':\\')
def within(p, dirs):
    if type(p) is int: return True
    p = text(p)
    if p is None or far(p): return False
    p = norm(real(p))
    return any(p == d or p.startswith(d.rstrip(sep) + sep) for d in dirs)
def stop(event, args):
    said = ', '.join(ascii(text(a)) for a in args if text(a) is not None)
    write(2, ('\nStopped by Bob: the program tried ' + event + ' (' + said[:160] + ')\n').encode('ascii', 'replace'))
    leave(97)
def guard(event, args):
    no = event.startswith(BAD) and event != '_winapi.CreatePipe'
    if event == 'open':
        path, mode, flags = args
        writes = (type(mode) is str and any(c in mode for c in 'wax+')) or (type(flags) is int and flags & WRITES)
        no = path is not None and not (within(path, (home,)) if writes and free else not writes and within(path, (home,) + lib))
    elif event == 'import':
        no = args[0] == '_posixsubprocess' or (args[1] is not None and not within(args[1], lib)) # a part made of machine code asks nobody
    elif event.startswith(PATHS):
        reads = event in ('os.listdir', 'os.scandir')
        ok = [a for a in args if text(a) is not None]
        no = not (reads and all(within(a, (home,) + lib) for a in ok)) and not (free and all(within(a, (home,)) for a in ok))
    if no: stop(event, args)
# Whether a file is there can be asked without the watch hearing of it. The question alone would reach another computer.
def asks(f, name):
    def ask(*args, **more):
        p = args[0] if args else more.get('path')
        if not (p is None or type(p) in (int, str, bytes)):
            p = paths['os'].fspath(p)
            if args: args = (p,) + args[1:]
            else: more['path'] = p
        if far(text(p)): stop('os.' + name, (p,))
        return f(*args, **more)
    return ask
if windows:
    import nt
    for m in (nt, os, os.path, genericpath):
        for name in ('stat', 'lstat', 'access', 'readlink', '_getfinalpathname', '_getvolumepathname', '_getfileinformation', '_findfirstfile', '_getdiskusage', '_path_exists', '_path_lexists', '_path_isdir', '_path_isfile', '_path_islink', '_path_isjunction', '_path_isdevdrive', 'exists', 'lexists', 'isdir', 'isfile', 'islink', 'isjunction', 'ismount', 'realpath'):
            if callable(vars(m).get(name)): setattr(m, name, asks(vars(m)[name], name))
try: # on Linux this starts programs without telling anybody
    import _posixsubprocess
    _posixsubprocess.fork_exec = lambda *a: stop('subprocess.Popen', ())
except ImportError: pass
sys.path.insert(0, real(os.getcwd()))
sys.addaudithook(guard)
`;
/** @param may '' or the one folder that may be read and written */
const watch = (may) => `
import sys, builtins
sys.dont_write_bytecode = True
_own = dict(vars(builtins))
exec(compile(${JSON.stringify(WATCHMAN)}, 'bob', 'exec'), {'__builtins__': _own, 'free': ${may ? 'True' : 'False'}})
del _own, builtins
`;
const TESTS = (may) => `${watch(may)}
import unittest
_s = unittest.defaultTestLoader.discover('.', pattern='*test*.py')
_r = unittest.TextTestRunner(stream=sys.stdout, verbosity=1).run(_s)
print('BOB %d %d %d' % (_r.testsRun, len(_r.failures) + len(_r.errors), len(_r.skipped)))
`;
const START = (main, args) => `${watch('own')}
import runpy
sys.argv = [${JSON.stringify(main)}] + ${JSON.stringify(args)}
runpy.run_path(${JSON.stringify(main)}, run_name='__main__')
`;

/** @returns { wrong: ['a.py line 3: …'], wants: what it uses that is not on the list } */
async function read(python, files, run) {
  const py = Object.fromEntries([...files].filter(([n]) => n.endsWith('.py')));
  const { out, err } = await run(python, ['-I', '-S', '-B', '-c', READ], { input: JSON.stringify(py), ms: 20000, env: { PYTHONUTF8: '1' } });
  try { return JSON.parse(out); } catch { throw new Error(`Python could not read it: ${err.slice(-300)}`); }
}
/** @param may whether they have said yes to it working on files in its own folder */
async function tests(python, dir, run, { may = false } = {}) {
  const r = await run(python, ['-I', '-B', '-X', 'utf8', '-c', TESTS(may ? 'own' : '')], { cwd: dir, ms: 30000 });
  const m = /^BOB (\d+) (\d+) (\d+)$/m.exec(r.out), text = `${r.out}\n${r.err}`.replace(/^BOB .*$/m, '').trim();
  return m ? { ok: m[1] - m[2] - m[3], failed: +m[2], skipped: +m[3], text } : { ok: 0, failed: 1, skipped: 0, text: text || `Python ended with ${r.code}.` };
}
const start = (python, dir, main, args, run) => run(python, ['-I', '-B', '-X', 'utf8', '-c', START(main, args)], { cwd: dir, ms: 30000, input: '' });

module.exports = { find, real, read, tests, start, LIST };
