import { fileURLToPath } from "node:url";
import { addTask, listTasks, completeTask, TaskError } from "./tasks.js";

const USAGE = "Usage: node src/cli.js add <title> | list | done <id>";

export function run(args) {
  const [command, ...rest] = args;
  try {
    if (command === "add") {
      const task = addTask(rest.join(" "));
      return { code: 0, output: `Added ${task.id}: ${task.title}` };
    }
    if (command === "list") {
      const tasks = listTasks();
      if (tasks.length === 0) {
        return { code: 0, output: "No tasks." };
      }
      const lines = tasks.map((task) => `[${task.done ? "x" : " "}] ${task.id} ${task.title}`);
      return { code: 0, output: lines.join("\n") };
    }
    if (command === "done") {
      const task = completeTask(rest[0]);
      return { code: 0, output: `Done ${task.id}: ${task.title}` };
    }
    return { code: 1, output: USAGE };
  } catch (error) {
    if (error instanceof TaskError) {
      return { code: 1, output: `Error: ${error.message}` };
    }
    throw error;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const result = run(process.argv.slice(2));
  console.log(result.output);
  process.exitCode = result.code;
}
