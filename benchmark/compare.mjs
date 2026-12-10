// Prints the difference between two benchmark releases as Markdown tables, one per case.
// Usage: node benchmark/compare.mjs <old version> <new version> [--results-dir dir]
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { summarize } from "./summary.mjs";

const benchDir = dirname(fileURLToPath(import.meta.url));

// Reads summary.json, rebuilding it when it is missing or older than runs.jsonl.
export function loadSummary(resultsDir, version) {
  const dir = join(resultsDir, version);
  const runs = join(dir, "runs.jsonl");
  if (!existsSync(runs)) {
    const error = new Error(`No results for ${version}.`);
    error.code = "NO_VERSION";
    throw error;
  }
  const summaryFile = join(dir, "summary.json");
  if (!existsSync(summaryFile) || statSync(summaryFile).mtimeMs < statSync(runs).mtimeMs) {
    return summarize(dir);
  }
  return JSON.parse(readFileSync(summaryFile, "utf8"));
}

function number(value) {
  return String(Math.round(value * 100) / 100);
}

function cell(a, b) {
  const side = (s) => (s ? `${number(s.median)} [${number(s.min)}-${number(s.max)}]` : "n/a");
  let text = `${side(a)} -> ${side(b)}`;
  if (a && b) {
    if (a.median !== 0) {
      const change = Math.round(((b.median - a.median) / a.median) * 100);
      text += ` (${change > 0 ? "+" : ""}${change}%)`;
    }
    if (a.min <= b.max && b.min <= a.max) {
      text += " ~noise";
    }
  }
  return text;
}

function exits(group) {
  if (!group) {
    return "n/a";
  }
  return Object.entries(group.exits)
    .sort()
    .map(([exit, count]) => `${exit} ${count}`)
    .join(", ");
}

function differs(a, b, field) {
  return JSON.stringify(a[field]) !== JSON.stringify(b[field]);
}

function notes(a, b) {
  const list = [];
  if (a && b) {
    if (differs(a, b, "models")) list.push("model changed");
    if (differs(a, b, "agentVersions")) list.push("agent version changed");
    if (differs(a, b, "benchHashes")) list.push("benchmark changed");
  }
  if ((a?.exits.ok ?? 0) < 3 || (b?.exits.ok ?? 0) < 3) {
    list.push("fewer than 3 ok runs");
  }
  return list.join("; ");
}

export function compare(oldSummary, newSummary) {
  const cases = [...new Set([...oldSummary.groups, ...newSummary.groups].map((g) => g.case))].sort();
  const lines = [`## Benchmark ${oldSummary.version} -> ${newSummary.version}`, ""];
  for (const caseName of cases) {
    const agents = [
      ...new Set([...oldSummary.groups, ...newSummary.groups].filter((g) => g.case === caseName).map((g) => g.agent)),
    ].sort();
    lines.push(`### ${caseName}`, "");
    lines.push("| Agent | Time (s) | Total tokens | Cost (USD) | Score | Exits | Notes |");
    lines.push("| --- | --- | --- | --- | --- | --- | --- |");
    for (const agent of agents) {
      const find = (summary) => summary.groups.find((g) => g.case === caseName && g.agent === agent);
      const a = find(oldSummary);
      const b = find(newSummary);
      lines.push(
        `| ${agent} | ${cell(a?.metrics.wallSeconds, b?.metrics.wallSeconds)} | ` +
          `${cell(a?.metrics.totalTokens, b?.metrics.totalTokens)} | ` +
          `${cell(a?.metrics.costUsd, b?.metrics.costUsd)} | ${cell(a?.score, b?.score)} | ` +
          `${exits(a)} -> ${exits(b)} | ${notes(a, b)} |`,
      );
    }
    lines.push("");
  }
  return lines.join("\n");
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { "results-dir": { type: "string", default: join(benchDir, "results") } },
  });
  if (positionals.length !== 2) {
    console.error("Usage: node benchmark/compare.mjs <old version> <new version> [--results-dir dir]");
    process.exitCode = 1;
    return;
  }
  const resultsDir = values["results-dir"];
  try {
    const [oldSummary, newSummary] = positionals.map((version) => loadSummary(resultsDir, version));
    console.log(compare(oldSummary, newSummary));
  } catch (error) {
    if (error.code !== "NO_VERSION") {
      throw error;
    }
    const onDisk = existsSync(resultsDir)
      ? readdirSync(resultsDir).filter((name) => existsSync(join(resultsDir, name, "runs.jsonl")))
      : [];
    console.error(`${error.message} Versions on disk: ${onDisk.join(", ") || "none"}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
