# Checking a spreadsheet, measured

50 invented workbooks of ten kinds (orders, budgets, hours, price lists, loans, stock, trips, forecasts, invoices, lab
lists) from `test/doctor-make.py`, with 175 known mistakes built in. Books 1 to 25 were used while the checks were
written; 26 to 50 only afterwards. Run it with

    python3 test/doctor-make.py FOLDER && node test/doctor-bench.js FOLDER

| | built in | found | among the first five | other things pointed at |
| --- | --- | --- | --- | --- |
| books 1 to 25 | 88 | 87 | 87 | 3 |
| books 26 to 50, first look | 87 | 80 | 80 | 9 |
| books 26 to 50, after what that showed was put right | 87 | 86 | 86 | 1 |

The second line is the one that says what to expect of books nobody has tuned for; since the third, there is no part left
that is quite unseen. What is missed is a rounding that hardly adds up. One book takes 40 to 90 ms.

- All 148 suggested changes went into copies, and the copies were read again. LibreOffice recalculated the 50 copies without
  their stored results: 11,766 values the same, 40 different (all behind rings that were left as they are), 232 which I had
  left to Excel.
- Against the 368 workbooks among the test files of Apache POI (Apache License 2.0; not part of this project): 349 could be
  read, the others are locked, damaged or hold no sheets. Of their formulas 25,816 came out as stored, 58 differently, and
  4,908 were left open as unknown.
- The sentences of the real model were not tested, since that needs a key.
