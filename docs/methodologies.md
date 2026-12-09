# Methodologies

Rules this project borrows and where the skills implement them. No skill reads this file. `File` is relative to
`skills/`. `Phrase` is text that `grep -F` finds on one line of that file, with no double quote, backtick or
dollar sign.

## Rob Pike, Notes on Programming in C (1989)

| Rule | File | Phrase | Since |
| --- | --- | --- | --- |
| 5. Data dominates | `plan-create/plan-template.md` | `Data: [structures` | 3.1.0 |
| 5. Data dominates | `plan-critique/SKILL.md` | `written, kept and cleared` | 3.1.0 |
| 1 and 3. No unproven speed hack, n is small | `plan-critique/SKILL.md` | `no measured bottleneck` | 3.1.0 |
| 2. Measure | `plan-critique/SKILL.md` | `names the measurement` | 3.1.0 |
| 4. Simple beats fancy | `plan-create/plan-template.md` | `Simplest approach` | 3.1.0 |
| 4. Simple beats fancy | `plan-cycle/SKILL.md` | `smallest edit that resolves the finding` | 3.1.0 |
| 4. Simple beats fancy | `plan-critique/critique-format.md` | `simplest fix that resolves` | 3.1.0 |

## Test-driven development (Kent Beck, Test-Driven Development: By Example, 2002)

| Rule | File | Phrase | Since |
| --- | --- | --- | --- |
| Test first, see it fail | `plan-create/working-agreement.md` | `write the test first` | before 3.1.0 |
| Test first, see it fail | `plan-execute/SKILL.md` | `write the test for a step first` | before 3.1.0 |
| Never edit a test to pass | `plan-create/working-agreement.md` | `Never modify a test` | before 3.1.0 |
| Never edit a test to pass | `plan-execute/SKILL.md` | `Never modify an existing test` | before 3.1.0 |

## Adversarial review (project rule, no outside source)

| Rule | File | Phrase | Since |
| --- | --- | --- | --- |
| Try to refute each finding | `plan-create/working-agreement.md` | `When reviewing, be adversarial` | before 3.1.0 |
| Try to refute each finding | `plan-critique/SKILL.md` | `Be adversarial. Try to refute` | before 3.1.0 |
| Try to refute each finding | `plan-cycle/SKILL.md` | `Be adversarial in every iteration` | before 3.1.0 |
| Grade confidence | `plan-create/working-agreement.md` | `Grade confidence per claim` | before 3.1.0 |
| Grade confidence | `plan-critique/SKILL.md` | `Grade confidence per finding` | before 3.1.0 |
| Grade confidence | `plan-cycle/SKILL.md` | `Grade confidence per finding` | before 3.1.0 |
| Stop after two clean passes | `plan-create/working-agreement.md` | `two consecutive passes` | before 3.1.0 |
| Stop after two clean passes | `plan-critique/SKILL.md` | `two consecutive passes surface nothing new` | before 3.1.0 |
| Stop after two clean passes | `plan-cycle/SKILL.md` | `two consecutive clean iterations` | before 3.1.0 |
