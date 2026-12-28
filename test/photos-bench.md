# Photo search, measured

100 searches over 2,000 free photos (1,996 with different numbers of COCO val2017), on December 28, 2026, with
`node --disable-warning=ExperimentalWarning test/photos-bench.js FOLDER --doubles --faces`.

**What is a stand-in.** A Linux machine with 4 cores that eight builds shared (load 6 to 25), not a Windows PC. Chromium
in place of Electron's hidden page, threads in place of processes. Dates and places are invented and written into the
files; the photos and what is on them are real. What counts as right is what COCO's people have marked, which misses
some things. The numbers that decide what counts as "nothing fits", "without people" and "the same" were chosen on 2,000
other photos of COCO, or on other photos of this set; the searches below were not used for choosing.

| 100 searches | how many | the first is right | right among the twelve, of those there are |
| --- | --- | --- | --- |
| one thing: "a zebra" | 30 | 100% | 94% |
| two things together: "a cat on a couch" | 15 | 67% | 61% |
| with a time, a place or no people | 30 (28 have an answer) | 89% | 81% |
| one certain photo, by a sentence about it | 25 | 52% | among the first three 64%, on the wall 88% |

Weak: two things that stand beside each other ("a motorcycle next to a car" 2 of 12, "a toilet next to a sink" 3 of 12),
and small things ("a bird on a boat" 2 of 7). Mixing in how well each thing fits alone made it worse, so it stays out.

| Time | |
| --- | --- |
| from the sentence to twelve small pictures, warm | half within 65 ms, 95 of 100 within 104 ms, slowest 118 ms; on the busy machine (load 24) 192, 300 and 342 ms |
| the first question with nothing loaded | 2.1 s; busy 2.9 s. He loads when "photos" is heard or the page opens |
| looking at one photo | 0.48 s, on one core: 2,000 photos in 16 minutes |
| download and getting ready | 10 s here; 179 MB, and as much on the disk |
| nearly the same among 2,000 photos | 0.9 s; 20,000 photos, made up from these, 8 s |

Kept for each photo: 24 KB, nearly all of it the preview.

**Without people**: on none of the first twelve is somebody. Of all 930 that he shows, COCO knows of somebody on 9%, often
far away; 90% of the photos without people are kept. **With people**: 98% right.

**Nearly the same**: 100 photos, each in another version. Found: smaller as a messenger sends it 96, cut a little 98,
brighter 100, turned by two degrees 98. Among the 1,996 photos themselves one pair, and it is one (the same church twice).

**Faces**: there is no free set with names within reach here, so how well he knows one person over the years is *not
measured*. Stand-ins: on 400 photos of different people he put no two photos into one group. The same face again, darker,
turned by eight degrees and smaller, came into its group for 72 of 94. He would rather make two groups of one person; the
same name joins them.
