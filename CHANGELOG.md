# Changelog

All notable changes to this project will be documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- A release benchmark in `benchmark/`. It runs `plan-critique` and `plan-execute` headless on a fixed project,
  scores the result against a fixed answer key, and records time, tokens and cost per run in
  `benchmark/results/[version]/`. `node benchmark/compare.mjs [old] [new]` prints the change between two
  releases. Running it is now a release step. See `docs/benchmark.md`.

## [3.1.1] - 2026-12-09

### Changed
- `plan-critique` and `plan-cycle` use `model: inherit` instead of `model: opus`, so a review runs on the model
  the session uses. Pinning `opus` no longer meant the top model and moved Fable sessions down to Opus. Select a
  high-capability model with `/model` before running either skill. `effort: high` is unchanged.

## [3.1.0] - 2026-12-09

### Added
- The `plan.md` template has a `Data:` line after `Non-goals:`. A plan names the structures, schemas, file formats
  or stored state it adds or changes before its chapters, and for stored state says when each value is written,
  kept and cleared.
- `plan-critique` checks three more things, each only when it applies. `Scope` flags optimisation, caching or
  added machinery with no measured bottleneck or stated problem size behind it. `Testability` asks a chapter that
  claims a performance gain to name the measurement, the baseline and the target. A new `Data` criterion asks for
  the description and lifecycle of any data the plan changes. The suggested solution is the simplest fix.
- `plan-cycle` drafts the simplest design that meets the requirement, through a fourth rule of writing in
  `plan-template.md`, and writes the smallest edit that resolves a finding when it merges.
- `docs/methodologies.md` lists each rule borrowed from an outside methodology with the file and phrase that
  implement it: these rules, test-driven development and adversarial review. No skill reads it, so it adds no
  tokens to a run.

The data, measurement and simplicity rules come from Rob Pike, "Notes on Programming in C" (1989).

## [3.0.2] - 2026-12-07

### Changed
- `plan-critique`, `plan-cycle` and `plan-execute` warn and continue when the project has no instructions file,
  so a plan can run in a new or empty project folder. `plan-critique` and `plan-cycle` no longer stop. The
  critique skips its Standards check and says so in the Summary, and the README lists the file as recommended.
- `plan-cycle` allowed-tools no longer grant bare `Bash`. They list the same narrow patterns as `plan-critique`
  plus `Bash(date:*)`. On Claude Code a verification command now follows your own permission settings and may
  prompt once. Fixed rule 7 now says to run only commands that read and the verification commands it requires.
- Added a Trust section to the README: plans are acted on as your instructions.

### Fixed
- `plan-execute` "Rollback step" no longer reverts the last commit, which was the previous step or your own
  commit when a step failed. It records a baseline when each step starts and rolls back the failed step with
  `git stash`, only when the tree was clean at that point. The stash hash goes in the execution log, and a
  failure of the final suite run offers only fix or stop.
- Corrected the 2.6.1 note that `plan-cycle` needed `Bash` to run a verification command. In Claude Code,
  `allowed-tools` pre-approves the listed tools and does not block the others.

## [3.0.1] - 2026-11-20

### Added
- Added agent logos to the README compatibility section for Codex, Claude Code, Gemini CLI / Antigravity, and
  GitHub Copilot CLI.

## [3.0.0] - 2026-11-18

### Changed
- Consolidated Claude Code, Agy (Gemini CLI / Antigravity), and GitHub Copilot CLI onto a single canonical
  `skills/` directory (`plan-create`, `plan-critique`, `plan-cycle`, `plan-execute`, `plan-archive`).
- Unified runtime config resolution (active agent first with cross-fallback), project instructions lookup (native
  file first, then `AGENTS.md` and `CLAUDE.md`), cross-platform session tracking (`COPILOT_AGENT_SESSION_ID` with
  7-day non-PID cleanup vs `$PPID` with numeric-PID `kill -0`), and LSP/diagnostics fallbacks inside `skills/`.
- Simplified `README.md` around a single `git clone`, global loading from `skills/` (zero copy-paste), and
  `git pull` + `/skills reload` (or session restart / `/reload-plugins` in Claude Code). Moved per-project and
  Marketplace/Plugin instructions into `docs/claude-code.md`, `docs/agy.md`, and `docs/copilot.md`.
- Updated `.github/plugin/plugin.json`, `.github/plugin/marketplace.json`, `scripts/validate-copilot-skills.sh`,
  and `CLAUDE.md` to reference `skills/`.

### Removed
- Removed duplicate `.gemini/skills/` and `.github/skills/` trees.

### Breaking Changes
- Skill folders renamed from `skills/{create,critique,cycle,execute,archive}` to `skills/plan-*`; existing
  `.gemini/skills` or `.github/skills` symlinks/configs must be repointed to `skills/`.
- Claude Code Marketplace plugin commands changed from `/plan:create`..`/plan:archive` to
  `/plan:plan-create`..`/plan:plan-archive`, and manual/symlinked Claude Code commands changed from
  `/create`..`/archive` to `/plan-create`..`/plan-archive`.

## [2.7.0] - 2026-11-18

### Added
- Authoring persona (Staff Engineer paired with a Technical Editor) and RFC/BLUF writing rules in `plan-template.md`
  for LLM-drafted plans, with top-level `Goal`/`Non-goals` placeholders, numbered chapters (`## 1. [Title]`),
  subchapter constraints, and `(create | modify | delete)` file action tags across `skills/`, `.gemini/skills/`,
  and `.github/skills/`.
- Six-factor, three-band (`1-3`, `4-7`, `8-10`) `Grading findings` rating table in `critique` / `plan-critique`
  (`Confidence`, `Priority`, `Complexity`, `Blast radius`, `Ambiguity`, `Verification`) and matching 1-10 score
  fields in `critique-format.md`.

### Changed
- Moved `working-agreement.md` into `skills/create/working-agreement.md` and updated skill and documentation paths,
  with explicit `DO NOT assume anything` guidance in the planning rules.
- Removed estimated time from the `Complexity` grading definition (`model + effort` only).
- Updated `create` skill wording and confirmation output to guide manual and LLM-assisted plan creation.

## [2.6.1] - 2026-09-07

### Fixed
- `cycle` now verifies what it merges. A suggested solution is treated as a claim: the command is run before it
  is written into a `Verification` section, every line reference in the edit is checked against the file it
  names, and a line range or index is never carried into the plan when the chapter will move the lines it points
  at. An edit that does not survive the check is put to the user instead of merged. Found by running the skill on
  a real plan, where two consecutive iterations were spent repairing commands the previous merge had introduced.
- All five skills treat a `plansFolder` set to an empty string as not configured. `create` and `cycle` prompt for
  a folder, and `critique`, `execute` and `archive` report that none is configured, instead of resolving paths
  against an empty base.

### Changed
- `cycle` allowed-tools now grant `Bash`, needed to run a verification command before merging it. The phase stays
  read-only by rule: it never builds, installs, migrates, commits, or writes anywhere outside the plan folder.

## [2.6.0] - 2026-09-07

### Added
- New `cycle` skill (`/plan:cycle`, `/plan-cycle`) that runs the whole planning loop in one pass: it drafts
  `plan.md` only when the plan is empty or still the unedited template, critiques and merges the findings up to
  `cycleIterations` times (default 3, range 1 to 5), stops early when an iteration finds nothing new, and always
  stops at an approval gate without executing anything. Added to the Claude Code, Antigravity and Copilot skill
  trees.
- `cycle` merges on its own only the changes that are obvious. An ambiguous finding, one that touches a
  requirement the user wrote, one that changes the scope or the intent of a chapter, or two findings that pull in
  different directions are put to the user as a question before anything is written to `plan.md`.
- `cycle-log.md`, written by the `cycle` skill, recording per iteration which findings were merged into the plan,
  which were put to the user with the answer received, and which were skipped with the reason. Merging is never
  silent and a change is never guessed.
- Optional `cycleIterations` setting in `plan-critique-config.json`, read only by the `cycle` skill.
- Working agreement planning rule 4: a change to `plan.md` is never made on an assumption. When the change is
  not obvious, or there is any doubt about what the user meant, ask before writing it.
- `critique` fixed rule 4: `plan.md` line numbers may be cited only from the copy read in the current run, and
  every line reference must be checked against the text it describes before the critique is written. Merging a
  critique into the plan shifts every line below the merge point, so numbers carried over from an earlier
  iteration are wrong. Added to the Claude Code, Antigravity and Copilot skill trees.

## [2.5.1] - 2026-08-08

### Added
- A GitHub Actions workflow that validates Copilot marketplace and manual skill discovery.

### Fixed
- Ignore local plan session files in `.planning/.sessions/`.
- Reflowed all agent skill Markdown files to the 120-column limit.

## [2.5.0] - 2026-08-08

### Added
- Dedicated agent documentation sub-guides in `docs/`: `docs/claude-code.md`, `docs/agy.md`, and `docs/copilot.md`.
- Multi-agent support across Claude Code, Agy (Gemini CLI / Antigravity), and GitHub Copilot CLI.
- Config resolution for Agy/Gemini to read `.gemini/plan-critique-config.json` with fallback to
  `.claude/plan-critique-config.json`.
- Project instructions file support for `GEMINI.md` alongside `CLAUDE.md`, `AGENTS.md`, and
  `.github/copilot-instructions.md`.

### Changed
- Renamed project to `plan-critique-skills` (https://github.com/serbanghita/plan-critique-skills).
- Updated plugin manifests in `.claude-plugin/` and `.github/plugin/` with new repository URLs.
- Updated skill version banner to `v2.5.0` across all agent skills.
- Overhauled `README.md` with per-agent installation subsections and compatibility matrix.

## [2.4.0] - 2026-08-05

### Changed
- `critique` now requires code intelligence for code verification. Step 10 detects the project languages and
  probes the language server with a go-to-definition or hover request before the critique starts. When it
  responds, it must be used for all symbol verification and Grep may not be substituted for checks it can
  answer.
- When no LSP support is found, `critique` suggests enabling it before falling back: on Claude Code and
  Antigravity, install the LSP plugin for the detected language (for example `typescript-lsp` or `php-lsp`
  from claude-plugins-official); on Copilot CLI, configure a language server with the `/lsp` command. Both
  also point to an LSP setup skill such as github/awesome-copilot `skills/lsp-setup`. The critique then
  proceeds on the Grep fallback without blocking.
- The critique Summary now records when LSP was unavailable, so the user knows symbol verification relied on
  the Grep fallback.
- Updated the README costs section with token figures measured at v2.2.0 and a note on the shared
  `skills/create/working-agreement.md` cost.

## [2.3.0] - 2026-07-30

### Added
- GitHub Copilot CLI support. The skills are mirrored to `.github/skills/` as `plan-create`, `plan-critique`,
  `plan-execute` and `plan-archive`, invoked as `/plan-create`, `/plan-critique`, `/plan-execute` and
  `/plan-archive`.
- A Copilot plugin manifest at `.github/plugin/plugin.json` and a Copilot marketplace manifest at
  `.github/plugin/marketplace.json`, so the repository can be added with
  `copilot plugin marketplace add serbanghita/claude-code-plan-critique` and installed with
  `copilot plugin install plan@serbanghita`.

### Changed
- The Copilot skills carry the `name` and `description` frontmatter fields required by the Copilot skill format,
  and drop the Claude specific `allowed-tools`, `argument-hint`, `model` and `effort` fields.
- The Copilot skills track the current plan with the `COPILOT_AGENT_SESSION_ID` environment variable instead of
  the process id, and clear session files that have not been modified in the last 7 days. This removes the
  dependency on `echo $PPID` and `kill -0`, which do not work on Windows.
- The Copilot skills read `plansFolder` from `.copilot/plan-critique-config.json` and fall back to
  `.claude/plan-critique-config.json`, so a project already using the Claude Code plugin keeps the same plans
  folder.
- The Copilot skills read project standards from `.github/copilot-instructions.md`, `AGENTS.md` or `CLAUDE.md`,
  and use the built-in language server integration instead of the Claude LSP plugins.

## [2.2.0] - 2026-07-28

### Added
- A `skills/create/working-agreement.md` at the repository root holding standing rules for planning, verification, tests,
  context, output style and git. It is the single canonical copy of the rule text.
- `create`, `critique` and `execute` each open with a `Fixed rules` block that reads the working agreement and
  lists the rules binding that phase. The rules override any conflicting step in the skill body.
- `create` writes a plan template with required `Affected files` and `Verification` sections in every chapter.
- `critique` records `Confidence` (CONFIRMED or UNVERIFIED) and `Evidence` on every issue in `critique.md`, and
  raises a finding when a plan chapter omits its affected files or its verification approach.
- `execute` detects test infrastructure before running any step. Where a suite exists, tests-first is binding
  and a step is not marked COMPLETED until the suite passes. Where none exists, steps are reported as unverified
  rather than done. The execution log gains a `Tests` line per step and a `Verified by tests` summary count.

### Changed
- Manual install now also copies `skills/create/working-agreement.md` into `.claude/` so the skills can resolve it.

## [2.1.0] - 2026-07-28

### Added
- Made the repository Antigravity (`agy`) compatible by mirroring skills to `.gemini/skills/` with the `plan:` prefix format. This enables usage of `/plan:create`, `/plan:critique`, `/plan:execute`, and `/plan:archive` in the Antigravity CLI.

## [2.0.1] - 2026-05-27

### Fixed
- Added a `description` to `marketplace.json`, clearing the `claude plugin validate` warning and
  helping users understand what the marketplace offers.

## [2.0.0] - 2026-05-27

### Changed
- BREAKING: migrated from slash commands to the Skills format. The four commands now live as skills
  under `skills/create`, `skills/critique`, `skills/execute`, and `skills/archive`.
- BREAKING: the plugin is renamed from `plan-critique` to `plan`. Install with
  `/plugin install plan@serbanghita`. Marketplace users invoke the namespaced `/plan:create`,
  `/plan:critique`, `/plan:execute`, `/plan:archive`; manual installs use the bare `/create`,
  `/critique`, `/execute`, `/archive`.
- BREAKING: manual install now copies `skills/*` into `.claude/skills/` (previously `.claude/commands/`).
  Delete any old `.claude/commands/plan-*.md` files from prior manual installs.
- Large format blocks were extracted into per-skill supporting files (`plan-template.md`,
  `critique-format.md`, `execution-log-format.md`, `execution-state-format.md`, `archive-info-format.md`)
  and linked from each `SKILL.md`, loaded on demand for leaner skill bodies.
- Removed the now-unused `commands` array from `plugin.json`; skills are auto-discovered from `skills/`.

## [1.4.0] - 2026-05-26

### Added
- `/plan-create` accepts the plan name as an inline argument, e.g. `/plan-create Add User Authentication`.
  When a name is passed it is used directly; otherwise the command prompts for one as before. Added an
  `argument-hint` so the expected `[plan name]` shows in autocomplete.

## [1.3.0] - 2026-05-26

### Added
- Marketplace installation: added `.claude-plugin/marketplace.json` and a "Marketplace installation
  (recommended)" section in the README, enabling install via `/plugin install plan-critique@serbanghita`.
- `/plan-critique` now pins `model: opus` and `effort: high` via frontmatter, so reviews always run on the
  top model with deep reasoning. This replaces prose directives ("Think hard", "Always use the top model")
  that had no effect on model or reasoning selection.
- `LSP` added to `/plan-critique` allowed-tools so the go-to-definition and find-references steps the command
  already describes can run without a permission prompt.

### Changed
- `/plan-execute` and `/plan-archive` now set `disable-model-invocation: true`. These stateful commands run
  only when the user invokes them and are never auto-triggered by the model.
- `/plan-execute` allowed-tools cleaned up: removed redundant scoped `Bash(...)` entries already covered by
  the broad `Bash` permission that plan execution requires.
- Raised `minClaudeCodeVersion` to `2.1.0`, the baseline for the command/skill frontmatter features the plugin
  now relies on (`model`/`effort`, `disable-model-invocation`).

## [1.2.0] - 2026-03-26

### Added
- Critique context: `/plan-execute` now reads `critique.md` as supplementary context during execution,
  carrying forward implementation hints, risk warnings, and alternative approaches from the critique phase.
- Plan readiness check: warns if a plan has not been critiqued before execution, with option to proceed.
- Git integration: per-step commits with rollback capability. After each step, offers to commit changes
  with a `plan-execute:` prefixed message. Tracks commit hashes in execution state for `git revert`.
- Post-step verification: runs `mcp__ide__getDiagnostics` on modified files after each step to catch
  new errors early. Advisory only, does not block execution.
- Error recovery options: on failure, presents four choices instead of just stopping: fix and retry,
  skip step, rollback via git revert, or stop execution.
- CLAUDE.md context: reads project standards at the start of execution and enforces compliance.
- Dependency graph: step presentation now shows inferred dependencies between steps and estimated
  file impact per step, with option for the user to reorder before execution begins.
- Supporting file classification: supporting files are classified by type and purpose, presented to
  the user for confirmation before execution.
- Step-level timing and file tracking in execution log.
- Context window warning for plans exceeding 10 steps.

### Changed
- Resume flow: on resume, verifies git state matches execution state. On restart, explicitly
  overwrites execution-log.md and notes the restart.
- Execution state format: added `skippedSteps`, `stepStartedAt`, `gitAvailable`, and `gitCommits`
  fields to `execution-state.json`.
- Execution log format: added `Duration` and `Files changed` fields per step, `Git commits` in
  summary. Failed steps now include verbatim error output.

## [1.1.0] - 2026-02-16

### Changed
- Session plan auto-selection: `/plan-critique`, `/plan-execute`, and `/plan-archive` now auto-select the current
  session plan instead of prompting every time. Plan selection prompt only appears when no session plan exists and
  multiple plans are available.

## [1.0.1] - 2026-02-09

### Changed
- Moved canonical version from VERSION file to `.claude-plugin/plugin.json`
- Hardcoded version in `/plan-create` banner to avoid reading files at runtime
- Removed unused `currentPlan` field from config file

### Removed
- VERSION file (replaced by plugin.json version field)

## [1.0.0] - 2026-02-08

### Added
- VERSION file for tracking releases
- Banner displayed at the start of `/plan-create` showing the current version
- CHANGELOG.md for documenting changes
- Versioning and release process documented in CLAUDE.md

### Changed
- Simplified the proposed ASCII banner to a plain-text box that fits 80-column terminals

## Pre-release history

Changes prior to the 1.0.0 release, grouped from the commit log.

### 2026-02-04

- Architectural changes mentioned in CLAUDE.md after plan execution (9dc4a7e)
- Improved README structure (a651ae3)

### 2026-01-14

- Critique command updated to the format of Claude Code official commands (a072042)
- All commands updated to follow the latest project standards (dda5f36)
- Fixed the install command (2314f68)
- Clarified plan naming rules (b4b66a2)
- Added line number references to the critique step (21880a9)

### 2026-01-13

- Added more clarity to critique and plan creation (5e6004d)
- Plan creation now forces the user to provide a custom plan name (72945be)
- Added "How it works" documentation (d99a75a)
- Improvements in clarity across commands (399e78b)
- Plan and Critique formatting refinements (5e6e102)

### 2026-01-12

- Initial release of claude-code-plan-critique (e42caad)
- Plugin packaging and publish setup (66eccdd)
- Installation process via git clone (0cda021, da14e61, bd0257d, a0e4e06)
