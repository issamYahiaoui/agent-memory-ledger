# [0.11.0](https://github.com/issamYahiaoui/agent-memory-ledger/compare/v0.10.0...v0.11.0) (2026-12-15)

### Features

* **memories:** confirm forget with single-use Countersign tokens ([856d5c1](https://github.com/issamYahiaoui/agent-memory-ledger/commit/856d5c11308479a836e80ebd985e9c1d4818342c))

# [0.10.0](https://github.com/issamYahiaoui/agent-memory-ledger/compare/v0.9.0...v0.10.0) (2026-12-14)

### Features

* **cli:** add pnpm ledger:verify to diff the projection with the ledger ([a3a7682](https://github.com/issamYahiaoui/agent-memory-ledger/commit/a3a76820d103aa193a5a7df4b8abe66a2fdc45e3))
* **memories:** replay every ledger stream and report projection drift ([508feb8](https://github.com/issamYahiaoui/agent-memory-ledger/commit/508feb8cdb93a7f5096766aa754ae761bf0fd9b0))

# [0.9.0](https://github.com/issamYahiaoui/agent-memory-ledger/compare/v0.8.0...v0.9.0) (2026-12-11)

### Features

* **api:** return the merged statement and its merger with each decision ([c2a8cf3](https://github.com/issamYahiaoui/agent-memory-ledger/commit/c2a8cf3804e2ab40bcf3aa3606fa47b19e6c22e7))
* **inspector:** show a merge as a diff titled with the merger that wrote it ([8097b27](https://github.com/issamYahiaoui/agent-memory-ledger/commit/8097b27d30862dffe4d0983c63e92df5bdb5f38c))
* **policy:** write merged statements through a FactMerger port and record them ([bfb4706](https://github.com/issamYahiaoui/agent-memory-ledger/commit/bfb47061b89aaf080d92b8920c9b71bc48996e52))

# [0.8.0](https://github.com/issamYahiaoui/agent-memory-ledger/compare/v0.7.0...v0.8.0) (2026-12-10)

### Features

* **api:** accept occurredAt per turn, and statedAt on memories and remember ([461e098](https://github.com/issamYahiaoui/agent-memory-ledger/commit/461e09864b215f696aece8e1720cc40460bb1b14))
* **client:** send turn and statement times, and read statedAt back ([9163ef3](https://github.com/issamYahiaoui/agent-memory-ledger/commit/9163ef387682d57412422d5cd2384e0367dfc16e))
* **eval:** date LongMemEval turns by session and recall as of the question date ([3af14df](https://github.com/issamYahiaoui/agent-memory-ledger/commit/3af14df91da96497c89631d677850f1e48329499))
* **inspector:** show when each memory was stated beside when it was updated ([5278240](https://github.com/issamYahiaoui/agent-memory-ledger/commit/52782403e70929b565d29013876968dbefcd804d))
* **memories:** record when a fact was stated, in the ledger and the projection ([16153c2](https://github.com/issamYahiaoui/agent-memory-ledger/commit/16153c21958cc989f7b5f64284c530a12b1e4099))
* **retrieval:** decay recency from when a fact was stated, as of a given time ([942f6e3](https://github.com/issamYahiaoui/agent-memory-ledger/commit/942f6e3f1ac848be7ebcb0e0253eaf76d9d0b5cc))

# [0.7.0](https://github.com/issamYahiaoui/agent-memory-ledger/compare/v0.6.0...v0.7.0) (2026-12-09)

### Features

* **retrieval:** search large subjects through an HNSW index per embedder ([8987419](https://github.com/issamYahiaoui/agent-memory-ledger/commit/89874191dad44f72a829d2ac9b6354a443712210))

### Performance Improvements

* **retrieval:** index the lookup of memories that still need an embedding ([096fa66](https://github.com/issamYahiaoui/agent-memory-ledger/commit/096fa6658ec617c86177a34793fc968fac52cbfb))

# [0.6.0](https://github.com/issamYahiaoui/agent-memory-ledger/compare/v0.5.0...v0.6.0) (2026-12-08)

### Features

* **auth:** issue, list and revoke keys over HTTP behind ADMIN_API_KEY ([56f08a2](https://github.com/issamYahiaoui/agent-memory-ledger/commit/56f08a233cb9a21e72fc8151750283090fe5f462))
* **auth:** list and revoke tenant keys, and check a configured admin key ([70f3195](https://github.com/issamYahiaoui/agent-memory-ledger/commit/70f3195126b9d031af0149f234d2fdb9e719e630))
* **client:** issueKey, listKeys and revokeKey for the admin routes ([ee44337](https://github.com/issamYahiaoui/agent-memory-ledger/commit/ee44337a79f9077ce0c53c52b496f325f2e1418a))

# [0.5.0](https://github.com/issamYahiaoui/agent-memory-ledger/compare/v0.4.2...v0.5.0) (2026-12-07)

### Features

* **auth:** rate limit every API key, 429 with Retry-After over the window ([8d8fe3c](https://github.com/issamYahiaoui/agent-memory-ledger/commit/8d8fe3cad17fa51d52ffe8a181f208f4acce58b8))
* **budget:** cap what model calls may cost per month ([229a4d0](https://github.com/issamYahiaoui/agent-memory-ledger/commit/229a4d09b62bd87df1061ef005aeefe3c88b1c96))

## [0.4.2](https://github.com/issamYahiaoui/agent-memory-ledger/compare/v0.4.1...v0.4.2) (2026-12-06)

### Bug Fixes

* take the shared stylesheet with the violet accent ([dbf4a70](https://github.com/issamYahiaoui/agent-memory-ledger/commit/dbf4a70ea8ef7e0309d2b7aa872d2dc7c7d8a794))

## [0.4.1](https://github.com/issamYahiaoui/agent-memory-ledger/compare/v0.4.0...v0.4.1) (2026-12-04)

### Bug Fixes

* **ui:** update the shared stylesheet for stronger chip borders and a select arrow ([5cda820](https://github.com/issamYahiaoui/agent-memory-ledger/commit/5cda8204992560dee0f891d265bb5887c377903b))

# [0.4.0](https://github.com/issamYahiaoui/agent-memory-ledger/compare/v0.3.0...v0.4.0) (2026-12-03)

### Features

* **inspector:** shared blocks, icon theme switch and measured spacing ([55911e2](https://github.com/issamYahiaoui/agent-memory-ledger/commit/55911e22257674bb5d407bbe8ff82daca43620d0))
* **playground:** shared blocks, icon theme switch and measured spacing ([c60bcea](https://github.com/issamYahiaoui/agent-memory-ledger/commit/c60bceaf63a614094a062a9848aa1b68464d9dd1))

# [0.3.0](https://github.com/issamYahiaoui/agent-memory-ledger/compare/v0.2.0...v0.3.0) (2026-12-03)

### Features

* **demo:** record captions and title slides in black and white ([a13365f](https://github.com/issamYahiaoui/agent-memory-ledger/commit/a13365f4b4388be8a6600e9c60a5ba126de988d9))
* **inspector:** restyle in black and white with ink.css ([748ae96](https://github.com/issamYahiaoui/agent-memory-ledger/commit/748ae967fad14b676cfd0a1c6d99e7613d6c6989))
* **playground:** restyle in black and white with ink.css ([08ea92f](https://github.com/issamYahiaoui/agent-memory-ledger/commit/08ea92ff3f952d0b4d92d988f772139f5f0e547f))
* **playground:** run the policy, ledger and recall in the browser on PGlite ([0aee60b](https://github.com/issamYahiaoui/agent-memory-ledger/commit/0aee60b9909633a227ddc11877efcd314b55a2ea))

# [0.2.0](https://github.com/issamYahiaoui/agent-memory-ledger/compare/v0.1.0...v0.2.0) (2026-12-02)

### Features

* **bench:** measure recall latency at 10k and 100k memories and the share of each write decision ([aa01074](https://github.com/issamYahiaoui/agent-memory-ledger/commit/aa010744e5cb1ae2cac4becf3c92add951596242))
* **bench:** report write decision shares and latency for both comparators ([27a9b70](https://github.com/issamYahiaoui/agent-memory-ledger/commit/27a9b705a95d52f6ae0fe41363a713ba003343e6))
* **demo:** record the README demo and a captioned walkthrough with Playwright, regenerated on each release ([ff45da4](https://github.com/issamYahiaoui/agent-memory-ledger/commit/ff45da4369d80fe657d7ab99a17563cdb2a65d3e))
* **policy:** add an embedding fact comparator, selected with POLICY_COMPARATOR ([06a4029](https://github.com/issamYahiaoui/agent-memory-ledger/commit/06a40291d33665ddc25fd7a5ee041ddefc9254d7))
* **stats:** add make stats-render to publish result files without re-timing ([5b1df20](https://github.com/issamYahiaoui/agent-memory-ledger/commit/5b1df206c4376292ea3f5c9487ed9550d55d0aae))

# 0.1.0 (2026-12-01)

### Bug Fixes

* **build:** keep test helpers out of the production build ([788b85a](https://github.com/issamYahiaoui/agent-memory-ledger/commit/788b85abe4e79b01470c687ae5b73564a229cc2b))

### Features

* **api:** expose POST /conversations and GET /decisions ([51ea074](https://github.com/issamYahiaoui/agent-memory-ledger/commit/51ea074ba196814e1c5770bcf757ff71f0eee970))
* **auth:** authenticate every request with a per-tenant API key ([0e18b22](https://github.com/issamYahiaoui/agent-memory-ledger/commit/0e18b22fd16c4583f3e06f7907e670b6b1c3bf1e))
* **client:** add a typed TypeScript client that validates every response with Zod ([634df4b](https://github.com/issamYahiaoui/agent-memory-ledger/commit/634df4bed925fd942e0c0b7060bf4659f04202fa))
* **db:** add api_keys, record the embedding model and drop stale embeddings on content change ([6cbcf7c](https://github.com/issamYahiaoui/agent-memory-ledger/commit/6cbcf7c5645cd81ae9e1835de727e091d6af87fa))
* **db:** add Prisma schema and migration with pgvector and append-only ledger ([7f97ffb](https://github.com/issamYahiaoui/agent-memory-ledger/commit/7f97ffbd85d5870b9e0e3adcf7fe431d97ad454f))
* **demo:** add a seed script that tells a short story through every policy branch ([66210c3](https://github.com/issamYahiaoui/agent-memory-ledger/commit/66210c3849cadb1cd974ff9bc320b18b69750614))
* **eval:** measure recall on LongMemEval_S with the official retrieval metrics and a per-question report ([e66ba96](https://github.com/issamYahiaoui/agent-memory-ledger/commit/e66ba9655ec8cdd8dc30a6896250a471365fef79))
* **extraction:** extract candidate facts through an LLM port with @nestjs/ai and a heuristic fake ([efeda10](https://github.com/issamYahiaoui/agent-memory-ledger/commit/efeda10a84b1c70ed97cd154f6faab522a10e728))
* **inspector:** add the Next.js inspector: memories per subject, decision timeline, recall playground with score bars ([7785328](https://github.com/issamYahiaoui/agent-memory-ledger/commit/7785328c53acab62c6188e875b6a60331ea1feb0))
* **mcp:** serve remember, recall and forget over Streamable HTTP with @nestjs/mcp ([b0f3450](https://github.com/issamYahiaoui/agent-memory-ledger/commit/b0f3450f75eebcaf52ef3a0ad40d4eb7511ffda0))
* **memories:** add memory aggregate, value objects and ledger events ([0f405fc](https://github.com/issamYahiaoui/agent-memory-ledger/commit/0f405fcc322e703ae920a574c13706b40676f6ee))
* **memories:** add Prisma repository, HTTP API and module wiring ([212a73a](https://github.com/issamYahiaoui/agent-memory-ledger/commit/212a73ae28b9f8840ebd1035557d0d4279cd5b07))
* **memories:** add repository port, use cases and in-memory fake ([b347077](https://github.com/issamYahiaoui/agent-memory-ledger/commit/b34707731c2336618046d48a9239a9f521388bdf))
* **memories:** forget a memory in two steps with an HMAC confirmation token bound to its version ([c0c21d6](https://github.com/issamYahiaoui/agent-memory-ledger/commit/c0c21d6924a56aac9fe42c60f86fa218b44a08ee))
* **memories:** list a tenant's subjects with memory counts for the inspector ([64f693a](https://github.com/issamYahiaoui/agent-memory-ledger/commit/64f693a4b16dd320a6b7a8704c3db51d728a2f34))
* **ops:** add the obs compose profile with grafana/otel-lgtm and the Ledger dashboard (ADR 0009) ([3d3e22d](https://github.com/issamYahiaoui/agent-memory-ledger/commit/3d3e22d77310c488e0bcbbb05997651ad7aea89b))
* **policy:** add a deterministic lexical fact comparator ([5dd3ef0](https://github.com/issamYahiaoui/agent-memory-ledger/commit/5dd3ef0f6d99abbb86794d457e137fc644443e36))
* **policy:** add the write policy and the decision record to the domain ([372acd9](https://github.com/issamYahiaoui/agent-memory-ledger/commit/372acd9091cf76642c733fd982e42272827b0630))
* **policy:** apply decisions to memories and record them in an append-only ledger ([6fe22f2](https://github.com/issamYahiaoui/agent-memory-ledger/commit/6fe22f2b10991e78aa7ce0230b7ebaa4500d476e))
* **policy:** remember a stated fact through the write policy ([95f48c2](https://github.com/issamYahiaoui/agent-memory-ledger/commit/95f48c27e1040f37b7c85e3724f31b109455d2b7))
* **retrieval:** recall with similarity, recency decay and importance, and a score breakdown ([952e8cd](https://github.com/issamYahiaoui/agent-memory-ledger/commit/952e8cdb47cebca60a21b6990d042d4ca1b5009f))
* **telemetry:** export traces, metrics and JSON logs over OTLP with the GenAI conventions v0.1.0 ([dc78eba](https://github.com/issamYahiaoui/agent-memory-ledger/commit/dc78eba80a0af496248381da5b7663e0e0aab389))

# Changelog

All notable changes are recorded here by semantic-release from the conventional commits merged
to `main`. Versions stay below 1.0.0 until the public API is stable.
