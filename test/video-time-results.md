# Video search and job estimates

Windows, Node 24.21.0. Each arrow compares `46a3fe34c912665557efde36172c5182c624ae15` with the revised search and timing code on the same inputs. No live model, personal jobs or streaming sites were used.

## Finding a moment from words

| Answerable questions | First match | Among first three | Correct passage sent |
| --- | ---: | ---: | ---: |
| Tuning, 44 | 29 → 36 | 37 → 40 | 43 → 43 |
| Held out, 41 | 24 → 26 | 34 → 33 | 39 → 39 |
| All, 85 | 53 → 62 | 71 → 73 | 82 → 82 |

The first match counts a jump within 30 seconds or a passage containing the target with five seconds of margin. Top three allows 30 seconds around each passage. The remaining 15 questions have no target. Both versions rejected all 300 simulated invalid answers. The benchmark does not measure real model answers.

On the tuning split, retaining the original top candidate, rewarding previously unmatched words and discounting overlapping passages all left top-three coverage at 40/44. Discounting nearby hits also reduced the number with the exact target passage in the top three from 39 to 35–36. We kept the first-match ranking. The held-out gain is small and top-three coverage fell by one.

Remembered wording was easier. On each held-out video, take the cues with at least seven space-separated words. For `i = 0…19`, choose cue `floor((i + 0.25) * count / 20)` in that list and search for words two through six. The first hit's `Film.exact` matched the cue start in 116 → 198 of 200 cases. These are literal excerpts, separate from the question scores.

## Spoken time ranges

| Jobs with estimates | Median upper/lower | Actual time inside |
| --- | ---: | ---: |
| Tuning, 1,752 | 6.00× → 5.00× | 91.72% → 91.32% |
| Held out, 5,256 | 6.00× → 4.80× | 91.36% → 90.68% |
| Additional simulations, 14,370 | 7.00× → 5.71× | 91.68% → 92.43% |
| Timed local work, 137 | 10.00× → 2.78× | 99.27% → 98.54% |

The benchmark floors the lower endpoint at one second for the ratio. The held-out median span fell from 180 to 160 seconds. Most narrowing came from finer outward rounding. Before rounding the median ratio was 4.11× → 4.08×. Both versions withheld 504 of 5,760 held-out estimates during warm-up and covered 92.1% of measured costs. Real workloads here are scaled local operations and vary by machine.

## Reproduce

Run from each revision with the same external caption directory. Follow the layout in [video-bench.js](video-bench.js) using [HF course](https://github.com/huggingface/course/tree/8b893f0ede6c781045692a7f892f25a0c92b4805) under `hf` and [NYU](https://github.com/Atcold/NYU-DLSP20/tree/3049c83260ba05700e2ab9b7ed13cdbe5ddba0fd) under `nyu`.

```sh
node test/video-bench.js <caption-directory>
node -r ./test/own-home test/times-bench.js
node --test test/video-precision.test.js test/times-precision.test.js
```

The last command applies only to the revised checkout. For the additional simulations, use [times-bench.js](times-bench.js) exports `add(Array.from({ length: 30 }, (_, i) => judge(played(8001 + i, 500))))`. For a paired timing comparison, call `real()` once and pass that same array to both revisions' `judge` functions. Separate CLI runs time fresh work.
