/**
 * Checks a summary that is already on the site against the bill's current text. Most live
 * summaries were written from the description of the bill as introduced, so they can be
 * wrong for a bill that changed. Reports only: a person decides what to hide or rewrite.
 */
import type Anthropic from '@anthropic-ai/sdk';
import { estimateAnthropicCallUsd } from './anthropic-model';
import { billSummaryRequestBase, evidenceInSource, KY_CONTENT_MODEL, type BillSummaryInputV2 } from './ky-content-generation';

const AUDIT_TOOL = 'record_summary_audit';
const VERDICTS = ['supported', 'minor', 'misleading', 'wrong'] as const;
type Verdict = (typeof VERDICTS)[number];
type AuditedClaim = { claim: string; evidence: string; verdict: Verdict; explanation: string | null };

export type SummaryAudit = { verdict: Verdict; claims: (AuditedClaim & { quoteFound: boolean })[]; costUsd: number | null };
export type SummaryAuditResult = SummaryAudit | { unavailable: string; costUsd: number | null };

export function buildSummaryAuditRequest(
  input: BillSummaryInputV2,
  summary: string,
): Anthropic.MessageCreateParamsNonStreaming {
  const base = billSummaryRequestBase(input);
  return {
    model: base.model,
    max_tokens: 3_000,
    // One call per bill, so a cache write would only add cost.
    system: base.system.map(({ type, text }) => ({ type, text })),
    messages: [
      {
        role: 'user',
        content: `This summary is published now. It may describe an earlier version of the bill.

<published_summary>
${summary}
</published_summary>

Check it against the source and record the result with the ${AUDIT_TOOL} tool, one entry per factual claim, including the "Who it may affect" line:
- evidence: the one passage that best supports or contradicts the claim, copied word for word from one place in the source, at most 40 words. Use an empty string when the source has nothing on it.
- explanation: how the claim differs from the source, or null.
- verdict:
  - supported: the source backs it. Simplified wording is fine.
  - minor: imprecise, but a reader would still understand the bill correctly.
  - misleading: leaves out or blurs something that changes what a reader would believe the bill does.
  - wrong: the source contradicts it, or the bill no longer does this.
A claim about why the bill matters is supported if it follows plainly from the source.`,
      },
    ],
    tools: [
      {
        name: AUDIT_TOOL,
        description: 'Records the check of a published summary against the source.',
        input_schema: {
          type: 'object',
          properties: {
            claims: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  claim: { type: 'string' },
                  evidence: { type: 'string' },
                  explanation: { type: ['string', 'null'] },
                  verdict: { type: 'string', enum: [...VERDICTS] },
                },
                required: ['claim', 'evidence', 'explanation', 'verdict'],
              },
            },
          },
          required: ['claims'],
        },
      },
    ],
    tool_choice: { type: 'tool', name: AUDIT_TOOL },
  };
}

function isClaims(v: unknown): v is { claims: AuditedClaim[] } {
  const claims = (v as { claims?: unknown } | null)?.claims;
  return (
    Array.isArray(claims) &&
    claims.length > 0 &&
    claims.every((c) => typeof c?.claim === 'string' && typeof c.evidence === 'string' && VERDICTS.includes(c.verdict))
  );
}

/** Never throws. Spends nothing when there is no bill text to check against. */
export async function auditLiveSummary(
  input: BillSummaryInputV2,
  summary: string,
  anthropic: { messages: Pick<Anthropic['messages'], 'create'> },
): Promise<SummaryAuditResult> {
  if (!input.text) return { unavailable: 'no bill text to check against', costUsd: 0 };
  const source = `${input.text.body}\n${input.editorNotes ?? ''}`;
  try {
    const message = await anthropic.messages.create(buildSummaryAuditRequest(input, summary), { timeout: 120_000 });
    const costUsd = estimateAnthropicCallUsd(KY_CONTENT_MODEL, message.usage);
    const block = message.content.find((b) => b.type === 'tool_use');
    if (message.stop_reason === 'max_tokens' || block?.type !== 'tool_use' || !isClaims(block.input)) {
      return { unavailable: 'incomplete reply', costUsd };
    }
    const claims = block.input.claims.map((c) => ({ ...c, quoteFound: evidenceInSource(c.evidence, source) }));
    const worst = Math.max(...claims.map((c) => VERDICTS.indexOf(c.verdict)));
    return { verdict: VERDICTS[worst], claims, costUsd };
  } catch (err) {
    return { unavailable: err instanceof Error ? err.message : String(err), costUsd: 0 };
  }
}

/** One bill's result for the log: the verdict, then every claim that is not plainly supported. */
export function formatSummaryAudit(audit: SummaryAudit): string {
  const flagged = audit.claims.filter((c) => c.verdict !== 'supported');
  return [
    `AUDIT ${audit.verdict.toUpperCase()} (${audit.claims.length} claims, ${flagged.length} flagged)`,
    ...flagged.map(
      (c) =>
        `- ${c.verdict}: ${c.claim}\n  why: ${c.explanation ?? '(none given)'}\n  quote${c.quoteFound ? '' : ' (NOT FOUND in the bill)'}: ${c.evidence || '(none)'}`,
    ),
  ].join('\n');
}
