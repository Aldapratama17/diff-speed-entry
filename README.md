[![dev rate](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/c/diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/Aldapratama17/diff-speed-entry/rank.svg)](https://make.fun/c/diff-speed-01-run-20261126)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/Aldapratama17/diff-speed-entry/reward.svg)](https://make.fun/c/diff-speed-01-run-20261126)

# Exact diff-tool implementation

`solve.js` exports dependency-free `run({ old, new })`. `main.ts` reads
`/input/cases.json` and writes `/output/answers.json`. For local runs,
`INPUT_DIR` and `OUTPUT_DIR` override those directories.
Node 22 supports the driver directly.

The implementation counts lines without tokenizing identical texts, directly
emits empty-side patches, and removes the common line prefix and then suffix.
Only the remaining lines are interned into integer IDs. The search uses two
reused Int32Array frontiers and compact trace rows. Backtracking reapplies the
same end checks and deletion tie-break as the forward search. It builds edit
runs once, groups changes, and joins patch fragments once.

The forward search intentionally retains every diagonal. A generic linear-space
Myers split can produce another shortest script, so it is not used. Search time
is O((N + M)D) in the usual Myers bound, with O(D²) trace storage, where N and M
are the trimmed line counts and D is their edit distance.

## Validation

Run `node verify.mjs` with the supplied, ignored `ref/` and `practice/` trees.
It accepts either the requested `practice/reference/answers.json` array or the
supplied `expected.json` envelope. The local results were:

```text
4/4 exact
16129 exhaustive pairs exact
30000 randomized pairs exact
```

The randomized checks use a fixed seed and cover repeated lines, CRs, missing
final newlines, NULs, surrogate pairs, and unpaired surrogates.

## Local timing

Measured sequentially with Bash `time`, Node v22.22.2, the same four practice
inputs, and the same driver settings (`--no-incremental-marking`):

| Entry | Wall seconds | User seconds | System seconds | CPU seconds |
| --- | ---: | ---: | ---: | ---: |
| `node main.ts` | 1.733 | 1.512 | 0.310 | 1.822 |
| `node ref/main.ts` | 7.719 | 6.619 | 0.453 | 7.072 |

This run used 3.88 times less CPU time. Both drivers' output files compared
byte-for-byte equal. Output directories were `/tmp/reference-diff-fast` and
`/tmp/reference-diff-baseline`, with `INPUT_DIR` pointing to
`practice/input`.
