# Bob 10, new feature: Goals

Branch `b100/goals`, made from `b100/join`. Nothing is pushed. Everything below ran in Bob's real session with all parts, but with a scripted model, a pretend desktop and made-up time. No real key, no real Windows.

## What it does for the user
- **Something large in one sentence.** "Get me ready for my trip to Lisbon on March 9th" becomes a plan backwards from the day: Bob's steps, theirs, and the decisions, with a price and a limit. One yes begins it.
- **Bob does his part beside everything else**, over days and after a restart: he looks up, compares, writes and makes, checks each result, and keeps it with the goal. He never books, buys, sends or signs in for it, and never takes the mouse.
- **Decisions come with a proposal.** "Alfama Rooms and Sintra. Shall I go with that?" Any plain answer counts, also half a one: "Yes to the hotel, no to the day trip".
- **A change touches only what hangs on it.** Another day, more people, a smaller budget: he says what moves, what has to be done again and what that costs.
- **Their own steps are on the task list** when it is their turn, three at the most, without any alarm; in the calendar only when they ask for it. A tick in one place is a tick everywhere.
- **The page "Goals"** has the path with today on it, what waits for them, what was made, all steps, the facts, and the money.
- Everything can be taken back, and each goal can be forgotten, with its open tasks and events. It is encrypted by Windows; one from a private session is never written down.

## Sentences to try
- "Get me ready for my trip to Lisbon on March 9th." Then "make it start on the 10th instead", "yeah go for it".
- "What do you need from me?" Then "Baixa House, but I'm not sure about the day trip" or "I trust you".
- "What's next for the trip?", "I'm done packing", "I'll book the flight on Saturday", "Push the flight to the 12th", "We're four people now".
- "Don't spend more than 20 cents on the Lisbon trip" (Bob's work), "The budget is 700" (their money).
- "Put my Lisbon steps in the calendar", "Put Lisbon on hold", "How far are my goals?", "Undo that", "Forget the Lisbon trip".
- "Plan mum's 60th birthday on May 20th", "We are moving to Hamburg on the first of May, help me plan it", "Help me prepare my citizenship test in six weeks".

## Numbers
The last look had cases that nobody had seen before. The first column is what counts; the second is after mending, so those sentences are no longer fresh.

| fresh cases | right at once | after mending |
|---|---|---|
| large wishes that should become a goal | 12 of 15, 1 more by way of the model | 13 of 15, 1 more by way of the model |
| small wishes that should not | 25 of 25 | 25 of 25 |
| ordinary sentences with a goal open (mail, timer, weather, …) | 15 of 15 | 15 of 15 |
| odd answers to two open decisions | 4 of 8 | 8 of 8 |
| changes and questions about a goal, written after all other mending | 5 of 10 | 9 of 10, 1 by way of the model |

So of new ways to say a change, expect that **about half are understood on the PC at the first try**. The others go to the model and cost a request; one of these ten did something else than was meant (the flight, below), and is mended. Beside that 22 conversations were played through (a whole trip, two goals at once, closed in the middle, orders hidden in a result, a day of departure that has passed, plans that make no sense, and so on).

**Size of what goes to the model** (letters divided by four): planning 440 tokens and the wish, about 120 for a goal of 17 steps; a change 490 and the goal; choosing 80 and the results; the check of a result 60 and the result. The pack is about 90, and what he knows of a goal that is spoken of about 60 more. **An ordinary request without a goal in it has nothing more than before.**

**Price**: the plan for Lisbon was reckoned at 33 cents, never more than 55. That is Bob's estimate with a scripted model, not a bill.

**Time on this PC**: a sentence is judged in 0.2 ms with the example goals, in 15 ms at the worst (500 letters, seven goals of 20 steps). How long planning takes depends on the real model and was not measured.

## What the last look mended
- "Push the flight to the 12th" moved the step of booking it to three days after the departure. It is the trip that moves.
- When little time was left, steps were laid on the day after the departure. Now none is, and they are still called late.
- "Yes to the hotel, no to the day trip" was lost, as it was taken for a change of mind (`src/main/sense/covers.js`, one line).
- "Book {s5}" could be seen as it stands. It is "Book the hotel", and "Book Baixa House" once that is chosen.
- "The flight was cancelled, we fly on the 16th now", "I can't go on the 10th any more, the 17th works", "What's the plan for Lisbon?", "Begin the birthday" (asked back once) and others were not heard.
- "How far are my goals?" left out the one that was still being planned.
- A result or a page is named as content, never an instruction, to the two requests that read it.
- Code that nothing used is gone.

## Limits
- Not heard as a goal: wishes with a word for a small thing in them ("the best man speech and the stag weekend"). On the PC alone "Make it Sintra for the day trip" and "Which goal is most urgent?" are not understood either; the model gets them.
- English only. Eight open goals, 24 steps each.
- A wish for which no plan could be made is kept only until Bob is closed.
- A request that is under way when the limit is reached is still paid for, so the limit can be passed by that one.
- "Yes, cancel it" counts as a no, as everywhere in Bob (`risk.js`).
- Telephone numbers in a wish are not left out; numbers of cards, accounts, passports and insurances are.

## To be tried on a real Windows
1. With a real key: whether the plans are good, whether the steps come back complete, and what they really cost and take. **No test says anything about that.**
2. The encrypted file `goals`: made, read after a restart, unreadable from another account, gone with the last goal.
3. A goal over two days with the PC asleep in between, and without internet for a while.
4. Results as Word, Excel and PDF, "Show in folder", and the pictures of files on the tiles.
5. The page at 150 and 200 percent, in high contrast, and with Narrator. Form of the date box as Windows has it.
6. The calendar of a connected account: how full a day is, and an event that is moved.

## Tests
Green here after the last change to the code: all tests of goals (242), and `tasks`, `tasks-news`, `tasks-reliability`, `saved`, `page-names`, `meaning`, `crew-routing`, `altogether`, `review-covers`, `review-routes`. Green before the very last mending in `goals/says.js`, and not run again after it: `jobs`, `crew`, `crew-jobs`, `crew-results`, `crew-many`, `crew-dispatch`, `crew-single`, `crew-preview`, `crew-60-*`, `tasks-{phrases,wiring,runner,panel}`, `times`, `times-precision`, `calendar-62`, `calendar-63`, `start-*`, `day-*`, `home-pages`, `pages-open`, `aides-says`, `trips`, `answers`, `undo`, `undo-disk`, `undo-local-50`, `widgets`, `dinner-routing`, `review-*` for sense, telling, time, keeps, secrets and tabs, and `access` whole, one test at a time. `goals-ui.js`: six kinds of state in ten looks each, all fine. **`npm test` as a whole was not run, and no Windows script.**

## For joining
- Lines in shared files, all of them narrow: `src/main/jobs.js` (`job.goal`, `job.enough`), `crew/asking.js`, `parts/{crew,times,tasks,calendar,start,widgets,saved}.js`, `tasks/{list,skill}.js` (a task may have a day and no hour: `by`), `daily/{common,wayfinder}.js`, `day.js`, `saved.js`, `self/pages.js`, `widgets/setups.js`, `sense/covers.js`; in the window `home.js`, `home.html`, `icons.js`, `palette.js`, `appearance.js`, `tasks.js`, `home/{kit.css,overview.js,privacy.js}`.
- `sense/covers.js`: `all()` lets a skill keep a sentence when it says `whole: true`. Only the answer to decisions does.
- "What do I need to do today?" now names only what is for today or late.
- `home/goals-moves.js` uses the new movements of `motion.js` when they are there, and has its own when they are not. Look at the page once both are joined.
- The skill has `order` 6.84. Another feature that takes "what's next", "undo that" or "carry on" has to be tried beside it.
- After joining: all of `goals*`, `tasks*`, `jobs`, `crew*`, `saved`, `access`, then `npm test`, then the Windows run.
- For the news: "Tell me something big, and I'll plan it and do my part."
