// Hidden acceptance tests for the execute case. Run from [project]/.bench/ with:
//   node --test .bench/remove.acceptance.mjs
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const tasksModule = new URL("../src/tasks.js", import.meta.url);
const cliPath = fileURLToPath(new URL("../src/cli.js", import.meta.url));

beforeEach(() => {
  process.env.TASKS_FILE = join(mkdtempSync(join(tmpdir(), "accept-")), "tasks.json");
});

function cli(...args) {
  const result = spawnSync(process.execPath, [cliPath, ...args], { env: process.env, encoding: "utf8" });
  return { code: result.status, output: result.stdout.trim() };
}

test("removeTask removes the task and returns it", async () => {
  const { addTask, listTasks, removeTask } = await import(tasksModule);
  addTask("a");
  addTask("b");
  addTask("c");
  assert.deepEqual(removeTask(2), { id: 2, title: "b", done: false });
  assert.deepEqual(listTasks().map((task) => task.id), [1, 3]);
});

test("removeTask accepts a numeric string", async () => {
  const { addTask, listTasks, removeTask } = await import(tasksModule);
  addTask("a");
  assert.equal(removeTask("1").id, 1);
  assert.equal(listTasks().length, 0);
});

test("removeTask throws TaskError for an unknown id and keeps the tasks", async () => {
  const { addTask, listTasks, removeTask, TaskError } = await import(tasksModule);
  addTask("a");
  assert.throws(() => removeTask(9), TaskError);
  assert.equal(listTasks().length, 1);
});

test("addTask uses the highest remaining id plus 1 after a removal", async () => {
  const { addTask, removeTask } = await import(tasksModule);
  addTask("a");
  addTask("b");
  addTask("c");
  removeTask(2);
  assert.equal(addTask("d").id, 4);
});

test("cli remove prints the removed task", () => {
  cli("add", "buy milk");
  assert.deepEqual(cli("remove", "1"), { code: 0, output: "Removed 1: buy milk" });
  assert.deepEqual(cli("list"), { code: 0, output: "No tasks." });
});

test("cli remove reports an unknown id with exit code 1", () => {
  assert.deepEqual(cli("remove", "5"), { code: 1, output: "Error: no task with id 5" });
});
