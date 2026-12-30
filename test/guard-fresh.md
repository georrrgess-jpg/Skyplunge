# Scam guard on fresh addresses

## Results on 28 December 2026

A sample of 200 phishing addresses reported between 8 and 28 December 2026, none of them used while the rules were
written, and 2,111 account and sign-in pages of real companies and associations.

| | Missed before | Missed now |
| --- | ---: | ---: |
| Fake page with a password box | 66 of 200 | **23 of 200** |
| The same, as if every address were encrypted | 94 of 200 | **39 of 200** |
| Only the link, pasted | 192 of 200 | **96 of 200** |

| | Wrong alarms before | Wrong alarms now |
| --- | ---: | ---: |
| Real page with a password box, encrypted | 24 of 2,111 | **11 of 2,111** (10 quiet, 1 stop) |
| The same, addresses as the list gives them | 40 of 2,111 | 27 of 2,111 (17 for a missing encryption) |
| Only the link, pasted | 4 of 2,111 | 3 of 2,111 (all quiet) |

What the page tells people is the careful middle of this: one in five fake pages that ask for a password, and half of
the bare links, are missed. It never says that something is safe.

Messages: 30 hand-written tricks (`guard-messages.json`), 21 stopped, 9 with a second look, none missed; 30 ordinary
messages without a warning. They were written by the same hand as the rules, so they show that the rules work, not how
many real tricks are caught. Of 4,780 ordinary messages in the UCI SMS Spam Collection one is warned about: it asks for
an ID and a password.

## Where the addresses come from

- Fake: the 40 published states from 8 to 28 December 2026 of the public list of OpenPhish on GitHub
  (`openphish/public_feed`, up to commit `6a299a3`).
- Real: the site list of justdeleteme (`jdm-contrib/jdm`), which is about account pages. While writing: password change
  pages (`apple/password-manager-resources`), `2factorauth/twofactorauth` and public lists of links.

One address of each name counts, and at most ten of one owner or free host: otherwise a single campaign that puts up
hundreds of pages at one host would decide the number. The final 200 have 122 different owners or hosts.

## What this does not show

- No page was opened. "With a password box" means that the check was told so. The words on the page, which help when
  Bob reads it himself, are missing, and so is the age of the address.
- After the last count of wrong alarms five rules were made milder, and the 200 fake addresses were counted again with
  them, with the same result. The count of real pages is therefore not entirely untouched.
- Fake pages change every week. These numbers are of December 2026.
- What is still missed is mostly a hacked site of somebody who has nothing to do with it, or an invented name that looks
  like any small business. The address alone does not tell. "How old is the address?" and "Also ask OpenAI" are for that.

## Try it again

Get a list of your own, one address in each line, and do not open any of them:

    node test/guard-fresh.js FAKE.txt REAL.txt

It makes no request and prints totals only. Lists of addresses do not belong into this repository. Its choice out of a
list is its own, so other lists and even the same one give slightly different numbers than above.

## Since then

In version 8.3 the rules learned more: a famous name in a country its company does not use, names run together with a
word that asks for something ("paypalsupportcenter"), forms and pages on the services of well-known companies, letters
of more alphabets, pages built inside a link, links that only pass one on, a sign-in in two steps, the words of a wallet.
The lists above could not be reached for this, so **the numbers above were not counted again**. What was counted is
a table written by hand (`guard-addresses.json`), by the same hand as the rules, so it shows that the rules hold and
not how many real tricks are caught:

| | Before | Now |
| --- | ---: | ---: |
| 85 fake addresses, not warned about | 60 | 0 |
| 159 real addresses, warned about | 3 | 0 |

A second count for wrong alarms used 929 hosts that are named in this project's own files and packages, which nobody
chose for this: as bare links 3 warnings before and 5 now (one is a short link of goo.gl, one a name that has been added to the list since).

    node test/guard-addresses.test.js --count

The files the numbers of December 2026 belong to (SHA-256): `check.js` `441e9f20…`, `address.js` `f015b95e…`, `brands.js` `06668150…`,
`credential.js` `c0031f20…`, `read.js` `bd5ace99…`.
