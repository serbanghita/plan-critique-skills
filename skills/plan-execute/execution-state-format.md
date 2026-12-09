The `plan-execute` skill writes execution state to `[plansFolder]/[selected-plan]/execution-state.json` using
this format.

```json
{
  "planTitle": "[title]",
  "totalSteps": 5,
  "currentStep": 2,
  "completedSteps": [0, 1],
  "skippedSteps": [],
  "failedStep": null,
  "startedAt": "2026-01-12T10:30:00Z",
  "lastUpdated": "2026-01-12T10:35:00Z",
  "stepStartedAt": "2026-01-12T10:35:00Z",
  "stepBaseline": {"head": "abc1234", "treeClean": true},
  "gitAvailable": true,
  "gitCommits": [
    {"step": 0, "hash": "abc1234"},
    {"step": 1, "hash": "def5678"}
  ]
}
```

`stepBaseline` is recorded when a step starts and the field is `null` or missing: on the first start, and on a new
attempt after a rollback. It is kept across retry and resume. It is set to `null` when the step completes, is
skipped or is rolled back, and when git is not available.
