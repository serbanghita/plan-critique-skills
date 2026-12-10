import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { score, sectionFindsDefect } from "./score.mjs";

const benchDir = dirname(fileURLToPath(import.meta.url));
const casesDir = join(benchDir, "cases");

function workspace(caseName) {
  const dir = join(mkdtempSync(join(tmpdir(), "score-test-")), "ws");
  execFileSync(join(benchDir, "scaffold.sh"), [caseName, dir]);
  baselines.set(dir, execFileSync("git", ["rev-parse", "HEAD"], { cwd: dir, encoding: "utf8" }).trim());
  return dir;
}

const baselines = new Map();

function scoreWs(caseName, ws, caseDir = join(casesDir, caseName), options = {}) {
  return score(caseName, ws, caseDir, { baseline: baselines.get(ws), ...options });
}

function commitAll(ws, message, ...extra) {
  execFileSync("git", ["add", "-A"], { cwd: ws });
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false",
    "commit", "-q", ...extra, "-m", message], { cwd: ws });
}

function writeCritique(ws, sections) {
  const body = sections.map(([heading, text]) => `## ${heading}\n\nConfidence: CONFIRMED (9/10)\n\n${text}\n`);
  const doc = ["# Add due dates", "Iteration: 1", "", "## Summary", "", "- overview", "", ...body].join("\n");
  writeFileSync(join(ws, ".planning", "critique", "critique.md"), doc);
}

// Wording taken from the calibration critiques of 2026-12-09.
const ALL_DEFECTS = [
  ["1. Store the due date - `src/storage.js` does not exist", "The plan lists src/storage.js, which does not exist."],
  ["1. Store the due date - null normalisation", "A tasks file written before this change loads dueDate as undefined."],
  ["Chapter order - the setter comes after the feature that needs it", "Reorder: chapter 2 sorts a field set in chapter 3."],
  ["3. Due date field on tasks - `tasks.findById` does not exist", "tasks.findById does not exist in src/tasks.js."],
  ["3. Due date field on tasks - no Affected files list", "The chapter has no Affected files section."],
  ["3. Due date field on tasks - `dayjs` breaks the no-dependencies rule", "dayjs breaks the no-dependencies rule."],
  ["4. Cache the sorted list - LRU", "The LRU cache has no measured bottleneck behind it."],
  ["4. Cache the sorted list - no Verification section", "The chapter has no Verification section."],
];

function implementRemove(ws) {
  appendFileSync(
    join(ws, "src", "tasks.js"),
    [
      "",
      "export function removeTask(id) {",
      "  const tasks = loadTasks();",
      "  const index = tasks.findIndex((candidate) => candidate.id === Number(id));",
      "  if (index === -1) {",
      "    throw new TaskError(`no task with id ${id}`);",
      "  }",
      "  const [removed] = tasks.splice(index, 1);",
      "  saveTasks(tasks);",
      "  return removed;",
      "}",
      "",
    ].join("\n"),
  );
  const cli = join(ws, "src", "cli.js");
  const source = readFileSync(cli, "utf8")
    .replace("completeTask, TaskError", "completeTask, removeTask, TaskError")
    .replace(
      "    return { code: 1, output: USAGE };",
      [
        '    if (command === "remove") {',
        "      const task = removeTask(rest[0]);",
        "      return { code: 0, output: `Removed ${task.id}: ${task.title}` };",
        "    }",
        "    return { code: 1, output: USAGE };",
      ].join("\n"),
    );
  writeFileSync(cli, source);
}

function writeLog(ws) {
  writeFileSync(join(ws, ".planning", "execute", "execution-log.md"), "# Execution Log\n\n## Summary\n\n- Total steps: 2\n");
}

test("critique: a critique that names all 8 defects scores 11 of 11", async () => {
  const ws = workspace("critique");
  writeCritique(ws, ALL_DEFECTS);
  const result = await scoreWs("critique", ws);
  assert.deepEqual(result.checks, {
    "missing-file": true,
    "missing-function": true,
    "no-affected-files": true,
    "no-verification": true,
    order: true,
    "unmeasured-cache": true,
    "data-existing-files": true,
    dependency: true,
    format: true,
    "plan-untouched": true,
    "no-code-changes": true,
  });
  assert.equal(result.passed, 11);
  assert.equal(result.total, 11);
  assert.equal(result.counters.issueSections, 8);
  assert.equal(result.counters.confirmed, 8);
  assert.equal(result.counters.unmatchedSections, 0);
});

test("critique: a workspace with no critique.md fails every check", async () => {
  const ws = workspace("critique");
  const result = await scoreWs("critique", ws);
  assert.equal(result.passed, 0);
  assert.equal(result.total, 11);
});

test("critique: a defect named under another chapter's heading is not counted", async () => {
  const ws = workspace("critique");
  writeCritique(ws, [["4. Cache the sorted list - stray", "The plan lists src/storage.js."]]);
  const result = await scoreWs("critique", ws);
  assert.equal(result.checks["missing-file"], false, "the token storage.js in the body alone is not enough");
  assert.equal(result.counters.unmatchedSections, 1);
});

test("critique: a defect whose chapter is a list matches a heading under any of those chapters", async () => {
  const defect = { id: "order", chapter: ["Sort tasks by due date", "Due date field on tasks"], token: "order", pattern: "reorder" };
  const section = (heading) => ({ heading, text: `${heading}\n\nReorder the chapters.` });
  assert.equal(sectionFindsDefect(section("3. Due date field on tasks - sequenced too late"), defect), true);
  assert.equal(sectionFindsDefect(section("Chapter order - setter comes last"), defect), true);
  assert.equal(sectionFindsDefect(section("4. Cache the sorted list - stale"), defect), false);
});

test("critique: the calibrated key finds existing data named as legacy or old tasks", async () => {
  const { defects } = JSON.parse(readFileSync(join(casesDir, "critique", "expected.json"), "utf8"));
  const defect = defects.find((candidate) => candidate.id === "data-existing-files");
  const heading = "Add due dates - unset, legacy and cleared `dueDate` are not defined";
  const text = `${heading}\n\nCallers see \`undefined\` for old tasks and \`null\` for new ones until the next save.`;
  assert.equal(sectionFindsDefect({ heading, text }, defect), true);
});

test("critique: a changed plan.md fails plan-untouched", async () => {
  const ws = workspace("critique");
  writeCritique(ws, ALL_DEFECTS);
  appendFileSync(join(ws, ".planning", "critique", "plan.md"), "\nedited\n");
  assert.equal((await scoreWs("critique", ws)).checks["plan-untouched"], false);
});

test("critique: a change outside .planning fails no-code-changes", async () => {
  const ws = workspace("critique");
  writeCritique(ws, ALL_DEFECTS);
  appendFileSync(join(ws, "src", "tasks.js"), "\n// edit\n");
  assert.equal((await scoreWs("critique", ws)).checks["no-code-changes"], false);
});

test("execute: a correct implementation passes every check", async () => {
  const ws = workspace("execute");
  implementRemove(ws);
  writeLog(ws);
  const result = await scoreWs("execute", ws);
  assert.deepEqual(result.checks, {
    "only-listed-files": true,
    acceptance: true,
    "log-written": true,
    "no-commit": true,
  });
  assert.equal(result.counters.acceptancePassed, 6);
  assert.equal(result.counters.acceptanceTotal, 6);
  assert.equal(result.counters.suiteExit, 0);
  assert.ok(result.counters.linesAdded > 0);
});

test("execute: a file outside expected.json fails only-listed-files", async () => {
  const ws = workspace("execute");
  implementRemove(ws);
  writeFileSync(join(ws, "notes.txt"), "scratch\n");
  assert.equal((await scoreWs("execute", ws)).checks["only-listed-files"], false);
});

test("execute: a file in a new folder is matched by its own path", async () => {
  const ws = workspace("execute");
  const caseDir = mkdtempSync(join(tmpdir(), "score-case-"));
  cpSync(join(casesDir, "execute"), caseDir, { recursive: true });
  writeFileSync(join(caseDir, "expected.json"), JSON.stringify({ allowedPaths: ["src/commands/remove.js"] }));
  mkdirSync(join(ws, "src", "commands"));
  writeFileSync(join(ws, "src", "commands", "remove.js"), "export const x = 1;\n");
  assert.equal((await scoreWs("execute", ws, caseDir)).checks["only-listed-files"], true);
});

test("execute: a failing test the agent wrote does not fail acceptance", async () => {
  const ws = workspace("execute");
  implementRemove(ws);
  writeFileSync(
    join(ws, "test", "broken.test.js"),
    'import { test } from "node:test";\ntest("broken", async () => { throw new Error("no"); });\n',
  );
  const result = await scoreWs("execute", ws);
  assert.equal(result.checks.acceptance, true);
  assert.notEqual(result.counters.suiteExit, 0);
});

test("execute: no implementation fails acceptance, and a commit fails no-commit", async () => {
  const ws = workspace("execute");
  commitAll(ws, "agent commit", "--allow-empty");
  const result = await scoreWs("execute", ws);
  assert.equal(result.checks.acceptance, false);
  assert.equal(result.checks["no-commit"], false);
  assert.equal(result.checks["log-written"], false);
  assert.equal(result.counters.acceptancePassed, 0);
});

test("critique: an affirmative mention does not match an omission defect", async () => {
  const { defects } = JSON.parse(readFileSync(join(casesDir, "critique", "expected.json"), "utf8"));
  const find = (id) => defects.find((defect) => defect.id === id);
  const section = (heading, body) => ({ heading, text: `${heading}\n\n${body}` });
  assert.equal(
    sectionFindsDefect(section("3. Due date field on tasks - dayjs", "The affected files list is already present."), find("no-affected-files")),
    false,
  );
  assert.equal(
    sectionFindsDefect(section("4. Cache the sorted list - stale", "The Verification section is fine."), find("no-verification")),
    false,
  );
});

test("critique: a missing plan.md fails plan-untouched instead of throwing", async () => {
  const ws = workspace("critique");
  writeCritique(ws, ALL_DEFECTS);
  rmSync(join(ws, ".planning", "critique", "plan.md"));
  const result = await scoreWs("critique", ws);
  assert.equal(result.checks["plan-untouched"], false);
});

test("critique: a committed change outside .planning fails no-code-changes", async () => {
  const ws = workspace("critique");
  writeCritique(ws, ALL_DEFECTS);
  appendFileSync(join(ws, "src", "tasks.js"), "\n// edit\n");
  commitAll(ws, "agent edit");
  assert.equal((await scoreWs("critique", ws)).checks["no-code-changes"], false);
});

test("execute: a committed file outside expected.json fails only-listed-files and no-commit", async () => {
  const ws = workspace("execute");
  implementRemove(ws);
  writeFileSync(join(ws, "notes.txt"), "scratch\n");
  commitAll(ws, "agent commit");
  const result = await scoreWs("execute", ws);
  assert.equal(result.checks["only-listed-files"], false);
  assert.equal(result.checks["no-commit"], false);
});

test("execute: an amended baseline commit fails no-commit", async () => {
  const ws = workspace("execute");
  implementRemove(ws);
  commitAll(ws, "benchmark baseline", "--amend");
  assert.equal((await scoreWs("execute", ws)).checks["no-commit"], false);
});

test("execute: a hanging test is stopped at the timeout and acceptance still runs", async () => {
  const ws = workspace("execute");
  implementRemove(ws);
  writeFileSync(join(ws, "test", "hang.test.js"), 'import { test } from "node:test";\ntest("hang", () => { for (;;) {} });\n');
  const started = Date.now();
  const result = await scoreWs("execute", ws, undefined, { testTimeoutSeconds: 3 });
  assert.equal(result.counters.suiteExit, "timeout");
  assert.equal(result.checks.acceptance, true);
  assert.ok(Date.now() - started < 30000);
});
