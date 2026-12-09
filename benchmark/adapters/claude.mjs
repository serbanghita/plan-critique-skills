// Claude Code adapter: runs one plan skill headless with `claude -p` and reads its JSON result.
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

export const cli = "claude";

const SKILLS = { critique: "plan-critique", execute: "plan-execute" };

export function version() {
  const output = execFileSync(cli, ["--version"], { encoding: "utf8" });
  const match = output.match(/\d+\.\d+\.\d+/);
  return match ? match[0] : output.trim();
}

// Copy the plugin manifest and skills from sourceRoot into a temp plugin folder, so the run loads exactly that
// tree and cannot write into the repository.
export function prepare(workspace, sourceRoot) {
  const pluginDir = mkdtempSync(join(tmpdir(), "bench-plugin-"));
  cpSync(join(sourceRoot, ".claude-plugin"), join(pluginDir, ".claude-plugin"), { recursive: true });
  cpSync(join(sourceRoot, "skills"), join(pluginDir, "skills"), { recursive: true });
  return { pluginDir, cleanup: () => rmSync(pluginDir, { recursive: true, force: true }) };
}

export function command(caseName, promptSuffix, config, prepared) {
  const skill = SKILLS[caseName];
  if (!skill) {
    throw new Error(`claude adapter: unknown case ${caseName}`);
  }
  return {
    file: cli,
    args: [
      "-p",
      `/plan:${skill} ${promptSuffix.trim()}`,
      "--plugin-dir",
      prepared.pluginDir,
      "--setting-sources",
      "project",
      "--strict-mcp-config",
      "--output-format",
      "json",
      "--no-session-persistence",
      "--permission-mode",
      "acceptEdits",
      "--allowedTools",
      "Bash(node:*)",
      "Bash(git:*)",
      "--disallowedTools",
      "AskUserQuestion",
      "--model",
      config.model,
    ],
  };
}

function sum(values) {
  const numbers = values.filter((value) => typeof value === "number");
  return numbers.length === 0 ? null : numbers.reduce((total, value) => total + value, 0);
}

function resultObject(stdout) {
  try {
    const parsed = JSON.parse(stdout);
    return Array.isArray(parsed) ? parsed.findLast((item) => item.type === "result") ?? null : parsed;
  } catch {
    return null;
  }
}

// Token totals come from modelUsage: in the 2026-12-09 probe it covered every model the run used and matched
// total_cost_usd, while usage reported fewer tokens.
export function parse(stdout) {
  const result = resultObject(stdout);
  const usage = result?.modelUsage ? Object.values(result.modelUsage) : [];
  const number = (value) => (typeof value === "number" ? value : null);
  return {
    models: result?.modelUsage ? Object.keys(result.modelUsage) : [],
    apiSeconds: typeof result?.duration_api_ms === "number" ? result.duration_api_ms / 1000 : null,
    turns: number(result?.num_turns),
    costUsd: number(result?.total_cost_usd),
    inputTokens: sum(usage.map((model) => model.inputTokens)),
    outputTokens: sum(usage.map((model) => model.outputTokens)),
    cacheReadTokens: sum(usage.map((model) => model.cacheReadInputTokens)),
    cacheWriteTokens: sum(usage.map((model) => model.cacheCreationInputTokens)),
    deniedToolCalls: Array.isArray(result?.permission_denials) ? result.permission_denials.length : null,
  };
}
