# Finding two subjects in one photo

Measured on Windows, December 28, 2026. The paired runs use Bob's pinned TinyCLIP weights and the same local index of real COCO val2017 photos. The first result counts if both categories are annotated. The wall score averages each query's correct results divided by the smaller of 12 and the number of matching photos. COCO can miss objects. It does not establish that the requested spatial relation, action or person's identity was right.

| Set | Queries | First, caption only | First, revised | Wall, caption only | Wall, revised |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original pairs, 1,996 photos indexed | 15 | 10/15 (66.7%) | 14/15 (93.3%) | 61.9% | 66.7% |
| Held-out pairs, 1,995 photos indexed | 261 | 59/261 (22.6%) | 74/261 (28.4%) | 19.8% | 22.8% |

## Original 100 searches

The queries, labels, filters, page size and scoring in `photos-bench.js` were unchanged. The local caption-only wall score rounds to 62%, compared with 61% in the older Linux report. Both runs above used the same Windows index. Six pair queries gained wall hits, seven tied and two lost hits. Pizza on a table rose from 6/12 to 11/12. A keyboard and mouse fell from 7/12 to 4/12, and a cat next to a laptop from 7/8 to 6/8. A bird on a boat stayed at 2/7.

The other groups retained their aggregate scores. One thing scored 100% first and 94% on the wall, and filtered searches scored 89% and 81%. Specific-photo searches scored 52% first, 64% in the top three and 88% on the wall.

The extra prompts cost time. In a repeat of the 100 searches the median went from 49 to 46 ms and the 95th percentile from 73 to 168 ms. The first question took 750 and 883 ms respectively. Timings vary with load. Both runs in a second comparison also had the same accuracy, with 95th percentiles of 67 and 146 ms.

## Development and independent evaluation

The original queries informed development. An earlier penalty for a weak subject reduced the original wall score to 60.1%. Person queries then used Bob's existing person score and the object alongside the action. For other short pairs Bob compares the full caption with two descriptions that name both subjects, discounting evidence explained by the stronger subject alone. Detailed descriptions keep the original ranking.

For calibration and evaluation, exclude all 2,000 published image IDs and all published pairs in either order. Split the remaining images by numeric ID modulo three and split the new queries separately by a fixed hash modulo three. The zero buckets were for calibration only. The other buckets were reserved for evaluation. Generate a conjunction for each eligible non-person category pair with at least five labeled matches in its split. This includes many small objects, distant objects and incidental co-occurrences. The two sets in the table have very different difficulty.

Calibration used 60 object queries on 1,000 indexed images, plus exploratory person-and-object checks. The held-out search used the other 261 object queries, with 1,995 of 1,998 images indexed after the minimum-side check. Of the 261, 18 gained a correct first result and three lost one. On the wall 82 improved, 155 tied and 24 declined. These are descriptive results for this corpus. Queries share categories and images. They do not measure performance on private albums.

## A formula that was tried and not taken

It was proposed to reward the weaker of the two subjects instead of discounting the stronger one. Both were run on Linux over the same cached index, with the weights chosen on the calibration set.

| Search | Present: first, wall | Weaker subject rewarded (0.5), stronger discounted (0.25): first, wall |
| --- | --- | --- |
| Original 15 pairs | 14/15, 67.6% | 14/15, 69.9% |
| Calibration, 60 pairs | 23/60, 31.4% | 23/60, 26.2% |
| Held out, 261 pairs | 73/261, 22.8% | 68/261, 20.5% |

It gains a little on the original pairs, which had been looked at before, and loses on both sets of new ones, so the present formula stays.

## Reproduction

Use Node with SQLite, Playwright with a local Chromium browser, the COCO validation images and instance annotations, and an isolated benchmark folder. These runs used Node 24.21.0 and Playwright 1.66.1 with local Chrome. The original driver can fetch the pinned model if absent. The holdout requires the prepared model and never fetches it.

```sh
node -r ./test/photos-pairs-baseline test/photos-bench.js FOLDER --all
node -r ./test/own-home test/photos-bench.js FOLDER --all
node test/photos-pairs-holdout.js FOLDER --dev
node test/photos-pairs-holdout.js FOLDER
```

The baseline preload bypasses only the new pair ranking in the search worker. Initial encoding ran in parallel. The holdout script uses one worker by default. Set `BOB_PHOTO_WORKERS` to a number from 1 to 8 to adjust this. A repeat from raw images with seven workers matched the cached comparison on all 261 wall counts and both first-result totals. The synthetic checks in `photos-pairs.test.js` are regression tests only and contribute no scores to the table.
