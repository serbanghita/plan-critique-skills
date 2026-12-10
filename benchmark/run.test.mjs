import { test } from "node:test";
import assert from "node:assert/strict";
import { exitStatus } from "./run.mjs";
import { parse } from "./adapters/claude.mjs";

test("exitStatus: a killed run is timeout, whatever else happened", () => {
  assert.equal(exitStatus({ killed: true, code: 0, outputExists: true }), "timeout");
  assert.equal(exitStatus({ killed: true, code: null, outputExists: false }), "timeout");
});

test("exitStatus: a non-zero exit is error, even when the output exists", () => {
  assert.equal(exitStatus({ killed: false, code: 1, outputExists: true }), "error");
  assert.equal(exitStatus({ killed: false, code: 2, outputExists: false }), "error");
});

test("exitStatus: exit 0 with the case output is ok", () => {
  assert.equal(exitStatus({ killed: false, code: 0, outputExists: true }), "ok");
});

test("exitStatus: exit 0 without the case output is stalled", () => {
  assert.equal(exitStatus({ killed: false, code: 0, outputExists: false }), "stalled");
});

test("claude parse: totals come from modelUsage, which matches total_cost_usd", () => {
  const stdout = JSON.stringify({
    type: "result",
    subtype: "success",
    num_turns: 14,
    duration_api_ms: 54500,
    total_cost_usd: 0.62,
    usage: { input_tokens: 130, output_tokens: 3261, cache_read_input_tokens: 122174, cache_creation_input_tokens: 18263 },
    modelUsage: {
      "claude-fable-5-2": { inputTokens: 150, outputTokens: 3500, cacheReadInputTokens: 150000, cacheCreationInputTokens: 19000 },
      "claude-haiku-5-5": { inputTokens: 12, outputTokens: 356, cacheReadInputTokens: 2427, cacheCreationInputTokens: 558 },
    },
    permission_denials: [{ tool_name: "Bash" }, { tool_name: "Write" }],
  });
  assert.deepEqual(parse(stdout), {
    models: ["claude-fable-5-2", "claude-haiku-5-5"],
    apiSeconds: 54.5,
    turns: 14,
    costUsd: 0.62,
    inputTokens: 162,
    outputTokens: 3856,
    cacheReadTokens: 152427,
    cacheWriteTokens: 19558,
    deniedToolCalls: 2,
  });
});

test("claude parse: missing or broken output gives nulls, never zeros", () => {
  const empty = {
    models: [],
    apiSeconds: null,
    turns: null,
    costUsd: null,
    inputTokens: null,
    outputTokens: null,
    cacheReadTokens: null,
    cacheWriteTokens: null,
    deniedToolCalls: null,
  };
  assert.deepEqual(parse(""), empty);
  assert.deepEqual(parse("not json"), empty);
});
