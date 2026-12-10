import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { run } from "../src/cli.js";

beforeEach(() => {
  process.env.TASKS_FILE = join(mkdtempSync(join(tmpdir(), "tasks-")), "tasks.json");
});

test("add prints the new task", () => {
  assert.deepEqual(run(["add", "buy milk"]), { code: 0, output: "Added 1: buy milk" });
});

test("list prints one line per task", () => {
  run(["add", "a"]);
  run(["add", "b"]);
  run(["done", "2"]);
  assert.deepEqual(run(["list"]), { code: 0, output: "[ ] 1 a\n[x] 2 b" });
});

test("list prints a message when there are no tasks", () => {
  assert.deepEqual(run(["list"]), { code: 0, output: "No tasks." });
});

test("done marks a task done", () => {
  run(["add", "a"]);
  assert.deepEqual(run(["done", "1"]), { code: 0, output: "Done 1: a" });
});

test("done reports an unknown id with exit code 1", () => {
  assert.deepEqual(run(["done", "7"]), { code: 1, output: "Error: no task with id 7" });
});

test("an unknown command prints usage with exit code 1", () => {
  const result = run(["fly"]);
  assert.equal(result.code, 1);
  assert.match(result.output, /^Usage:/);
});
