# Project Standards

A small task list library (`src/tasks.js`, `src/store.js`) and CLI (`src/cli.js`).

1. No dependencies. Use only Node built-in modules; `package.json` has no `dependencies` or `devDependencies`.
2. ES modules only (`import` / `export`), no CommonJS.
3. Every exported function has a test in `test/`, run with `node --test`. Tests set `TASKS_FILE` to a file in
   `os.tmpdir()` so they never touch the working folder.
4. Errors a user can cause are thrown as `TaskError` from `src/tasks.js`; the CLI turns them into exit code 1.
5. No default exports.
