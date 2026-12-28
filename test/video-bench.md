# Videos: what was measured

Run on Linux, without a real model, without YouTube or Vimeo, and with pretended programs. What that leaves open stands at the end.

## Questions (`test/video-bench.js`)

20 real videos with their own captions: 10 short ones of 5 to 9 minutes (Hugging Face course) and 10 lectures of 45 minutes to 3 hours 11 minutes (NYU Deep Learning; the longest is a lecture and its exercise joined together). 100 questions in `video-questions.js`, written at places of the captions that chance had chosen; 15 have no answer in the video. Ten videos were used to improve the search, the other ten only to check it.

| | used to improve (44 with an answer) | only checked (41) | all (85) |
|---|---|---|---|
| first place by words alone, on the PC | 29 (66%) | 24 (59%) | 53 (62%) |
| among the first three | 37 (84%) | 34 (83%) | 71 (84%) |
| the place is in what the model gets | 43 (98%) | 39 (95%) | 82 (96%) |
| right second, if the model reads right | 44 | 40 | 84 (99%) |

- Before the improvement the third line was 39 of 44 and 39 of 41.
- In the 3 cases left the model gets other passages first. If it says that they don't answer, all of the captions follow.
- Answers with a proof that nobody says in the video, with a made-up number, or with no usable reply: 300 tried, none believed.
- About 10,000 letters go out for a question with passages. Looking for the place takes under 10 ms.
- Not measured: whether a real model answers well, and whether it says "not in the video" for the 15. That is its judgment. What the PC checks is that a claim has its words in the video.

## Doing what a tutorial shows (`test/video-tutorial-bench.js`)

15 written tutorials for GIMP, Inkscape, Audacity, LibreOffice Calc and LibreOffice Writer; three show older versions (GIMP 2.8, Inkscape 0.92, Audacity 2.3). The menus of Calc and Writer (475 and 542 entries) are read out of an installed LibreOffice 24.2, the others are written down. The list of steps comes from a script that reads right.

| 15 tutorials, 98 actions | first run | second | third |
|---|---|---|---|
| through and all right, new names found by the model | 15 | 15 | 15 |
| questions to the model during the run | 9 | 0 | 0 |
| through and all right, new names never found by the model | 15 | 15 | 15 |
| "I can't find it", asked of the user | 8 | 0 | 0 |

- The very first try gave 5 of 15. Part of that was the pretended desk, part was real and is mended: a namesake in another menu was pressed, a renamed box was never found, a button without a visible effect was taken for a missing one, and looking through all menus came before looking in the right one.
- Because the 15 were used for mending, five more were written afterwards, all for older versions with two to four renamed things each: 5 of 5 went through at the first try, 29 of 29 actions, 11 questions to the model in the first run and none in the second and third.
- Looking for a new name takes 5 to 9 seconds, since the menus are opened one after the other.
- Of the 103 steps, 80 are found by the words alone, without a model. Stills are taken there.
- "Asked of the user" leaves out the questions about a matter of taste, where he is meant to stop.

## What this does not say

- **No real tutorial from YouTube or Vimeo was used**: neither can be reached here. Their pages are rebuilt for the tests (`video-pages.js`).
- No real program was operated, and none of this has run on Windows by hand.
- How well a real model reads the steps out of a real video is unknown. It is the largest open question.
