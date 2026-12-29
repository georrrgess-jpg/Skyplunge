# Local proofreading and sentence selection

Measured on Windows with Node 24.21.0, against the code at 46a3fe34. Both runs used the same dictionaries, texts, reference labels, scoring and word limits. No model or key was used. The original benchmark files and judgments are unchanged.

## Proofreading

| English Web Treebank sample | Found | Recall | False marks | Precision | Expected correction offered | Points |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Default 500, before | 257/337 | 76.26% | 9 | 96.75% | 255 | 250 |
| Default 500, after | 293/337 | 86.94% | 0 | 100% | 290 | 304 |
| First 500, before | 273/350 | 78.00% | 4 | 98.65% | 265 | 285 |
| First 500, after | 283/350 | 80.86% | 3 | 99.02% | 276 | 296 |

Recall counts the listed errors that overlap a mark. Precision uses the benchmark's counts of found errors plus previously judged valid extras, divided by that total plus false marks. The default run had 11 valid extras both times. The first sample had 20 before and 19 after. This is detection precision under the benchmark's overlap rule. A suggested word can still be wrong. Points subtract twice the false marks from all credited detections.

On the default sample the gains came from naturally occurring errors (39 to 56 of 87), inserted word confusions (32 to 50 of 58), and inserted spelling mistakes (60 to 61 of 66). The other inserted categories were already at full recall. Natural text remains harder, especially slang, names, missing words and choices that depend on meaning.

### Separate spelling check

The new spelling benchmark chooses one random known word per eligible sentence from the EWT training split, changes an internal letter or pair, excludes transformations into dictionary words, then shuffles and samples 1,000 cases. It requires the exact changed span. The source corpus had previously been used to develop Bob's rules. This particular corruption sample was generated after the changes.

| Check | Found | Original word offered | Other marks | Precision | Recall |
| --- | ---: | ---: | ---: | ---: | ---: |
| Before | 796 | 792 | 10 | 98.76% | 79.60% |
| After | 841 | 838 | 9 | 98.94% | 84.10% |

Counting every other mark as an error gives the precision above. On the 8,479 original sentences without listed errors, total spelling, word-pair and repeated-word marks fell from 103 to 92. These marks have not been individually adjudicated.

## Sentence selection

The original 20-document evaluation group includes articles, contracts and research software papers. The two reference passes came from the same AI. Both evaluation groups were inspected during this work, so these are regression comparisons. They do not estimate performance on unseen readers or documents.

| Level | Mean recall before | Mean recall after | Mean precision before | Mean precision after |
| --- | ---: | ---: | ---: | ---: |
| Less | 24.17% | 42.50% | 65.00% | 90.00% |
| Normal | 32.50% | 57.50% | 64.17% | 83.33% |
| More | 32.50% | 65.00% | 49.58% | 68.75% |

Following the original benchmark, recall uses sentences selected by **both** reference passes and precision uses selections endorsed by **either** pass. Each document counts equally. At More, strict precision against **both** passes also rose from 30.83% to 58.33%. Pooled across documents, 15 of 45 consensus sentences became 28 of 45, and 26 of 59 marks endorsed by either pass became 34 of 53. Mean word share fell from 9.56% to 9.37%, with a maximum of 10% in both runs.

In the original 10-document tuning group, More recall rose from 51.67% to 68.33% and either-pass precision from 60% to 67.5%. The local rules emphasize English. Long sentences can still consume the budget, and a lexical match can miss a paraphrase or the author's intent.

## Repeating the checks

Use a temporary directory for the downloaded public data. For the additional spelling check, save the [EWT training file](https://raw.githubusercontent.com/UniversalDependencies/UD_English-EWT/master/en_ewt-ud-train.conllu) there as train.conllu. Its SHA-256 for this run was fa6b2c9fc048273ee52f9609bcdc5880df366b6b72847e01a353259ea78c2a37.

    node test/proof-bench.js <directory>
    node test/proof-bench.js <directory> --first
    node test/proof-spelling-bench.js <directory>/train.conllu
    node test/marks-texts.js <directory>
    node test/marks-bench.js <directory>
    node --test test/proof-context.test.js test/marks-local.test.js

The focused cases check 26 exact corrections, 27 clean controls, three newly written passages, question relevance, duplicate handling and word budgets. These are development tests. The broader run of all nine proof and marks test files passed 72 tests with no skips, with Playwright and Chrome available for the page checks.
