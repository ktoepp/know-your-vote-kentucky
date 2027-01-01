import { test } from "node:test";
import assert from "node:assert/strict";
import { ANTHROPIC_PRICES_USD_PER_MTOK, estimateAnthropicCallUsd } from "./anthropic-model";

test("estimates a call's cost from its usage", () => {
  assert.equal(estimateAnthropicCallUsd("claude-sonnet-4-6", { input_tokens: 10_000, output_tokens: 500 }), 0.0375);
});
test("returns null for a model with no price", () => {
  assert.equal(estimateAnthropicCallUsd("no-such-model", { input_tokens: 1, output_tokens: 1 }), null);
  assert.equal(estimateAnthropicCallUsd("toString", { input_tokens: 1, output_tokens: 1 }), null);
});
test("the default model has a price", () => {
  assert.ok(ANTHROPIC_PRICES_USD_PER_MTOK["claude-sonnet-4-6"]);
});
