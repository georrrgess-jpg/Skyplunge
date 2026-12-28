# Table from a website: how well lists are read

`node test/webtable-bench.js [--each] [--rows <id|name>]` measures. It takes under half a minute and asks no model.

**What was measured.** 50 lists in five kinds: shops, clubs, results, job offers, timetables. **They are not real public
sites.** `webtable-lists.js` generates local pages that copy how 50 different lists are built (tables, cards, `dl`,
nested, endless scrolling, "load more", numbered pages, details pages, classes that mean nothing), so that the right
answer is known for every cell. Real sites will be harder. The finder was tuned on 20 of them.

| Without the model | 20 tuned on | 30 held out, first run | 30 held out, now |
| --- | --- | --- | --- |
| entries found | 100% | 100% | 100% |
| rows that are no entry | 0% | 6.2% | 0% |
| values right | 100% | 97.1% | 100% |
| column names that say what it is | 95.5% | 81.2% | 84.7% |
| the count of the page read | 20 of 20 | 30 of 30 | 30 of 30 |
| lists without any fault | 20 of 20 | 27 of 30 | 30 of 30 |

**The honest figure for unseen lists is the middle column.** Two faults it showed were then mended (headings across a
table, label and value in pairs), and one was the bench being too strict about "4.1 out of 5 stars", so the last column
is no longer unseen.

**Not measured:** what the model's one answer adds (names and choice of columns), since these tests have no key.
