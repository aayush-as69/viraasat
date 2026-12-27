# syntax=docker/dockerfile:1
# Viraasat API and source-monitor worker image.
# Build from the repository root:  docker build -f apps/api/Dockerfile -t viraasat-api .
# The policy engine finds policies/ and fixtures/ by walking up from the package, so both are copied to /app.

FROM python:3.13-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    VIRAASAT_STORAGE_DIR=/data/storage

# Fonts with Devanagari coverage, Tesseract with Hindi, and the Pango/HarfBuzz libraries WeasyPrint needs for PDFs.
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      fonts-noto-core \
      tesseract-ocr tesseract-ocr-hin tesseract-ocr-eng \
      libpango-1.0-0 libpangoft2-1.0-0 libharfbuzz0b libharfbuzz-subset0 libfontconfig1 \
 && rm -rf /var/lib/apt/lists/*

RUN useradd --create-home --uid 10001 viraasat \
 && mkdir -p /data/storage \
 && chown -R viraasat:viraasat /data

WORKDIR /app/apps/api

# Pinned dependencies first, so code changes do not reinstall them.
COPY apps/api/requirements.lock ./requirements.lock
RUN pip install -r requirements.lock

COPY apps/api/pyproject.toml apps/api/alembic.ini ./
COPY apps/api/alembic ./alembic
COPY apps/api/viraasat ./viraasat
COPY policies /app/policies
COPY fixtures /app/fixtures
COPY THIRD_PARTY /app/THIRD_PARTY
COPY scripts/docker/api-entrypoint.sh /usr/local/bin/viraasat-entrypoint

USER viraasat
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import os, urllib.request; urllib.request.urlopen('http://127.0.0.1:%s/v1/health' % os.environ.get('PORT', '8000'), timeout=4)"

ENTRYPOINT ["viraasat-entrypoint"]
# FORWARDED_ALLOW_IPS: set to the platform proxy's addresses (or '*' when only the platform proxy can reach the container).
CMD ["sh", "-c", "exec uvicorn viraasat.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips=${FORWARDED_ALLOW_IPS:-127.0.0.1}"]
