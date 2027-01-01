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

Extraction took between 6 ms and 1.9 s. The cap is 800,000 characters (about 220,000 tokens, or $0.65 of input). `claude-sonnet-4-6` takes up to 1M tokens at the standard price. The largest 2026 act checked, HB 757, has 677,000 characters. A bill over the cap uses the official description, which describes the bill as introduced.

`unpdf` 3.1.1 (MIT, no dependencies) was chosen over `pdfjs-dist` (37 MB installed). It is a devDependency, so nothing under `src/app` may import it.

## Cost (estimates, at $3 in and $15 out per million tokens)

| What | Cost |
|---|---|
| One summary from bill text, with its fact-check | about $0.038 (about $0.015 from the description) |
| A session like 2025, including rewrites when a bill changes | about $77 |
| Peak month (February) | about $47 |
| WS3-10: 144 enacted 2026 bills that changed | about $13 |
| 20-bill evaluation (`fixtures/ai-eval/bills-20.json`), which has 4 very long bills | about $2.60 |

These figures come from character counts. They include long bills read in full: 13 documents in 2025 had PDFs over 450 KB, which adds about $3 to a session like 2025. A budget-year session like 2026 had 44, which adds about $14. The fact-check reads the bill from the prompt cache, at a tenth of the input price. The cost with the fact-check has not been measured yet.

## First evaluation (2027-01-01, dry run, nothing saved)

20 of 20 summaries were written in 40 s for $0.49, about $0.025 each. The read against each bill's text found errors, so prompt v2 and the extractor changed before any summary was stored:

- **HB 152:** the LRC printed a long deletion without its opening bracket, so deleted law read as current law. The extractor now reads the strike-through lines and restores a missing bracket.
- **SB 22:** the model combined two separate course limits into one wrong number. The prompt now forbids combining numbers.
- **HB 500, HB 282, HB 313:** the summaries commented on the source or added an effect the bill does not state. The prompt now forbids both.
- **HB 757:** the cap was 200,000 characters, so this act, HB 500, HB 895 and HB 904 used the description. HB 757's gives a premium cigar tax of 15% up to 60 cents, and the act says 6%. The cap is now 800,000.
- **HB 876:** the summary left out that the bill covers only property the customer owns. The prompt now asks for limiting conditions.
- **SB 122:** the summary said the bill adds a kind of treatment order that an existing law, repealed by the same bill, already allowed. The prompt now covers that case.

## Second evaluation (2027-01-01, dry run, nothing saved)

20 of 20 summaries were written from bill text for $1.65. Every sentence was compared with a quote from its bill: 7 matched, 7 stated something wrong, and 6 had a smaller wording problem. The first evaluation's largest errors were gone. What remained were single details, such as "may" for "shall" (SB 22), a deadline applied to the wrong people (HB 895), a dollar amount tied to the wrong purpose (SB 197) and a scope the bill does not have (HB 500).

Two changes followed. Summaries are shorter, at most 3 sentences and 75 words. A second call then checks each sentence against the bill, with word-for-word quotes, and corrects or drops it. Code drops any sentence whose quotes are not in the bill, and a summary that was not checked is never stored. The real model has not run these changes yet.
