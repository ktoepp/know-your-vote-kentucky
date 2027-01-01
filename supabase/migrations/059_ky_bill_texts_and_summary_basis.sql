-- 059_ky_bill_texts_and_summary_basis.sql
-- WS3-08: store the official text of the bill versions AI summaries are built from.
-- WS3-09a: record what each AI summary was built from.
--
-- Additive and idempotent. Apply before merging the code that writes these columns.
-- Down SQL is in the PR.

CREATE TABLE IF NOT EXISTS public.ky_bill_texts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id UUID NOT NULL REFERENCES public.ky_bills(id) ON DELETE CASCADE,
  -- LegiScan doc_id of the version that was fetched. One row per version, fetched once.
  doc_id INTEGER NOT NULL UNIQUE,
  text_type TEXT,
  text_date DATE,
  source_url TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  page_count INTEGER,
  char_count INTEGER NOT NULL,
  extracted_text TEXT NOT NULL,
  extractor TEXT NOT NULL,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ky_bill_texts_bill_id ON public.ky_bill_texts (bill_id);

-- No anon or authenticated policies: service role only.
ALTER TABLE public.ky_bill_texts ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.ky_bill_texts IS
  'Extracted text of official LRC bill PDFs, one row per LegiScan doc_id (WS3-08). Service role only. {+ +} marks added language and [ ] deleted language.';
COMMENT ON COLUMN public.ky_bill_texts.text_type IS
  'Version read: the one printed in the PDF header when recognized, else the LegiScan type.';

ALTER TABLE public.ky_bills
  ADD COLUMN IF NOT EXISTS ai_summary_basis TEXT
    CHECK (ai_summary_basis IN ('description', 'bill_text')),
  ADD COLUMN IF NOT EXISTS ai_summary_text_doc_id INTEGER,
  ADD COLUMN IF NOT EXISTS ai_summary_text_type TEXT,
  ADD COLUMN IF NOT EXISTS ai_summary_text_date DATE,
  ADD COLUMN IF NOT EXISTS ai_summary_prompt_version SMALLINT;

COMMENT ON COLUMN public.ky_bills.ai_summary_basis IS
  'What ai_summary was built from: description or bill_text. NULL = legacy v1 (description).';
COMMENT ON COLUMN public.ky_bills.ai_summary_text_doc_id IS
  'LegiScan doc_id of the version summarized, when ai_summary_basis = bill_text.';
COMMENT ON COLUMN public.ky_bills.ai_summary_text_type IS
  'Version summarized (LegiScan text type), when ai_summary_basis = bill_text.';
COMMENT ON COLUMN public.ky_bills.ai_summary_text_date IS
  'Date of the version summarized, when the source gives one.';
COMMENT ON COLUMN public.ky_bills.ai_summary_prompt_version IS
  'Prompt version that wrote ai_summary. NULL = legacy v1 summary.';
