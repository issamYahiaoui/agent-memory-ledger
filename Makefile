.PHONY: install dev build test test-unit test-e2e lint typecheck db migrate up down eval-data eval obs

install:
	pnpm install

# Postgres in Docker, the API on the host.
dev: db migrate
	pnpm dev

build:
	pnpm build

lint:
	pnpm lint

typecheck:
	pnpm typecheck

# Unit tests need nothing; integration and e2e tests need DATABASE_URL (see `make db`).
test: test-unit test-e2e

test-unit:
	pnpm test

test-e2e:
	pnpm test:e2e

db:
	docker compose up -d --wait db

migrate: build
	pnpm db:migrate

up:
	docker compose up --build

down:
	docker compose down

# LongMemEval (Wu et al., ICLR 2025), the cleaned release. About 280 MB, not committed.
LONGMEMEVAL_URL ?= https://huggingface.co/datasets/xiaowu0162/longmemeval-cleaned/resolve/main/longmemeval_s_cleaned.json

eval-data: eval/data/longmemeval_s_cleaned.json

eval/data/longmemeval_s_cleaned.json:
	mkdir -p eval/data
	curl -fL --retry 3 -o $@ $(LONGMEMEVAL_URL)

# Recall on a stable LongMemEval_S subset (LONGMEMEVAL_PER_TYPE questions per type, default 10).
eval: build eval-data
	pnpm eval:longmemeval

# Everything plus Grafana on http://localhost:3002 (admin/admin), dashboard "Ledger".
obs:
	OTEL_EXPORTER_OTLP_ENDPOINT=http://lgtm:4318 docker compose --profile obs up --build
