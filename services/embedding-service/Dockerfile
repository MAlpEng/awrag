# Self-hosted Embedding-Service (sentence-transformers, CPU).
# Quelle: /opt/embedding-service auf dem Produktionshost, hier als Teil des
# Self-Host-Stacks. Modell: paraphrase-multilingual-mpnet-base-v2, 768 Dimensionen.

FROM python:3.11-slim

WORKDIR /app

ENV PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    HF_HOME=/models \
    TRANSFORMERS_OFFLINE=0

# torch aus dem CPU-Index: sonst zieht pip die CUDA-Räder (>2 GB).
COPY requirements.txt ./requirements.txt
RUN pip install --extra-index-url https://download.pytorch.org/whl/cpu -r requirements.txt

COPY app ./app

# Modellgewichte als Build-Argument vorladen, damit der erste Upload nicht
# minutenlang auf einen Download wartet. Abschaltbar: --build-arg PREFETCH_MODEL=0
# (dann laedt der Service beim ersten Start, Volume /models noetig).
ARG PREFETCH_MODEL=1
RUN if [ "$PREFETCH_MODEL" = "1" ]; then \
      python -c "from sentence_transformers import SentenceTransformer; \
SentenceTransformer('sentence-transformers/paraphrase-multilingual-mpnet-base-v2')" ; \
    fi

RUN useradd --create-home --uid 10001 embed && chown -R embed:embed /app /models 2>/dev/null || true
USER embed

EXPOSE 8011

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=5 \
  CMD python -c "import urllib.request;urllib.request.urlopen('http://127.0.0.1:8011/health').read()"

# HOST/PORT kommen aus der Umgebung (compose setzt 0.0.0.0 im Container).
CMD ["sh", "-c", "exec uvicorn app.main:app --host ${HOST:-0.0.0.0} --port ${PORT:-8011} --workers 1 --log-level info"]
