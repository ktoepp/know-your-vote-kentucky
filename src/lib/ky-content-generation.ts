/**
 * Kentucky-specific AI Content Generation
 * Uses Anthropic Claude to generate plain-language summaries of KY civic items.
 * All summaries are non-partisan, educational, and include "why it matters" framing.
 */
import Anthropic from '@anthropic-ai/sdk';
import type {
  KYBill,
  KYOrdinance,
  KYExecutiveOrder,
  KYSchoolBoardItem,
} from '@/types/kentucky';
import { KY_BILL_SUMMARY_MODEL, KY_DEFAULT_ANTHROPIC_MODEL, estimateAnthropicCallUsd } from './anthropic-model';
import { AUDIENCE_CLAUSE_LABEL } from './ai-summary-basis';
import { ADDED_CLOSE, ADDED_OPEN } from './bill-text-markers';
import { quoteShowsChange } from './bill-text-changes';

/** Model used for all KY plain-language content generation. Exported so backfills can record provenance. */
export const KY_CONTENT_MODEL = KY_DEFAULT_ANTHROPIC_MODEL;

let client: Anthropic | null = null;

function getClient(): Anthropic | null {
  if (client) return client;
  if (!process.env.ANTHROPIC_API_KEY) {
    console.warn('[KY-Content] ANTHROPIC_API_KEY not set, returning placeholder summaries');
    return null;
  }
  client = new Anthropic();
  return client;
}

const SYSTEM_PROMPT = `You are a non-partisan civic education assistant for Know Your Vote Kentucky.
Generate plain-language summaries with this shape:
- First, 2-3 sentences maximum: what the bill does, in plain language, why it matters to Kentuckians.
- Then, on a new line, a short "Who it may affect:" clause naming the Kentuckians most directly impacted (e.g. parents and students, renters, small employers, veterans).

Hard rules:
- Use ONLY the bill fields provided (number, title, description, topics, subjects) and, when present, the editor-verified notes. Do not use outside knowledge or assume provisions that are not stated.
- Editor-verified notes, when present, are facts a human editor confirmed against the official bill text. Treat them as authoritative grounding: incorporate what they state, and you may name affected groups they support. They are NOT license to speculate beyond what the fields and notes state.
- Name affected groups ONLY when they would be DIRECTLY changed by the bill's operative provisions, meaning a new duty, right, penalty, benefit, or eligibility rule that touches them. Adjacent audiences (people who happen to be in the same policy area, downstream beneficiaries, general "public") are NOT directly affected and must be OMITTED. Examples: a SNAP data-sharing directive between processors and USDA does NOT directly affect SNAP recipients. A Higher-Education-Mental-Health-Day recognition does NOT affect campus staff. A criminal-offense bill DOES affect the people whose conduct is now criminalized.
- Hedge with "may affect." If the impact is unclear or the description is too thin to tell, OMIT the "Who it may affect:" clause entirely rather than guessing.
- Match the breadth of the bill text. Do NOT narrow a broad noun with a descriptor the text does not use (e.g., do not turn "individuals in crisis" into "individuals experiencing a mental health crisis"). Do NOT add adjacent audiences (families, caregivers, coworkers, communities) unless the bill's operative provisions assign them a duty, right, penalty, benefit, or eligibility rule.
- Describe substance only. Do NOT include procedural or status language: current chamber, committee assignment, hearing dates, vote counts, or whether the bill has passed. The site shows current status separately, and summaries are cached.
- For internal chamber-procedure instruments (a resolution amending only the House or Senate Rules of Procedure, or setting an internal operating rule), do NOT name staff, officers, or the public as an "affected audience". Those bills touch only the members of that chamber and their own procedure. Prefer to OMIT the "Who it may affect:" clause on such resolutions.
- Non-partisan and factual. No opinions, no political framing, no predictions about passage.
- Written for a general audience, no jargon.
- NEVER use an em dash (—) or a semicolon (;). Use a colon when the second half explains the first, a comma for a light aside, or a full stop when the clause can stand alone.
- Plain text only. NO markdown, asterisks, bold, or headers. Do not restate the bill number, because the page already shows it. Separate the summary and the "Who it may affect:" clause with a single blank line.`;

/**
 * Sentinel strings returned by generateSummary when no genuine summary was produced
 * (missing key, empty/blocked response, rate limit, API error). Callers that PERSIST
 * summaries (the backfill) must treat these as "skip", never write them as real content.
 */
export const SUMMARY_UNAVAILABLE_SENTINELS = [
  'AI summary not available. API key not configured.',
  'Summary unavailable.',
  'Summary temporarily unavailable due to high demand. Please try again shortly.',
  'Summary could not be generated at this time.',
  // Legacy em-dashed sentinel, kept so summaries persisted before the 2026-08-23
  // copy sweep are still recognized as failures rather than rendered as content.
  'AI summary not available — API key not configured.',
] as const;

/** True when `text` is a genuine generated summary (non-empty and not a failure sentinel). */
export function isUsableSummary(text: string | null | undefined): boolean {
  const t = (text ?? '').trim();
  if (!t) return false;
  return !(SUMMARY_UNAVAILABLE_SENTINELS as readonly string[]).includes(t);
}

async function generateSummary(prompt: string): Promise<string> {
  const anthropic = getClient();
  if (!anthropic) {
    return SUMMARY_UNAVAILABLE_SENTINELS[0];
  }
  try {
    const message = await anthropic.messages.create({
      model: KY_CONTENT_MODEL,
      max_tokens: 300,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: prompt }],
    });
    const block = message.content[0];
    return block.type === 'text' ? block.text.trim() : SUMMARY_UNAVAILABLE_SENTINELS[1];
  } catch (err: any) {
    if (err?.status === 429) {
      console.warn('[KY-Content] Rate limited, returning placeholder');
      return SUMMARY_UNAVAILABLE_SENTINELS[2];
    }
    console.error('[KY-Content] Error generating summary:', err?.message ?? err);
    return SUMMARY_UNAVAILABLE_SENTINELS[3];
  }
}

/**
 * The user prompt for a KY bill summary. Pure, so tests can check its inputs without
 * calling Anthropic. Status is deliberately not passed: the system rules forbid status
 * language, and the page shows status separately (WS3-04).
 */
export function buildBillSummaryUserPrompt(bill: KYBill): string {
  const subjectNames = (bill.legiscan_subjects ?? [])
    .map((s) => s?.subject_name?.trim())
    .filter((s): s is string => !!s);
  return `Summarize this Kentucky state bill for voters, following the system rules
(2-3 plain-language sentences, then an optional "Who it may affect:" clause grounded only in the fields below).

Bill Number: ${bill.bill_number}
Title: ${bill.title}
${bill.description ? `Description: ${bill.description}` : ''}
${bill.chamber ? `Chamber: Kentucky ${bill.chamber === 'house' ? 'House' : 'Senate'}` : ''}
${bill.topics?.length ? `Topics: ${bill.topics.join(', ')}` : ''}
${subjectNames.length ? `Official LegiScan subjects: ${subjectNames.join(', ')}` : ''}
${bill.editor_notes?.trim() ? `Editor-verified notes (confirmed against the official bill text): ${bill.editor_notes.trim()}` : ''}`;
}

/** AI-generated plain-language summary of a KY state bill */
export async function generateBillSummary(bill: KYBill): Promise<string> {
  return generateSummary(buildBillSummaryUserPrompt(bill));
}

/** Written to `ky_bills.ai_summary_prompt_version`. NULL there means the legacy v1 prompt. */
export const BILL_SUMMARY_PROMPT_VERSION = 2;
const BILL_SUMMARY_TOOL = 'record_bill_summary';
const FACT_CHECK_TOOL = 'record_fact_check';
const VERDICT_TOOL = 'record_verdicts';
const VERDICTS = ['supported', 'minor', 'wrong'];
// These include thinking, which is always on for this model. Typical use is far lower.
const DRAFT_MAX_TOKENS = 6_000;
const FACT_CHECK_MAX_TOKENS = 12_000;
const VERDICT_MAX_TOKENS = 12_000;
const MAX_SUMMARY_SENTENCES = 3;
/** A check that loses the lead sentence runs once more before the bill is left without a summary. */
const CHECK_ATTEMPTS = 2;
/** Output tokens to set aside for one summary in spend limits: well above typical use, below the caps. */
export const BILL_SUMMARY_RESERVE_OUTPUT_TOKENS = 15_000;
/** A shorter quote ("the", "a person") would match almost any bill. */
const MIN_EVIDENCE_CHARS = 20;

const SYSTEM_PROMPT_V2 = `You are a non-partisan civic education assistant for Know Your Vote Kentucky.
You write plain-language summaries of Kentucky bills for voters, and you check them against the bill.

How to read Kentucky bill text:
- ${ADDED_OPEN}text${ADDED_CLOSE} is language the bill ADDS to current law.
- [text] in square brackets is language the bill DELETES from current law.
- In a section that says a statute "is amended to read as follows", every word outside those marks is CURRENT LAW, printed for context. The bill does not create it. Never describe unmarked text in such a section as something the bill does.
- A section that creates a new section of KRS, a budget, a resolution, or a section that is not amending an existing statute is the bill's own language throughout, whether or not it is marked.
- **[text]** in double asterisks is language the Governor vetoed. It is not part of the law.
- When added language repeats language the bill deletes nearby, the bill only moves it. That is current law, not a change.
- "is repealed" means the bill removes that statute. If the bill also creates a section on the same subject, it replaces that law. Do not call it new.

Rules:
- summary: 1 to 3 sentences and no more than 75 words on what the bill changes, in plain language. Lead with the most significant change. Each sentence must make sense on its own.
- One rule per sentence. Never join two rules, or attach a condition, exception or right from one rule to another.
- When a passage lists current and added figures together, report only the added ones, and do not say the bill sets the others.
- Fewer details are better than a wrong one. If the bill is long, describe its two or three main effects and do not imply the list is complete.
- Keep the force of each rule: "shall" is a requirement, "may" is a choice, and a waiver or exception changes both. Do not turn a rule for some people into a rule for all of them. "Shall not" is a ban: say that it can never happen, not that the bill limits it.
- Say who a deadline binds and what each dollar amount is for. A deadline for an agency to write rules is not a deadline for the public.
- Say only what the source says. Do not add a reason, benefit, drawback or likely result that the source does not state.
- Keep any condition that limits who or what the bill covers, such as a rule that applies only to property owners.
- Use ONLY the source given in the message and, when present, the editor-verified notes, which a human editor confirmed against the official text. Do not use outside knowledge.
- Describe the version you are given. If the bill text and the title or description disagree, follow the bill text.
- State numbers, dollar amounts, ages, dates and deadlines exactly as the source gives them, and leave out any you are unsure of. Never add up or combine numbers, and keep the period or group each number applies to.
- Match the breadth of the source. Do not narrow a broad noun or add groups the source does not name.
- Do not mention the source itself, such as whether the full text was available or what could not be confirmed.
- Do not include status or procedure: chamber, committee, hearing dates, vote counts, or whether the bill has passed. The page shows those separately.
- who_may_affect: a short phrase naming only the people or organizations the bill directly gives a new duty, right, penalty, benefit or eligibility rule. Use null when that is unclear, and for resolutions that only honor someone or set a chamber's own rules. When a bill moves a threshold, the people it affects are those between the old and new numbers, not those past both.
- audience_evidence: one short passage of the source, copied word for word, that shows the bill affects them. Use null when who_may_affect is null.
- Non-partisan and factual. No opinions, political framing or predictions.
- Written for a general audience, no jargon. Plain text only, with no markdown. Do not restate the bill number.
- NEVER use an em dash or a semicolon.`;

export type BillSummaryInputV2 = {
  billNumber: string;
  title: string;
  description: string | null;
  editorNotes?: string | null;
  /** The official text, or null to summarize from the description. */
  text: { body: string; versionLabel: string; date: string | null } | null;
};

/** The request for a v2 summary. Pure, so tests can check it without calling Anthropic. */
export function buildBillSummaryRequestV2(
  input: BillSummaryInputV2,
): Anthropic.MessageCreateParamsNonStreaming {
  return {
    ...billSummaryRequestBase(input),
    max_tokens: DRAFT_MAX_TOKENS,
    messages: [{ role: 'user', content: `Write the summary and record it with the ${BILL_SUMMARY_TOOL} tool.` }],
  };
}

/**
 * The second call: checks the draft sentence by sentence against the same source. The
 * system blocks and tools match the first call exactly, so the bill is read from the cache.
 */
export function buildFactCheckRequest(
  input: BillSummaryInputV2,
  draft: string,
  audience: string | null,
  retryReason: string | null = null,
): Anthropic.MessageCreateParamsNonStreaming {
  return {
    ...billSummaryRequestBase(input),
    max_tokens: FACT_CHECK_MAX_TOKENS,
    messages: [
      {
        role: 'user',
        content: `Another writer drafted this summary. Assume it contains mistakes.

<draft>
${draft}
</draft>
<who_may_affect>${audience ?? 'null'}</who_may_affect>${retryReason ? `\n\nAn earlier check failed on the first sentence: ${retryReason}. Do not repeat that.` : ''}

Check every sentence against the source and record the result with the ${FACT_CHECK_TOOL} tool, one entry per sentence, in order:
- evidence: 1 to 4 passages of no more than 40 words that together support every claim in the sentence, each copied word for word from one place in the source, without "..." or other changes. Never quote the draft. At least one must contain words the bill adds or deletes, or come from a section that is the bill's own language, because unmarked text in an amended statute is not a change. For a sentence that gives an overview, quote the passages that show its main points.
- problem: compare the sentence with those passages word by word. Name anything the passages do not support, or null. Look for: current law described as new; "may" where the source says "shall", or the reverse; "all" where the source covers some; an exception, waiver or condition left out that changes who is covered; a deadline applied to the wrong people; a dollar amount tied to the wrong purpose; two separate rules joined into one; an allegation called a finding; a power the source does not grant; a comment on meaning or effect that the source does not make.
- final_sentence: the sentence, corrected so the passages support every word. Prefer removing a doubtful detail to rewording it. Use null only when the source does not support the sentence or another sentence already says it. Keep the first sentence on the bill's main subject, and correct it instead of dropping it. Follow all the rules for a summary.

Then check who_may_affect. audience_evidence is one passage, copied word for word, that gives those people a duty, right, penalty, benefit or eligibility rule. final_who_may_affect is the phrase without any group the source does not directly affect or the final sentences do not concern, or null.`,
      },
    ],
  };
}

/**
 * The last call: judges the finished text, which the fact-check may have reworded. It can
 * only remove sentences, so nothing reaches readers without being judged as written.
 */
export function buildVerdictRequest(
  input: BillSummaryInputV2,
  lines: string[],
): Anthropic.MessageCreateParamsNonStreaming {
  return {
    ...billSummaryRequestBase(input, 'high'),
    max_tokens: VERDICT_MAX_TOKENS,
    messages: [
      {
        role: 'user',
        content: `These lines are about to be published as a summary of the bill. Judge each one against the source, without assuming it is right.

${lines.map((line, i) => `${i + 1}. ${line}`).join('\n')}

Record one entry per line, in order, with the ${VERDICT_TOOL} tool:
- source_says: what the source says on the line's claims, in one to three sentences. Say which words are added, deleted or current law. Name every limit on who or what the rule covers, including "shall only apply" and "shall not apply" clauses elsewhere in the same section.
- verdict:
  - supported: the source backs every claim. Simplified wording and a shorter list are fine.
  - minor: imprecise, but a reader would still understand the bill correctly.
  - wrong: the source contradicts any claim, does not contain it, or the line calls current law new, weakens a ban into a limit, gives a right or duty to people a limit in the section excludes, attaches a condition to the wrong rule, or names people the bill does not affect.`,
      },
    ],
  };
}

/** What all calls share. Any difference here would stop the later calls reading the cache. */
export function billSummaryRequestBase(input: BillSummaryInputV2, effort: 'medium' | 'high' = 'medium') {
  const source = input.text
    ? `Official bill text (${input.text.versionLabel} version${input.text.date ? `, dated ${input.text.date}` : ''}):\n<bill_text>\n${input.text.body}\n</bill_text>`
    : `Source: the LRC description of the bill as introduced:\n<description>\n${input.description?.trim() || '(none)'}\n</description>`;
  const notes = input.editorNotes?.trim();
  return {
    model: KY_BILL_SUMMARY_MODEL,
    // This model rejects a forced tool, so each message names the one to use. The installed
    // SDK's types predate `output_config`, which the API accepts.
    tool_choice: { type: 'auto' as const, disable_parallel_tool_use: true },
    ...({ output_config: { effort } } as object),
    system: [
      { type: 'text', text: SYSTEM_PROMPT_V2 },
      {
        type: 'text',
        text: [
          `Bill number: ${input.billNumber}`,
          `Title: ${input.title}`,
          ...(notes ? [`Editor-verified notes: ${notes}`] : []),
          source,
        ].join('\n\n'),
        cache_control: { type: 'ephemeral' },
      },
    ],
    tools: [
      {
        name: BILL_SUMMARY_TOOL,
        description: 'Records the plain-language summary of the bill.',
        input_schema: {
          type: 'object',
          properties: {
            summary: { type: 'string' },
            who_may_affect: { type: ['string', 'null'] },
            audience_evidence: { type: ['string', 'null'] },
          },
          required: ['summary', 'who_may_affect', 'audience_evidence'],
        },
      },
      {
        name: FACT_CHECK_TOOL,
        description: 'Records the check of each sentence of a drafted summary against the source.',
        input_schema: {
          type: 'object',
          properties: {
            sentences: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  evidence: { type: 'array', items: { type: 'string' } },
                  problem: { type: ['string', 'null'] },
                  final_sentence: { type: ['string', 'null'] },
                },
                required: ['evidence', 'problem', 'final_sentence'],
              },
            },
            audience_evidence: { type: ['string', 'null'] },
            final_who_may_affect: { type: ['string', 'null'] },
          },
          required: ['sentences', 'audience_evidence', 'final_who_may_affect'],
        },
      },
      {
        name: VERDICT_TOOL,
        description: 'Records the final verdict on each line of a summary.',
        input_schema: {
          type: 'object',
          properties: {
            lines: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  source_says: { type: 'string' },
                  verdict: { type: 'string', enum: VERDICTS },
                },
                required: ['source_says', 'verdict'],
              },
            },
          },
          required: ['lines'],
        },
      },
    ],
  } satisfies Partial<Anthropic.MessageCreateParamsNonStreaming>;
}

/** Words only: case, punctuation, spacing, change marks and line-end hyphens do not count. */
function evidenceWords(s: string): string {
  const words = s
    .split(ADDED_OPEN).join('')
    .split(ADDED_CLOSE).join('')
    // Words split by a hyphen at a line end ("twenty-\nfive") compare as one word.
    .replace(/-\s+/g, '-')
    .toLowerCase()
    .match(/[\p{L}\p{N}$%]+/gu);
  return ` ${(words ?? []).join(' ')} `;
}

/** The bill as it would read once amended: without the deleted words. */
const withoutDeletions = (s: string) => s.replace(/\[[^[\]]*\]/g, ' ');

/**
 * True when `quote` appears word for word in `source`. A quote may include the words the
 * bill deletes, as the text prints them, or skip them, as the amended law will read.
 * Where it skips words with "...", every part must pass on its own.
 */
export function evidenceInSource(quote: string | null, source: string): boolean {
  const parts = (quote ?? '').split(/\.{3}|…/).filter((part) => /[\p{L}\p{N}]/u.test(part));
  if (parts.length > 1) return parts.every((part) => evidenceInSource(part, source));
  if ((quote ?? '').trim().length < MIN_EVIDENCE_CHARS) return false;
  const q = evidenceWords(quote ?? '');
  return (
    q.trim() !== '' &&
    (evidenceWords(source).includes(q) ||
      evidenceWords(withoutDeletions(source)).includes(evidenceWords(withoutDeletions(quote ?? ''))))
  );
}

type RecordedSummary = { summary: string; who_may_affect: string | null; audience_evidence: string | null };

function isRecordedSummary(v: unknown): v is RecordedSummary {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  const nullableString = (x: unknown) => x === null || typeof x === 'string';
  return (
    typeof o.summary === 'string' &&
    o.summary.trim() !== '' &&
    nullableString(o.who_may_affect) &&
    nullableString(o.audience_evidence)
  );
}

type CheckedSentence = { evidence: string[]; problem: string | null; final_sentence: string | null };

type FactCheck = {
  sentences: CheckedSentence[];
  audience_evidence: string | null;
  final_who_may_affect: string | null;
};

function isFactCheck(v: unknown): v is FactCheck {
  const o = v as Record<string, unknown> | null;
  const sentences = o?.sentences;
  const nullableString = (x: unknown) => x === null || typeof x === 'string';
  return (
    nullableString(o?.audience_evidence) &&
    nullableString(o?.final_who_may_affect) &&
    Array.isArray(sentences) &&
    sentences.every(
      (c) =>
        typeof c === 'object' &&
        c !== null &&
        Array.isArray(c.evidence) &&
        c.evidence.every((e: unknown) => typeof e === 'string') &&
        (c.final_sentence === null || typeof c.final_sentence === 'string'),
    )
  );
}

type Verdicts = { lines: { source_says: string; verdict: string }[] };

function isVerdicts(v: unknown, count: number): v is Verdicts {
  const lines = (v as { lines?: unknown } | null)?.lines;
  return Array.isArray(lines) && lines.length === count && lines.every((l) => VERDICTS.includes(l?.verdict));
}

/** Why a checked sentence cannot be used, or null when it can. */
function sentenceProblem(c: CheckedSentence, source: string): string | null {
  if (!c.final_sentence?.trim()) return `check removed it (${c.problem})`;
  const badQuote = c.evidence.length === 0 ? '(none given)' : c.evidence.find((q) => !evidenceInSource(q, source));
  if (badQuote !== undefined) return `quote not in the bill: ${badQuote}`;
  return c.evidence.some((q) => quoteShowsChange(q, source)) ? null : 'every quote is current law the bill only reprints';
}

export type BillSummaryResultV2 =
  | { aiSummary: string; basis: 'bill_text' | 'description'; costUsd: number | null }
  | { unavailable: string; costUsd: number | null };

/**
 * Drafts a v2 summary, corrects it against the source, then has the result judged as
 * written. Never throws: a failure of any call returns a sentinel, which callers must not
 * store. Text that was not judged is never returned.
 */
export async function generateBillSummaryV2(
  input: BillSummaryInputV2,
  anthropic: { messages: Pick<Anthropic['messages'], 'create'> } | null = getClient(),
): Promise<BillSummaryResultV2> {
  if (!anthropic) return { unavailable: SUMMARY_UNAVAILABLE_SENTINELS[0], costUsd: 0 };
  let costUsd: number | null = 0;
  /** The named tool's input, or null for a reply that is not a complete call to it. */
  const call = async (request: Anthropic.MessageCreateParamsNonStreaming, tool: string): Promise<unknown> => {
    const message = await anthropic.messages.create(request, { timeout: 240_000 });
    const callUsd = estimateAnthropicCallUsd(KY_BILL_SUMMARY_MODEL, message.usage);
    costUsd = costUsd === null || callUsd === null ? null : costUsd + callUsd;
    const block = message.content.find((b) => b.type === 'tool_use' && b.name === tool);
    // A reply cut off at max_tokens can still hold a parseable but partial input.
    if (message.stop_reason !== 'tool_use' || !block) {
      console.warn(`[KY-Content] ${input.billNumber}: no complete ${tool} call (${message.stop_reason})`);
    }
    return message.stop_reason !== 'tool_use' || block?.type !== 'tool_use' ? null : block.input;
  };
  const unusable = () => ({ unavailable: SUMMARY_UNAVAILABLE_SENTINELS[1], costUsd });

  try {
    const draft = await call(buildBillSummaryRequestV2(input), BILL_SUMMARY_TOOL);
    if (!isRecordedSummary(draft)) return unusable();
    const source = [input.text?.body ?? input.description ?? '', input.editorNotes ?? ''].join('\n');
    const log = (line: string) => console.warn(`[KY-Content] ${input.billNumber}: ${line}`);

    // What is left without the lead sentence would pass for the whole bill, and it is not.
    let leadProblem: string | null = null;
    for (let attempt = 1; attempt <= CHECK_ATTEMPTS; attempt++) {
      const check = await call(
        buildFactCheckRequest(input, draft.summary.trim(), draft.who_may_affect?.trim() || null, leadProblem),
        FACT_CHECK_TOOL,
      );
      if (!isFactCheck(check) || check.sentences.length === 0) return unusable();
      const problems = check.sentences.map((c) => sentenceProblem(c, source));
      problems.forEach((p, i) => p && log(`sentence ${i + 1} dropped: ${p}`));
      leadProblem = problems[0];
      if (leadProblem) continue;

      const sentences = check.sentences
        .filter((_, i) => !problems[i])
        .map((c) => c.final_sentence!.trim())
        .slice(0, MAX_SUMMARY_SENTENCES);
      const audience = evidenceInSource(check.audience_evidence, source) ? check.final_who_may_affect?.trim() : '';
      const audienceLine = audience ? `${AUDIENCE_CLAUSE_LABEL} ${audience}` : '';
      const lines = audienceLine ? [...sentences, audienceLine] : sentences;
      const verdicts = await call(buildVerdictRequest(input, lines), VERDICT_TOOL);
      if (!isVerdicts(verdicts, lines.length)) return unusable();
      const wrong = verdicts.lines.map((l) => l.verdict === 'wrong');
      lines.forEach((line, i) => wrong[i] && log(`judged wrong: "${line}" (${verdicts.lines[i].source_says})`));
      if (wrong[0]) {
        leadProblem = `it said "${lines[0]}", but ${verdicts.lines[0].source_says}`;
        continue;
      }
      const keepAudience = audienceLine && !wrong[sentences.length];
      return {
        aiSummary: sentences.filter((_, i) => !wrong[i]).join(' ') + (keepAudience ? `\n\n${audienceLine}` : ''),
        basis: input.text ? 'bill_text' : 'description',
        costUsd,
      };
    }
    return unusable();
  } catch (err) {
    const status = err instanceof Anthropic.APIError ? err.status : undefined;
    console.error('[KY-Content] Error generating summary:', err instanceof Error ? err.message : err);
    return { unavailable: SUMMARY_UNAVAILABLE_SENTINELS[status === 429 ? 2 : 3], costUsd };
  }
}

/** AI-generated plain-language summary of a local ordinance */
export async function generateOrdinanceSummary(ordinance: KYOrdinance): Promise<string> {
  const jurisdiction = ordinance.jurisdiction === 'louisville' ? 'Louisville' : 'Lexington';
  const prompt = `Summarize this ${jurisdiction}, Kentucky local ordinance in 2-3 plain-language sentences.
Include why it matters to residents.

${ordinance.ordinance_number ? `Ordinance Number: ${ordinance.ordinance_number}` : ''}
Title: ${ordinance.title}
${ordinance.description ? `Description: ${ordinance.description}` : ''}
${ordinance.status ? `Status: ${ordinance.status}` : ''}
${ordinance.topics?.length ? `Topics: ${ordinance.topics.join(', ')}` : ''}`;
  return generateSummary(prompt);
}

/** AI-generated plain-language summary of an executive order */
export async function generateEOSummary(eo: KYExecutiveOrder): Promise<string> {
  const prompt = `Summarize this Kentucky Governor's Executive Order in 2-3 plain-language sentences.
Include why it matters to Kentuckians.

EO Number: ${eo.eo_number}
Title: ${eo.title}
${eo.description ? `Description: ${eo.description}` : ''}
${eo.governor ? `Governor: ${eo.governor}` : ''}
${eo.signed_date ? `Signed: ${eo.signed_date}` : ''}
${eo.topics?.length ? `Topics: ${eo.topics.join(', ')}` : ''}`;
  return generateSummary(prompt);
}

/** AI-generated plain-language summary of a school board action */
export async function generateSchoolBoardSummary(item: KYSchoolBoardItem): Promise<string> {
  const district = item.district === 'jcps'
    ? 'Jefferson County Public Schools (JCPS)'
    : 'Fayette County Public Schools (FCPS)';
  const prompt = `Summarize this ${district} school board action in 2-3 plain-language sentences.
Include why it matters to Kentucky families and students.

Title: ${item.title}
${item.description ? `Description: ${item.description}` : ''}
${item.category ? `Category: ${item.category}` : ''}
${item.vote_result ? `Vote Result: ${item.vote_result}` : ''}
${item.meeting_date ? `Meeting Date: ${item.meeting_date}` : ''}`;
  return generateSummary(prompt);
}

