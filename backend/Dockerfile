# BuildMate AI backend: FastAPI + Uvicorn.
# Build:  docker build -t buildmate-api ./backend
# Run:    docker run --env-file backend/.env -p 8000:8000 buildmate-api
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

COPY requirements.txt .
RUN pip install -r requirements.txt

COPY alembic.ini .
COPY alembic ./alembic
COPY app ./app

# Run as an unprivileged user.
RUN useradd --create-home --uid 10001 buildmate
USER buildmate

EXPOSE 8000
# Most hosts set $PORT; default to 8000 locally. Proxy headers are trusted because the
# app runs behind the host's load balancer.
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*'"]
