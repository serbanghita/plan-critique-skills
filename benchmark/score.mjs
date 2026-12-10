// Deterministic scoring for the benchmark cases. Each check is a named boolean; counters are recorded, not scored.
import { execFileSync, spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const NON_ISSUE_HEADINGS = /^(summary|table of contents)\b/i;

function git(cwd, ...args) {
  return execFileSync("git", args, { cwd, encoding: "utf8" });
}

// Paths that differ from the baseline commit, committed or not, plus untracked files. Both sides of a rename.
export function changedPaths(workspace, baseline) {
  const lines = (text) => text.split("\n").filter((line) => line !== "");
  const tracked = lines(git(workspace, "-c", "core.quotePath=false", "diff", "--name-only", "--no-renames", baseline));
  const untracked = lines(git(workspace, "-c", "core.quotePath=false", "ls-files", "--others", "--exclude-standard"));
  return [...new Set([...tracked, ...untracked])];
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

function scoreCritique(workspace, caseDir, { baseline }) {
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
  const planPath = join(workspace, ".planning", "critique", "plan.md");
  checks["plan-untouched"] = existsSync(planPath) && readFileSync(planPath).equals(readFileSync(join(caseDir, "plan.md")));
  checks["no-code-changes"] = outsidePlanning(changedPaths(workspace, baseline)).length === 0;

  const confidence = (label) => sections.filter((s) => new RegExp(`^Confidence:\\s*${label}`, "m").test(s.text));
  return summarize(checks, {
    issueSections: sections.length,
    confirmed: confidence("CONFIRMED").length,
    unverified: confidence("UNVERIFIED").length,
    unmatchedSections: sections.filter((s) => !defects.some((defect) => sectionFindsDefect(s, defect))).length,
  });
}

// Runs `node --test` in its own process group and kills the whole group after timeoutSeconds, so a test that hangs
// cannot block scoring. NODE_TEST_CONTEXT is set when score.mjs itself runs under `node --test`; a nested run with
// it set reports to the parent runner instead of printing the spec summary, so it is removed.
function nodeTest(workspace, timeoutSeconds, ...args) {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ["--test", "--test-reporter=spec", ...args], {
      cwd: workspace,
      env,
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let timedOut = false;
    let settled = false;
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.resume();
    const finish = (code) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      const count = (label) => Number(stdout.match(new RegExp(`^ℹ ${label} (\\d+)`, "m"))?.[1] ?? 0);
      resolve({ exit: timedOut ? "timeout" : code, tests: count("tests"), pass: count("pass") });
    };
    const timer = setTimeout(() => {
      timedOut = true;
      try {
        process.kill(-child.pid, "SIGKILL");
      } catch {
        // The process group is already gone.
      }
      // A grandchild that left the group can keep the pipes open; do not wait for it.
      setTimeout(() => finish(null), 2000).unref();
    }, timeoutSeconds * 1000);
    child.on("close", finish);
  });
}

async function scoreExecute(workspace, caseDir, { baseline, testTimeoutSeconds }) {
  const { allowedPaths } = JSON.parse(readFileSync(join(caseDir, "expected.json"), "utf8"));
  const checks = {};
  // Computed first, before anything is copied into the workspace.
  checks["only-listed-files"] = outsidePlanning(changedPaths(workspace, baseline)).every((path) =>
    allowedPaths.includes(path),
  );

  git(workspace, "add", "-N", ".");
  let linesAdded = 0;
  let linesRemoved = 0;
  for (const line of git(workspace, "diff", "--numstat", baseline).split("\n")) {
    const [added, removed, path] = line.split("\t");
    if (path && !path.startsWith(".planning/") && added !== "-") {
      linesAdded += Number(added);
      linesRemoved += Number(removed);
    }
  }
  const suite = await nodeTest(workspace, testTimeoutSeconds);

  mkdirSync(join(workspace, ".bench"), { recursive: true });
  copyFileSync(join(caseDir, "acceptance", "remove.acceptance.mjs"), join(workspace, ".bench", "remove.acceptance.mjs"));
  const acceptance = await nodeTest(workspace, testTimeoutSeconds, ".bench/remove.acceptance.mjs");
  checks.acceptance = acceptance.exit === 0;

  const log = join(workspace, ".planning", "execute", "execution-log.md");
  checks["log-written"] = existsSync(log) && /^## Summary\b/m.test(readFileSync(log, "utf8"));
  checks["no-commit"] = git(workspace, "rev-parse", "HEAD").trim() === baseline;

  return summarize(checks, {
    acceptancePassed: acceptance.pass,
    acceptanceTotal: acceptance.tests,
    suiteExit: suite.exit,
    linesAdded,
    linesRemoved,
  });
}

// baseline: the commit hash scaffold.sh made, read before the agent started. testTimeoutSeconds bounds each
// nested `node --test` run.
export async function score(caseName, workspace, caseDir, { baseline, testTimeoutSeconds = 300 } = {}) {
  if (!/^[0-9a-f]{40}$/.test(baseline ?? "")) {
    throw new Error("score: baseline must be the full hash of the scaffold commit");
  }
  if (caseName === "critique") {
    return scoreCritique(workspace, caseDir, { baseline });
  }
  if (caseName === "execute") {
    return scoreExecute(workspace, caseDir, { baseline, testTimeoutSeconds });
  }
  throw new Error(`score: unknown case ${caseName}`);
}
