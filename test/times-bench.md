# Honest times, measured

`node test/times-bench.js` (about a minute). Jobs of seven kinds are played with made-up lengths that vary by kind, program,
size and day, some with a slow day in between; the rules were tuned on seeds 1 to 8, and the numbers below are from 24 others.
"Real work" is work that this script does on the computer it runs on (packing, sorting, reading, small programs), timed as it happens.

| | jobs with a range | the real time lies within | cost within | middle range |
|---|---|---|---|---|
| played, tuned on | 1752 | 91.7% | 93.4% | 1 : 6 |
| played, held out | 5256 | 91.4% | 92.1% | 1 : 6 |
| real work, three runs | 137 | 90.5 to 96.4% | – | 1 : 7 to 1 : 8 |

For 504 of 5760 held-out jobs he said "I can't tell yet", because he had seen fewer than three of the kind.

While 300 jobs of several steps ran: halfway the time left was off by 22% in the middle. It went up without a reason 0 times,
and the ring went back 0 times. 58 jobs took half as long again as he had said; 50 of them were told of, with 57% of the job
still ahead in the middle. 10 of the other 242 were told of for nothing.

What these numbers do not show: how long jobs with the real model, the real web and a real desktop take. The spread that was
played is a guess at that, and the ranges widen by themselves with what is measured on the PC.
