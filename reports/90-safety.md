# 9.0: attacks on what runs code or programs

Asked: what can somebody do who gets his words into what the model writes (a page, a mail, a file that Bob has read)?
Each attack that got through was written as a failing test first: `test/safety-90*.test.js`, 11 files. Attacks touched only throw-away folders; no real key, nothing sent to the model's maker.

## What got through, and is mended

| Where | Attack | Now |
|---|---|---|
| Projects | Opening a sent project, or asking for its status, started its programs through git settings, **with no question** (four ways). Its settings could point git to another PC | Such a project is left alone, before git starts |
| Notebooks | Code got out of the list by nine detours, and with `ctypes` **started a program**; it read files outside the folder | Only allowed builtins; texts that become code are checked too; `ctypes` shut; limits on output, files and size |
| Trial of a script | Python got out of its folder in four ways, JavaScript through `node:sqlite`, UDP and DNS; a trial could change what was handed over | Guard keeps its own copies; the trial runs in a copy |
| Coding helpers | After one yes in a folder, the model started **any job there unasked**; a helper's report became a standing rule; user's notes written over | A job worded by the model is asked for each time, with its words; reports stay reports |
| Skill files | `\\pc\share` paths (Windows signs in there), scripts and Start-menu commands put together from two steps, steps that the page did not show | Refused, or shown in full before “Add it” |
| Films | A “film” that is a list opened other films on the PC; days of silence filled the disk | Fixed list of formats, files only, at most 4 hours |
| LaTeX, R, MATLAB | Commands hidden from the check by listings, comments, quotes, sources; files from other PCs | Read letter by letter; only files beside the document |
| Photopea | An address could carry away what Bob had read, with no question | Asks as for any other page |
| Pictures, decks | Internet addresses hidden in style sheets; pictures by a network path | Found, refused |
| Blender | Changes by the user in the live window went unseen and would have been cleared; endless notes cost money | All are noticed; 40 short notes at most |
| Makers | A page that Bob had read could have slides, music or films made without a question, any number of them | Begins by itself only for what the user's own words ask for, three at most for one wish; else he asks |
| Open | A click on Open started `.js`, `.py`, `.ps1`, `.cmd` … that Bob had made | Shown in its folder, with a word about it |
| Windows only | Asking whether `\\server\share\x` is there signs in at that server, and Python's watch hears nothing of it: both Python guards and finished pages (`file://server`) let it through | Refused before it is looked at |
| Shared core | Keys and passwords in the surroundings reached programs (`DATABASE_URL`, `*_PASS`, `*_PAT` …); an answer made for it froze Bob for up to 30 s; results named outside the folder; disk filled; children lived on | All shut; 8 GB for one try; on Windows a job object ends all that a program has started, also when the program or Bob has gone |
| Came in later | With three taught jobs or fewer, **what was filled in last time (a customer, a sum) went to the model with every wish**, also “what is the capital of France”; a window's title could leave its quotes in a note to the model; a sketch of music froze Bob for 88 s | Only for a wish that has to do with that job; quoted; measured first |

## Tried, and it held

Page and design trials (network, files, workers), Blender's list (about 20 tricks), Audacity, Resolve and Photoshop quoting, prompts for coding helpers (no shell, no switch that takes the brakes off), size and form of the odd answer in all 13 makers.

## What remains

**Three points for the owner to know:**

1. **The guards for Python are no sandbox of Windows.** Guard and script share one process with the user's rights; a new detour is possible. Only a restricted process or container would be a real wall.
2. **After a coding helper's job Bob runs the project's tests**, which the helper may have written. The question says so; nothing confines them.
3. **A page that Bob made can put an address together while it runs** (`'/' + '/server/x'`); the check only reads its text. In a trial it reaches nothing, opened by the user it can.

Smaller: a few milliseconds between the start of a program and the job object. A picture that a page names by its whole path may be opened for editing. R and MATLAB files are checked against a list of what is forbidden, and the user runs them. Jobs behind the windows and results of a skill keep the rules they had before 9.0. A click on bare coordinates is not known as a Send button of another AI. Jobs that were stopped are remembered until Bob is closed, never on the disk, so that “go on” works.

## On a real Windows

`test/programs/safety-90.js` (workflow “Real programs”, `only=safety-90`) runs all of these tests with git, the Python that GitHub puts on its Windows machines (not checked: an installer from python.org) and its libraries. Last run, with join 1c158197 in it: 116 tests, 113 passed, 2 left out (no Octave; a file name that Windows cannot have), 1 failed: a notebook test that did not know the new chart files yet; the next join has it mended. New there: 14 ways to name a file outside (share, `\\?\`, short name, stream, other letters …), 11 of them first shown to lead there when nobody is on guard; junctions; device names. The Python of the Microsoft Store is never used by Bob.

## Not tested

Real TeX, R, Octave, MATLAB, Blender, Resolve, Audacity, GIMP, Photoshop and the coding helpers themselves. What the model really answers.
