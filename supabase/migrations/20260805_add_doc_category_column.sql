-- ============================================================================
-- Add doc_category generated column to documents table
-- ============================================================================
-- Date: 2026-08-05
-- Task: Normalize document type classification into a fixed enum for search
--       filtering. Maps both LLM-extracted document_type/doc_category and
--       Zotero itemType values to a unified category set.
--
-- Categories:
--   academic_paper      - Peer-reviewed articles, conference papers, journals
--   technical_report    - Technical reports, proposals, vision docs
--   cv_resume           - CVs, resumes, professional profiles, Lebenslauf
--   presentation        - Slides, deck materials
--   manual              - User guides, documentation
--   email_correspondence - Emails, recruitment comms
--   educational_material - Teaching notes, lectures, tutorials
--   contract_legal      - Contracts, legal agreements
--   personal_finance    - Tax docs, personal financial records
--   business_finance    - Invoices, budgets, business financials
--   blog_post           - Blog posts, opinion pieces
--   book                - Books, book sections
--   thesis              - Theses, dissertations
--   webpage             - Web pages, online content
--   other               - Unclassifiable or misc
--   NULL                - No classification available (unclassified)
-- ============================================================================

ALTER TABLE documents ADD COLUMN doc_category text GENERATED ALWAYS AS (
  CASE
    -- New doc_category from updated summary Edge Function takes priority
    WHEN metadata->'normalized'->>'doc_category' IN (
      'academic_paper', 'technical_report', 'cv_resume', 'presentation',
      'manual', 'email_correspondence', 'educational_material',
      'contract_legal', 'personal_finance', 'business_finance',
      'blog_post', 'book', 'thesis', 'webpage', 'other'
    ) THEN metadata->'normalized'->>'doc_category'

    -- Zotero itemType mapping
    WHEN metadata->'normalized'->>'itemType' = 'journalArticle' THEN 'academic_paper'
    WHEN metadata->'normalized'->>'itemType' = 'conferencePaper' THEN 'academic_paper'
    WHEN metadata->'normalized'->>'itemType' = 'book' THEN 'book'
    WHEN metadata->'normalized'->>'itemType' = 'bookSection' THEN 'book'
    WHEN metadata->'normalized'->>'itemType' = 'thesis' THEN 'thesis'
    WHEN metadata->'normalized'->>'itemType' = 'webpage' THEN 'webpage'

    -- Legacy document_type mapping (LLM-extracted, pre-doc_category)
    WHEN LOWER(metadata->'normalized'->>'document_type') IN ('cv', 'resume', 'curriculum vitae', 'professional profile', 'personal profile', 'professional resume', 'lebenslauf', 'professional_cv') THEN 'cv_resume'
    WHEN metadata->'normalized'->>'document_type' IN ('academic paper', 'academic paper|technical report|book|thesis|presentation|manual|other') THEN 'academic_paper'
    WHEN metadata->'normalized'->>'document_type' = 'technical report' THEN 'technical_report'
    WHEN metadata->'normalized'->>'document_type' = 'thesis' THEN 'thesis'
    WHEN metadata->'normalized'->>'document_type' = 'presentation' THEN 'presentation'
    WHEN metadata->'normalized'->>'document_type' = 'manual' THEN 'manual'
    WHEN metadata->'normalized'->>'document_type' IN ('email correspondence', 'email', 'recruitment communication') THEN 'email_correspondence'
    WHEN metadata->'normalized'->>'document_type' IN ('educational material', 'مذكرة تعليمية') THEN 'educational_material'
    WHEN metadata->'normalized'->>'document_type' = 'contract' THEN 'contract_legal'
    WHEN metadata->'normalized'->>'document_type' = 'tax document' THEN 'personal_finance'
    WHEN metadata->'normalized'->>'document_type' = 'blog post' THEN 'blog_post'
    WHEN metadata->'normalized'->>'document_type' IN ('technical proposal', 'technical vision document') THEN 'technical_report'
    WHEN metadata->'normalized'->>'document_type' = 'other' THEN 'other'

    ELSE NULL
  END
) STORED;

CREATE INDEX idx_documents_doc_category ON documents(doc_category) WHERE doc_category IS NOT NULL;

COMMENT ON COLUMN documents.doc_category IS 'Normalized document category for search filtering. Fixed enum: academic_paper, technical_report, cv_resume, presentation, manual, email_correspondence, educational_material, contract_legal, personal_finance, business_finance, blog_post, book, thesis, webpage, other. NULL means unclassified. Populated from metadata.normalized.doc_category (new), metadata.normalized.itemType (Zotero), or metadata.normalized.document_type (legacy).';
