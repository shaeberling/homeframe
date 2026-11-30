# The dashboard for other people (`--shared`) as a container, for Cloud Run or
# any other host: see docs/sharing.md. Its config, which holds the Home
# Assistant token, is mounted when it runs and is never part of the image.
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /app
COPY requirements.txt .
# Without Playwright, a third of the image: a shared dashboard renders no frame.
RUN grep -v '^playwright' requirements.txt > /tmp/requirements.txt \
    && pip install --no-cache-dir -r /tmp/requirements.txt
COPY homeframe homeframe
COPY web web

USER nobody
# Cloud Run says in $PORT where to listen.
CMD ["sh", "-c", "exec python -m homeframe --shared --config /secrets/config.yaml --host 0.0.0.0 --port ${PORT:-8080}"]
