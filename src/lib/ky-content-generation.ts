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
import { KY_DEFAULT_ANTHROPIC_MODEL, estimateAnthropicCallUsd } from './anthropic-model';
import { AUDIENCE_CLAUSE_LABEL } from './ai-summary-basis';
import { ADDED_CLOSE, ADDED_OPEN } from './bill-text-markers';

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
/** A shorter quote ("the", "a person") would match almost any bill. */
const MIN_EVIDENCE_CHARS = 20;

const SYSTEM_PROMPT_V2 = `You are a non-partisan civic education assistant for Know Your Vote Kentucky.
You write plain-language summaries of Kentucky bills for voters and record them with the ${BILL_SUMMARY_TOOL} tool.

How to read Kentucky bill text:
- ${ADDED_OPEN}text${ADDED_CLOSE} is language the bill ADDS to current law.
- [text] in square brackets is language the bill DELETES from current law.
- In a section that says a statute "is amended to read as follows", every word outside those marks is CURRENT LAW, printed for context. The bill does not create it. Never describe unmarked text in such a section as something the bill does.
- A section that creates a new section of KRS, a budget, a resolution, or a section that is not amending an existing statute is the bill's own language throughout, whether or not it is marked.
- **[text]** in double asterisks is language the Governor vetoed. It is not part of the law.
- When added language repeats language the bill deletes nearby, the bill only moves it. That is current law, not a change.
- "is repealed" means the bill removes that statute. If the bill also creates a section on the same subject, it replaces that law. Do not call it new.

Rules:
- summary: 2 to 4 sentences and no more than 110 words on what the bill changes, in plain language. Lead with the most significant change. If the bill is long, cover its main effects and do not imply the list is complete.
- Say only what the source says. Do not add a reason, benefit, drawback or likely result that the source does not state.
- Keep any condition that limits who or what the bill covers, such as a rule that applies only to property owners.
- Use ONLY the source given in the message and, when present, the editor-verified notes, which a human editor confirmed against the official text. Do not use outside knowledge.
- Describe the version you are given. If the bill text and the title or description disagree, follow the bill text.
- State numbers, dollar amounts, ages, dates and deadlines exactly as the source gives them, and leave out any you are unsure of. Never add up or combine numbers, and keep the period or group each number applies to.
- Match the breadth of the source. Do not narrow a broad noun or add groups the source does not name.
- Do not mention the source itself, such as whether the full text was available or what could not be confirmed.
- Do not include status or procedure: chamber, committee, hearing dates, vote counts, or whether the bill has passed. The page shows those separately.
- who_may_affect: a short phrase naming only the people or organizations the bill directly gives a new duty, right, penalty, benefit or eligibility rule. Use null when that is unclear, and for resolutions that only honor someone or set a chamber's own rules.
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
  const source = input.text
    ? `Official bill text (${input.text.versionLabel} version${input.text.date ? `, dated ${input.text.date}` : ''}):\n<bill_text>\n${input.text.body}\n</bill_text>`
    : `Source: the LRC description of the bill as introduced:\n<description>\n${input.description?.trim() || '(none)'}\n</description>`;
  const notes = input.editorNotes?.trim();
  return {
    model: KY_CONTENT_MODEL,
    max_tokens: 800,
    system: SYSTEM_PROMPT_V2,
    messages: [
      {
        role: 'user',
        content: [
          `Bill number: ${input.billNumber}`,
          `Title: ${input.title}`,
          ...(notes ? [`Editor-verified notes: ${notes}`] : []),
          source,
          `Record the summary with the ${BILL_SUMMARY_TOOL} tool.`,
        ].join('\n\n'),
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
    ],
    // claude-sonnet-4-6 accepts a forced tool. Newer models reject it with a 400, so a
    // model switch must change this to `auto` or structured outputs.
    tool_choice: { type: 'tool', name: BILL_SUMMARY_TOOL },
  };
}

function normalizeForEvidence(s: string): string {
  return s
    .split(ADDED_OPEN).join('')
    .split(ADDED_CLOSE).join('')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    // Words split by a hyphen at a line end ("twenty-\nfive") compare as one word.
    .replace(/-\s+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** True when `quote` appears word for word in `source`, ignoring case, spacing and change marks. */
export function evidenceInSource(quote: string | null, source: string): boolean {
  const q = normalizeForEvidence(quote ?? '');
  return q.length >= MIN_EVIDENCE_CHARS && normalizeForEvidence(source).includes(q);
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

export type BillSummaryResultV2 =
  | { aiSummary: string; basis: 'bill_text' | 'description'; costUsd: number | null }
  | { unavailable: string; costUsd: number | null };

/** Generates a v2 summary. Never throws: a failure returns a sentinel, which callers must not store. */
export async function generateBillSummaryV2(
  input: BillSummaryInputV2,
  anthropic: { messages: Pick<Anthropic['messages'], 'create'> } | null = getClient(),
): Promise<BillSummaryResultV2> {
  if (!anthropic) return { unavailable: SUMMARY_UNAVAILABLE_SENTINELS[0], costUsd: 0 };
  let message: Anthropic.Message;
  try {
    message = await anthropic.messages.create(buildBillSummaryRequestV2(input), { timeout: 60_000 });
  } catch (err) {
    const status = err instanceof Anthropic.APIError ? err.status : undefined;
    console.error('[KY-Content] Error generating summary:', err instanceof Error ? err.message : err);
    return { unavailable: SUMMARY_UNAVAILABLE_SENTINELS[status === 429 ? 2 : 3], costUsd: 0 };
  }
  const costUsd = estimateAnthropicCallUsd(KY_CONTENT_MODEL, message.usage);
  const block = message.content.find((b) => b.type === 'tool_use');
  // A reply cut off at max_tokens can still hold a parseable but partial input.
  if (message.stop_reason === 'max_tokens' || block?.type !== 'tool_use' || !isRecordedSummary(block.input)) {
    return { unavailable: SUMMARY_UNAVAILABLE_SENTINELS[1], costUsd };
  }
  const recorded = block.input;
  const audience = recorded.who_may_affect?.trim();
  const source = input.text?.body ?? input.description ?? '';
  const keepAudience = !!audience && evidenceInSource(recorded.audience_evidence, source);
  return {
    aiSummary: recorded.summary.trim() + (keepAudience ? `\n\n${AUDIENCE_CLAUSE_LABEL} ${audience}` : ''),
    basis: input.text ? 'bill_text' : 'description',
    costUsd,
  };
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

