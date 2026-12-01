# syntax=docker/dockerfile:1
# The inspector. Build from the repository root: docker build -f web/Dockerfile .

FROM node:22-bookworm-slim AS build
WORKDIR /repo
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/client/package.json ./packages/client/
COPY web/package.json ./web/
RUN pnpm install --frozen-lockfile --filter @agent-memory-ledger/inspector...
COPY packages/client ./packages/client
COPY web ./web
RUN pnpm --filter @agent-memory-ledger/client build && pnpm --filter @agent-memory-ledger/inspector build

FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=3001 HOSTNAME=0.0.0.0
COPY --from=build /repo/web/.next/standalone ./
USER node
EXPOSE 3001
CMD ["node", "web/server.js"]
