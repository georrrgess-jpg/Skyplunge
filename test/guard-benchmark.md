# Scam guard on archived password pages

These are the numbers of the checker before version 7. Its rules have been rewritten since, and measured on fresh
addresses in [guard-fresh.md](guard-fresh.md); the archive below was not reachable then, so this was not repeated.

## Results on 26 December 2026

The local checker missed **63 of the 200 phishing pages** in the reserved
sample. No legitimate page in that sample triggered either kind of warning.
A result of “Nothing found” cannot establish that a page is safe.

| Sample | UCI label | Nothing found | Quiet warning | Full stop |
| --- | --- | ---: | ---: | ---: |
| Primary | Phishing | 83 | 62 | 55 |
| Primary | Legitimate | 200 | 0 | 0 |
| Reserved | Phishing | 63 | 82 | 55 |
| Reserved | Legitimate | 200 | 0 | 0 |

The first version alerted on 70/200 phishing pages and 0/200 legitimate
pages in the primary sample. We then studied patterns in other records
outside both samples and added quiet warnings for confusing credential
hosts. Primary recall rose to 117/200 (58.5%, 95% Wilson interval 51.6–65.1%).
We froze the checks before scoring the reserved sample for the first time.
Recall there was 137/200 (68.5%, 61.8–74.5%). In each sample the observed
false alarm rate was 0/200 (0%, 0.0–1.9%) and the rate of full stops among
phishing pages was 55/200 (27.5%, 21.8–34.1%).

The checker files in `src/main/guard` had the following SHA-256 hashes.

| Module | SHA-256 |
| --- | --- |
| `check.js` | `bd219837a4b746a0cbf0e8571bfd875262b09d3ed834f50c0d47727945b54b9c` |
| `credential.js` | `4758aeac4c26ada58d8adb00bd074285190e82c001cf36f6ffbe476cd98d1991` |

In the primary sample, all 200 legitimate URLs used HTTPS and pointed to the site root without
a query or fragment. Only 70 phishing URLs pointed to the root, and 50
phishing URLs used HTTP. That difference can make the
sample easier to classify. The intervals describe sampling uncertainty under
an independence assumption. Different hostnames can still share an operator
or phishing campaign. The sample cannot predict how often a real user's
warnings will be correct.

## Reproduce offline

1. Obtain the original ZIP from the UCI Machine Learning Repository, dataset
   967, [PhiUSIIL Phishing URL (Website)](https://archive.ics.uci.edu/dataset/967/phiusiil+phishing+url+dataset),
   by A. Prasad and S. Chandra (2024). UCI lists the dataset under
   [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/).
   This benchmark selects a subset
   and projects three fields from the recorded pages.
2. Put the unopened archive at `test-output/guard-benchmark/phiusiil.zip`.
   Keep it in that ignored directory. Do not open, visit, look up or share
   the addresses inside it.
3. From the repository root, run `node test/guard-benchmark.js` and
   `node test/guard-benchmark.js --reserve`. The script verifies the ZIP's SHA-256 before inflating its one
   CSV into memory. It makes no requests and prints only aggregate results
   and the hashes of the local guard modules used. No package installation
   is required.

## How the cases were chosen

UCI assigns label 0 to phishing and 1 to legitimate pages. Of 235,795
records, 5,438 phishing and 18,675 legitimate pages had a password field.
We kept the first such record per hostname after parsing the URL and
removing trailing dots and a leading `www.`. This left 3,625 phishing and
18,675 legitimate hosts with no conflicting labels.

Before scoring, we sorted hosts by SHA-256 of the fixed seed, a newline and
the normalized hostname. We took the first 200 per label in that order.
`fixtures/guard-benchmark.json` pins the seed, one-based record numbers
excluding the header, and the digest of the selected inputs and labels.
The script verifies all three against the archive. A second sample uses
an independent seed and excludes every selected hostname. Its manifest
is `fixtures/guard-benchmark-reserve.json`. Both manifests contain only
a seed, record numbers and a digest. No sampled addresses are distributed.

The checker receives only the original URL, recorded title (empty when
absent) and password-field flag. It never receives labels, row numbers,
filenames or dataset scores. This measures the local decision on recorded
page data. It leaves out live page capture, body text, site age, email,
card and download prompts, and any optional model review. Labels refer
to the historical dataset. No current site status was checked.
