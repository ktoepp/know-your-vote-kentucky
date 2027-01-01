/**
 * Canonical default Anthropic model for all KYvKY LLM calls.
 *
 * Previously the model id was duplicated across `ky-content-generation`,
 * `ky-intelligence`, `ky-topic-classifier`, and the accuracy audit — and had
 * drifted (the topic classifier ran an older `claude-sonnet-4-20250514`
 * snapshot while everything else was on `claude-sonnet-4-6`). Centralize it
 * here so a model migration is a one-line change.
 *
 * Override globally with `ANTHROPIC_MODEL`. Surfaces that keep their own knob
 * (e.g. the accuracy audit's `ACCURACY_LLM_MODEL`) layer on top of this default.
 */
export const KY_DEFAULT_ANTHROPIC_MODEL =
  process.env.ANTHROPIC_MODEL?.trim() || 'claude-sonnet-4-6';

/**
 * List prices in USD per million tokens, for per-run spend limits. Checked 2027-01-01 at
 * https://platform.claude.com/docs/en/about-claude/pricing. Add an entry when the model changes.
 */
export const ANTHROPIC_PRICES_USD_PER_MTOK: Record<string, { input: number; output: number }> = {
  'claude-sonnet-4-6': { input: 3, output: 15 },
};

/** Cost of one call from its `usage`, or null for a model with no listed price. */
export function estimateAnthropicCallUsd(
  model: string,
  usage: { input_tokens: number; output_tokens: number },
): number | null {
  if (!Object.prototype.hasOwnProperty.call(ANTHROPIC_PRICES_USD_PER_MTOK, model)) return null;
  const price = ANTHROPIC_PRICES_USD_PER_MTOK[model];
  return (usage.input_tokens * price.input + usage.output_tokens * price.output) / 1_000_000;
}
