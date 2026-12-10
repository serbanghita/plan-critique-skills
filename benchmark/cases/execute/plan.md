# Add a remove command

Goal: Let users delete a task by id, from the library and from the CLI.
Non-goals: undo, bulk delete, renumbering the remaining tasks.
Data: none. A removed task is dropped from the list in the tasks file; the ids of the other tasks do not change.

## 1. removeTask in the library

Add `removeTask(id)` to `src/tasks.js` so callers can delete a task.

- Signature: `export function removeTask(id)`; `id` may be a number or a numeric string, like `completeTask`.
- Behaviour: loads the tasks, removes the task with that id, saves the rest, returns the removed task.
- Unknown id: throws `TaskError` with the message `no task with id [id]`, and the file is not written.
- Other tasks keep their ids; the next `addTask` still uses the highest remaining id plus 1.

Affected files:

- `src/tasks.js` (modify)
- `test/tasks.test.js` (modify)

Verification:

- Add tests to `test/tasks.test.js` first: removing an existing task returns it and leaves the others; an
  unknown id throws `TaskError`. Confirm they fail, then implement.
- `node --test` exits 0.

## 2. remove command in the CLI

Add `remove <id>` to `src/cli.js` so the command line can delete a task.

- `node src/cli.js remove 2` prints `Removed 2: [title]` and exits 0.
- Unknown id: prints `Error: no task with id [id]` and exits 1, like `done`.
- Add `remove <id>` to the usage line.

Affected files:

- `src/cli.js` (modify)
- `test/cli.test.js` (modify)

Verification:

- Add tests to `test/cli.test.js` first: `run(["remove", "1"])` after adding a task, and `run(["remove", "9"])`
  with no such task. Confirm they fail, then implement.
- `node --test` exits 0.
