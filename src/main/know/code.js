'use strict';
// Editors, terminals, languages and GitHub.
const CODING = ['Explain this file', 'Fix the first problem', 'Run the tests'];

const programs = [
  { key: 'vscode', exe: ['code', 'code - insiders', 'cursor', 'windsurf', 'vscodium'], page: /Visual Studio Code$/i, said: /\b(?:vs|visual studio) ?code\b/i, ideas: CODING, guide: 'VS Code. ctrl+shift+p runs any command by name, ctrl+p opens a file by name (add :42 for a line). Put code in with `paste`: typing adds its own brackets. It may save by itself or not: ctrl+s, then ctrl+shift+m lists the problems.', more: [[/\b(?:find|search|where|everywhere|all files|replace|every)\b/i, 'ctrl+shift+f searches all files, ctrl+shift+h replaces in all, ctrl+h here.'], [/\brename|\bdefinition|\bwhere is|\bused\b|\brefactor/i, 'f12 definition, shift+f12 where it is used, f2 renames it everywhere.'], [/\brun\b|\btests?\b|\bdebug|\bterminal|\binstall|\bstart\b/i, 'ctrl+` terminal, ctrl+f5 runs, f5 debugs, shift+f5 stops.'], [/\bfix|\berrors?\b|\bproblems?\b|\bbugs?\b|\bwarning/i, 'f8 next problem, ctrl+. quick fix.'], [/\bformat|\bindent|\bcomment|\btidy|\bclean/i, 'shift+alt+f formats, ctrl+/ comments out.'], [/\bgit\b|\bcommit|\bchanges\b/i, 'ctrl+shift+g Source Control.']] },
  { key: 'visualstudio', exe: ['devenv'], said: /\bvisual studio\b(?! ?code)/i, ideas: CODING, guide: 'Visual Studio. ctrl+q finds any command, ctrl+t any file or symbol, ctrl+shift+b builds, f5 debugs, ctrl+f5 runs, f9 breakpoint, f10 and f11 step, ctrl+k ctrl+d formats, ctrl+\\ ctrl+e error list, ctrl+. quick fix. Put code in with `paste`.' },
  { key: 'jetbrains', exe: ['idea64', 'pycharm64', 'webstorm64', 'rider64', 'clion64', 'goland64', 'phpstorm64', 'rubymine64', 'studio64'], said: /\b(?:intellij|pycharm|webstorm|android studio)\b/i, ideas: CODING, guide: 'JetBrains editor. Key shift shift searches everywhere, ctrl+shift+a runs any action by name, ctrl+shift+n opens a file, ctrl+shift+f searches all files, alt+enter quick fix, ctrl+alt+l formats, shift+f6 renames, shift+f10 runs, shift+f9 debugs, alt+f12 terminal. Put code in with `paste`.' },
  {
    key: 'terminal', exe: ['windowsterminal', 'powershell', 'pwsh', 'cmd', 'conhost', 'openconsole', 'wsl', 'wslhost', 'bash', 'ubuntu', 'debian', 'mintty', 'alacritty', 'wezterm-gui'],
    title: /^(?:windows powershell|command prompt|ubuntu|debian|mingw64|git bash)\b/i, said: /\b(?:terminal|powershell|command prompt)\b/i, ideas: ['What went wrong here?', 'Explain this output', 'What’s in this folder?'],
    guide: 'A terminal. Type one command and \\n, then `read` for its output instead of squinting at the picture. Check first which shell and folder it is. Join steps with ; in PowerShell. While a command runs, `until` the text you expect. ctrl+c stops it, up arrow brings the last command back. Never run a command that deletes, publishes, force-pushes or changes the system without a confirm.',
    jobs: [
      [/\bfolder|\bdirectory|\bwhere am i|\bgo to\b/i, 'Folders: pwd shows it, cd "C:\\path" changes it, dir lists. In File Explorer, typing cmd or wt in the address bar opens a terminal right there.'],
      [/\binstall/i, 'Installing programs: winget search NAME, then winget install --id ID -e (confirm).'],
      [/\bport\b|\baddress already in use|\beaddrinuse/i, 'Port taken: netstat -ano | findstr :3000 gives the process number, tasklist /fi "pid eq N" its name. Ending it needs a confirm.'],
    ],
  },
  { key: 'git', said: /\bgit\b(?! ?hub)|\b(?:commit (?:and|this|these|my|the)|merge conflict|pull request branch|rebase|undo (?:my |the )?(?:last )?commit)\b/i, guide: 'Git. Start with git status and git branch. Commit: git add -A, git diff --cached --stat, git commit -m "What and why". New branch: git switch -c NAME. Undo without losing work: git restore --staged FILE unstages, git reset --soft HEAD~1 undoes the last commit, git revert ID undoes a published one, git stash puts changes aside. Conflicts: fix every <<<<<<<, git add, git commit. q leaves a long listing. Pushing, --hard, clean and force need a confirm.' },
  { key: 'python', said: /\bpython\b|\bpip\b|\btraceback\b/i, guide: 'Python. Read the last line of the traceback first, then the lowest line that is the user’s own file. ModuleNotFoundError: py -m pip install NAME with the same Python that runs the file (PyPI names may differ: cv2 is opencv-python, PIL is pillow, yaml is pyyaml). Not found at all: use py. Virtual environment: py -m venv .venv, then .venv\\Scripts\\activate; if PowerShell blocks that, run .venv\\Scripts\\python directly. KeyError: print the value just before.' },
  { key: 'node', said: /\bnode(?:\.?js)?\b(?! in\b)|\bnpm\b|\bnpx\b|\b(?:javascript|typescript) (?:error|project|file)/i, guide: 'Node. Read the first error line and the first line of the stack that is the user’s own file. Cannot find module: npm install, then the exact name and path. Missing script: npm run lists them. EADDRINUSE: the port is taken by an older run. ERESOLVE: versions that clash; read which, avoid --force. "require is not defined" or "Cannot use import": "type" in package.json. npm blocked in PowerShell: use npm.cmd. Undefined is not a function: log it one step earlier.' },
  {
    key: 'github', page: /^GitHub(?:$| [-–|·])|· GitHub$| · (?:Pull Request|Issue|Discussion) #\d+|^[\w.-]+\/[\w.-]+(?::|$| at )/i, said: /\bgit ?hub\b/i, ideas: ['Summarize this page', 'Show open issues', 'Explain this code'],
    guide: 'GitHub. Go by address: github.com/OWNER/REPO/issues, /pulls, /actions, /releases, /blob/BRANCH/PATH. `read` gives issues, diffs, logs and code as text. Commenting, merging, closing and releasing need a confirm.',
    more: [
      [/\bissue|\bbug\b|\breport|\bbroken\b|\bdoes(?: not|n[’\']t) work/i, 'New issue filled in: github.com/OWNER/REPO/issues/new?title=TITLE&body=TEXT, URL-encoded (confirm before Create).'],
      [/\bpull request|\bpr\b|\bcompare|\bmerge/i, 'New pull request: github.com/OWNER/REPO/compare/BASE...BRANCH?expand=1.'],
      [/\bfind|\bsearch|\bwhere\b/i, 'Code everywhere: github.com/search?q=WORDS&type=code. t finds a file, l jumps to a line, when no box is focused.'],
    ],
  },
];

module.exports = { programs };
