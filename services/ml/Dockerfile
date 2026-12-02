FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /srv

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app

# Trained models are kept here (a volume in compose), so a restart does not train again.
ENV MODEL_DIR=/srv/models
RUN useradd --system --no-create-home ml && mkdir -p /srv/models && chown ml /srv/models
USER ml

EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
