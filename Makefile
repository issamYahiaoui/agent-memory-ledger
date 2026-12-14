.PHONY: install dev build test test-unit test-e2e lint typecheck db migrate ledger-verify up down eval-data eval obs bench stats stats-check stats-render demo demo-seed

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

# Rebuilds every memory from ledger_events and diffs it with the memories projection.
ledger-verify: build
	pnpm ledger:verify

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

# Recall latency at 10k and 100k memories, HNSW against exact search, and decision shares;
# writes bench/results.json. The HNSW graph is built after loading, in 512 MB of memory.
bench: build
	PGOPTIONS='-c maintenance_work_mem=512MB' pnpm bench

# Regenerates stats/stats.json and the README "By the numbers" table (needs scc on PATH).
stats:
	node scripts/stats.ts

# Fails when the README table or the measured counts are out of date.
stats-check:
	node scripts/stats.ts --check

# Rewrites the README table from the committed result files, re-counting only lines of code,
# dependencies and unit tests (needs scc). Use after copying in a result from the Eval workflow.
stats-render:
	node scripts/stats.ts --render

# Regenerates assets/demo.gif, assets/demo.png and docs/walkthrough.mp4 from the running stack
# (`docker compose up`): seeds the story, then records the inspector with Playwright.
demo: demo-seed
	node demo/record.ts

# Sends the demo story (four short conversations about "ada") to the running stack.
demo-seed:
	pnpm build:client
	LEDGER_API_KEY=lk_local-development-key-for-compose-only-0000 node demo/seed.ts
