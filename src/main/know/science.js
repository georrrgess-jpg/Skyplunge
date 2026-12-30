'use strict';
// Notebooks and programs for calculating: Jupyter, Colab, Kaggle, RStudio, MATLAB, Octave.
const { asProgram } = require('./where');

const NOTEBOOK = ['Run all cells', 'Explain this error', 'Plot this data'];
const SCRIPT = ['Run this script', 'Explain this error', 'Plot this data'];

/** What goes for every notebook in Python. */
const PYTHON = [
  [/\b(?:chart|graph|plot|histogram|scatter)\b/i, 'Plot: `import matplotlib.pyplot as plt`, `df.plot(x="a", y="b", kind="scatter")`, plt.xlabel/ylabel/title, `plt.savefig("plot.png", dpi=300, bbox_inches="tight")` before `plt.show()`. Name the unit on each axis.'],
  [/\b(?:clean|missing|nan|empty (?:cells|values)|duplicates?|wrong type)\b/i, 'Clean: look first (`df.info()`, `df.isna().sum()`, `df.duplicated().sum()`), then change a copy: `clean = df.drop_duplicates()`, `pd.to_numeric(df["a"], errors="coerce")`. Say how many rows went and why; never fill gaps unasked.'],
  [/\b(?:error|traceback|exception|fails?|failed|does ?n[o’']?t work)\b/i, 'Error: `read`, the last line of the traceback says what, the arrow says where. NameError mostly means a cell above has not run; ModuleNotFoundError: `%pip install NAME`, then restart the kernel.'],
  [/\b(?:slow|takes (?:ages|forever|too long)|out of memory|memory error|crash\w*)\b/i, 'Slow or out of memory: `%%time` on top of a cell measures it, `df.sample(1000)` tries it small, `usecols=` and `dtype=` in read_csv save memory; whole columns instead of a loop over rows.'],
];

const programs = [
  {
    key: 'jupyter', exe: ['jupyterlab', 'jupyterlab-desktop'], page: /[-–—] Jupyter(?:Lab| Notebook)(?: \(\d+\))?$|^(?:Jupyter ?Lab|Jupyter Notebook)$|^Home Page - Select or create a notebook$/i, said: /\bjupyter(?: ?lab)?\b|\bipynb\b/i, ideas: NOTEBOOK,
    guide: 'Jupyter. shift+enter runs a cell and goes on, ctrl+enter stays. enter writes in a cell, esc leaves it; only then single keys work: b new cell below, a above, m text, y code. Use `paste` for code. [*] is still running: wait, then `read` the result. Before Restart and Run All, and before deleting, confirm: what is only in memory is gone.',
    more: [
      [/\b(?:delete|remove|undo|move|copy|split|merge) .*\bcells?\b|\bcells? (?:back|up|down)\b/i, 'After esc: dd deletes a cell (confirm), z brings it back, c x v copy, cut, paste, shift+m merges the selected ones; ctrl+shift+- splits at the cursor.'],
      [/\b(?:stop|stuck|hangs?|interrupt|restart|kernel|dead|frozen)\b/i, 'Stuck: press the square (Interrupt), or esc then i i. If that does nothing: `menu Kernel > Restart Kernel...` (confirm; all variables go), then run from the top.'],
    ],
    jobs: [
      [/\brun (?:all|every|the whole|everything)\b|\bfrom the top\b/i, 'All of it: `menu Run > Run All Cells`. A clean proof that it works: `menu Kernel > Restart Kernel and Run All Cells...` (confirm). Then look for red text and for cells still at [*].'],
      [/\b(?:export|pdf|html|hand ?in|submit|download)\b/i, 'Export: `menu File > Save and Export Notebook As > HTML` always works; PDF needs LaTeX, else open the HTML and print it to PDF. Run all from the top before, so that the numbers fit together.'],
      [/\b(?:load|import|open|read) .*\b(?:csv|excel|xlsx|data|file)\b|\bfile ?not ?found\b/i, 'Data: `import pandas as pd`, `df = pd.read_csv("file.csv")` (or read_excel), then `df.head()` and `df.info()`. The file must lie next to the notebook, or give its full path as r"C:\\...". `%pwd` shows where it looks.'],
      ...PYTHON,
      [/\b(?:heading|formula|equation|latex|markdown|text cell|explain(?:ation)?s? (?:between|above|for each))\b/i, 'Text cell: esc, m, enter, then Markdown: # heading, - list, **bold**, $E=mc^2$ in the line, $$...$$ on its own. shift+enter shows it.'],
      [/\bline numbers?\b/i, 'Line numbers: esc, then shift+l.'],
      [/\binstall\b|\bpackages?\b|\bmodules?\b/i, 'Package: a cell with `%pip install NAME` (it goes to the right Python), then `menu Kernel > Restart Kernel...` (confirm). Only packages that the user knows or that are widely used.'],
      [/\bdocumentation\b|\bwhat does .* do\b|\bparameters? of\b|\bauto ?complete/i, 'Help: with the cursor in a function shift+tab shows what it takes, tab completes, `name?` in a cell opens the text.'],
    ],
  },
  {
    key: 'colab', page: /[-–] Colab(?:oratory)?(?: \(\d+\))?$|^(?:Google )?Colab(?:oratory)?$|^Welcome to Colab/i, said: /\bcolab(?:oratory)?\b/i, ideas: NOTEBOOK,
    guide: 'Google Colab. shift+enter runs a cell, ctrl+f9 all. Keys come in pairs: ctrl+m b new cell below, ctrl+m a above, ctrl+m m text, ctrl+m y code, ctrl+m d deletes (confirm). Use `paste` for code. Files next to the notebook and variables vanish when the session ends: save results to Drive or download them. Restarting: confirm.',
    more: [
      [/\b(?:stop|stuck|interrupt|restart|disconnect\w*)\b/i, 'ctrl+m i stops what runs, ctrl+m . restarts the session (confirm: variables go, files stay). Disconnect and delete runtime also takes the files.'],
      [/\bfind (?:the )?command|\bpalette\b/i, 'ctrl+shift+p finds any command by name.'],
    ],
    jobs: [
      [/\bgpu\b|\btpu\b|\bfaster\b/i, 'GPU: `menu Runtime > Change runtime type`, pick T4 GPU, Save. That starts a new session (confirm). Check with `!nvidia-smi`. Free time on it is limited: switch back to CPU when it is not needed.'],
      [/\bdrive\b/i, 'Drive: a cell with `from google.colab import drive` and `drive.mount("/content/drive")`; the user allows it in the window that opens. Files are then in /content/drive/MyDrive/.'],
      [/\b(?:upload|load|import|open) .*\b(?:csv|excel|xlsx|data|files?)\b/i, 'A file from the PC: press the folder on the left, then its upload button; or a cell with `from google.colab import files` and `files.upload()`. Then `pd.read_csv("name.csv")`. It is gone after the session.'],
      [/\b(?:download|export|pdf|save (?:it )?(?:to|on) my)\b/i, 'Download: `menu File > Download > Download .ipynb` (or .py). One result: `files.download("result.csv")`. A PDF: `menu File > Print`.'],
      [/\brun (?:all|every|the whole|everything)\b|\bfrom the top\b/i, 'All: ctrl+f9. Clean from the top: `menu Runtime > Restart session and run all` (confirm). ctrl+f8 runs all before this cell, ctrl+f10 this one and the rest.'],
      [/\b(?:api ?key|secrets?|token|password)\b/i, 'Keys never stand in a cell: press the key symbol on the left (Secrets); the user types the value; `from google.colab import userdata`, `userdata.get("NAME")`.'],
      [/\bcopy\b|\bsomeone else|\bread.?only\b/i, 'Somebody else’s notebook: `menu File > Save a copy in Drive`, and work in the copy.'],
      ...PYTHON,
      [/\binstall\b|\bpackages?\b|\bmodules?\b/i, 'Package: a cell with `%pip install NAME`. It has to run again in every new session, so keep it as the first cell.'],
    ],
  },
  {
    key: 'kaggle', page: /\| Kaggle$|^Kaggle(?:$|:)/i, said: /\bkaggle\b/i, ideas: ['Run all cells', 'Explain this data', 'Save a version'],
    guide: 'Kaggle. Notebooks work like Jupyter: shift+enter runs a cell, esc then b makes a new one. Data is under /kaggle/input/ (read only), results go to /kaggle/working/. Drafts save themselves; press Save Version for one that lasts. A submission counts against the daily limit and stands for the user: confirm each one.',
    jobs: [
      [/\bsubmit|\bsubmission\b|\bleaderboard\b/i, 'Submit: write exactly the columns of sample_submission.csv: `sub.to_csv("submission.csv", index=False)`; check rows and names against the sample. Save Version, Save & Run All; then Submit on the competition’s page (confirm).'],
      [/\badd (?:a |the |some )?(?:data|dataset|input)|\bdataset\b/i, 'Data: press Add Input on the right, search, press the plus. List the files: `import os; [print(os.path.join(d, f)) for d, _, fs in os.walk("/kaggle/input") for f in fs]`.'],
      [/\bgpu\b|\btpu\b|\baccelerator|\binternet\b/i, 'On the right under Session options: Accelerator (GPU hours are limited each week) and Internet on, which needs a verified phone number; some competitions forbid Internet.'],
      [/\bsave\b|\bversion\b|\bcommit\b/i, 'Save: press Save Version; Save & Run All runs it clean from the top and keeps the output, Quick Save keeps it as it is.'],
      [/\bvalidat|\bscore\b|\boverfit|\bbetter model/i, 'A score to trust: `cross_val_score(model, X, y, cv=5)` with the competition’s own measure; fit scalers and encoders inside a Pipeline, so that nothing of the test part leaks in.'],
      ...PYTHON,
    ],
  },
  {
    key: 'rstudio', exe: ['rstudio'], page: /(?:^|[-–|] )RStudio(?: Server)?$|\bPosit Cloud$/i, said: /\br ?studio\b|\br (?:script|markdown)\b|\bggplot2?\b/i, ideas: SCRIPT,
    guide: 'RStudio. ctrl+enter runs the line or selection, ctrl+shift+enter the whole script. ctrl+1 goes to the script, ctrl+2 to the console, ctrl+shift+n makes a new script. Write into the script with `paste`, not into the console, so that it can be run again. + in the console waits for a missing bracket: esc. Clearing the workspace or writing over a file: confirm.',
    more: [
      [/\bassign|\bpipe\b|\bcomment|\bindent/i, 'alt+- writes <-, ctrl+shift+m the pipe, ctrl+shift+c comments lines in and out, ctrl+i sets them in order.'],
      [/\brestart|\bstuck|\bstop\b|\bclean session/i, 'esc in the console stops what runs. ctrl+shift+f10 restarts R (confirm).'],
    ],
    jobs: [
      [/\b(?:import|load|open|read) .*\b(?:csv|excel|xlsx|data|file)\b/i, 'Data: `library(readr); df <- read_csv("file.csv")`, or `readxl::read_excel("file.xlsx")`; then `str(df)`, `summary(df)`. `getwd()` shows where it looks; a project (File, New Project) keeps it all together.'],
      [/\b(?:chart|graph|plot|ggplot|histogram|scatter|box ?plot)\b/i, 'Plot: `library(ggplot2); ggplot(df, aes(x = a, y = b, colour = group)) + geom_point() + labs(x = "Time (s)", y = "Speed (m/s)") + theme_classic()`. Keep it: `ggsave("plot.png", width = 6, height = 4, dpi = 300)`.'],
      [/\bt-?test\b|\bcompare (?:two|the two) (?:groups|means)|\bwilcox/i, 'Two groups: `t.test(y ~ group, data = df)` (Welch); paired: `t.test(df$before, df$after, paired = TRUE)`; not normal: `wilcox.test(y ~ group, data = df)`. Report t, df, p and the 95% interval.'],
      [/\banova\b|\b(?:three|four|several|more than two) groups\b|\btukey\b/i, 'ANOVA: `m <- aov(y ~ group, data = df); summary(m); TukeyHSD(m)`. group must be a factor. Check with `plot(m, 1:2)`; not normal: `kruskal.test(y ~ group, data = df)`.'],
      [/\bregress|\blinear model|\bpredict/i, 'Regression: `m <- lm(y ~ x1 + x2, data = df); summary(m); confint(m); plot(m)`. Yes or no as the outcome: `glm(y ~ x, data = df, family = binomial)`.'],
      [/\bcorrelat/i, 'Correlation: `cor.test(df$a, df$b)`; for ranks `method = "spearman"`. Many at once: `cor(df[, c("a","b","c")], use = "complete.obs")`.'],
      [/\bchi.?squared?\b|\bcontingency|\bcross ?tab/i, 'Counts: `t <- table(df$a, df$b); chisq.test(t)`; with expected counts under 5 `fisher.test(t)`.'],
      [/\bknit|\bmarkdown\b|\bquarto|\brender|\breport\b|\bpdf\b/i, 'Report: ctrl+shift+k knits or renders it, ctrl+alt+i adds a chunk. PDF needs LaTeX: `tinytex::install_tinytex()` once (confirm), else HTML or Word.'],
      [/\binstall\b|\bpackages?\b|\bcould not find function/i, 'Package: `install.packages("NAME")` once in the console, `library(NAME)` on top of the script. "could not find function" mostly means that library() is missing.'],
      [/\bmean by|\bper group\b|\bby group\b|\bsummar\w+/i, 'Per group: `library(dplyr); df |> group_by(group) |> summarise(n = n(), mean = mean(y, na.rm = TRUE), sd = sd(y, na.rm = TRUE))`. A mean of NA: na.rm = TRUE is missing.'],
    ],
  },
  {
    key: 'matlab', exe: ['matlab', 'matlabwindow'], page: /^MATLAB Online(?! - MATLAB & Simulink)/i, said: /\bmatlab\b/i, ideas: SCRIPT,
    guide: 'MATLAB. f5 saves and runs the script, ctrl+enter the section (sections begin with %%), f9 the selected lines. Write into a script with `paste`, not into the Command Window. Red text there has the line of the error. ctrl+c in the Command Window stops what runs. A semicolon at the end keeps the output quiet. clear, delete and writing over a file: confirm.',
    more: [
      [/\bdebug|\bbreakpoint|\bstep\b/i, 'f12 sets a breakpoint in the line, f10 goes one line on, f5 to the next; dbquit in the Command Window ends it.'],
      [/\btoolbox|\bundefined function|\bunrecognized/i, '"Unrecognized function": a typo, the file is not in the current folder (`which NAME`), or a toolbox is missing (`ver` lists those that are there).'],
    ],
    jobs: [
      [/\b(?:import|load|open|read) .*\b(?:csv|excel|xlsx|data|file)\b/i, 'Data: `T = readtable("file.csv"); head(T); summary(T)`; numbers alone: `M = readmatrix("file.csv")`. A column is T.name. The file must be in the current folder (`pwd`).'],
      [/\b(?:chart|graph|plot|figure|histogram|scatter)\b/i, 'Plot: `figure; plot(x, y, "LineWidth", 1.5); xlabel("Time (s)"); ylabel("Voltage (V)"); grid on; legend("measured")`; `hold on` adds a second. Save: `exportgraphics(gca, "plot.png", "Resolution", 300)`.'],
      [/\bfit\b|\bregress|\bpolynomial/i, 'Fit: `p = polyfit(x, y, 1); yfit = polyval(p, x)`; how good: `R2 = 1 - sum((y - yfit).^2)/sum((y - mean(y)).^2)`. Any other curve: `lsqcurvefit` or `fit` (toolboxes).'],
      [/\bsolve\b|\bdifferential|\bode\b|\bequations?\b/i, 'Solve: `A\\b` for linear equations, `fzero(@(x) x^2-2, 1)` for a root, `[t,y] = ode45(@(t,y) -2*y, [0 5], 1)` for a differential equation. With letters: `syms x; solve(x^2 == 2, x)` (Symbolic Math Toolbox).'],
      [/\bdimensions?\b|\binner matrix|\bmust agree|\bsizes?\b/i, 'Sizes do not fit: `size(A)`, `size(B)`. For each element write .* ./ .^ ; a row becomes a column with .\'.'],
      [/\bslow\b|\bfaster\b|\bspeed up/i, 'Slow: `tic; ...; toc` or `profile on; ...; profile viewer`. Make arrays full size first (`zeros(1,n)`) and work on whole arrays instead of loops.'],
      [/\bpublish|\breport\b|\blive script|\bpdf\b/i, 'Report: `publish("script.m", "pdf")`; a live script (.mlx) keeps text, formulas and plots together: Live Editor tab, Export.', asProgram],
      [/\bfunction\b/i, 'Function: its own file with the same name: `function y = area(r)` ... `end`; or at the end of a script.'],
    ],
  },
  {
    key: 'octave', exe: ['octave-gui'], said: /\boctave\b(?! (?:higher|lower|up|down))/i, ideas: SCRIPT,
    guide: 'GNU Octave. Nearly the same language as MATLAB. f5 saves and runs the script in the editor, f9 the selected lines; the tabs Command Window, Editor and Documentation are at the bottom. ctrl+c in the Command Window stops what runs. Write into a script with `paste`. clear and writing over a file: confirm.',
    jobs: [
      [/\bpackage|\bundefined\b|\bstatistics\b|\bsymbolic\b|\binstall\b/i, 'Packages: `pkg list` shows them, `pkg load statistics` is needed in every session (first line of the script), `pkg install -forge NAME` gets a new one (confirm).'],
      [/\b(?:chart|graph|plot|figure)\b/i, 'Plot: `plot(x, y, "linewidth", 1.5); xlabel("Time (s)"); ylabel("Voltage (V)"); grid on;` and keep it: `print -dpng -r300 plot.png`.'],
      [/\b(?:import|load|open|read) .*\b(?:csv|data|file)\b/i, 'Data: `M = csvread("file.csv", 1, 0);` leaves out one line of headings; `pwd` shows where it looks. There is no readtable as in MATLAB.'],
      [/\bfit\b|\bregress/i, 'Fit: `p = polyfit(x, y, 1); yfit = polyval(p, x);`'],
    ],
  },
];

module.exports = { programs };
