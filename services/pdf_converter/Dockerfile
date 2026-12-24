# PDF-Konverter-Sidecar (PyMuPDF4LLM → Markdown).
# Faellt die App auf lokale Extraktion zurueck, wenn dieser Dienst nicht
# antwortet (src/lib/utils/pdf-processing.ts), der Stack bleibt also nutzbar.

FROM python:3.11-slim

WORKDIR /app

ENV PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

COPY requirements.txt ./requirements.txt
RUN pip install -r requirements.txt

COPY main.py ./main.py

RUN useradd --create-home --uid 10002 pdfconv
USER pdfconv

EXPOSE 8001

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=5 \
  CMD python -c "import urllib.request;urllib.request.urlopen('http://127.0.0.1:8001/docs').read()"

CMD ["sh", "-c", "exec uvicorn main:app --host ${HOST:-0.0.0.0} --port ${PORT:-8001} --workers 1"]
