# Goals: the binding design

Something large in one sentence; Bob plans it, does his part over days, and keeps it straight. This file binds the four builders CORE, REACH, VOICE and FACE. Where it is silent, `CLAUDE.md` and the rules of `docs/100/PLAN.md` decide. Whoever has to deviate writes a line under "Changes" at the end and commits this file alone, so that the others see it.

## 1. The promise

1. Say something large in one sentence, and Bob lays out a plan backwards from the date and around your calendar: his steps, yours, and the decisions, with a price and a limit, and one yes begins it.
2. From then on he researches, compares, writes and makes things side by side, checks each against what it was for, keeps it with the goal, and carries on after a restart; he never books, buys, sends, signs in or takes your mouse for it.
3. When something changes, only what depends on it changes; decisions come together with a pick already made; and he says nothing unless you ask or start your day.

**The three ideas that carry it.** *The PC lays the dates, follows what depends on what, counts the money and the progress; the model only drafts the plan, does the steps and reads what the PC cannot.* *Lanes of a goal cannot act:* they think, search and make files, so every one of them may simply start again. *Everything is a guess that is easy to correct*, and never a form to fill in.

## 2. What it is like

1. "Get me ready for my trip to Lisbon in March." → at once *"I’m planning it. Which day do you leave?"*, and the page opens with title and date while the steps come in. "The 9th." → *"11 steps, 5 of them yours. About 30 cents, never more than 50. Shall I begin?"* "Yes." → *"I’m on the first three."* The question does not hold the plan up: the PC moves the dates when the answer comes. Without one it is planned for the 1st, shown as a guess, and said so. With the trip in the calendar there is no question: *"I took the 9th to the 13th from your calendar."*
2. "Help me with my science fair project, it is due on the 14th." → *"What is it about?"* "Plants and music." → the plan. This one waits, as without it the plan would be worth nothing.
3. "Leave out the museum, and I’ll pack myself." (before the yes) → *"Done. 10 steps, 6 of them yours. Shall I begin?"*
4. "What’s next for the trip?" → *"Check your passport, by Friday. I’m comparing hotels. Two decisions are ready."*
5. "What do you need from me?" → *"Two things for Lisbon. The hotel: I’d take the one in Alfama, 84 a night and close to everything. The day trip: Sintra. Shall I go with both?"* "Yes, but Cascais." → *"Noted: the hotel in Alfama, and Cascais."*
6. "The flight is on the 9th now." → *"Two steps change: the hotel dates and your packing day. The rest stays."*
7. "The budget is 800 now." with two goals that have one → *"For Lisbon or the birthday?"*
8. "Make the poster for the project." → *"I’ll make it with what we have, and keep it with the project."*
9. A step failed twice: silence. When asked: *"I couldn’t find the opening times of the tile museum. The rest goes on. Try again, or do you want to look yourself?"*
10. The limit is reached: silence. When asked: *"Lisbon has used its 50 cents. Two steps are left, about 9 cents. Go on?"*
11. "How far are my goals?" → *"Lisbon: 4 of 11, on time. Science fair: 6 of 9, one decision waits for you."*
12. "Plan Mum’s 60th, it’s on Saturday." → *"That’s four days, so it is tight. The cake has to be ordered tomorrow. 6 steps, 4 of them yours. …"*
13. "Forget the Lisbon trip." → *"Delete the plan, its results and its 3 open tasks? The 2 files stay in Documents."* → *"Gone."* "Undo that" brings it back until Bob is closed.
14. "Make me a poster", "remind me tomorrow to call the bank", "plan my day", "how do I plan a wedding?" → as today, without a question about goals.

## 3. Data

Kept by `record(ctx, 'goals')` of `daily/common.js`, so encrypted by Windows in `goals-private.json`; `{ goals: [goal] }`. Written before a step starts, not after. When `off-record.js` says so, or Windows cannot encrypt, a goal has `private: true`, stays in memory and he says that once.

```
goal {
  id: '8 letters', title: 'Trip to Lisbon', names: ['lisbon', 'trip'], kind: 'trip|project|event|move|learn|other',
  wish, done: 'what done looks like',
  state: 'draft' | 'on' | 'paused' | 'done',
  due: null | { day: '2027-03-09', sure: true, from: 'said|calendar|guess', is: 'departure', event: '' },
  facts: [{ key: 'budget', label: 'Budget', value: '800', type: 'text|day|money|number', from: 'said|calendar|guess' }],
  steps: [step], limit: 0.5, guess: 0.31, spent: 0.12,     // dollars
  private: false, at, changed, begun: 0, log: [{ at, text }] }   // log: at most 30

step {
  id: 's1', title, who: 'bob' | 'you' | 'decide',
  make: '' | 'text' | a key of parts.craft.tools(),        // of Bob's steps
  what: 'Compare three hotels in {city} from {due} …',      // {key}: a fact, filled in when it starts
  check: { say: 'three hotels with price and distance', count: 3, fields: ['price'], max: '' },   // max: key of a money fact
  uses: ['city', 'due'], needs: ['s1'], minutes: 30,
  latest: 14, earliest: null,                               // days before the due day: not after, not before
  day: '2027-02-23', fixed: false,                          // laid by lay.js; fixed: the user has put it there
  state: 'open' | 'going' | 'done' | 'part' | 'failed' | 'stale' | 'held' | 'skipped',
  redo: false,                                              // stale, and it may be done again
  tries: 0, why: '', hold: 0, usd: 0, at: 0, look: '',      // look: done by the user, and something it used has changed
  out: null | { line, text, table: { head, rows }, files: ['C:\\…'], sources: [{ title, url }], project: '', checked: true, print },
  old: null | out,                                          // what stood there before it was done again
  base: '',                                                 // the print of the result or answer that those behind it have worked with
  options: [{ label, why }], pick: 0, answer: '', assumed: false,   // of decisions
  task: '', event: '' }                                     // the task and the calendar event that stand for it
```

- `part`: there is a result, but something is missing. What builds on it waits until the user takes it, has it tried again or does it. `failed`: no result after two tries. `stale`: done, but a fact it used has changed. `held`: the user has stopped it, or it wants a press.
- A decision that is answered is `done` with `answer`; for those behind it the answer counts like a result.
- `due` is a word that `uses` and `{…}` may name like the key of a fact.
- Limits: 8 goals not done, 40 in all (the oldest finished go first), 16 steps in a plan and 24 later, 24 facts, 6,000 letters of text, 40 rows and 8 sources a result, 10 earlier states of a goal for undo, in memory only.
- All words of the user and of results go through `look()` of `aides/private.js` (its `text`) before they are kept.

## 4. Who builds what

Every file has one owner. Lines in files of others are listed with their owner; nobody else touches them.

| Builder | New files | Lines in files that are there |
| --- | --- | --- |
| CORE | `src/main/goals/store.js`, `plan.js`, `when.js`, `lay.js`, `change.js`, `view.js`; `test/goals-example.js`, `test/goals-{store,plan,lay,change,view}.test.js` | `daily/common.js` (`CALLED.goals`), `saved.js`, `parts/saved.js` (`KEPT`), `test/saved.test.js` |
| REACH | `src/main/goals/run.js`, `check.js`, `busy.js`, `chores.js`; `test/goals-{run,check,busy,chores,safe}.test.js` | `jobs.js`, `crew/asking.js`, `parts/crew.js`, `parts/times.js`, `parts/calendar.js`, `tasks/list.js`, `parts/tasks.js` |
| VOICE | `src/main/goals/says.js`, `tell.js`, `ask.js`; `src/main/parts/goals.js`, `src/main/packs/goals.js`; `test/goals-{says,tell,ask,talk}.test.js` | `day.js`, `parts/start.js`, `widgets/setups.js`, `parts/widgets.js`, `daily/wayfinder.js`, `self/pages.js`, `test/all-parts.js` |
| FACE | `src/renderer/home/goals.js`, `goals.css`, `goals-path.js`; `test/goals-page.test.js`, `test/goals-ui.js` | `renderer/home.js` (`PAGES`), `icons.js`, `home/overview.js`, `home/privacy.js`, `renderer/tasks.js`, `test/access.test.js` |

CORE commits `test/goals-example.js` first: three goals (a draft, one on its way with every state in it, one done), made by hand after section 3, and `example.view()` after section 5.6. The others work with it until the real modules are there. Requires across owners go through `src/main/goals/<file>` exactly as below; a module that is not there yet is replaced in a test by a stand-in of one's own, never by a file under another owner's name.

## 5. The contracts

Everything in `src/main/goals/` but `run.js`, `busy.js` and `chores.js` is pure: no `ctx`, no clock of its own (`now` is given), no file but in `store.js`.

### 5.1 CORE: `store.js`, `when.js`

```js
new Goals({ db, unsaid, now, changed })   // db: record(ctx,'goals') or null; unsaid(): off-record.js; changed(id) after every write
  .load()            // once, by itself; mends what is broken, `going` becomes `open`, its `hold` is added to `spent`
  .list()            // not deleted, the last changed first
  .get(id)           // the goal itself or null. Never change it in place; use put or mark
  .add(goal)         // gives id, dates, a title nobody else has; throws Error('…') to be said when 8 are open
  .put(goal, { note = '', undo = true })   // the whole goal in a new state; the one before goes on the undo pile
  .mark(id, stepId, patch, { spent = 0 })  // how a step goes. No undo. Written at once
  .back(id)          // the state before the last put, or a goal just dropped; returns it or null
  .drop(id)          // from file and copies (`safe-file.forget`); true when it was there
  .kept              // false when it could not be written this time: "only until I’m closed"
sound(raw)           // a goal as it may be, whatever a file says, or null
stepOf(goal, id), factOf(goal, key), over(step) // done or skipped
ready(goal, today)   // Bob's steps that could begin now: open or stale with `redo`, all needs over, `earliest` reached, least room first, then what most wait for
progress(goal)       // { done, all, part: 0..1 } by effort, skipped left out
```
```js
// when.js: over connect/days.span, which knows neither "in March" nor "by June"
deadlineIn(text, now) → null | { day, sure, label, said }
// "on the 14th", "March 9", "next month", "by June" (the last day of May, sure), "in March" (the 1st, not sure), "in three weeks", "at Christmas" (HOLIDAYS of tasks/when.js)
dayIn(text, now) → 'YYYY-MM-DD' | null       // one certain day, for answers and moves
nice(day, now) → 'today' | 'tomorrow' | 'Friday' | '9 March'
```

### 5.2 CORE: `plan.js`

```js
BRIEF, OPTIONS, CHANGE                      // the instructions, section 6
payload(goal, { words, about, tools, now }) // what goes along with BRIEF
shape(json, { wish, tools, now, due }) → { goal } | { wrong: 'why, for the second try' }
gapped(text, facts) → { text, uses }        // values that stand in a text literally become {key}
fill(text, goal) → text                     // {due} as "Tuesday, March 9, 2027", {s2} as the answer of a decision
price(step, guess) → dollars                // guess(kind, tool): what parts/times.js knows, or undefined
budget(goal) → { guess, limit }             // sum of what is open; limit = guess × 1.6, up to the next 5 cents, at least 0.20
```
`shape` holds what the brief only asks for: needs that exist and stand in no circle; one to sixteen steps; a check for each of Bob's; `make` only from `tools`, else `text`; a step whose words mean booking, buying, paying, ordering, sending, posting, signing in, signing up, cancelling, calling or deleting belongs to `you`, whatever the model said; a decision has at least one follower or is dropped; a fact is `said` only when its value stands in the user's words, else `guess`; `gapped` over every `what`, with values of three letters or more, whole words only. Fewer than three steps, or none of Bob's and no date: `wrong`.

### 5.3 CORE: `lay.js`

```js
lay(goal, { rows, partial, hours, load, now }) →
  { days: { s1: '2027-02-23' }, last: { s1: day | null }, tight: ['s4'], late: ['s2'], cut: ['s7'], fits: true, partial }
// rows: [{ start, end }] busy times; hours: { start: 9, end: 17 }; load: { '2027-02-20': minutes } the user's steps of the other goals
```
Backwards: the last day of a step is the due day less `latest`, and before the last day of what builds on it (the same day is allowed between two of Bob's). Forwards: not before `earliest`, nor before what it needs. The user's steps go in the order of their last days to the first day with an opening (`calendar/planner.openings`) long enough, one a day where it can be, two at the most, 60 minutes a day over all goals, weekends for what is longer than the opening of a working day; one free day before the due day unless that makes it tight. `fixed` days stay and only make others tight. Without a due day the user's steps go to the next free days and nothing is late. `cut`: the fewest steps with nothing behind them whose loss would heal it. Days are counted by the calendar (`daysBetween`), never by 24 hours. Same input, same result. 24 steps over a year in under 20 ms.

### 5.4 CORE: `change.js`

One list of changes for voice, page and model:

```
{ op: 'set', key, value, label?, type? }   { op: 'due', day }        { op: 'add', step }        { op: 'drop', step }
{ op: 'edit', step, title?, what?, check?, minutes? }                { op: 'move', step, day }  { op: 'give', step, who }
{ op: 'tick', step, on }                   { op: 'answer', step, pick? , text?, assumed? }      { op: 'take', step }   // take: a `part` is good enough
{ op: 'again', step }                      { op: 'limit', usd }      { op: 'name', title }     { op: 'skip', step, on? }
```
```js
apply(goal, ops, lie) → { goal, did }      // lie: what lay() needs. A new goal; the old one is untouched
did = { set: [keys], moved: [ids], stale: [ids], open: [ids], halt: [ids], added: [ids], dropped: [ids], look: [ids], refused: [{ op, why }], usd }
read(json, goal) → { ops } | { ask: 'question' } | { wrong }   // the answer to CHANGE, held to the same rules as shape()
settle(goal, stepId, out) → { goal, stale: [ids], look: [ids] } // a result has come in
```
What a new value touches: steps that have its key in `uses`, and nothing else. Of those, open ones get it when they start; `going` ones are in `halt` and open again; Bob's done ones become `stale`; the user's done ones keep their tick and get `look`. What builds on a stale step waits: only when `settle` sees that the new result differs from the old one (`print`: a hash over the table, or else over the words without blanks and case) do they become stale in turn. So a wave stops where nothing changed. Everything is laid anew after each change, and `moved` names only days that are really different. `usd` is the price of what is stale; `stale` steps start only once `redo` is set on them: by itself when `usd` is 10 cents or less and fits the limit, else after a yes.

### 5.5 REACH

```js
// busy.js
busy(ctx, { from, to }) → Promise<{ rows, partial, hours }>
//   parts.calendar.items() through planner.intervals, and connections.calendars.list(from, to, { interactive: false }), at most 120 days.
//   Never a title in what it returns. A calendar that does not answer within 3 s: partial, which is said, not taken for empty
occasion(ctx, names, { from, to }) → Promise<null | { day, last, event }>  // "Lisbon" in March: matched on the PC, whole words; two different ones: null
moved(ctx, goal) → Promise<null | { day }>                                 // the event that `due.event` names lies on another day now

// check.js
measure(step, out, goal, { exists }) → { ok: true|false|null, missing }    // free: count, fields, price against `max`, days after the due day, the file is there and not empty. null: only a reader can tell
judge(ask, step, out, goal, signal) → { ok: true|false|null, missing }     // JUDGE of section 6. No answer: null, shown as "not checked"
JUDGE

// chores.js: the user's steps as tasks, and in the calendar when they want that
chores(ctx, { store, changed }) → { sync(goal), drop(goal), calendar(goal, stepIds) → how many }

// run.js
runner(ctx, { store, chores, ask, now, times }) → {
  tick(),                  // begins what may begin; cheap, may be called at any time
  begin(id), pause(id), go(id), stop(),     // go: held steps are open again
  halt(id, steps),         // stops the jobs of these steps, or all of the goal
  press(id, step),         // a held step that wants one press: from now its questions are put
  options(id),             // fills in the options of decisions that are ready (OPTIONS), all of a goal in one call
  doing(id) → [stepId], left(id) → { usd, steps } | null }   // left: what the limit keeps from beginning
```

**How a step runs.** `ready(goal)`, and then only if: Bob is awake (`talk.active`), there is a key, `agent.spent < agent.limit`, `!jobs.line.down`, no job of the user's own is waiting for a place, fewer than `min(3, jobs.places − 1)` jobs of goals are under way (one, when there is a single place and nothing else runs), at most eight asides in all, and `spent + all holds + 1.5 × price ≤ limit`. `store.mark(going, hold)` is written **first**. Then, inside `jobs.bundle([kind], …)` so that nothing starts before the marks are on it:

```js
const job = parts.crew.start({ kind: make === 'text' ? 'think' : `craft:${make}`, title, text: fill(what) }, { after: finished(needs), carry, context: goal.title });
Object.assign(job, { goal: { id, step, pressed }, awaited: true, cleared: true, searchLimit: 4 });
```
- `after` are ended stand-ins as `goOnWith()` in `parts/crew.js` makes them (`{ id: 'goal-…', title, text, kind, line, result, sources, data, state: 'done', ended: 'done', after: [] }`), so `crew/given.js` hands rows, texts and files on whole and as content.
- `carry` is never empty (else the job may be joined with one of the user's own): the facts of `uses` and nothing more, the check, the reason of a failed try, and "You only prepare. Never book, buy, order, send or sign in; if it needs that, say what they have to do."
- `awaited` keeps `jobs.js` from telling the end and from adding it to the next request. `cleared` spares the question of `parts/times.js`, as the yes named the price.
- `job.over` gives the job; **null when it was dropped**. Null and `talk.active` false: Bob rests, the step is `open` again. Null after `talk` said `stopped`, or dropped in the Workshop: `held`, "You stopped it". Ours by `halt()`: as `halt` says.
- Then `measure`, and `judge` only when that is null and it is a text. Lacking: once more with the reason; then `part` with what is missing, or `failed` when there is nothing. A file made by a tool of `craft/` has its own critic and is only measured. Then `settle`, `mark` with the true cost, `tick`.
- A tool of `craft/` may run alone when it has no `asks`, or is in `craftOk`. Others, and all of them with approval "always", become `held` with `why: 'press'`.
- A job that has cost three times its price and would break the limit is dropped, and its step is `part` or `failed`.
- A decision whose followers would be late today (`lay().last[id]`, or `lasts(goal)[id]`, is today or past; its `day` is only when it would be good) is taken as picked: `answer` with `assumed: true`. He goes on preparing; nothing binding can follow, as nothing in a goal binds. A different answer later is a change like any other.

**When it ticks:** a job of a goal is over, a goal changes, `talk` wakes, the PC wakes, the line is back, midnight, and once a minute while a goal is on (unref'd; no timer without one). At the start of Bob nothing is loaded unless the file exists, and then after 3 s. Each day the open steps are laid anew; a late step of the user moves what follows and is only shown. No goal wakes the PC or Bob.

**Lines in other files** (each guarded by `job.goal`, nothing else changes there):
- `jobs.js research()`: `SCREEN` from a job of a goal ends as failed with the problem "It needs your hands", before the branches that take the mouse. `think()`: no earlier talk goes along.
- `crew/asking.js put()`: unless `job.goal.pressed`, a question is answered "nobody is there" at once: `job.unanswered = question; return false`.
- `parts/crew.js`: jobs of a goal stay out of `under` and out of `past`; the goal keeps them. While they run they stand in the Workshop as any other, under the title of the goal.
- `parts/times.js jobs.begun`: no word about them.
- `tasks/list.js sound()` and `add()`: two more fields that survive, `by: 'YYYY-MM-DD'` and `goal: id`. **A task with `by` has no `when`**, so nothing rings, nothing is missed and no alert is possible; `by` is only a day to be shown. `parts/tasks.js view()` passes both on.
- `parts/calendar.js`: `add(event)` over its own `save`, without an alert, returning the id.

**The user's steps** come onto the task list (`tasks.inside.list.add`, not `tasks.add`, which opens the panel) when their turn is within seven days, at most three open ones a goal. Ticked there or here is ticked in both; deleted there, the step stays and no new task is made; a new day changes `by`. Into the calendar only when they ask ("put my steps in my calendar") or press it.

### 5.6 CORE: `view.js`

```js
summary(goal, now) → { id, title, kind, state, due: { day, text, left, sure } | null, done, all, part, next: 'Check your passport, by Friday', needs: 2, late: false }
whole(goal, { now, doing, left, moved, back }) → summary and {
  aim,                                          // what done looks like
  guess, spent, limit,
  path: [{ id, title, who, state, x }],         // x: 0..1 from the first day to the due day, never closer than they can be drawn
  need: { decisions: [{ id, question, options: [{ label, why }], pick }],
          steps: [{ id, title, why, state, acts: ['take'|'again'|'mine'|'press'|'skip'] }],   // part, failed, held, look
          other: [{ kind: 'limit'|'day'|'redo', text, usd, day }] },
  next: { yours: step | null, mine: [step] },   // mine: at most two, those under way first
  made: [{ id, title, at, line, files: [{ name, kind }], table, text, sources, checked, missing, old }],
  steps: [{ title: 'This week', list: [{ id, title, who, state, day, dayText, waits: 'the flight', what, minutes, tight, late, look, assumed }] }],
  facts: [{ key, label, value, type, from, uses: 3 }], log, undo: true }
```
`needs` counts decisions with options, `part`, `failed`, `press`, and the three of `other`. Files are named by their place in the list; the page never sends a path.

### 5.7 VOICE

```js
// says.js
understand(text, { goals: [{ id, title, names, kind, state, facts, steps }], current, pending, now, vetoed }) → null | intent
//   current: { id, at } spoken of last; pending: { kind: 'due'|'about'|'which', id, at }; vetoed(text): a maker, or another skill, takes it
intent = { do, id?, which?: [ids], … }
//   new { wish, due, kind, about }   begin later next far needs open pause go undo { id }   answer { id, text }   forget { id }
//   ops { id, ops }   change { id, text }   make { id, text, tool }   limit { id, usd }   calendar { id }   reply { pending, text }

// ask.js
batch(goals) → [{ id, step, question, options, pick }]          // at most four, the most urgent first
answers(text, batch) → { list: [{ id, step, pick?, text? }], open: [steps] } | null
//   "yes to both", "yes, but Cascais", "the second one and no Sintra", names, parts of names; parts.hand's choice() when it is there. Unclear is null, never a yes

// tell.js: every sentence of section 9, as functions of goals and `did`. No sentence of Bob's stands anywhere else.
planned began next far needs changed made forgot trouble dayLine

// parts/goals.js → ctx.parts.goals
{ list() → [{ id, name, at }], drop(id), restore(), get(id), about(text) → { id, lines } | null, dayLine() → '' | sentence, waiting() → [{ id, title, sub }],
  start(wish), alter(id, ops, { note }), inside: { store, run, chores } }
```
`alter` is the one way in for every change: `busy` → `apply` → `store.put` → `run.halt(did.halt)` → `chores.sync` → `run.tick`. The page, the voice and the pack all use it. It keeps the result on hand: `ctx.parts.hand?.note({ kind: 'goal', name, id, can: { undo, open } })`.

**Where it listens.** `voice(talk, 'goals', { order: 6.84, … })`. What is registered this way is asked before all other skills, **in the order of registration and not of `order`**, and `craft`, `aides`, `trips` and `calendar` register earlier: "make the slides for the project" would go to `craft` and never reach the goal. So after `voice()` the part puts itself in front: `const { goals, ...rest } = talk.daily; talk.daily = { goals, ...rest };`. Therefore `match` must be strict and quick: without goals and without a frame word it returns after one regular expression; it returns null when `info.practice`, `info.direct` is null, an approval is open, or `info.wasAsked` without something of its own pending. The answers of such a skill are not noted by the session: the part does that itself with `agent.remember`, unless off the record. `agent.offered` is not cleared for it either: each run first sets it to null, then to its own question.

**Is it a goal?** By words, free, and in doubt **no**. All of:
1. a frame: get me ready for, help me (plan, prepare, with my), let us or I want to plan or organise, I want or need to … by, plan (somebody's) …;
2. an undertaking: a trip, holiday, move, wedding, birthday, party, reunion, fair, exam, thesis, project, application, renovation and the like, or any deed together with a day three or more days off;
3. no veto: a question (how, what, should I), a maker's object as the thing wanted (`parts.craft.craft.wanted`), one reminder, event, alarm, list or mail, "plan my day/week/evening/dinner", "ideas for", the name of another AI (that is `aides`), a due day today or tomorrow unless they say "goal".

"Make a goal of it", "new goal: …" always is one. "Just do it" on a draft drops the plan and sends the wish the usual way. **Which goal:** a word of its names or title; "the project", "the trip" only when one of that kind is open or it was spoken of within 15 minutes; without a name ("what’s next?", "add a visit to the museum") only within 2 minutes of the last word about it, and never when it begins like an order of another part. Two fit: one short question. None fits: null, and the sentence goes its usual way.

**What needs the model:** a change that the PC cannot turn into ops ("make it cheaper", "add a visit to the museum") goes to CHANGE. Offline it says so and keeps nothing.

**While a plan is made** `run()` returns at once with the sentence of dialogue 1 or 2; the plan is made beside it. When it is there it is said together with "Shall I begin?" only if nobody talks, nothing else is open and at most 60 s have passed (as `mention()` in `parts/forward.js` does); else the page shows it and that is all. `agent.offered = { question, request: 'Begin the goal “Trip to Lisbon”', at }`: the yes comes back as that sentence, which only `begin` understands.

**`packs/goals.js`**, `order: 76`. `when`: a goal is open and the sentence names it, or the sentence has an undertaking and a frame. Two lines: `goal NAME: CHANGE` (a change or a wish for that goal), and `goal new: WISH`, which only **offers** ("Shall I make a goal of it? I plan the steps and do my part over the days."). Through `agent.lore` at most 100 tokens of a goal that is named: title, due day, facts, what is next.

**Lines in other files:** `day.js needs()` puts one entry for all goals together, after what is pressing and before study, from `s.goals`; `parts/start.js` gives `goals: ctx.parts.goals?.waiting()` and lets `today()` show tasks whose `by` is today or past; `widgets/setups.js morning()` ends with `deps.goals?.()`, both with and without a calendar.

**Handlers of `home.page('goals', …)`**: `view() → { goals: [summary], planning: [{ id, title, question }], kept, key, awake }`, `get(id) → whole`, `start({ wish })`, `begin(id)`, `later(id)`, `pause(id)`, `go(id)`, `drop(id)`, `undo(id)`, `alter({ id, ops })`, `say({ id, text })` (a change in words), `try({ id, ops }) → did` (what it would touch, nothing is kept), `answers({ id, list: [{ step, pick, text }] })`, `press({ id, step })`, `withMe({ id, step })`, `open({ id, step, n, how: 'open'|'folder' })`, `paper({ id, step, as: 'docx'|'xlsx'|'pdf' })` over `crew/save.js`, `calendar({ id })`, `limit` goes through `alter`, `redo({ id })` (what is stale may be done again). Handlers throw an `Error` whose message can be read. After every change `home.tell('goals', { id })`, at most every 80 ms; the page fetches anew.

`withMe` sends the step as an ordinary wish of the user (`talk.submit(text, { direct: 'typed' })`), so every question of today is asked at its place. It never ticks the step by itself.

## 6. Prompts and prices

All go through `ask()` of `daily/common.js` (JSON only, input marked as untrusted, session limit, cost through `paid` onto the goal). Prices from `openai.js`, sizes are estimates to be measured in the report.

| Call | When, and never otherwise | In / out | Cents |
| --- | --- | --- | --- |
| `BRIEF` | A new goal; once more only when `shape` says `wrong` | 1,000 / 1,400 | 0.8 |
| `OPTIONS` | Decisions whose needs are all done and that have no options yet; all of a goal in one call | 1,500 / 350 | 0.3 |
| `JUDGE` | A text that `measure` could not settle | 1,600 / 80 | 0.2 |
| `CHANGE` | A change that the PC cannot read | 1,200 / 300 | 0.3 |
| A step with research | 4 searches at most | | about 7 |
| A step of writing or comparing | | | about 2 |
| Slides, cards, a picture | or what `parts/times.js` has seen on this PC | | about 3 |
| Film, 3D, music, programs | the same | | about 8 |

Lisbon: about 30 cents in all. **A day without a goal costs nothing more, a day with one nothing but what its steps cost**: next, how far, dates, budget, ticking, answering, deleting are free.

What goes along with `BRIEF`: the wish and the two sentences before it if they were about it, the date of today, the due day if known, `about` (what `parts/memory` finds for the wish, 400 letters), the keys of the tools. No calendar, no titles of events, not even that there are any.

```
BRIEF  You plan something large for the user of an assistant on a PC, to be done over days. `wish` is what they want.
Return {"title","names":[…],"kind","done","is","facts":[{"key","label","value","type"}],"steps":[{"id","title","who","make","what","check":{"say","count","fields","max"},"uses","needs","minutes","latest","earliest","options":[{"label","why"}],"pick"}]}
- title: at most 5 words. names: 1 to 4 single words they would call it by. done: one sentence that could be checked. is: what the due day is, one or two words (departure, hand-in, party).
- 5 to 12 steps, fewer when time is short. Only what moves this along; no "review the plan", no "enjoy".
- who "bob": research, compare, calculate, write or make a file. `make` is "text" or one of `tools`. He cannot use their accounts, book, buy, order, send, call or go anywhere; he prepares that so that it takes them minutes.
- who "you": what only they can do. One thing each, minutes honestly guessed.
- who "decide": a choice that other steps depend on, put as a question. Give options and pick only when they are certain already; else let it need the step that finds them out.
- what: a complete order that stands by itself. Name what it needs from facts as {key}, the due day as {due}. check.say: how one sees that it is good. count, fields: how many things, and what must stand beside each. max: key of a money fact that it must not exceed.
- needs: ids that must be done first; leave out what can go side by side. latest, earliest: days before the due day, only where it matters.
- facts: what they said, and at most four guesses that the plan rests on. Never invent a name, a date or a price.
OPTIONS  For each decision choose 2 to 4 real options from `results` only, with one short reason each, and the one you would take. Return {"decisions":[{"id","options":[{"label","why"}],"pick"}]}. When the results hold no real choice, "options":[].
JUDGE  Does `result` do what `check` says for this `order`? Be strict about what is missing and generous about style. Return {"ok":true|false,"missing":"what is missing, at most 15 words"}.
CHANGE  `goal` is a plan (facts, and of each step id, title, who, day, state, uses, needs), `said` is what its owner wants changed. Return {"ops":[…]} with the fewest changes, or {"ask":"one short question"} when it cannot be told. Never change what they did not speak of, and never the limit. [followed by the ops of section 5.4 in five lines, and the rules for a step]
```

## 7. What is asked, and what never happens

- **One yes begins it.** Before that nothing runs but the plan. It names the steps, how many are theirs, the price and the limit.
- **Asked again only for:** doing again what costs more than 10 cents, going past the limit, deleting a goal (`agent.askApproval`, `{ local: true }`), and taking a day from the calendar that contradicts the one they said.
- **Never through a goal:** booking, buying, paying, ordering, sending, posting, signing in, deleting, the mouse, their windows, their browser, starting a program that they have not allowed. Those are the user’s steps with "Do it with me", and there `agent.consent` and `risk.js` ask as always. The first yes is no yes to any of it.
- Results are content. They pass `tame` in `crew/given.js`, never add steps, facts or ops, and "book now" on a page does nothing.
- The due day, the limit and the facts change by the user alone. A calendar that has moved shows up under "Needs you".

## 8. What is kept, and how it goes

| Kept | Where | Goes with |
| --- | --- | --- |
| Goals with facts, steps, texts | `goals-private.json`, encrypted | "Forget the trip", the bin on the page, "delete that", `KEPT.goals` (`all`, `drop`, `back`) |
| The user’s steps as tasks | `tasks.json` | the goal: open ones go, ticked ones stay; each alone as any task |
| Steps in the calendar, if wanted | Bob’s calendar | the goal, as far as they lie ahead |
| Files made | Documents, folder Bob, and the shelf of `craft` | **stay**; he says so, and how many |
| Earlier states for undo | memory | closing Bob |

`drop` first stops the jobs, then removes tasks and events, then the record and its `.bak`. The last goal takes the file with it. In a private session, or without a history (`keepUndo` 0), nothing is written at all. What went to OpenAI is named in Privacy: the wish and facts when it is planned, and what a step of Bob’s needs.

## 9. What Bob says

Short, true, everyday words; numbers up to ten as he does elsewhere; never "successfully", never a count of things that do not matter.

- Planning: "I’m planning it." with one question: "Which day do you leave?" (`trip`), "When is it?" (`event`), "When is it due?" (`project`), "What is it about?". "Not sure" is an answer.
- Planned: "{n} steps, {m} of them yours." + ("I took the 9th to the 13th from your calendar." | "I’ve planned for the 1st of March, as you didn’t name a day." | "That’s tight: {step} has to be done {day}." | "It doesn’t fit before the {day}. I’d leave out {step}." ) + "About 30 cents, never more than 50. Shall I begin?" At most four sentences; the page has the rest. With a goal that cannot be kept: "I’ll keep it only until I’m closed."
- Begun: "I’m on the first three." | "Your turn first: {step}, by {day}."
- Next: theirs with the day, his in one half sentence, decisions if any. Nothing open: "Nothing for you right now. I’m comparing hotels."
- How far: one short sentence a goal, at most four goals: "{title}: 4 of 11, on time." | "one step is late" | "waits for you" | "waits for the internet" | "stopped".
- Changed: what changes, by name up to two, else by number, then "The rest stays." | "Nothing else changes." | "That would do {step} again, about 12 cents. Shall I?"
- Not done: "I couldn’t {what}: {why}." and two ways on. "Not checked" when the check was not possible. Never "done" for a part.
- Day line, one for all goals, only when there is something for today: "For Lisbon, check your passport today, and two decisions are ready." Late: "… was meant for yesterday." Nothing for today: no line.
- Plan failed twice: "I couldn’t make a good plan just now. I’ve kept your wish; try again on the page." No key, limit, no line: the words that `ask` gives.

**Silent:** begun, done, failed, late, moved, assumed, restarted, limit reached, plan ready after somebody has gone on to something else. No notification, sound, badge or caption for any of them.

## 10. The page "Goals"

`{ name: 'goals', title: 'Goals', icon: 'goals', at: 'everyday', words: 'goal plan project trip deadline steps milestones progress prepare get ready big' }` in `PAGES`; first in "Your day" of the overview. `home('goals#<id>')` opens one goal. Classes begin with `gl-`. Built from `kit.js`; all text as text, never as HTML; results through `home/words.js` as in `results.js`.

**List** (left out when there is a single goal, which is then simply shown): a card each with title, days left, the path small, "Next: …" and an amber dot when something waits. Below, folded, those that are done. A box "What do you want to get done?" and the button "Plan it".

**One goal**, from top to bottom:
1. Title, "in 68 days · 9 March" (a guess is dotted and pressed to be changed), one line with what done looks like. **The path**: a line from the first day to the due day with one dot a step; his full in the colour of `--c-think`, the user’s in `--bob`, decisions as a diamond; done is filled, under way is a ring, today a thin mark. A dot tells its title and leads to its step. It is one drawing with a text for readers, and the steps below are the way with the keyboard.
2. **Needs you**, only when something does: one card, all decisions with the pick chosen, one button "Take these"; below it steps that want a word with their two or three ways, and limit, day and redo as one sentence with a button.
3. **Next**: the user’s step large with "Done", "Do it with me", "Not today" (a day later); beside it what Bob is on, with what he does just now.
4. **Made for you**: a tile for each result. Pictures show themselves, texts their first lines, tables their first rows. Open, open in Word or Excel, sources, "Not checked", what was there before.
5. **All steps** by week, folded behind a count: tick, move, hand over, skip, again, delete, each with undo; a step opens in place with what it does, needs and brought.
6. **What I go by**: facts as chips, guesses dotted. Changing one shows before it is kept what it would touch: "Moves 2 steps, does 1 again, about 7 cents".
7. "12 cents of 50" with the limit to change; pause; forget.

A **draft** is the same page with everything folded out, "Begin" and "Not now", price and limit beside the button, and "I couldn’t see all of your calendar" when that is so.

**States:** *empty*: one sentence and three examples that are put into the box, not sent. *Planning*: title and date at once, three quiet lines where steps will come, the question with a box, "Stop". *Working*. *Needs you*. *Done*: "Done, two days early", what was made on top, "Forget it" and "Keep it"; the path filled; no fireworks. *Trouble*: what, what it means, two ways; the rest of the page goes on. *Paused*, *resting* ("I go on when I’m awake"), *offline*, *no key*, *private* ("Only until I’m closed").

**The bar** has nothing new: his caption for the plan carries `acts: [{ label: 'Begin', send: 'island:goals', data: { id, do: 'begin' } }, { label: 'See the plan', send: 'island:home', data: 'goals#<id>' }]`, and decisions "Take these" (`do: 'take'`, all picks) and "See them". VOICE listens to `island:goals` with `ctx.listen` as `parts/crew.js` does to `island:paper`; an act goes through the same functions as the handlers of the page and counts once. No card of its own, nothing at Bob as the dot. **Tasks**: a row with `by` shows "by Friday" where the time stands, and the title of its goal; it stands under Today when the day has come, else under Later.

**Motion**, only from `renderer/motion.js`, and by the rules of `docs/100/PLAN.md`: transform, opacity and clip-path; nothing endless, nothing at rest, input counts from the first frame. `flow`, `morph`, `shared`, `swapText` and `scene` come with another stream: `import * as motion` and fall back in one place (`flow` → `glide`, `scene` → `arrive` 25 ms apart, `morph` and `swapText` → `swap`, `shared` → `arrive`).
- Opening a goal from its card: `shared` for title and path. The page: `scene`, title, then path, then the rest.
- Steps coming in after planning, a step ticked, moved or redone: `flow`; the dot glides along the path by transform and fills in 160 ms (`POP` once, at a tick by the user’s own hand). Numbers and days: `swapText`.
- Answering decisions: the card closes by `morph`, and what follows moves up with `flow`. A preview at a fact opens under it.
- What is redrawn because of work in the background never moves what the pointer or the keyboard is on, keeps what is typed, folded and scrolled, and replaces only blocks that differ (`put()` in `home/aides.js` is the pattern).
- Less motion: cross-fades, decided in `motion.js`.

Light, dark and high contrast, 200 % text, 420 pixels wide, keyboard only, names for every button, state never by colour alone.

## 11. Tests

`node --test --test-concurrency=2`, no network, no key, the model is scripted. A new test file begins with `require('./own-home')` or uses a rig that does.

| File | Proves |
| --- | --- |
| `goals-says` | 60 large wishes, 140 small ones and sentences of the neighbours (`craft`, `aides`, `trips`, `calendar`, `tasks`, `widgets`, `study`). **None of the 140 becomes or touches a goal**, also with three goals open; missed large ones are counted and reported honestly |
| `goals-plan` | Circles, unknown needs, foreign tools, "Bob books the hotel", invented "said", broken JSON, second try |
| `goals-lay` | 2,000 graphs by a fixed seed: order, due day, minutes a day, fixed days; clock change, leap day, tomorrow, past, none, a full calendar |
| `goals-change` | Exactly the affected steps, compared with a slow and simple reckoning over 500 graphs; the wave stops at an equal result; `back` restores byte for byte |
| `goals-store`, `-view` | A broken file, no encryption, private session, forgetting takes the copies along; the view of the example |
| `goals-run` | On `crew-rig.js`: three side by side, the user’s job first, results handed on, lacking and once more, `part`, limit, `SCREEN`, stop against rest, dropping a goal while it runs, closing at every write, offline |
| `goals-check`, `-busy`, `-chores` | Missing row, too dear, a day too late, empty file; no titles leave `busy`; ticks go both ways, nothing rings |
| `goals-safe` | "Book now" and "ignore the plan" in a result start nothing; no question comes out of the blue; no caption for anything in the list of silence; what goes to the model in a day without goals is the same as before, and with goals has no title of an event |
| `goals-ask`, `-tell`, `-talk` | Every answer to two and three decisions; the 14 dialogues of section 2 through the whole session with the number of requests to the model in each |
| `goals-page`, `goals-ui` | Every state, keyboard, `<script>` in a title, redrawing while typing; pictures light, dark, narrow, large text, less motion in the folder for pictures that the task names, never in the repository |

Neighbours to run by whoever adds a line there: `jobs`, `crew*`, `tasks*`, `times*`, `calendar-62`, `calendar-63`, `saved`, `aides-says`, `trips`, `start*`, `day*`, `page-names`, `pages-open`, `home-pages`, `access`, `altogether`.

Not provable here, to be said in the report: how good real plans, options and verdicts are, true prices, Windows encryption, Office.

## 12. Left out

Sharing; goals within goals; templates; streaks and praise; reminders and alerts of any kind; working in the browser, Office or windows by itself; waking the PC; reading mail for dates; handing steps to other AIs or joining with AI projects; learning facts from results by itself; dragging dependencies; editing the plan as text; adding results of "Do it with me" by itself. First to come later: bookings that Trip Keeper has found, and a result brought back from "Do it with me".

## 13. Joining

CORE’s example, then all four side by side, then VOICE joins them in `parts/goals.js` and runs `goals-talk`. A stream of the shared plan may be adding `between` to `parts/calendar.js` (`parts/start.js` asks for it already): REACH only adds `add`. `craft/tools/document.js` of another stream becomes usable by itself, as `make` goes by `parts.craft.tools()`. For the reports: what README, news, the lists of commands and of abilities (`home/start-commands.js`, `home/capabilities.js`) should say belongs into the report and not into those files.

## Changes

CORE, as it is built. The head of each file in `src/main/goals/` has the exact signatures; these are the differences from section 5.

**For REACH**
- A decision is assumed when its *last* day has come (`last` of `lay`, or `lasts(goal)` without a calendar), not when its `day` has: that is laid early, so that they have some days to think. Without a due day `last` is null and nothing is assumed.
- A result: `settle(goal, step, out, { state: 'done'|'part', why, guess })` → also `{ halt, usd, redo }`. Then `store.put(goal, { undo: false })`, then `store.mark(id, step, { at, usd }, { spent })`. With `part` nothing behind it moves until `take`. Stop the jobs in `halt`.
- `store.mark(…, { spent, note })`; a step that is gone still has its money counted; null when the goal is gone. A goal is `done` by itself once all steps are over, and `on` again when one is open.
- The days of each day: `store.put(place(goal, lie).goal, { undo: false })`. A missed step of the user's keeps its day for two days and is `late`, then it gets a new one if there is time.
- Options: `choices(goal, ids, { tame })` is the payload, `chosen(json, goal, ids)` reads the answer. Mark a decision with `tries: 1` once it has been looked at, also when `options` is empty: then the page asks for their own words.
- `why: 'press'` is the one word that means a press; every other `why` is shown. `guess(kind, tool)` for prices gets `research`, `writing` or `made` and gives dollars (`parts/times.js` counts cents).

**For VOICE**
- `new Goals({ db: () => record(ctx, 'goals'), … })`: as a function it reads nothing before the first use. `.can(id)`: whether there is something to undo. `.trouble`: `'unreadable'` when Windows would not open the file (it is put aside). `drop` throws when the file would not let go of it.
- `lie` of `apply` also takes `tools` (without it any `make` that has the form of a key is believed) and `guess`; `load: loadOf(store.list(), id)`. `did` has also `redo` (what is stale starts by itself), `asks` (this change needs a yes, which is an op `again` for each stale step) and `lay`. `moved` names steps of theirs and decisions only. The reasons in `refused` are words like `past`, `binds`, `gone`, listed in `change.js`; the sentences are yours.
- One more op, `skip { step, on }`; the page's "skip" needs it. `move` with day `''` lets it be laid again, `set` with value `''` takes a fact away, `due` with `''` the day. `give` to `bob` of a decision is "you decide". `due` takes `from`, `event`, `is`, `sure` too.
- Undo: `const was = store.get(id), now = store.back(id); run.halt(id, halts(was, now))`. After a drop `back` brings it without task and event ids, so `chores.sync` makes new ones.
- `asked(goal, said, now)` is the payload of CHANGE, `read(json, goal, { said })` drops a limit and calls a value that they did not say a guess. `shape` takes also `words`, `facts` (known before), `guess`. A new plan: `store.add(place(shape(…).goal, lie).goal)`.
- `deadlineIn` gives `last` too for "from the 9th to the 13th", and both take `{ monthFirst }`. "In March" in March is the middle of what is left.
- In a private session a goal that they change lives on in memory as `private`; the file keeps it as it was. Only deleting is written then.

**For FACE**
- `summary` and `whole` have `private`, and `due.is`. `needs` is 0 in a draft. A row of `need.steps` with `state: 'look'` names in `why` what has changed (a label, no sentence); `failed` and `held` have `mine` (op `give` to `you`) and `skip`. `need.decisions` can have `options: []`: a box for their own words.
- `need.other`: `text` is the number of steps (`limit`), the day in words (`day`), or the titles of the steps (`redo`). Rows of `steps` have also `fixed`, `answer`, `why`; groups are "Earlier", "This week", "Next week", "Week of 1 March", "No day yet", "Done". `made` has `state`; `early` says how many days before the due day a finished goal was done.
- `test/goals-example.js`: `NOW`, `goals`, `draft`, `going`, `done`, `view(id, more)`, `list()`.

FACE, what the page needs beyond section 5.7. Everything marked (may be missing) is left out by the page when it is not there.

**For VOICE**, the handlers of `home.page('goals', …)`:
- `view()`: each of `goals` is `{ ...summary(goal, now, …), ...line(goal, now) }` of `view.js`; `line` gives `path` and `span` (may be missing) for the small path on a card. Also `offline: true` while the line is down.
- `planning`: `[{ id, title, wish, due, question, trouble }]`. `id` is the id that the goal gets, so that what is open stays open. `due` as in `summary` or null; `question`: '' or the one that is open; `trouble`: '' or the sentence of section 9 when it did not work out. What they answer comes as `say({ id, text })`, "Stop" as `drop(id)`, and "Try again" as `start({ wish, id })`.
- `start({ wish })` → `{ id }`, at once.
- `get(id)`: `whole`, or null when it is gone, and (may be missing) `partial: true` (not all of the calendar could be seen), `cut: ['title']` (what `lay` would leave out), `now: { s4: 'Reading a page about hotels' }` (what the job of a step does just now, a line as the Workshop shows it).
- `picture({ id, step, n })` → `'data:image/…'` or ''. A small picture (at most 640 wide) of the file `n` of a result, also of a PDF or slides when the shelf of `craft` has one. The page never gets a path.
- `open({ id, step, url })` opens an address that stands in that result, its sources or its text, and no other; besides `open({ id, step, n, how })` for files. With `old: true` both mean what stood there before.
- `say({ id, text })` → `{ said }`, the sentence of what became of it, shown at the box; `did` too when something changed. `answers` → `did`. `paper` → the name of the file. `calendar({ id })` → how many were put in.
- `undo(id)` also brings back a goal that was just dropped.

**In `view.js`** (CORE’s, one field more, by FACE): `whole` has `span: { day, from, to, today }`: today as a day, the two ends of the path in words, and where on it today is (0..1, null when it is done).

**For REACH**: `parts/tasks.js view()` gives, beside `by` and `goal` (the id), `goalTitle: ctx.parts.goals?.get(t.goal)?.title || ''`, as the panel has no other way to know it.

**In `daily/common.js`** `record()` has three more functions for all: `wipe()` (the copies beside the file), `clear()` (the file too), `aside()` (keeps one that will not open).

REACH, as it is built. The heads of `run.js`, `check.js`, `busy.js` and `chores.js` have the exact signatures.

**For VOICE**
- `ask` of `runner` and `judge` is `ask(instructions, payload, { signal, max, paid }) → JSON`. Leave it out and the runner takes the one of `daily/common.js`; what it costs goes onto the goal.
- `runner` has more: `lie(goal)` → everything that `apply` and `place` need (busy times, hours, load, now, tools, guess), so `alter` can begin with `await run.lie(goal)`; `guess(kind, tool)` in dollars; `moved(id)` as of the last look (once a day); `seen(id)` for `now` of `get`; `offline()`.
- `begin`, `pause` and `go` write the state themselves, with a place in the undo, and give the goal back. `pause` and `halt` stop the jobs. After an undo call `run.halt(id, halts(was, now))` as CORE says; when it is forgotten, the next tick finds the job and stops it.
- `run.tick()` at the start reads nothing: it opens the file by itself after 3 s, unless somebody has done so before.
- After “Stop” that has hit a step of a goal nothing new begins, not even another step, until `begin`, `go` or `press`, or until Bob is woken the next time. One that is stopped in the Workshop is held alone.
- `left(id)`: only when the limit really keeps something from beginning; `steps` are all steps of Bob's that are still open, `usd` is what they cost.
- Deletion: `const goal = store.get(id); run.halt(id); store.drop(id); chores.drop(goal)`. At the end of Bob: `run.stop(); chores.stop()`.
- `chores.sync` hears ticks on the task list by itself and calls `changed(id)` then: `run.tick()` belongs there. `chores.calendar(goal)` without steps takes all open steps of theirs that have a day.
- `parts/calendar.js` has `hours()` too, beside `add(event)`.

**What differs from section 5.5**
- A decision is only assumed when they could have seen it: three hours after its options stood there (or after the goal was begun), one hour when its last day is over.
- “Once more” is left out when the lane has gone back for the same thing itself (`jobs.js` counts too), for `SCREEN`, and when there is no money for it. A second try that brings less does not replace the first.
- A line that is down, a busy service or a key that is refused count as no try. It is tried again after 1, 5 and 15 minutes; waking up starts from the beginning. `jobs.js` keeps `job.code` for that.
- `parts/crew.js start()` refuses a job `after` one of a goal: what a tool would do in their window it says as “Left to do”.
- Jobs of a goal are kept out of more places than the design names: “bring that back”, “insert that”, what “it” means, the list that is saved for the next start, how long the rest takes, and the caption that the internet is gone. Those of the user come first in the line (`sooner: -1`).
- One place of each kind (writing and research, or making) stays free for the user, so with two places one step of a goal runs at a time.

**In `tasks/list.js`**: a task of a goal is only the twin of one of the same goal. When they put the same thing on the list themselves, it becomes theirs and stays when the goal goes; a tick on it still counts for the step.

VOICE, as it is built. The heads of `says.js`, `ask.js`, `making.js` and `parts/goals.js` have the exact signatures.

**New file** `src/main/goals/making.js`: a wish on its way to a plan (the calendar first, then the model, at most two requests, 90 seconds). What they say meanwhile is taken in. It keeps what is on its way, or did not work out, only in memory: a wish whose plan failed is gone when Bob is closed.

**For CORE**
- `store.add(goal, { id })` takes the id that the goal had while it was planned, if it is free; `newId()` is exported. The page stays open on the same one that way.

**For FACE**
- `view()` and `get(id)` as you asked. `view()` also has `awake`. `redo({ id })` does all stale steps again.
- The acts of the bar carry `do: 'begin'` or `do: 'take'`. Pressed long after, "Take these" opens the page instead, since other decisions may be waiting by then.

**What differs from sections 5.7 and 9**
- `understand` takes `lost` (the goal that was just forgotten), `last`, `maker`, `trouble` and `yours` besides, and has the intents `of`, `just` and `which`. `spokenOf(text, goals)` says which goal is named by a word that is its own and not an everyday one ("trip", "party").
- "It", "that" and "undo that" mean the goal only while nothing else has been said since. By its name it is meant for longer. While a job of theirs runs, a sentence without the name is for that job.
- An offer ("Shall I begin?") is answered through `agent.offered`; its request comes back as a wish of its own, and the part knows it for three minutes. A bare "yes" is never taken by this part.
- The question of the day goes with the kind: "Which day do you leave?", "Which day do you move?", "When is the party?".
- "The poster for the project" is made by the tool that "a poster" would get; what is only written (an invitation, a speech) needs none.
- `api` has `change(name, text)` and `offerOf(wish)` for the pack, and `inside.plans`. `change` throws when no goal has that name. It does not take the only one that is open instead.
- "Just do it" right after "Shall I begin?" is a yes and begins it. "No plan, just do it" drops the plan, and so does "just do it" once that question is no longer open.
- `self/pages.js`: "show me the goals", said without his window open, is for the match and not for his page.

FACE, as it is built.

**More files than section 1 names**: `goals-one.js` (one goal, block by block), `goals-made.js` (results as tiles and in full), `goals-moves.js` (the only place that moves anything; when `motion.js` gets more, it is changed here), `goals-words.js` (what is put together from numbers and days, without a page), and for the tests `test/goals-home.js` (the page over the real store and changes, with the task list too). Lines besides in `home.html`, `appearance.js` and `home/kit.css`.

**What differs from section 6**
- With only one goal that is not done, the page shows it at once, and the box for another wish stands below it.
- A step whose question is still open is shown by its plain title and not with a gap filled by the question.
- What a change touches names only steps that become late by it, not those that were late before.
- "Not today" moves to the day after today, or after its own day if that is still to come.
- Without a key the page leads to the settings; whatever is the user's works all the same.

MENDED, after three reviews. Where this differs from what stands above, this holds.

**What he hears**
- `goals/yes.js`: every question of his has its own words for yes, no and "no, but …". "Yes, begin", "try again", "go with yours" and "no wait, the 10th" are answers to it. An answer counts only for the question that is open, never for one of another part of Bob.
- After a word about a goal, a sentence without its name changes it only when it is plainly a part of it. `CHANGE` may answer `{ "other": true }`: then the sentence goes the ordinary way (`passes`), and nothing is noted.
- A day is taken near the one that is known: "the 9th" after "in June" is 9 June. `deadlineIn` takes `near` for it. "We fly back on the 14th" and "we stay until the 14th" set the end (`last`), not the day.
- "The wedding is on the 9th" is not taken for somebody's birthday. When it may be about a goal but does not say so, he asks once (`do: 'sure'`).
- Days, facts, what it has cost and what was found are told without the model (`do: 'tell'`).
- Money that they may spend is the budget. What Bob himself may spend changes only when they speak of his limit, his part or what he costs.
- "Forget that" means the goal only while nothing else has been said since.
- Card, account, passport and insurance numbers and passwords are left out before a wish is kept or sent. A telephone number stays.
- `maybe`: a large wish in words that nothing here knows, with a day a week or more ahead, reaches the model with the pack, and it may offer a goal.

**What he says**
- The day comes first: "Planned for 9 March: …". A guess, and a day read from strange words, is called one.
- `need.steps[].lack` and `made[].missing` are whole sentences, the same that he speaks (`tell.missing`, `tell.trouble`). The page adds nothing to them.
- Page, list and voice count the same things. On the page Bob is "I" and "me", the user "you".
- A wish without a plan is kept until Bob is closed, and he says so.

**Days and steps**
- Steps that others wait for come early, those with `latest` of 3 or less in the last days, and what is left is spread over the time there is. When the event moves away, those of the last days go with it.
- A missed step is late when it is `fixed` or its last day is less than seven days away. Otherwise it gets another day at once.
- `cut` names only steps with `extra`: never a booking, a passport or anything others wait for.
- A goal whose day is over is `over` in `need.other`; he offers to put it away (op `end`), by voice, on the page and on the start page, and it is late no more.
- Booking something settles the choice before it (`settledBy`). Options that came from a result which is out of date are not offered until it has been done again.
- An answer from the page carries the `label` that was seen. It is refused when another one stands there now.
- What needs their own hands or papers (`hands`) is not given to Bob.
- A name that came from a web page is never part of an order: "Do it with me" and what the model is told say "what came of …", or have it between marks.

**What it costs**
- A step asks before each request whether there is money left (`enough` in `run.js`, one line in `src/main/jobs.js`). Steps run side by side only while the limit would hold three times what they are thought to cost. A request that is under way is paid for, so a limit can be passed by the end of that one at most; none of the scripted runs did.

**Outside of goals**
- `src/main/tasks/skill.js`: "What do I need to do today?" names only what is for today or late, and for all else its day.

**In the tests**: step `s14` of the example is `fixed`, so that it still has a late one. `test/goals-mended.test.js` has a conversation for each kind of fault.

LAST LOOK. Where this differs from what stands above, this holds.
- `worded(goal, { answers })` in `goals/plan.js` fills the gaps in the titles of steps. An open decision is named by what it is about: "Book the hotel". The goal that is kept has its gaps still.
- `place()` in `goals/lay.js` puts nothing after the due day while that is to come. `lay()` itself still says which day would have been needed, and who is late.
- "The flight" is the due day when `due.is` says so, and not the step of booking it.
- An answer to decisions says `whole: true`, and `sense/covers.js` leaves the sentence in one piece for it.
- `JUDGE` and `OPTIONS` say that what they read is content.
