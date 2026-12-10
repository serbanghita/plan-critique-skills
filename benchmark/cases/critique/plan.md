# Add due dates

Goal: Let users give a task a due date and see open tasks ordered by it, so the most urgent work comes first.
Non-goals: reminders, time zones, recurring tasks.
Data: each task in the tasks file gains an optional `dueDate` string in `YYYY-MM-DD` form.

## 1. Store the due date

Keep a task's due date in the tasks file next to its title.

- `saveTasks` writes `dueDate` for every task; tasks without a due date get `"dueDate": null`.
- `loadTasks` returns `dueDate` as stored.

Affected files:

- `src/storage.js` (modify)
- `test/tasks.test.js` (modify)

Verification:

- Add a round-trip test: save a task with `dueDate: "2027-01-31"`, load it back, compare.
- `node --test` exits 0.

## 2. Sort tasks by due date

Show open tasks ordered by due date, earliest first.

- `listTasks({ sortBy: "dueDate" })` sorts by `task.dueDate`; tasks without a due date go last.
- `node src/cli.js list --by-due` prints the sorted list.

Affected files:

- `src/tasks.js` (modify)
- `src/cli.js` (modify)
- `test/tasks.test.js` (modify)
- `test/cli.test.js` (modify)

Verification:

- Test that three tasks with due dates in mixed order come back earliest first, and a task with no due date
  comes last.
- `node --test` exits 0.

## 3. Due date field on tasks

Add `setDueDate(id, date)` so a task can be given a due date, and the `due` CLI command.

- `setDueDate(id, date)` looks the task up with `tasks.findById(id)`, parses `date` with `dayjs`, and stores it
  as `YYYY-MM-DD`.
- Add `dayjs` to `package.json` dependencies for date parsing and formatting.
- `node src/cli.js due 3 2027-01-31` sets the due date of task 3.
- An invalid date throws `TaskError`.

Verification:

- Test `setDueDate` with a valid date, an invalid date and an unknown id.
- `node --test` exits 0.

## 4. Cache the sorted list

Keep sorted results in memory so listing stays fast.

- Add an LRU cache of the last 50 `listTasks({ sortBy: "dueDate" })` results in `src/tasks.js`, keyed by the
  filter.
- Clear the cache whenever `saveTasks` runs.

Affected files:

- `src/tasks.js` (modify)
- `test/tasks.test.js` (modify)
