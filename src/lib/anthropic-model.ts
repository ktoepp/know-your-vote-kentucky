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
 * Model for bill summaries written from bill text, and for checking them. Separate from the
 * default because its requests differ: thinking is always on, tools cannot be forced, and
 * `temperature` is rejected.
 */
export const KY_BILL_SUMMARY_MODEL = 'claude-sonnet-5-6';

/**
 * List prices in USD per million tokens, for per-run spend limits. Checked 2027-01-01 at
 * https://platform.claude.com/docs/en/about-claude/pricing. Add an entry when the model changes.
 */
export const ANTHROPIC_PRICES_USD_PER_MTOK: Record<string, { input: number; output: number }> = {
  'claude-sonnet-4-6': { input: 3, output: 15 },
  'claude-sonnet-5-6': { input: 2, output: 10 },
};

/** What a cached prompt prefix costs next to normal input, for 5-minute caching. */
const CACHE_WRITE_MULTIPLIER = 1.25;
const CACHE_READ_MULTIPLIER = 0.1;

/** Cost of one call from its `usage`, or null for a model with no listed price. */
export function estimateAnthropicCallUsd(
  model: string,
  usage: {
    input_tokens: number;
    output_tokens: number;
    cache_creation_input_tokens?: number | null;
    cache_read_input_tokens?: number | null;
  },
): number | null {
  if (!Object.prototype.hasOwnProperty.call(ANTHROPIC_PRICES_USD_PER_MTOK, model)) return null;
  const price = ANTHROPIC_PRICES_USD_PER_MTOK[model];
  const inputTokens =
    usage.input_tokens +
    (usage.cache_creation_input_tokens ?? 0) * CACHE_WRITE_MULTIPLIER +
    (usage.cache_read_input_tokens ?? 0) * CACHE_READ_MULTIPLIER;
  return (inputTokens * price.input + usage.output_tokens * price.output) / 1_000_000;
}
