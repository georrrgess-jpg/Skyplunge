#!/bin/sh
# Fetches PDFs from many programs for test/pdf-bench.js: the test folders of five open projects. They stay out of this repository.
# Use: sh test/pdf-corpus.sh <an empty folder>
set -e
mkdir -p "$1" && cd "$1"
get() { # name, repository, commit that was measured, folder
  git clone -q --filter=blob:none --no-checkout "https://github.com/$2" "$1"
  (cd "$1" && { [ "$4" = all ] || git sparse-checkout set "$4"; } && git checkout -q "$3")
}
get pdfjs mozilla/pdf.js 3ed7278e873e0c09198f4202319d6e81f2803d56 test/pdfs
get pypdf py-pdf/pypdf 13a9af879722cdddb374ed54e57e50facf468f61 resources
get samples py-pdf/sample-files ef81aaf7595f8662f063375a9cd5cb6671ffb295 all
get qpdf qpdf/qpdf f09fc6833a3863f4f1a10b572b1930c527a75b00 qpdf/qtest/qpdf
get pdfbox apache/pdfbox 6ca3ffa4018a30b46810c12f11c2fed53de240f1 pdfbox/src/test/resources
