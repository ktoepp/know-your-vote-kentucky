import { test } from "node:test";
import assert from "node:assert/strict";
import { ANTHROPIC_PRICES_USD_PER_MTOK, estimateAnthropicCallUsd } from "./anthropic-model";

test("estimates a call's cost from its usage", () => {
  assert.equal(estimateAnthropicCallUsd("claude-sonnet-4-6", { input_tokens: 10_000, output_tokens: 500 }), 0.0375);
});
test("prices cache writes at 1.25 times input and reads at a tenth", () => {
  const usage = {
    input_tokens: 0,
    output_tokens: 0,
    cache_creation_input_tokens: 100_000,
    cache_read_input_tokens: 1_000_000,
  };
  assert.equal(estimateAnthropicCallUsd("claude-sonnet-4-6", usage), 0.675);
});
test("returns null for a model with no price", () => {
  assert.equal(estimateAnthropicCallUsd("no-such-model", { input_tokens: 1, output_tokens: 1 }), null);
  assert.equal(estimateAnthropicCallUsd("toString", { input_tokens: 1, output_tokens: 1 }), null);
});
test("the default model has a price", () => {
  assert.ok(ANTHROPIC_PRICES_USD_PER_MTOK["claude-sonnet-4-6"]);
});
