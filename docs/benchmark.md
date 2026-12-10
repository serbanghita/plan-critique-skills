# Release benchmark

The benchmark runs two skills headless on a fixed project, scores the result, and records time, tokens and cost
for each run. Run it on every release and compare against the previous one.

---

## What is measured

Each run appends one line to `benchmark/results/[version]/runs.jsonl`:

1. `wallSeconds`, `apiSeconds` and `turns`.
2. `inputTokens`, `outputTokens`, `cacheReadTokens`, `cacheWriteTokens` and `costUsd`, as the agent reports them.
   Claude Code totals come from `modelUsage`, which covers every model the run used.
3. `exit`: `ok`, `stalled` (the CLI exited 0 without writing the case output), `error` (non-zero exit) or
   `timeout`.
4. `score`: named checks with `passed` and `total`, plus counters that are recorded but not scored.
5. `version`, `gitSha`, `dirty`, `benchHash` (SHA-256 of `benchmark/` without `results/`), `agent`,
   `agentVersion` and `models`, so a comparison can tell what changed besides the skills.

`gitSha` is the commit of the release branch the run started from, not the merge commit on `main`.

`summary.json` next to `runs.jsonl` holds the median, minimum and maximum of each metric per agent and case. Time,
token and cost figures use `ok` runs only. Score figures use every run.

---

## The two cases

Both cases start from `benchmark/fixture/project`, a small task list library and CLI with its own tests, copied
into a temporary folder and committed once with a fixed author and date. Every check that looks at changed files
compares the workspace with that commit, so a change the agent commits counts the same as one it leaves uncommitted.

1. `critique`: `/plan:plan-critique` on `benchmark/cases/critique/plan.md`, a plan with 8 planted defects. A defect
   counts as found when a critique section headed by the defect's chapter (or its token) matches the pattern in
   `expected.json`. Three more checks: the critique format, `plan.md` left untouched, and no change outside
   `.planning/`. 11 checks in total.
2. `execute`: `/plan:plan-execute` on `benchmark/cases/execute/plan.md`, which adds a `remove` command. Checks: only
   the files in `expected.json` changed, the hidden acceptance tests in `cases/execute/acceptance/` pass, the
   execution log has a summary, and `HEAD` is still the scaffold commit. 4 checks in total. Each `node --test` run
   used for scoring is stopped after 300 s, and a stopped run fails its check.

The prompt suffix in each case folder tells the skill to run unattended.

---

## How to run

Commit the release changes first, so `skills/` is clean. Then:

```sh
node benchmark/run.mjs
```

Options: `--agent claude`, `--case critique|execute`, `--runs 3` (default), and `--plugin-src [dir]` to load
skills from another folder. Settings per agent live in `benchmark/config.json` (`enabled`, `model` as a full model
ID, `timeoutSeconds`).

When `skills/` has uncommitted changes or `--plugin-src` points elsewhere, results go to `[version]-dev/`, which is
gitignored. A workspace is deleted after an `ok` run and kept otherwise; its path is printed. The case output,
`git status`, the diff against the scaffold commit, any commits the agent made, and the raw CLI output of every
run are saved under `artifacts/` and `raw/`, both gitignored. When scoring fails, the run is recorded with
`score: null`. Commit only `runs.jsonl` and `summary.json`.

Run the tests with `node --test 'benchmark/*.test.mjs'`.

---

## How to compare

```sh
node benchmark/compare.mjs 3.1.1 3.2.0
```

It prints one Markdown table per case: medians with the min-max range, the percent change for time, total tokens,
cost and score, and the exit counts. A change is marked `~noise` when the two ranges overlap. Notes warn when the
model, the agent version or the benchmark itself changed, or when either side has fewer than 3 `ok` runs.

---

## Source probe

`--plugin-dir` loads the skills from the temporary copy even with the `plan@serbanghita` plugin installed and
enabled. Checked on 2026-12-09 with Claude Code 2.1.340: a marker line added only to the scratch copy of
`plan-critique` appeared as the first line of the run's `critique.md`.

---

## Cost and time

Baseline on 3.1.1, 2026-12-10, Claude Code 2.1.340, `claude-fable-5-2`, 3 runs per case, all `ok`:

1. `critique`: median 267 s (242 to 300), 2.03 USD (1.86 to 2.27), score 11/11 in every run.
2. `execute`: median 69 s (65 to 69), 0.89 USD (0.88 to 0.90), score 4/4 in every run.

One full run of `node benchmark/run.mjs` took about 17 minutes and cost 8.85 USD.

---

## Spread between runs

Three `ok` critique runs during calibration on 2026-12-09 (3.1.1, `claude-fable-5-2`). Spread is max minus min, as
a percent of the median:

1. Time: 247 to 318 s, 25%.
2. Total tokens: 523k to 755k, 36%.
3. Cost: 1.84 to 2.58 USD, 37%.
4. Turns: 19 to 32, 42%.

All three found all 8 defects. With this much spread, a change smaller than about a third of the median is within
noise at 3 runs. Keep 3 runs per case and decide on more after the first real comparison between two releases.

The key was widened once more after the baseline: one baseline critique named the existing-data defect as
"legacy" and "old tasks", which the key did not match. The three baseline critiques were re-scored from their saved
diffs with the widened key, and only `score` and `benchHash` changed in `runs.jsonl`. They were re-scored the same
way after the review of the benchmark pull request tightened two patterns and the scorer. No score changed.

A fourth calibration run ended in `error`: the API became unreachable after the critique was written. Such a run
counts in the exit totals and is left out of the time, token and cost figures.
