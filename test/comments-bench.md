# Working through comments, measured

Ten invented Word documents from `test/comments-make.js` with 5 to 60 comments each (231 in all): replies, tables in tables,
deleted passages, changes of others, and reviewers who want opposite things. Seven keep the replies the way Word does it, three
leave that part out, as Google Docs and older programs do. 1 to 5 were used while this was written, 6 to 10 only afterwards. Run it with

    node test/comments-bench.js [FOLDER FOR THE COPIES]

| | conversations | on the right words | exact corrections done | wrongly called small | contradictions | same sentence, one decision |
| --- | --- | --- | --- | --- | --- | --- |
| 1 to 5 | 59 | 59 | 12 of 12 | 0 | 12 of 12 | 16 of 16 |
| 6 to 10, first look | 136 | 134 | 24 of 26 | 0 | 22 of 22 | 34 of 34 |
| 6 to 10, after what that showed | 136 | 136 | 26 of 26 | 0 | 22 of 22 | 34 of 34 |

The comments were written by the same hand as the rules that read them. Real people word things in more ways: such comments are then
listed as not sorted yet, and wait for the model or the person.

- Copies: 10 of 10 come out, with 122 tracked changes, 191 replies and 97 resolved. At the first look it was 6 of 10. A later run in
  the whole app found one more mistake of the writer, when only some comments of a Google document were answered; it is put right and
  tested.
- LibreOffice opens all 10 copies, with every comment and every resolved mark. A second reader, written for this in Python, refuses
  all of Bob's changes and gets the old text in 425 of 425 paragraphs.
- 131 Word files among the test files of Apache POI (Apache License 2.0; not part of this project): 112 could be read, the others are
  damaged or locked. Of 745 random edits in them, 717 came out, 28 were refused (fields, protected documents), none came out wrong.
- Reading the longest document takes about 50 ms.
- How well the real model sorts and words things was not tested, since that needs a key. Word and Google Docs themselves have not
  opened the copies here.
