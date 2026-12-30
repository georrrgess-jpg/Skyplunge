'use strict';
// The Python, R and Octave of the user: where they are, and which libraries are there, all without starting anything.
const fs = require('fs');
const path = require('path');
const { matching, onPath, exists } = require('../find');

const isWin = process.platform === 'win32';
const PYTHONS = isWin
  ? ['%UserProfile%\\anaconda3\\python.exe', '%UserProfile%\\miniconda3\\python.exe', '%UserProfile%\\miniforge3\\python.exe', '%LocalAppData%\\anaconda3\\python.exe', '%LocalAppData%\\miniconda3\\python.exe', '%ProgramData%\\anaconda3\\python.exe', '%ProgramData%\\miniconda3\\python.exe', '%LocalAppData%\\Programs\\Python\\Python3*\\python.exe', '%ProgramFiles%\\Python3*\\python.exe', '%LocalAppData%\\Python\\pythoncore-3*\\python.exe', '%SystemDrive%\\Python3*\\python.exe']
  : ['/opt/conda/bin/python3', '/usr/local/bin/python3', '/usr/bin/python3'];
const R = { places: ['%ProgramFiles%\\R\\R-*\\bin\\x64\\Rscript.exe', '%ProgramFiles%\\R\\R-*\\bin\\Rscript.exe', '%LocalAppData%\\Programs\\R\\R-*\\bin\\Rscript.exe'], path: ['Rscript'] };
const OCTAVE = { places: ['%ProgramFiles%\\GNU Octave\\Octave-*\\mingw64\\bin\\octave-cli.exe', '%LocalAppData%\\Programs\\GNU Octave\\Octave-*\\mingw64\\bin\\octave-cli.exe'], path: ['octave-cli'] };
const LIBS = { numpy: 'numpy', pandas: 'pandas', matplotlib: 'matplotlib', scipy: 'scipy', statsmodels: 'statsmodels', seaborn: 'seaborn', sklearn: 'scikit_learn', openpyxl: 'openpyxl', sympy: 'sympy' };

/** The folders where a Python keeps its libraries. */
function shelves(python) {
  const real = (() => { try { return fs.realpathSync(python); } catch { return python; } })(), out = [];
  for (const p of [python, real]) {
    const dir = path.dirname(p);
    out.push(path.join(dir, 'Lib', 'site-packages'));
    for (const lib of [path.join(dir, '..', 'lib'), path.join(dir, '..', 'lib64')]) try { for (const d of fs.readdirSync(lib)) if (/^python3/.test(d)) out.push(path.join(lib, d, 'site-packages'), path.join(lib, d, 'dist-packages')); } catch {}
  }
  const v = /3[.\d]*/.exec(path.basename(path.dirname(python)).replace(/^.*?3/, '3'))?.[0].replace(/\D/g, '');
  if (isWin && v && process.env.APPDATA) out.push(path.join(process.env.APPDATA, 'Python', `Python${v}`, 'site-packages'));
  return [...new Set(out.map((d) => path.normalize(d)))].filter((d) => fs.existsSync(d));
}
function libraries(python) {
  const have = new Set(shelves(python).flatMap((d) => { try { return fs.readdirSync(d); } catch { return []; } }));
  return Object.keys(LIBS).filter((l) => have.has(l));
}

/** The Python that can do the most. @param more a file that they have named, or for tests */
function python(more = '') {
  const all = [...new Set([more, ...PYTHONS.flatMap(matching), ...['python3', 'python'].map(onPath)].filter((f) => f && exists(f) && !/WindowsApps/i.test(f)))];
  const best = all.map((file) => ({ file, libs: libraries(file) })).sort((a, b) => (b.file === more) - (a.file === more) || b.libs.length - a.libs.length)[0];
  if (!best) return null;
  const dir = path.dirname(best.file);
  // An Anaconda that is started without its own folders on the path does not find the half of itself.
  const env = isWin && fs.existsSync(path.join(dir, 'conda-meta')) ? { PATH: [dir, path.join(dir, 'Library', 'mingw-w64', 'bin'), path.join(dir, 'Library', 'usr', 'bin'), path.join(dir, 'Library', 'bin'), path.join(dir, 'Scripts'), process.env.PATH || process.env.Path || ''].join(';') } : {};
  return { ...best, env };
}
const one = (of) => (isWin ? of.places.flatMap(matching)[0] : '') || of.path.map(onPath).find(Boolean) || '';

module.exports = { python, r: () => one(R), octave: () => one(OCTAVE), libraries, LIBS };
