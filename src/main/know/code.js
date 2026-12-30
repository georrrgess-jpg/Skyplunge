'use strict';
// Editors, terminals, languages and GitHub.
const CODING = ['Explain this file', 'Fix the first problem', 'Run the tests'];
// Cursor and Windsurf are VS Code with an AI of their own, so they have its guide and their own keys for that one part. Windsurf has been called Devin Desktop since 2026.
const program = (re) => (w) => re.test(w?.exe || '');
const inCursor = program(/^cursor$/i), inWindsurf = program(/^(?:windsurf|devin)$/i), inCode = program(/^code(?: - insiders)?$/i), inStudio = program(/^studio64$/i), inTerminal = program(/^windowsterminal$/i);
const AGENT = /\bagents?\b|\bcopilot\b|\bcascade\b|\bcomposer\b|\b(?:the |its |with |ask )(?:chat|ai)\b|\bchat (?:pane|panel|window)|\binline (?:chat|edit)|\bcheckpoint|\b(?:accept|reject|keep|undo) (?:all |the |its |these |those )*(?:changes|edits|suggestions?)\b/i;

const programs = [
  {
    key: 'vscode', exe: ['code', 'code - insiders', 'cursor', 'windsurf', 'devin', 'vscodium'], page: /(?:^| [-–—] )Visual Studio Code$/i, said: /\b(?:vs|visual studio) ?code\b|\b(?:cursor|windsurf|devin) (?:editor|ide|desktop)\b/i, ideas: CODING,
    guide: 'VS Code. ctrl+shift+p runs any command by name, ctrl+p opens a file by name: enter only when it is on top of the list, then ctrl+g for a line. Put code in with `paste`: typing adds its own brackets. It may save by itself or not: ctrl+s, then ctrl+shift+m lists the problems.',
    more: [
      [/\b(?:find|search|where|everywhere|all files|replace|every)\b/i, 'ctrl+shift+f searches all files, ctrl+shift+h replaces in all, ctrl+h here.'],
      [/\brename|\bdefinition|\bwhere is|\bused\b|\brefactor/i, 'f12 definition, shift+f12 where it is used, f2 renames it everywhere, alt+left goes back.'],
      [/\brun\b|\btests?\b|\bdebug|\bterminal|\binstall|\bstart\b/i, 'ctrl+` terminal, ctrl+f5 runs, f5 debugs, shift+f5 stops.'],
      [/\bfix|\berrors?\b|\bproblems?\b|\bbugs?\b|\bwarning/i, 'f8 next problem, ctrl+. quick fix.'],
      [/\bformat|\bindent|\bcomment|\btidy|\bclean/i, 'shift+alt+f formats, ctrl+/ comments out.'],
      [/\bgit\b|\bcommit|\bchanges\b/i, 'ctrl+shift+g Source Control.'],
    ],
    jobs: [
      [AGENT, 'Cursor: ctrl+i the Agent pane, ctrl+k rewrites the selection, ctrl+. or shift+tab picks the mode (Ask only reads, Plan first, Agent changes files). Look through its diff, then Keep or Undo; Restore Checkpoint on an earlier message takes files back.', inCursor],
      [AGENT, 'Windsurf, now called Devin Desktop: ctrl+l the agent’s pane, ctrl+. its mode, ctrl+i writes or changes code in place. Its changes wait for a yes: read the diff before you accept it.', inWindsurf],
      [AGENT, 'Copilot: ctrl+alt+i opens Chat, ctrl+i asks in place; the picker under the box says whether it may change files. Read its diff, then Keep or Undo.', inCode],
      [/\bmulti-?(?:ple)? ?cursors?|\b(?:each|every|all(?: the| of the)?|several|both) (?:lines?|places?|occurrences?|matches)\b|\b(?:lines|places) at once\b/i, 'Many places at once: ctrl+d adds the next same word, ctrl+shift+l all of them, ctrl+alt+up or down a cursor above or below, shift+alt+i one at the end of each selected line. Type, then esc.'],
      [/\b(?:move|duplicate|copy|delete|remove|join|insert)\b.{0,20}\blines?\b/i, 'Lines: alt+up or down moves it, shift+alt+down copies it, ctrl+shift+k deletes it, ctrl+enter makes a new one below, ctrl+shift+enter above.'],
      [/\blaunch\.json|\b(?:launch|run|debug(?:ger)?) config|\bset ?up (?:the )?debug/i, 'Launch settings: run "Debug: Add Configuration...", pick the language; .vscode/launch.json opens. program, args, env and cwd are what is usually wrong; ${file} is the open file. ctrl+shift+d has the list of them.'],
      [/\bbreak ?points?|\bstep (?:through|over|into)|\bdebug/i, 'Debugging: f9 breakpoint, f5 on, f10 over, f11 into, shift+f11 out, ctrl+shift+y Debug Console: type an expression for its value. "Debug: Add Conditional Breakpoint..." stops only when it is true, "Debug: Add Logpoint..." prints without a stop.'],
      [/\btasks?\.json|\bbuild\b|\brun (?:the |a )?task/i, 'Building: ctrl+shift+b runs the build task, "Tasks: Run Task" any, "Tasks: Configure Task" writes .vscode/tasks.json; group {"kind":"build","isDefault":true} makes it the one for ctrl+shift+b.'],
      [/\bextensions?\b|\bplug-?ins?\b/i, 'Extensions: ctrl+shift+x, type the name or @installed. In a terminal: code --install-extension PUBLISHER.NAME. Check publisher and downloads; installing runs strangers’ code: confirm.'],
      [/\bshortcuts?\b|\bkey ?binding/i, 'Keyboard shortcuts: ctrl+k ctrl+s, type the command or press the keys in quotes; enter on a row sets new ones.'],
      [/\btheme\b|\bdark\b|\blight mode/i, 'Colours: ctrl+k ctrl+t, arrows try them out, enter takes one, esc leaves it as it was.'],
      [/\bsettings?\b|\bpreferences|\bfont|\btab size|\bword ?wrap|\bauto ?save|\bformat on save/i, 'Settings: ctrl+, and type its name; the Workspace tab holds for this project only. As text: "Preferences: Open User Settings (JSON)". alt+z wraps lines, "File: Toggle Auto Save".'],
      [/\bwsl\b|\bssh\b|\bremote\b|\bdev ?containers?\b|\bcontainer\b/i, 'Elsewhere: the corner at the bottom left says where it works and lists Connect to WSL, Connect to Host... (SSH), Reopen in Container. In WSL, `code .` in the folder does it. Terminal and extensions are then the other side’s; ports are in the Ports panel.'],
      [/\bconflicts?\b|\bmerge\b/i, 'Conflicts: ctrl+shift+g, a file under Merge Changes, press Accept Current, Incoming or Both Changes above each; or press Resolve in Merge Editor, accept, read the Result, press Complete Merge. Then commit. All one way: "Merge Conflict: Accept All Incoming".'],
      [/\bundo (?:my |the )?(?:last )?commit|\bstash|\bbranch|\bcheck ?out\b|\bclone\b/i, 'Git by name: "Git: Create Branch...", "Git: Checkout to...", "Git: Stash", "Git: Undo Last Commit" (keeps the changes), "Git: Clone".'],
      [/\bcommit|\bstage|\bpush\b|\bpull\b|\bsync/i, 'Committing: ctrl+shift+g, type the message, ctrl+enter. Without anything staged it asks whether to take all: look at the list first. + stages one file. "Git: Pull"; "Git: Push", and the button once it says Sync or Publish, go out: confirm.'],
      [/\bcompare|\bdiff\b|\bversions?\b|\bhistory|\bwhat (?:did i|have i) change/i, 'Comparing: ctrl+k d with what is saved, "File: Compare Active File With..." another. Older versions: Timeline at the bottom of the Explorer, also without Git.'],
      [/\b(?:new|another|other|which|change|default) (?:terminal|shell)|\bselected (?:code|lines?) in\b/i, 'Terminals: ctrl+shift+` a new one, "Terminal: Select Default Profile" its shell, "Terminal: Run Selected Text In Active Terminal".'],
      [/\bsplit|\bside by side|\bside ?bar|\bpanel|\bzen\b|\bfull ?screen|\bmarkdown|\bpreview/i, 'View: ctrl+\\ splits, ctrl+1 and ctrl+2 go between them, ctrl+b side bar, ctrl+j panel, ctrl+k z only the text (esc esc), ctrl+k v Markdown beside it.'],
      [/\bfunctions?\b.*\b(?:go|jump|find|list)|\b(?:go|jump|find|list|show)\b.*\b(?:function|class|method|symbol|outline)/i, 'By name: ctrl+shift+o functions and classes in this file, ctrl+t in all.'],
      [/\binterpreter|\bmodule not found|\bmodulenotfound|\bimport .*\bresolve|\bwrong python|\bvenv\b/i, 'Wrong Python: press the version at the bottom right, or run "Python: Select Interpreter", and pick the project’s .venv; then open a new terminal.'],
      [/\brestricted mode|\btrust|\bopen\b.{0,40}\b(?:folder|project|repo(?:sitory)?)\b/i, 'Opening: ctrl+k ctrl+o, the path, enter. A new folder asks whether its authors are trusted; until then nothing runs (Restricted Mode). Yes only if the user knows where it is from (confirm). Later: "Workspaces: Manage Workspace Trust".'],
      [/\bslow|\bstuck|\bhangs?\b|\bfrozen|\bcrash|\bnot (?:working|respond)|\bstopped working/i, 'When it misbehaves: ctrl+shift+u Output (pick the extension at its right), "Developer: Reload Window"; "Help: Start Extension Bisect" finds the extension that is to blame.'],
    ],
  },
  {
    key: 'visualstudio', exe: ['devenv'], said: /\bvisual studio\b(?! ?code)/i, ideas: CODING,
    guide: 'Visual Studio. ctrl+q finds any command, ctrl+t any file or symbol, ctrl+shift+b builds, f5 debugs, ctrl+f5 runs, f9 breakpoint, f10 and f11 step, ctrl+k ctrl+d formats, ctrl+\\ ctrl+e error list, ctrl+. quick fix. Put code in with `paste`.',
    jobs: [
      [/\brename|\brefactor|\bdefinition|\bwhere .*\bused|\breferences/i, 'ctrl+r ctrl+r renames everywhere, f12 definition, shift+f12 all references, ctrl+shift+f searches all files. ctrl+alt+l Solution Explorer.'],
      [/\btests?\b/i, 'Tests: ctrl+r a runs all, ctrl+r t the one under the cursor; Test Explorer is under Test.'],
      [/\bnuget|\bpackage|\blibrary|\breference to/i, 'Packages: right-click the project, Manage NuGet Packages, Browse, name, Install (confirm; look at the author). `menu` goes there by name.'],
      [/\bcommit|\bgit\b|\bpush|\bpull\b|\bbranch|\bmerge/i, 'Git: ctrl+q, type Git Changes, enter: message, Commit All; arrows on top pull and push (confirm). The branch is at the bottom right. Conflicts are listed there and open in the merge editor.'],
      [/\bwon[’']?t (?:build|start|run)|\bbuild (?:fails?|errors?)|\bstartup project|\bstart ?up\b/i, 'Build trouble: read the first error in the Output window, not the last. Then Build, Rebuild Solution. Wrong program starts: right-click the project, Set as Startup Project.'],
      [/\bcopilot\b|\bagent\b|\bthe chat\b/i, 'Copilot: ctrl+q, type Copilot Chat, enter. Its changes wait for Accept: read the diff first.'],
    ],
  },
  {
    key: 'jetbrains', exe: ['idea64', 'pycharm64', 'webstorm64', 'rider64', 'clion64', 'goland64', 'phpstorm64', 'rubymine64', 'rustrover64', 'datagrip64', 'studio64'], said: /\b(?:intellij|pycharm|webstorm|phpstorm|goland|clion|rustrover|datagrip|jetbrains|android studio)\b/i, ideas: CODING,
    guide: 'JetBrains editor. Key shift shift searches everywhere, ctrl+shift+a runs any action by name, ctrl+shift+n opens a file, ctrl+shift+f searches all files, alt+enter quick fix, ctrl+alt+l formats, shift+f6 renames, shift+f10 runs, shift+f9 debugs, alt+f12 terminal. Put code in with `paste`.',
    jobs: [
      [/\bemulator|\bvirtual device|\bphone\b|\bapk\b|\bgradle|\blogcat|\blayout\b|\bcompose\b/i, 'Android Studio: run "Sync Project with Gradle Files" after changing a build file, "Device Manager" for emulators, Logcat (filter package:mine level:error) for crashes. ctrl+f9 builds; signed app: "Generate Signed", keys and passwords are the user’s.', inStudio],
      [/\bcommit|\bpush\b|\bpull\b|\bbranch|\bmerge|\bconflict|\bgit\b/i, 'Git: ctrl+k commits (tick the files, message), ctrl+t updates, ctrl+shift+k pushes (confirm), alt+9 the log and branches. Conflicts: Merge... shows three columns, >> and << take a change, the middle is the result.'],
      [/\bbreak ?points?|\bdebug|\bstep\b/i, 'Debugging: ctrl+f8 breakpoint (ctrl+shift+f8 its condition), shift+f9 starts, f8 over, f7 into, shift+f8 out, f9 on, alt+f8 evaluates an expression, ctrl+f2 stops.'],
      [/\bmulti-?(?:ple)? ?cursors?|\b(?:each|every|all) (?:lines?|places?|occurrences?)\b|\blines?\b/i, 'Lines: alt+j adds the next same word, ctrl+alt+shift+j all, ctrl+d copies the line, ctrl+y deletes it (it is not redo here: ctrl+shift+z), ctrl+/ comments.'],
      [/\brun config|\binterpreter|\bsdk\b|\bjdk\b|\bvenv\b|\bmodule not found/i, 'Wrong Python or JDK: the interpreter is at the bottom right; the JDK is in ctrl+alt+shift+s, Project. What runs and with which arguments: the list on top, Edit Configurations...'],
      [/\bsettings?\b|\bplug-?in|\bfont|\btheme/i, 'ctrl+alt+s opens Settings, type into its search; Plugins is in it (Marketplace; confirm before installing).'],
      [/\bwhere\b|\bused\b|\bdefinition|\brecent|\bgo to\b|\bback\b/i, 'ctrl+b definition, alt+f7 where it is used, ctrl+e recent files, ctrl+g a line, ctrl+alt+left back, alt+1 project tree.'],
    ],
  },
  {
    key: 'terminal', exe: ['windowsterminal', 'powershell', 'pwsh', 'cmd', 'conhost', 'openconsole', 'wsl', 'wslhost', 'bash', 'ubuntu', 'debian', 'mintty', 'alacritty', 'wezterm-gui'],
    title: /^(?:windows powershell|command prompt|ubuntu|debian|mingw64|git bash)\b/i, said: /\b(?:terminal|powershell|command prompt)\b/i, ideas: ['What went wrong here?', 'Explain this output', 'What’s in this folder?'],
    guide: 'A terminal. Type one command and \\n, then `read` for its output instead of squinting at the picture. Check first which shell and folder it is. Join steps with ; in PowerShell. While a command runs, `until` the text you expect. ctrl+c stops it, up arrow brings the last command back. Never run a command that deletes, publishes, force-pushes or changes the system without a confirm.',
    jobs: [
      [/\bfolder|\bdirectory|\bwhere am i|\bgo to\b/i, 'Folders: pwd shows it, cd "C:\\path" changes it, dir lists. In File Explorer, typing cmd or wt in the address bar opens a terminal right there.'],
      [/\binstall|\b(?:update|upgrade)\b.*\b(?:programs?|apps?|everything|software)\b/i, 'Installing programs: winget search NAME, then winget install --id ID -e (confirm). winget upgrade lists what is out of date, winget upgrade --id ID or --all brings it up to date (confirm).'],
      [/\bnew tab|\bsplit|\bpanes?\b|\bprofile|\bcolou?rs?\b|\bfont|\bsettings?\b/i, 'Windows Terminal: ctrl+shift+p any command, ctrl+shift+1 to 9 a new tab by profile, alt+shift+d splits, alt and arrows go between, ctrl+shift+w closes, ctrl+, settings.', inTerminal],
      [/\bfind\b|\bsearch|\bcopy\b|\bselect|\boutput\b/i, 'ctrl+shift+f finds in the output, ctrl+shift+a selects it, ctrl+shift+c copies. Long output is better kept: COMMAND 2>&1 | Tee-Object out.txt, then read the end of it.', inTerminal],
      [/\bwsl\b|\bubuntu\b|\blinux\b/i, 'WSL: wsl -l -v lists, wsl -d NAME enters, wsl --shutdown restarts it (stops all in it: confirm), wsl --install -d Ubuntu. Files: /mnt/c/... from Linux, \\\\wsl.localhost\\Ubuntu\\home from Windows; projects are far quicker inside Linux.'],
      [/\bcannot be loaded|\bexecution ?policy|\brunning scripts|\bnot digitally signed|\.ps1\b/i, 'Scripts blocked: powershell -ExecutionPolicy Bypass -File X.ps1 for this once; Set-ExecutionPolicy -Scope CurrentUser RemoteSigned for good (confirm).'],
      [/\bnot recogni[sz]ed|\bcommand not found|\bpath variable|\benvironment variable|\bto (?:my |the )?path\b/i, 'Not recognized: Get-Command NAME, where.exe NAME. A program just installed is found only in a new terminal. $env:Path -split ";" lists it; $env:NAME="x" holds for this window only.'],
      [/\badmin(?:istrator)?\b|\belevated|\baccess (?:is )?denied/i, 'As administrator: win+x, then Terminal (Admin); Windows asks, and only the user answers that.'],
      [/\bport\b|\baddress already in use|\beaddrinuse/i, 'Port taken: netstat -ano | findstr :3000 gives the process number, tasklist /fi "pid eq N" its name. Ending it needs a confirm.'],
    ],
  },
  {
    key: 'git', said: /\bgit\b(?! ?hub)|\b(?:commit (?:and|this|these|my|the)|merge conflict|pull request branch|rebase|undo (?:my |the )?(?:last )?commit)\b/i,
    guide: 'Git. Start with git status and git branch. Commit: git add -A, git diff --cached --stat, git commit -m "What and why". New branch: git switch -c NAME. Undo without losing work: git restore --staged FILE unstages, git reset --soft HEAD~1 undoes the last commit, git revert ID undoes a published one, git stash puts changes aside. Conflicts: fix every <<<<<<<, git add, git commit. q leaves a long listing. Pushing, --hard, clean and force need a confirm.',
    jobs: [
      [/\bcommitted to (?:the )?(?:wrong|main|master)|\bwrong branch/i, 'Committed to the wrong branch, not yet pushed: git switch -c NEW keeps it there; then git branch -f main origin/main puts main back (confirm).'],
      [/\brejected|\bnon-fast-forward|\bbehind\b|\bdiverged|\bpull\b/i, 'Push rejected: git fetch, git log --oneline HEAD..@{u} shows what is new, git pull --no-rebase merges it, test, push again. Never answer it with --force.'],
      [/\blost\b|\brecover|\bget (?:it |them )?back|\bgone\b|\bdeleted/i, 'Lost work: git reflog lists every place HEAD has been; git switch -c saved ID brings it back. A deleted file: git restore --source=ID -- PATH.'],
      [/\bconflicts?\b|\babort/i, 'In the middle of a merge: git status names the files; git checkout --ours or --theirs PATH takes one side whole (read what is lost); git merge --abort, or git rebase --abort, goes back to before.'],
      [/\bpassword|\bsecret|\bapi key|\btoken|\blarge file|\bnode_modules|\bgitignore/i, 'Should not be in Git: put it in .gitignore, git rm --cached PATH, commit. A key that was pushed is known: it has to be revoked where it was made, removing it is not enough.'],
      [/\bblame|\bwho (?:changed|wrote)|\bwhich commit|\bwhen did|\bhistory/i, 'Who and when: git log --oneline -15, git log -p -- PATH, git log -S "text" for the commit that brought it in, git blame -L 10,20 PATH; git bisect finds the one that broke it.'],
    ],
  },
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
    jobs: [
      [/\breview|\bapprove|\brequest changes|\bfiles changed/i, 'Reviewing: github.com/OWNER/REPO/pull/N/files; adding .diff to /pull/N gives it all as text to `read`. + beside a line comments on it. Review changes on top: Comment, Approve or Request changes (confirm).'],
      [/\bmerge|\bconflicts?\b/i, 'Merging: at the end of Conversation see checks and reviews first. The arrow beside the button has merge, squash, rebase; confirm with branch and kind. Resolve conflicts there does small ones; Update branch takes in the base. Then Delete branch: ask.'],
      [/\bactions?\b|\bworkflow|\bchecks?\b|\bfail|\bci\b|\bbuild\b|\blogs?\b/i, 'A failed run: /actions?query=is:failure, open it, the job with the red cross, the step opens by itself. The gear there has View raw logs: `read` that and look for the first error. Re-run jobs, Re-run failed jobs, with debug logging if it says too little.'],
      [/\brun (?:the |a )?workflow|\btrigger|\bdispatch/i, 'Starting a workflow: /actions/workflows/FILE.yml, Run workflow, branch, inputs (confirm). The button is only there if the file has workflow_dispatch on the default branch.'],
      [/\b(?:new|make|create|draft|publish|edit|write|do|prepare)\b.{0,30}\brelease|\brelease (?:notes|version|v?\d)|\bchangelog|\btag\b/i, 'Release: github.com/OWNER/REPO/releases/new?tag=v1.2.0&target=BRANCH&title=TITLE&body=TEXT&prerelease=1, URL-encoded. Generate release notes lists what was merged. Save draft is safe; Publish release needs a confirm.'],
      [/\bpages\b|\bwebsite\b|\bhost(?:ing)?\b/i, 'Pages: /settings/pages, Source: Deploy from a branch (folder / or /docs) or GitHub Actions. It puts the site on the open web, from a private repository too: confirm. The first time takes up to 10 minutes.'],
      [/\bcodespaces?\b|\bedit .*\b(?:here|browser|online)|\bin the browser/i, 'Small edits without a computer’s setup: press . in a repository for github.dev, free. A codespace is a machine that counts against a quota or costs money: confirm, and stop it at github.com/codespaces when done.'],
      [/\bclone\b|\bfork\b|\bdownload .{0,30}\b(?:code|repo(?:sitory)?|project|zip)\b/i, 'Getting the code: git clone https://github.com/OWNER/REPO in a terminal; as a file: /archive/refs/heads/BRANCH.zip; /fork makes a copy in their own account (confirm).'],
      [/\bpermalink|\blink to (?:this|the|that) (?:line|code|file)/i, 'A lasting link: click the line number, shift+click the last, press y, then copy the address.'],
      [/\bassigned|\bmine\b|\bmy (?:issues|pull|prs?)|\bwaiting for me|\bnotifications?/i, 'What is theirs: github.com/issues/assigned, github.com/pulls/review-requested, github.com/notifications. In a list: is:open assignee:@me label:bug sort:updated-desc.'],
    ],
  },
];

module.exports = { programs };
