[![dev rate](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/c/diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/Aldapratama17/diff-speed-entry/rank.svg)](https://make.fun/c/diff-speed-01-run-20261126)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/Aldapratama17/diff-speed-entry/reward.svg)](https://make.fun/c/diff-speed-01-run-20261126)

# Exact diff-tool implementation

`solve.js` exports dependency-free `run({ old, new })`. `main.ts` reads
`/input/cases.json` and writes `/output/answers.json`. For local runs,
`MAKEFUN_INPUT_DIR` and `MAKEFUN_OUTPUT_DIR` override those directories.
Node 22 supports the driver directly.

The implementation counts lines without tokenizing identical texts, directly
emits empty-side patches, and removes the common line prefix and then suffix.
Only the remaining old lines are interned into integer IDs; new-only lines
share an unmatched ID. Split strings serve as line keys without concatenating
every terminator, and a marker distinguishes the final unterminated line.
Distinct token sentinels end matching snakes without bounds branches. The
search uses two padded Int32Array frontiers and records exact deletion/insert
choices as bytes in a reusable chunked arena. Backtracking follows those
choices, then replays their snakes to recover the identical edit runs. It
groups changes and joins patch fragments once.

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
`/tmp/reference-diff-baseline`, with `MAKEFUN_INPUT_DIR` pointing to
`practice/input`.

## Profile-guided iteration

The initial `node --cpu-prof main.ts` practice profile attributed 1,605 ms of
sampled time to `search`, 471 ms to `encode`, 216 ms to `readFileUtf8`, 166 ms
to garbage collection, 138 ms to `run`, and 84 ms to `lines`. These are profile
samples, not the CPU-time benchmark. Search and interning were the targets;
JSON parsing, serialization, and output assembly were left intact.

Each retained code change passed `node verify.mjs` and byte comparisons against
practice answers saved before editing. Each candidate was timed three times
with Bash `time`, Node v22.22.2, the same four inputs, and the existing
`--no-incremental-marking` driver setting. Controls were interleaved to help
expose substantial timing variability on the shared host. CPU is user + system
time, and the reported median is taken from those per-run sums.

| Commit | Retained change | Control CPU | Candidate CPU | Speedup |
| --- | --- | ---: | ---: | ---: |
| `cc2b9b8` | Distinct end sentinels | 1.696 s | 1.363 s | 1.244x |
| `ce91feb` | Reusable trace arena | 1.363 s | 0.982 s | 1.388x |
| `d6841df` | Split strings as line keys | 1.979 s | 1.841 s | 1.075x |
| `ddca3f9` | Byte decisions and exact replay | 2.099 s | 1.787 s | 1.175x |
| `1ef340c` | Padded frontier boundaries | 1.352 s | 0.980 s | 1.380x |
| `42f1175` | Avoid interning new-only lines | 2.091 s | 1.349 s | 1.550x |
| `8811c53` | Separate replay from hot search | 1.885 s | 1.864 s | 1.011x |

These are individual comparisons from different timing windows; their ratios
must not be multiplied into an overall speedup. Fresh trace rows, direct
substring line extraction, simplified unconstrained frontiers, disabled
concurrent recompilation, and bit-packed decisions did not improve their
comparison medians and were reverted. A 16-bit coordinate trace passed but
was superseded by byte decisions.

The final comparison alternated `e1f3368`, the retained version, and the
reference driver for three rounds. Every output compared byte-for-byte equal.

| Version | CPU runs (seconds) | Median CPU |
| --- | --- | ---: |
| Starting `e1f3368` | 1.311, 2.080, 1.911 | 1.911 s |
| Retained implementation | 1.821, 1.789, 1.774 | **1.789 s** |
| Reference, remeasured | 11.214, 9.413, 8.806 | 9.413 s |

Final CPU is **3.953x faster than the supplied 7.072 s reference baseline**,
6.4% lower than the contemporaneous starting-commit median, and 5.262x faster
than the contemporaneous reference median. The validation result remains:

```text
4/4 exact
16129 exhaustive pairs exact
30000 randomized pairs exact
```
