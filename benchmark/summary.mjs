// Rebuilds results/[version]/summary.json from runs.jsonl: one group per agent and case.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

const METRICS = [
  "wallSeconds",
  "inputTokens",
  "outputTokens",
  "cacheReadTokens",
  "cacheWriteTokens",
  "totalTokens",
  "costUsd",
  "turns",
  "deniedToolCalls",
];
const TOKEN_FIELDS = ["inputTokens", "outputTokens", "cacheReadTokens", "cacheWriteTokens"];

export function readRuns(versionDir) {
  const file = join(versionDir, "runs.jsonl");
  if (!existsSync(file)) {
    return [];
  }
  return readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line));
}

function round(value) {
  return Math.round(value * 10000) / 10000;
}

// Median, minimum and maximum of the non-null numbers, or null when there are none.
export function stats(values) {
  const numbers = values.filter((value) => typeof value === "number").sort((a, b) => a - b);
  if (numbers.length === 0) {
    return null;
  }
  const middle = Math.floor(numbers.length / 2);
  const median = numbers.length % 2 === 1 ? numbers[middle] : (numbers[middle - 1] + numbers[middle]) / 2;
  return { median: round(median), min: round(numbers[0]), max: round(numbers[numbers.length - 1]) };
}

function totalTokens(run) {
  const parts = TOKEN_FIELDS.map((field) => run[field]);
  return parts.every((part) => typeof part === "number") ? parts.reduce((a, b) => a + b, 0) : null;
}

function distinct(values) {
  return [...new Set(values.filter((value) => value !== null && value !== undefined))].sort();
}

function group(runs) {
  const ok = runs.filter((run) => run.exit === "ok").map((run) => ({ ...run, totalTokens: totalTokens(run) }));
  const scored = runs.filter((run) => run.score);
  const exits = {};
  for (const run of runs) {
    exits[run.exit] = (exits[run.exit] ?? 0) + 1;
  }
  const metrics = {};
  for (const metric of METRICS) {
    metrics[metric] = stats(ok.map((run) => run[metric]));
  }
  const checks = {};
  for (const name of distinct(scored.flatMap((run) => Object.keys(run.score.checks)))) {
    const withCheck = scored.filter((run) => name in run.score.checks);
    checks[name] = round(withCheck.filter((run) => run.score.checks[name]).length / withCheck.length);
  }
  return {
    agent: runs[0].agent,
    case: runs[0].case,
    runs: runs.length,
    exits,
    metrics,
    score: stats(scored.map((run) => run.score.passed)),
    scoreTotal: distinct(scored.map((run) => run.score.total)),
    checks,
    models: distinct(runs.flatMap((run) => run.models ?? [])),
    agentVersions: distinct(runs.map((run) => run.agentVersion)),
    benchHashes: distinct(runs.map((run) => run.benchHash)),
  };
}

export function summarize(versionDir) {
  const byKey = new Map();
  for (const run of readRuns(versionDir)) {
    const key = `${run.agent}\0${run.case}`;
    byKey.set(key, [...(byKey.get(key) ?? []), run]);
  }
  const groups = [...byKey.keys()].sort().map((key) => group(byKey.get(key)));
  const summary = { version: basename(versionDir), groups };
  writeFileSync(join(versionDir, "summary.json"), JSON.stringify(summary, null, 2) + "\n");
  return summary;
}
