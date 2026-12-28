# Finding the gaps of a template, measured

`node test/templates-bench.js`, 28 December 2026. Sixteen kinds of invented texts (offers, bills, appointments, notices), each written five times with other names, dates, amounts and words. One is the text they select, the others lie on the PC as earlier ones. Eight kinds were used to build it; the table is about the other eight, which were only measured: 40 texts.

| Earlier texts like it | Gaps | Found | Exactly the right words | Right kind | Marked too much |
| --- | --- | --- | --- | --- | --- |
| 4 | 185 | 185 | 175 | 185 | 0 |
| 2 | 185 | 185 | 175 | 185 | 0 |
| 1 | 169 | 169 | 157 | 169 | 0 |
| none | 185 | 110 | 110 | 110 | 0 |

With one earlier text only what differs between the two can be seen, so there are fewer gaps to find. Without any, only names, dates and amounts are marked. "Not exactly" is mostly a word too many or too few, such as "the Plus plan" for "Plus". It takes one or two milliseconds.

These texts keep the same sentences around the gaps, as real templates do. Texts that were freely rewritten each time will do worse, and were not measured. On the eight kinds used for building: 190 of 190 with earlier texts, 110 of 190 and 5 too many without.
