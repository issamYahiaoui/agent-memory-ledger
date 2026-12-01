# syntax=docker/dockerfile:1

# --- build: install everything and compile ------------------------------------------------
FROM node:22-bookworm-slim AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/client/package.json ./packages/client/
COPY web/package.json ./web/
RUN pnpm install --frozen-lockfile --filter agent-memory-ledger
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN pnpm build

# --- migrate: one-shot job that applies the Drizzle SQL migrations ------------------------
FROM build AS migrate
COPY drizzle ./drizzle
CMD ["node", "dist/shared/database/migrate.js"]

# --- runtime: production dependencies and compiled output only ----------------------------
FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/client/package.json ./packages/client/
COPY web/package.json ./web/
RUN pnpm install --frozen-lockfile --prod --ignore-scripts --filter agent-memory-ledger
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3000
CMD ["node", "--import", "./dist/telemetry/instrument.js", "dist/main.js"]
