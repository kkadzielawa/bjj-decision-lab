FROM python:3.12.8-slim
WORKDIR /app
RUN pip install --no-cache-dir uv==0.6.14
COPY backend/pyproject.toml backend/uv.lock ./
COPY backend/app ./app
RUN uv sync --frozen --no-dev
ENV PATH="/app/.venv/bin:${PATH}"
COPY knowledge ./knowledge
EXPOSE 8000
