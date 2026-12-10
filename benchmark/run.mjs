// Release benchmark runner. Runs plan skills headless on a fixed workspace and appends one record per run.
// Usage: node benchmark/run.mjs [--agent claude] [--case critique|execute] [--runs 3] [--plugin-src dir]
import { spawn, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { score } from "./score.mjs";
import { summarize } from "./summary.mjs";

const benchDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = dirname(benchDir);
const CASES = ["critique", "execute"];

// Decided in this order: killed by the runner, non-zero CLI exit, case output present, otherwise stalled.
export function exitStatus({ killed, code, outputExists }) {
  if (killed) {
    return "timeout";
  }
  if (code !== 0) {
    return "error";
  }
  return outputExists ? "ok" : "stalled";
}

export function caseOutputExists(caseName, workspace) {
  const caseDir = join(workspace, ".planning", caseName);
  if (caseName === "critique") {
    return existsSync(join(caseDir, "critique.md"));
  }
  const log = join(caseDir, "execution-log.md");
  return existsSync(log) && /^## Summary\b/m.test(readFileSync(log, "utf8"));
}

function git(cwd, ...args) {
  return execFileSync("git", args, { cwd, encoding: "utf8" });
}

function listFiles(dir, skip) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (skip(path)) {
      continue;
    }
    if (entry.isDirectory()) {
      files.push(...listFiles(path, skip));
    } else if (entry.isFile()) {
      files.push(path);
    }
  }
  return files;
}

// SHA-256 over the sorted paths and contents of everything under benchmark/ except results/.
export function benchHash(dir = benchDir) {
  const resultsDir = join(dir, "results");
  const files = listFiles(dir, (path) => path === resultsDir || path.endsWith(".DS_Store")).sort();
  const hash = createHash("sha256");
  for (const file of files) {
    hash.update(relative(dir, file)).update("\0").update(readFileSync(file)).update("\0");
  }
  return `sha256:${hash.digest("hex")}`;
}

function readRecords(runsFile) {
  if (!existsSync(runsFile)) {
    return [];
  }
  return readFileSync(runsFile, "utf8")
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line));
}

function installed(cliName) {
  try {
    execFileSync("which", [cliName], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

function runProcess(file, args, cwd, timeoutSeconds) {
  return new Promise((resolvePromise) => {
    const child = spawn(file, args, { cwd, detached: true, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let killed = false;
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    const killGroup = (signal) => {
      try {
        process.kill(-child.pid, signal);
      } catch {
        // The process group is already gone.
      }
    };
    const timer = setTimeout(() => {
      killed = true;
      killGroup("SIGTERM");
      setTimeout(() => killGroup("SIGKILL"), 10000).unref();
    }, timeoutSeconds * 1000);
    child.on("close", (code) => {
      clearTimeout(timer);
      resolvePromise({ code, killed, stdout, stderr });
    });
  });
}

function saveArtifacts(workspace, caseName, artifactDir, baseline) {
  mkdirSync(artifactDir, { recursive: true });
  const caseDir = join(workspace, ".planning", caseName);
  if (existsSync(caseDir)) {
    cpSync(caseDir, join(artifactDir, "planning"), { recursive: true });
  }
  writeFileSync(join(artifactDir, "status.txt"), git(workspace, "status", "--porcelain", "--untracked-files=all"));
  git(workspace, "add", "-N", ".");
  writeFileSync(join(artifactDir, "diff.patch"), git(workspace, "diff", "--binary", baseline));
  writeFileSync(join(artifactDir, "log.txt"), git(workspace, "log", "--format=%H %s", `${baseline}..HEAD`));
}

async function runOnce({ agent, adapter, agentConfig, caseName, run, context }) {
  const workspace = mkdtempSync(join(tmpdir(), `bench-${agent}-${caseName}-`));
  execFileSync(join(benchDir, "scaffold.sh"), [caseName, workspace], { stdio: "inherit" });
  const baseline = git(workspace, "rev-parse", "HEAD").trim();
  const prepared = adapter.prepare(workspace, context.pluginSrc);
  const promptSuffix = readFileSync(join(benchDir, "cases", caseName, "prompt-suffix.txt"), "utf8");
  const { file, args } = adapter.command(caseName, promptSuffix, agentConfig, prepared);
  const timeoutSeconds = agentConfig.timeoutSeconds ?? 1800;

  const startedAt = new Date();
  const result = await runProcess(file, args, workspace, timeoutSeconds);
  const wallSeconds = Math.round((Date.now() - startedAt.getTime()) / 100) / 10;
  prepared.cleanup?.();

  const exit = exitStatus({
    killed: result.killed,
    code: result.code,
    outputExists: caseOutputExists(caseName, workspace),
  });
  const runId = `${agent}/${caseName}/${run}`;
  // Artifacts first: scoring copies the acceptance tests into the workspace.
  saveArtifacts(workspace, caseName, join(context.outDir, "artifacts", agent, caseName, String(run)), baseline);
  let runScore = null;
  try {
    runScore = await score(caseName, workspace, join(benchDir, "cases", caseName), { baseline });
  } catch (error) {
    console.error(`${runId}: scoring failed, score recorded as null: ${error.message}`);
  }
  mkdirSync(join(context.outDir, "raw"), { recursive: true });
  writeFileSync(join(context.outDir, "raw", `${agent}-${caseName}-${run}.json`), result.stdout);
  if (result.stderr.trim() !== "") {
    writeFileSync(join(context.outDir, "raw", `${agent}-${caseName}-${run}.stderr.txt`), result.stderr);
  }

  const record = {
    version: context.version,
    gitSha: context.gitSha,
    dirty: context.dirty,
    benchHash: context.benchHash,
    agent,
    agentVersion: context.agentVersions[agent],
    case: caseName,
    run,
    startedAt: startedAt.toISOString(),
    wallSeconds,
    ...adapter.parse(result.stdout),
    exit,
    score: runScore,
  };
  appendFileSync(context.runsFile, JSON.stringify(record) + "\n");

  if (exit === "ok") {
    rmSync(workspace, { recursive: true, force: true });
  } else {
    console.error(`${runId}: ${exit}, workspace kept at ${workspace}`);
  }
  return record;
}

async function main() {
  const { values } = parseArgs({
    options: {
      agent: { type: "string" },
      case: { type: "string" },
      runs: { type: "string", default: "3" },
      "plugin-src": { type: "string" },
    },
  });
  const runs = Number(values.runs);
  if (!Number.isInteger(runs) || runs < 1) {
    throw new Error(`--runs must be a positive integer, got ${values.runs}`);
  }
  if (values.case && !CASES.includes(values.case)) {
    throw new Error(`--case must be one of ${CASES.join(", ")}`);
  }
  const pluginSrc = resolve(values["plugin-src"] ?? repoRoot);
  const config = JSON.parse(readFileSync(join(benchDir, "config.json"), "utf8"));
  const version = JSON.parse(readFileSync(join(repoRoot, ".claude-plugin", "plugin.json"), "utf8")).version;
  const dirty = pluginSrc !== repoRoot || git(repoRoot, "status", "--porcelain", "--", "skills/").trim() !== "";
  const outDir = join(benchDir, "results", dirty ? `${version}-dev` : version);
  mkdirSync(outDir, { recursive: true });

  const context = {
    pluginSrc,
    version,
    dirty,
    outDir,
    runsFile: join(outDir, "runs.jsonl"),
    gitSha: git(repoRoot, "rev-parse", "--short", "HEAD").trim(),
    benchHash: benchHash(),
    agentVersions: {},
  };

  const agents = Object.entries(config.agents).filter(
    ([name, settings]) => settings.enabled && (!values.agent || values.agent === name),
  );
  if (agents.length === 0) {
    throw new Error(`no enabled agent matches ${values.agent ?? "(all)"}`);
  }
  const cases = values.case ? [values.case] : CASES;

  for (const [agent, agentConfig] of agents) {
    const adapter = await import(join(benchDir, "adapters", `${agent}.mjs`));
    if (!installed(adapter.cli)) {
      console.error(`${agent}: ${adapter.cli} is not installed, skipped`);
      continue;
    }
    context.agentVersions[agent] = adapter.version();
    for (const caseName of cases) {
      for (let i = 0; i < runs; i += 1) {
        const previous = readRecords(context.runsFile).filter((r) => r.agent === agent && r.case === caseName);
        const run = previous.reduce((max, r) => Math.max(max, r.run), 0) + 1;
        console.error(`${agent}/${caseName}/${run}: running in ${dirty ? `${version}-dev` : version}`);
        const record = await runOnce({ agent, adapter, agentConfig, caseName, run, context });
        console.error(
          `${agent}/${caseName}/${run}: ${record.exit}, ${record.wallSeconds}s, ` +
            `${record.costUsd ?? "n/a"} USD, ${record.turns ?? "n/a"} turns`,
        );
      }
    }
  }
  if (existsSync(context.runsFile)) {
    summarize(outDir);
    console.error(`summary written to ${relative(repoRoot, join(outDir, "summary.json"))}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
