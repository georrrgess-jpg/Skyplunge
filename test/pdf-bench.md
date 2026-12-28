# The PDF tools, measured on files from many programs

Measured on 28 December 2026 on Linux. The files are the test folders of mozilla/pdf.js, py-pdf/pypdf and sample-files,
qpdf and PDFBox: 2,065 PDFs, many of them broken on purpose. `test/pdf-corpus.sh` fetches them, `test/pdf-bench.js` measures.
Half of the files were used to improve the tools. The numbers are from the other half.

Three readers that are not Bob's open every copy and search it: poppler, pdfium and pypdf. The pictures of the pages
before and after come from poppler and pdfium. "Looks different" means more than 0.2% of the points outside of the places.

| Black out: three words and one box in each file | |
| --- | ---: |
| Files (never used before this run) | 300 |
| Files in which a word was still found afterwards | 0 |
| Copies that a reader could not open | 0 |
| Refused, as it could not be cleaned for sure | 2 |
| Letters removed | 9,827 |
| Pages compared | 370 |
| Pages that look different | 4 |
| Pages that became pictures | 32 |

In the four pages the bar touched large letters or a tiny picture, which then go completely. An earlier run with 250 other
files found words that are set wide apart and files with renumbered objects; both were mended before the run above.

| The other tools, 153 files | Done | Can't be opened | Looks different |
| --- | ---: | ---: | ---: |
| Signature, place and date | 153 | 0 | 0 |
| Page numbers | 153 | 0 | 0 |
| Pages written anew | 153 | 0 | 0 |
| A word changed, with letters that are in the file | 97 | 0 | 0 |
| A word changed, with letters that mostly are not | 99 | 0 | 0 |

The other files have no words on that page, or none that could be changed. New letters came from the nearest type 82 times.

| PDF to Word, 100 files | |
| --- | ---: |
| Words that poppler reads and that are in the document, middle | 100% |
| The same, mean | 85% |
| Files under 80% | 20 |
| Opened by LibreOffice, of the 25 tried | 25 |

Most of the 20 have pages that came as pictures, since their words lie on their side or say nothing about their meaning.
Writing inside of drawings also comes as a picture.

Passwords: files locked with RC4 (40 and 128), AES-128 and AES-256 by pypdf stay shut without the password, and the
blacked out copies open in all three readers with the same one only.

Not measured: the reader of Windows for scans, and Microsoft Word. Two files are left out, as they are made to fill the
memory or to keep poppler busy for ever.
