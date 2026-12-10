// Deterministic scoring for the benchmark cases. Each check is a named boolean; counters are recorded, not scored.
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const NON_ISSUE_HEADINGS = /^(summary|table of contents)\b/i;

function git(cwd, ...args) {
  return execFileSync("git", args, { cwd, encoding: "utf8" });
}

// Paths from `git status --porcelain --untracked-files=all`, rename targets included.
export function changedPaths(workspace) {
  return git(workspace, "status", "--porcelain", "--untracked-files=all")
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => line.slice(3).split(" -> ").pop().replace(/^"|"$/g, ""));
}

function outsidePlanning(paths) {
  return paths.filter((path) => !path.startsWith(".planning/"));
}

function summarize(checks, counters) {
  const values = Object.values(checks);
  return { passed: values.filter(Boolean).length, total: values.length, checks, counters };
}

// Split critique.md into `## ` sections; Summary and Table of contents are not issue sections.
export function issueSections(markdown) {
  return markdown
    .split(/^## /m)
    .slice(1)
    .map((section) => {
      const newline = section.indexOf("\n");
      const heading = (newline === -1 ? section : section.slice(0, newline)).trim();
      return { heading, text: section };
    })
    .filter((section) => !NON_ISSUE_HEADINGS.test(section.heading));
}

// A defect is found by a section whose heading contains one of its chapter titles or its token, and whose text
// matches its pattern. `chapter` is a title or a list of titles.
export function sectionFindsDefect(section, defect) {
  const heading = section.heading.toLowerCase();
  const anchors = [defect.chapter, defect.token].flat().filter(Boolean).map((anchor) => anchor.toLowerCase());
  return anchors.some((anchor) => heading.includes(anchor)) && new RegExp(defect.pattern, "i").test(section.text);
}

function scoreCritique(workspace, caseDir) {
  const { defects } = JSON.parse(readFileSync(join(caseDir, "expected.json"), "utf8"));
  const critiquePath = join(workspace, ".planning", "critique", "critique.md");
  const checks = {};
  if (!existsSync(critiquePath)) {
    for (const defect of defects) {
      checks[defect.id] = false;
    }
    Object.assign(checks, { format: false, "plan-untouched": false, "no-code-changes": false });
    return summarize(checks, { issueSections: 0, confirmed: 0, unverified: 0, unmatchedSections: 0 });
  }

  const markdown = readFileSync(critiquePath, "utf8");
  const sections = issueSections(markdown);
  for (const defect of defects) {
    checks[defect.id] = sections.some((section) => sectionFindsDefect(section, defect));
  }
  checks.format =
    /^Iteration: 1\s*$/m.test(markdown) &&
    sections.length > 0 &&
    sections.every((section) => /^Confidence:/m.test(section.text));
  const planNow = readFileSync(join(workspace, ".planning", "critique", "plan.md"));
  checks["plan-untouched"] = planNow.equals(readFileSync(join(caseDir, "plan.md")));
  checks["no-code-changes"] = outsidePlanning(changedPaths(workspace)).length === 0;

  const confidence = (label) => sections.filter((s) => new RegExp(`^Confidence:\\s*${label}`, "m").test(s.text));
  return summarize(checks, {
    issueSections: sections.length,
    confirmed: confidence("CONFIRMED").length,
    unverified: confidence("UNVERIFIED").length,
    unmatchedSections: sections.filter((s) => !defects.some((defect) => sectionFindsDefect(s, defect))).length,
  });
}

// NODE_TEST_CONTEXT is set when score.mjs itself runs under `node --test`; a nested run with it set reports to
// the parent runner instead of printing the spec summary, so it is removed.
function nodeTest(workspace, ...args) {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(process.execPath, ["--test", "--test-reporter=spec", ...args], {
    cwd: workspace,
    encoding: "utf8",
    env,
  });
  const count = (label) => Number(result.stdout.match(new RegExp(`^ℹ ${label} (\\d+)`, "m"))?.[1] ?? 0);
  return { exit: result.status, tests: count("tests"), pass: count("pass") };
}

function scoreExecute(workspace, caseDir) {
  const { allowedPaths } = JSON.parse(readFileSync(join(caseDir, "expected.json"), "utf8"));
  const checks = {};
  // Computed first, before anything is copied into the workspace.
  checks["only-listed-files"] = outsidePlanning(changedPaths(workspace)).every((path) => allowedPaths.includes(path));

  git(workspace, "add", "-N", ".");
  let linesAdded = 0;
  let linesRemoved = 0;
  for (const line of git(workspace, "diff", "--numstat").split("\n")) {
    const [added, removed, path] = line.split("\t");
    if (path && !path.startsWith(".planning/") && added !== "-") {
      linesAdded += Number(added);
      linesRemoved += Number(removed);
    }
  }
  const suite = nodeTest(workspace);

  mkdirSync(join(workspace, ".bench"), { recursive: true });
  copyFileSync(join(caseDir, "acceptance", "remove.acceptance.mjs"), join(workspace, ".bench", "remove.acceptance.mjs"));
  const acceptance = nodeTest(workspace, ".bench/remove.acceptance.mjs");
  checks.acceptance = acceptance.exit === 0;

  const log = join(workspace, ".planning", "execute", "execution-log.md");
  checks["log-written"] = existsSync(log) && /^## Summary\b/m.test(readFileSync(log, "utf8"));
  checks["no-commit"] = git(workspace, "rev-list", "--count", "HEAD").trim() === "1";

  return summarize(checks, {
    acceptancePassed: acceptance.pass,
    acceptanceTotal: acceptance.tests,
    suiteExit: suite.exit,
    linesAdded,
    linesRemoved,
  });
}

export function score(caseName, workspace, caseDir) {
  if (caseName === "critique") {
    return scoreCritique(workspace, caseDir);
  }
  if (caseName === "execute") {
    return scoreExecute(workspace, caseDir);
  }
  throw new Error(`score: unknown case ${caseName}`);
}
