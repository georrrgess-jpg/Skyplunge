# Preferences and handoffs

What the next session needs to know that the code does not say. The rules are in [CLAUDE.md](CLAUDE.md); read them first. This file is public: no keys, names, addresses or chat text.

It is only as true as its last push. Check it against `git log` and the open branches, and correct what is out of date.

## Preferences

How the owner wants this project worked on:

- Look at what is there before changing it, and keep what exists: content, conventions, behaviour.
- Ask when something is truly unclear or risky. Otherwise decide, and say what was decided.
- Keep progress updates short and in plain words. No code in them.
- Report honestly: what was tested, what was not, what is still weak.
- Do not overextend. Save finished pieces as you go, so that nothing is lost when usage runs out in the middle.
- Speed is welcome, but not by skipping tests.
- Backups stay local. Do not push snapshots or unfinished branches. A pushed branch is for work that others need to see, a claim or a handoff.
- Publish only after a yes for that version, then give the direct download link.
- Bob as the dot keeps his look.

If "backups stay local" and "push so that others can see it" pull in different directions, push only the claim or the handoff text, and ask before pushing unfinished code.

## State

| | |
| --- | --- |
| Published version | 4.1.1 |
| Version in the code | 4.1.2, not published: needs the owner's yes and a green Windows run |
| Shared branch | `claude/dazzling-ritchie-sf1bvx` (also the default branch) |
| Download | <https://github.com/georrrgess-jpg/skyplunge/releases/latest/download/Bob-Setup.exe> |

Known weak spots, open to anyone:

- What the real model answers is untested; every test has scripted replies.
- `windows-precise` ("a button that moves away as the pointer comes") and a few other Windows scripts sometimes fail by chance on GitHub's machines.
- `main.js` has no catch around the whole start.
- The spare copy of the key is only written at the second start.

## Claims

Who works where right now. A request to others, not a lock. Only seen once it is pushed. Take your line out when you are done.

| Area (paths) | Branch | What for | Since (UTC) | Until (UTC) |
| --- | --- | --- | --- | --- |
| none | | | | |

## Handoffs

The newest first. Keep about ten; older ones are in the Git history. Copy this:

```
### YYYY-MM-DD, topic
- Branch and last commit:
- Done:
- Not done:
- Tested (what, where, result):
- Not checked:
- Watch out for:
- Next step:
```

### 2026-12-25, "delete what you just saved"

- Branch and last commit: `claude/dazzling-ritchie-sf1bvx`, see `git log -1 -- src/main/parts/saved.js`
- Done: Bob deletes whatever he has just saved, in any everyday wording (`src/main/saved.js`, `src/main/parts/saved.js`, `src/main/packs/saved.js`). These two project files.
- Not done: 4.1.2 is not published.
- Tested: `test/saved.test.js` and new checks in `test/windows-undo.js`. The result of the full Windows run is on GitHub under Actions.
- Not checked: the wordings that only the real model understands.
- Watch out for: a new kind of thing that Bob keeps needs an entry in `KEPT` in `src/main/parts/saved.js`.
- Next step: ask the owner whether to publish 4.1.2.
