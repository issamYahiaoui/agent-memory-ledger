.PHONY: install dev build test test-unit test-e2e lint typecheck db migrate up down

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
