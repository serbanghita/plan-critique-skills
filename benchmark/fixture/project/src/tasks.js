import { loadTasks, saveTasks } from "./store.js";

export class TaskError extends Error {
  constructor(message) {
    super(message);
    this.name = "TaskError";
  }
}

export function addTask(title) {
  const trimmed = String(title ?? "").trim();
  if (trimmed === "") {
    throw new TaskError("title must not be empty");
  }
  const tasks = loadTasks();
  const id = tasks.reduce((max, task) => Math.max(max, task.id), 0) + 1;
  const task = { id, title: trimmed, done: false };
  tasks.push(task);
  saveTasks(tasks);
  return task;
}

export function listTasks(filter = {}) {
  const tasks = loadTasks();
  if (filter.done === undefined) {
    return tasks;
  }
  return tasks.filter((task) => task.done === filter.done);
}

export function completeTask(id) {
  const tasks = loadTasks();
  const task = tasks.find((candidate) => candidate.id === Number(id));
  if (!task) {
    throw new TaskError(`no task with id ${id}`);
  }
  task.done = true;
  saveTasks(tasks);
  return task;
}
