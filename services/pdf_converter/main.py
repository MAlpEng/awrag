from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.responses import JSONResponse
import pymupdf4llm
import ftfy
import re
import logging
import tempfile
import os
import unicodedata

# Configure logging
debug = False
logging.basicConfig(level=logging.DEBUG if debug else logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title="awRAG PDF Converter Sidecar", debug=debug)


def clean_extracted_markdown(text: str) -> str:
    text = text.replace('\ufffd', '')
    text = re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]', '', text)
    text = re.sub(r'[^\S\n]+', ' ', text)
    text = re.sub(r'[ \t]+\n', '\n', text)
    text = re.sub(r'\n{3,}', '\n\n', text)
    return text.strip()


ARABIC_PRESENTATION_FORMS_A = re.compile(r'[\uFB50-\uFDFF]')
ARABIC_PRESENTATION_FORMS_B = re.compile(r'[\uFE70-\uFEFF]')
ARABIC_STANDARD = re.compile(r'[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]')


def normalize_arabic_text(text: str) -> str:
    lines = text.split('\n')
    fixed_lines = []

    for line in lines:
        if ARABIC_PRESENTATION_FORMS_A.search(line) or ARABIC_PRESENTATION_FORMS_B.search(line):
            try:
                normalized = unicodedata.normalize('NFKC', line)
                fixed_lines.append(normalized)
            except Exception:
                fixed_lines.append(line)
        else:
            fixed_lines.append(line)

    return '\n'.join(fixed_lines)


def contains_mostly_image_placeholders(text: str) -> bool:
    placeholder_count = len(re.findall(r'picture.*intentionally omitted', text, re.IGNORECASE))
    if placeholder_count < 2:
        return False
    meaningful_text = re.sub(r'\*\*==>.+?<==\*\*', '', text).strip()
    meaningful_text = re.sub(r'!\[.*?\]\(.*?\)', '', meaningful_text).strip()
    words = re.findall(r'[\w\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]{2,}', meaningful_text)
    return len(words) < 20


PAGE_MARKER_RE = re.compile(r'^<!--\s*page:\s*\d+\s*-->\s*$', re.MULTILINE)


def page_marked_markdown(pages: list) -> str:
    """Join per-page markdown, each page preceded by a marker line.

    The chunker (src/lib/utils/markdown-chunking.ts) reads `<!-- page: N -->`,
    strips it from the chunk text and stores N as the chunk's source page.
    """
    parts = []
    for number, page_text in enumerate(pages, start=1):
        parts.append(f"<!-- page: {number} -->\n{(page_text or '').strip()}")
    return '\n\n'.join(parts)


def extract_text_with_fitz(pdf_bytes: bytes) -> str:
    import fitz
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    pages_text = []
    for number, page in enumerate(doc, start=1):
        page_text = page.get_text(sort=True)
        pages_text.append(f"<!-- page: {number} -->\n{page_text.strip()}")
    doc.close()
    return '\n\n'.join(pages_text)


@app.post("/convert")
async def convert_pdf(file: UploadFile = File(...)):
    """
    Convert uploaded PDF to Markdown using pymupdf4llm.
    Falls back to fitz text extraction when pymupdf4llm produces only image placeholders.
    """
    if not file.filename.lower().endswith('.pdf'):
        return JSONResponse(
            status_code=400,
            content={
                "error": "Only PDF files are supported",
                "markdown": None
            }
        )
    
    try:
        pdf_bytes = await file.read()
        
        with tempfile.NamedTemporaryFile(suffix='.pdf', delete=False) as tmp:
            tmp.write(pdf_bytes)
            tmp_path = tmp.name

        try:
            page_chunks = pymupdf4llm.to_markdown(doc=tmp_path, use_layout=True, page_chunks=True)
            if isinstance(page_chunks, str):
                # Older pymupdf4llm versions return one string even with page_chunks=True
                page_markdowns = [page_chunks]
            else:
                page_markdowns = []
                for chunk in page_chunks:
                    if isinstance(chunk, dict):
                        page_markdowns.append(chunk.get("text") or "")
                    else:
                        page_markdowns.append(str(chunk))
            markdown_content = page_marked_markdown(page_markdowns)
            markdown_content = ftfy.fix_text(markdown_content)
            markdown_content = normalize_arabic_text(markdown_content)
            markdown_content = clean_extracted_markdown(markdown_content)

            # The placeholder check must see the extracted text, not our page markers.
            text_without_markers = PAGE_MARKER_RE.sub('', markdown_content)
            if contains_mostly_image_placeholders(text_without_markers):
                logger.info("pymupdf4llm produced mostly image placeholders, falling back to fitz text extraction")
                fitz_text = extract_text_with_fitz(pdf_bytes)
                fitz_text = ftfy.fix_text(fitz_text)
                fitz_text = normalize_arabic_text(fitz_text)
                fitz_text = clean_extracted_markdown(fitz_text)
                if len(fitz_text) > len(markdown_content):
                    logger.info(f"fitz fallback produced more content ({len(fitz_text)} vs {len(markdown_content)} chars)")
                    markdown_content = fitz_text
                else:
                    logger.info(f"fitz fallback did not improve content, keeping pymupdf4llm output")
        finally:
            os.unlink(tmp_path)
        
        import fitz
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        page_count = doc.page_count
        doc.close()
        
        return {
            "markdown": markdown_content,
            "page_count": page_count
        }
        
    except Exception as e:
        logger.error(f"PDF conversion failed: {str(e)}")
        return {
            "error": str(e),
            "markdown": None
        }


@app.get("/health")
async def health_check():
    """
    Health check endpoint for monitoring.
    """
    return {"status": "ok"}
