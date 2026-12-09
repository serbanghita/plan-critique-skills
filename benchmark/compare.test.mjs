import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { summarize } from "./summary.mjs";
import { compare, loadSummary } from "./compare.mjs";

const benchDir = dirname(fileURLToPath(import.meta.url));

function record(overrides) {
  return {
    version: "1.0.0",
    gitSha: "abc1234",
    dirty: false,
    benchHash: "sha256:aaa",
    agent: "claude",
    agentVersion: "2.1.0",
    models: ["claude-fable-5-2"],
    case: "critique",
    run: 1,
    wallSeconds: 100,
    apiSeconds: 90,
    turns: 10,
    costUsd: 1,
    inputTokens: 10,
    outputTokens: 90,
    cacheReadTokens: 800,
    cacheWriteTokens: 100,
    deniedToolCalls: 0,
    exit: "ok",
    score: { passed: 8, total: 11, checks: { a: true, b: false } },
    ...overrides,
  };
}

function versionDir(root, version, records) {
  const dir = join(root, version);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "runs.jsonl"), records.map((r) => JSON.stringify(r)).join("\n") + "\n");
  return dir;
}

test("summarize: medians, ranges and exit counts; a timeout run does not move the token median", () => {
  const root = mkdtempSync(join(tmpdir(), "compare-"));
  const dir = versionDir(root, "1.0.0", [
    record({ run: 1, wallSeconds: 100, outputTokens: 90 }),
    record({ run: 2, wallSeconds: 120, outputTokens: 190 }),
    record({ run: 3, wallSeconds: 110, outputTokens: 290 }),
    record({ run: 4, exit: "timeout", wallSeconds: 1800, outputTokens: null, score: { passed: 2, total: 11, checks: { a: false, b: false } } }),
  ]);
  const summary = summarize(dir);
  assert.ok(existsSync(join(dir, "summary.json")));
  const [group] = summary.groups;
  assert.equal(group.runs, 4);
  assert.deepEqual(group.exits, { ok: 3, timeout: 1 });
  assert.deepEqual(group.metrics.wallSeconds, { median: 110, min: 100, max: 120 });
  assert.deepEqual(group.metrics.outputTokens, { median: 190, min: 90, max: 290 });
  assert.deepEqual(group.metrics.totalTokens, { median: 1100, min: 1000, max: 1200 });
  assert.deepEqual(group.score, { median: 8, min: 2, max: 8 });
  assert.deepEqual(group.checks, { a: 0.75, b: 0 });
  assert.deepEqual(group.models, ["claude-fable-5-2"]);
});

test("compare: percent change, ranges and the noise mark", () => {
  const a = summarize(versionDir(mkdtempSync(join(tmpdir(), "compare-")), "1.0.0", [
    record({ run: 1, wallSeconds: 100, costUsd: 1 }),
    record({ run: 2, wallSeconds: 100, costUsd: 1 }),
    record({ run: 3, wallSeconds: 100, costUsd: 1 }),
  ]));
  const b = summarize(versionDir(mkdtempSync(join(tmpdir(), "compare-")), "1.1.0", [
    record({ run: 1, wallSeconds: 150, costUsd: 0.9 }),
    record({ run: 2, wallSeconds: 150, costUsd: 1.1 }),
    record({ run: 3, wallSeconds: 150, costUsd: 1 }),
  ]));
  const output = compare(a, b);
  assert.match(output, /### critique/);
  assert.match(output, /100 \[100-100\] -> 150 \[150-150\] \(\+50%\)/, "time moved outside the noise");
  assert.match(output, /1 \[1-1\] -> 1 \[0\.9-1\.1\] \(0%\) ~noise/, "cost ranges overlap");
});

test("compare: model, agent version and benchHash changes are warned", () => {
  const a = summarize(versionDir(mkdtempSync(join(tmpdir(), "compare-")), "1.0.0", [record({})]));
  const b = summarize(versionDir(mkdtempSync(join(tmpdir(), "compare-")), "1.1.0", [
    record({ models: ["claude-opus-5-5"], agentVersion: "2.2.0", benchHash: "sha256:bbb" }),
  ]));
  const output = compare(a, b);
  assert.match(output, /model changed/);
  assert.match(output, /agent version changed/);
  assert.match(output, /benchmark changed/);
  assert.match(output, /fewer than 3 ok runs/);
});

test("compare: an agent present on one side only is printed with n/a", () => {
  const a = summarize(versionDir(mkdtempSync(join(tmpdir(), "compare-")), "1.0.0", [record({})]));
  const b = summarize(versionDir(mkdtempSync(join(tmpdir(), "compare-")), "1.1.0", [record({ agent: "codex" })]));
  const output = compare(a, b);
  assert.match(output, /\| claude \| .*n\/a/);
  assert.match(output, /\| codex \| n\/a/);
});

test("loadSummary: a missing or stale summary.json is rebuilt from runs.jsonl", () => {
  const root = mkdtempSync(join(tmpdir(), "compare-"));
  const dir = versionDir(root, "1.0.0", [record({})]);
  assert.equal(loadSummary(root, "1.0.0").groups[0].runs, 1);
  writeFileSync(join(dir, "runs.jsonl"), [record({}), record({ run: 2 })].map((r) => JSON.stringify(r)).join("\n"));
  const later = new Date(Date.now() + 5000);
  utimesSync(join(dir, "runs.jsonl"), later, later);
  assert.equal(loadSummary(root, "1.0.0").groups[0].runs, 2);
  assert.equal(JSON.parse(readFileSync(join(dir, "summary.json"), "utf8")).groups[0].runs, 2);
});

test("compare.mjs: a missing version exits 1 and lists the versions on disk", () => {
  const root = mkdtempSync(join(tmpdir(), "compare-"));
  versionDir(root, "1.0.0", [record({})]);
  const result = spawnSync(process.execPath, [join(benchDir, "compare.mjs"), "1.0.0", "9.9.9", "--results-dir", root], {
    encoding: "utf8",
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /9\.9\.9/);
  assert.match(result.stderr, /1\.0\.0/);
});
