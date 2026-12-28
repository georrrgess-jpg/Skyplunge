# Marked sentences: how well they are found

`node test/marks-texts.js <folder>` fetches the texts, `node test/marks-bench.js <folder> [--each]` measures.

**What was measured.** 30 texts under free licenses: 10 articles (18F, public domain), 10 contracts (Common Paper and
Bonterms, CC BY 4.0), 10 papers (Journal of Open Source Software, CC BY 4.0). Each was marked twice before the chooser
was written (`marks-marked.js`). **The two markings were not made by two people**: the same AI made them in two separate
passes, one asking "what does the text come to", the other "what would I regret having missed". Two people are likely to
differ in other ways.

**The number** is how many of the sentences that *both* markings chose he marks as well. The chooser was tuned on 10 texts;
the other 20 were only measured.

| Without the model, on the PC | less | normal | more (a tenth) |
| --- | --- | --- | --- |
| 10 texts that it was tuned on | 13% | 33% | 52% |
| **20 texts held out** | **24%** | **32%** | **32%** |
| articles, held out | 19% | 31% | 31% |
| contracts, held out | 25% | 39% | 39% |
| papers, held out | 29% | 29% | 29% |

For comparison, held out and with a tenth of the words: the first sentence of each paragraph finds 18%, sentences picked by
chance 10%. The two markings themselves agree on 37%. Half of what he marks was chosen by at least one of the two.
He never marked more than 10% of the words of any text.

**Not measured: the marks with a key.** Then the model chooses, and these tests have no key. The number above is what
remains without one, and it is modest; he says so each time ("Without your key I choose them on this PC, which is rougher").
