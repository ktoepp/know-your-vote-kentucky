# Where bill text for AI summaries comes from (WS3-07)

Measured 2027-01-01. Decision: **LRC PDFs**, extracted with `unpdf`.

## Rule and outcome

The rule is to use LegiScan `getBillText` only if projected peak-month LegiScan use, plus the text fetches, stays at or below 6,000 queries (60% of the cap). Projected peak use is 3,900 to 5,500, and text would add about 700 to 1,000. The high estimate passes 6,000, so text comes from the official PDFs already linked on each bill page. That uses no LegiScan quota.

The LRC needs an exception to the operating manual's "no new crawl targets" rule (§4). It takes effect when the owner merges it.

## What the PDFs contain

- Every 2025 and 2026 text document is a PDF on `apps.legislature.ky.gov`: 1,979 in 2025 and 2,437 in 2026.
- **Bills reprint whole statutes.** Added language is bold italic and underlined, and deleted language is in [brackets]. Plain extraction loses the bold italic, so current law would look new. The extractor marks additions as `{+ +}`, and the prompt explains the marks. A PDF whose fonts cannot be read fails instead of passing unmarked.
- **One URL serves several versions.** Engrossed and Enrolled both link to `bill.pdf`, which changes over time. The version shown to readers comes from the PDF's page header when it has one we recognize, else from LegiScan's label.
- **No dates.** Every `legiscan_texts` date is `0000-00-00`, so the basis line names the version only. It adds a date if the source ever gives one.
- **No `Comm Sub` type.** Kentucky data never uses it. Changed bills are found through the bill history.

## Measurements

18 PDFs fetched, all with a usable text layer. No LegiScan queries and no Anthropic calls.

| Document | Characters |
|---|---|
| HB 638 (introduced) | 315 |
| SB 70 | 10,305 |
| SB 2 | about 38,000 |
| SB 197 (enrolled) | about 101,000 |
| HB 500 (budget) | about 373,000 |

Extraction took between 6 ms and 1.9 s. The cap is 200,000 characters (about 50,000 tokens). Of the bills measured, only the budget is over it, and bills over the cap use the official description.

`unpdf` 3.1.1 (MIT, no dependencies) was chosen over `pdfjs-dist` (37 MB installed). It is a devDependency, so nothing under `src/app` may import it.

## Cost (estimates, at $3 in and $15 out per million tokens)

| What | Cost |
|---|---|
| One summary from bill text | about $0.023 (about $0.006 from the description) |
| A session like 2025, including rewrites when a bill changes | about $45 |
| Peak month (February) | about $27 |
| WS3-10: 144 enacted 2026 bills that changed | about $6.50 |
| 20-bill evaluation (`fixtures/ai-eval/bills-20.json`) | at most $1 |

Token counts come from character counts, not real calls. The time per call is also unmeasured. The scheduled job assumes 10 s, and the evaluation should confirm both.
