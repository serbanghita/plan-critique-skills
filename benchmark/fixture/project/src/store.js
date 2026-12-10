import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function tasksFile() {
  return process.env.TASKS_FILE || join(process.cwd(), ".tasks.json");
}

export function loadTasks() {
  const file = tasksFile();
  if (!existsSync(file)) {
    return [];
  }
  return JSON.parse(readFileSync(file, "utf8"));
}

export function saveTasks(tasks) {
  writeFileSync(tasksFile(), JSON.stringify(tasks, null, 2) + "\n");
}
