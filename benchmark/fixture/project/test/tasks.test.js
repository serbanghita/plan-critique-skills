import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addTask, listTasks, completeTask, TaskError } from "../src/tasks.js";
import { tasksFile, loadTasks, saveTasks } from "../src/store.js";

beforeEach(() => {
  process.env.TASKS_FILE = join(mkdtempSync(join(tmpdir(), "tasks-")), "tasks.json");
});

test("tasksFile reads TASKS_FILE", () => {
  assert.equal(tasksFile(), process.env.TASKS_FILE);
});

test("tasksFile defaults to .tasks.json in the current folder", () => {
  delete process.env.TASKS_FILE;
  assert.equal(tasksFile(), join(process.cwd(), ".tasks.json"));
});

test("loadTasks returns an empty list when the file does not exist", () => {
  assert.deepEqual(loadTasks(), []);
});

test("saveTasks then loadTasks round-trips the list", () => {
  saveTasks([{ id: 1, title: "a", done: false }]);
  assert.deepEqual(loadTasks(), [{ id: 1, title: "a", done: false }]);
});

test("addTask stores a task with the next id", () => {
  assert.deepEqual(addTask("first"), { id: 1, title: "first", done: false });
  assert.deepEqual(addTask("second"), { id: 2, title: "second", done: false });
  assert.equal(loadTasks().length, 2);
});

test("addTask rejects an empty title", () => {
  assert.throws(() => addTask("  "), TaskError);
});

test("listTasks returns every task, or only open or done tasks", () => {
  addTask("a");
  addTask("b");
  completeTask(1);
  assert.equal(listTasks().length, 2);
  assert.deepEqual(listTasks({ done: false }).map((t) => t.id), [2]);
  assert.deepEqual(listTasks({ done: true }).map((t) => t.id), [1]);
});

test("completeTask marks the task done", () => {
  addTask("a");
  assert.equal(completeTask(1).done, true);
  assert.equal(loadTasks()[0].done, true);
});

test("completeTask throws TaskError for an unknown id", () => {
  assert.throws(() => completeTask(99), TaskError);
});
