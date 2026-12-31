# Go dojo

An interactive course in Go (weiqi, baduk). It runs by itself: open it and the lessons start playing.

**Start:** open `index.html` in a browser. Nothing to install, no account, no key, no internet needed.

| Section | What is in it |
|---|---|
| Lessons | 35 lessons in 7 stages, from liberties to professional training methods |
| Openings | 9 corner openings and 7 whole-board openings, move by move, with a memory test |
| Calculate | 80 life-and-death problems, ladders, capturing races, endgame values and counting |
| Pro games | 6 professional games with score graphs, "guess the next move", and your own games via SGF |
| Play | A computer opponent on 9×9, 13×13 and 19×19 with hints, score estimate and handicap |
| Chat | Answers questions about Go and about the board on screen |

The chat uses a built-in knowledge base when the page is opened from disk. In the version hosted on claude.ai, Claude answers and the built-in tutor is the fallback.

## How the content was checked

- Every life-and-death problem has exactly one winning first move, proved by exhaustive search.
- Every ladder, race and count is computed, not written by hand. The race formula is compared with brute-force search.
- Every opening was checked with KataGo at a quick setting. No move in the library loses more than about 1.5 points.
- Games come from the Kombilo and analyze-sgf test collections (both MIT). Their annotations are quick KataGo runs, so small differences mean little.

## Limits

The computer opponent is a Monte Carlo search written for this app. On 19×19 the two upper levels are guided by a small neural network (`tools/net/README.md`). At Full strength (5 seconds a move) it won 10 of 12 test games against GNU Go 3.8 at level 10. It is far below professional level, so advanced players need stronger opponents. Gentle and Steady use the older, much weaker search.

## Tests

```
node tests/unit.js
node tests/browser.js features   # also: mobile, problems, soak, claude, games9, games13, games19  (needs Playwright)
```
