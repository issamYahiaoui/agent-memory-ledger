// `make stats` regenerates stats/stats.json and the README "By the numbers" table from scc,
// Vitest, package.json, Docker, bench/results.json and eval/results/longmemeval.json.
// `make stats-check` (CI) fails when the counts or the README table are out of date.
// `make stats-render` refreshes only the deterministic counts (lines of code, dependencies, unit
// tests and their coverage) and rewrites the README table, keeping the recorded timings, coverage and image size:
// for publishing a result file produced elsewhere (the Eval workflow) without re-timing anything.
// Runs on Node 22 directly (type stripping); no dependencies.
import { execFileSync, execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';

const CHECK = process.argv.includes('--check');
const RENDER = process.argv.includes('--render');
const STATS_FILE = 'stats/stats.json';
const START = '<!-- STATS:START -->';
const END = '<!-- STATS:END -->';

interface Stats {
  loc: { source: number; tests: number; languages: Record<string, number> } | null;
  tests: { unit: number; integration: number };
  coveragePct: number | null;
  wallSeconds: { unit: number; integration: number | null } | null;
  dependencies: { service: number; client: number; inspector: number; playground: number };
  imageMb: number | null;
  measuredOn: { machine: string; commit: string; date: string } | null;
}

const run = (cmd: string, args: string[], env: Record<string, string> = {}) =>
  execFileSync(cmd, args, {
    encoding: 'utf8',
    env: { ...process.env, ...env },
    maxBuffer: 64e6,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- a typed JSON read for a script
const json = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;
const has = (cmd: string) => {
  try {
    execSync(`command -v ${cmd}`, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
};

const isTest = (path: string) =>
  /\.(spec|int-spec|e2e-spec)\.ts$/.test(path) ||
  /(^|\/)test\//.test(path) ||
  /(^|\/)e2e\//.test(path);

function linesOfCode(): Stats['loc'] {
  if (!has('scc')) return null;
  const files = JSON.parse(
    run('scc', [
      '--by-file',
      '--format',
      'json',
      // The shared stylesheet, its fonts and Countersign's test vectors are copied in unchanged;
      // they are not this project's code.
      '--exclude-dir',
      'node_modules,dist,.next,coverage,meta,fonts',
      '--not-match',
      '(^|/)(ink\\.css|countersign-vectors\\.json)$',
      'src',
      'packages/client/src',
      'web/app',
      'web/components',
      'web/lib',
      'web/e2e',
      'playground/src',
      'playground/e2e',
      'test',
      'demo',
      'scripts',
    ]),
  ) as { Name: string; Files: { Location: string; Code: number }[] }[];
  const loc = { source: 0, tests: 0, languages: {} as Record<string, number> };
  for (const language of files) {
    for (const file of language.Files) {
      if (isTest(file.Location)) loc.tests += file.Code;
      else {
        loc.source += file.Code;
        loc.languages[language.Name] = (loc.languages[language.Name] ?? 0) + file.Code;
      }
    }
  }
  return loc;
}

function vitest(config: string | null): { tests: number; seconds: number } {
  mkdirSync('.stats', { recursive: true });
  const out = `.stats/vitest-${config === null ? 'unit' : 'e2e'}.json`;
  const started = process.hrtime.bigint();
  const args = ['exec', 'vitest', 'run', '--reporter=json', `--outputFile=${out}`];
  if (config === null) args.push('--coverage', '--coverage.reporter=json-summary');
  else args.push('--config', config);
  run('pnpm', args);
  const seconds = Number(process.hrtime.bigint() - started) / 1e9;
  return { tests: json<{ numTotalTests: number }>(out).numTotalTests, seconds };
}

function dependencies(): Stats['dependencies'] {
  const count = (path: string) =>
    Object.keys(json<{ dependencies?: object }>(path).dependencies ?? {}).length;
  return {
    service: count('package.json'),
    client: count('packages/client/package.json'),
    inspector: count('web/package.json'),
    playground: count('playground/package.json'),
  };
}

function imageMb(): number | null {
  if (!has('docker')) return null;
  try {
    const bytes = Number(
      run('docker', [
        'image',
        'inspect',
        'agent-memory-ledger:stats',
        '--format',
        '{{.Size}}',
      ]).trim(),
    );
    return Math.round((bytes / 1e6) * 10) / 10;
  } catch {
    return null;
  }
}

function commit(): string {
  try {
    return run('git', ['rev-parse', '--short', 'HEAD']).trim();
  } catch {
    return 'unknown';
  }
}

const previous: Stats | null = existsSync(STATS_FILE) ? json<Stats>(STATS_FILE) : null;

function collect(): Stats {
  const unit = vitest(null);
  const integration = process.env['DATABASE_URL'] ? vitest('vitest.config.e2e.ts') : null;
  const coverage = json<{ total: { lines: { pct: number } } }>('coverage/coverage-summary.json');
  return {
    loc: linesOfCode() ?? previous?.loc ?? null,
    tests: {
      unit: unit.tests,
      integration: integration?.tests ?? previous?.tests.integration ?? 0,
    },
    coveragePct: coverage.total.lines.pct,
    wallSeconds: {
      unit: Math.round(unit.seconds * 10) / 10,
      integration: integration === null ? null : Math.round(integration.seconds * 10) / 10,
    },
    dependencies: dependencies(),
    imageMb: imageMb() ?? previous?.imageMb ?? null,
    measuredOn: {
      machine: `${cpus()[0]?.model ?? 'unknown'} × ${cpus().length}`,
      commit: commit(),
      date: new Date().toISOString().slice(0, 10),
    },
  };
}

/** The recorded stats with the counts that do not depend on the machine measured again. */
function refreshCounts(): Stats {
  if (previous === null) throw new Error(`${STATS_FILE} is missing: run make stats`);
  const loc = linesOfCode();
  if (loc === null) throw new Error('scc is not installed; it is needed to count lines of code');
  return {
    ...previous,
    loc,
    tests: { ...previous.tests, unit: vitest(null).tests },
    coveragePct: json<{ total: { lines: { pct: number } } }>('coverage/coverage-summary.json').total
      .lines.pct,
    dependencies: dependencies(),
  };
}

interface Bench {
  meta: { commit: string; date: string; machine: string; postgres: string; embedder: string };
  recall: {
    memories: number;
    totalP50Ms: number;
    totalP95Ms: number;
    overheadP50Ms: number;
    overheadP95Ms: number;
    runs: number;
    warmup: number;
    embedDelayMs: number;
    index?: string;
    efSearch?: number;
    rowsInTable?: number;
    indexBuildMs?: number;
    overlap?: { queries: number; k: number; ids: number; withinExactDistance: number };
  }[];
  writes: {
    comparator: string;
    decisions: number;
    shares: Record<string, number>;
    p50Ms: number;
    p95Ms: number;
  }[];
}
interface Eval {
  meta: { commit: string; date: string; dataset: string; perType: number };
  summary: { questions: number; embedder: string; session: Record<string, number> };
}

const ms = (x: number) => `${x.toFixed(1)} ms`;
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

function render(stats: Stats): string {
  const bench = existsSync('bench/results.json') ? json<Bench>('bench/results.json') : null;
  const evalRun = existsSync('eval/results/longmemeval.json')
    ? json<Eval>('eval/results/longmemeval.json')
    : null;
  const at =
    stats.measuredOn === null
      ? ''
      : `${stats.measuredOn.machine}, commit \`${stats.measuredOn.commit}\`, ${stats.measuredOn.date}`;
  const rows: [string, string, string][] = [];
  if (evalRun === null) {
    rows.push([
      'LongMemEval_S session recall_all@5',
      'not measured yet',
      '`make eval` (downloads the dataset), or the Eval workflow',
    ]);
  } else {
    rows.push([
      'LongMemEval_S session recall_all@5 / recall_any@5',
      `${pct(evalRun.summary.session['recallAll@5'] ?? 0)} / ${pct(evalRun.summary.session['recallAny@5'] ?? 0)}`,
      `\`make eval\`: ${evalRun.summary.questions} questions (${evalRun.meta.perType} per type, no abstention), \`${evalRun.summary.embedder}\`, commit \`${evalRun.meta.commit}\`, ${evalRun.meta.date.slice(0, 10)}`,
    ]);
  }
  if (bench !== null) {
    const where = `\`make bench\`: ${bench.recall[0]?.runs ?? 30} runs after ${bench.recall[0]?.warmup ?? 5} warm-up, ${bench.meta.machine}, Postgres ${bench.meta.postgres.split(' ')[0] ?? ''}, commit \`${bench.meta.commit}\`, ${bench.meta.date.slice(0, 10)}`;
    for (const r of bench.recall) {
      rows.push([
        `Recall latency at ${r.memories.toLocaleString('en-US')} memories (p50 / p95)`,
        `${ms(r.totalP50Ms)} / ${ms(r.totalP95Ms)}, of which Ledger ${ms(r.overheadP50Ms)} / ${ms(r.overheadP95Ms)}`,
        `${where}; fake embedder with a fixed ${r.embedDelayMs} ms delay, subtracted for Ledger's share${r.index === undefined ? '' : `; plan: ${r.index}`}`,
      ]);
    }
    for (const r of bench.recall) {
      if (r.overlap === undefined) continue;
      rows.push([
        `HNSW top-${r.overlap.k} against exact search at ${r.memories.toLocaleString('en-US')} memories`,
        `${pct(r.overlap.withinExactDistance)} as close as the exact ${r.overlap.k}th (same ids: ${pct(r.overlap.ids)})`,
        `\`make bench\`: ${r.overlap.queries} queries, \`ef_search\` ${r.efSearch ?? '?'}, ${(r.rowsInTable ?? 0).toLocaleString('en-US')} rows in the table; ties are common with the hashing embedder, so equal distances count as found`,
      ]);
    }
    for (const w of bench.writes) {
      rows.push([
        `Share of each write decision, ${w.comparator} comparator`,
        Object.entries(w.shares)
          .map(([k, v]) => `${k} ${pct(v)}`)
          .join(', '),
        `\`make bench\`: ${w.decisions} decisions on the synthetic workload in \`src/bench/workload.ts\`${w.comparator === 'embedding' ? ', hashing embedder' : ''}`,
      ]);
    }
    for (const w of bench.writes) {
      rows.push([
        `Write latency per conversation turn, ${w.comparator} comparator (p50 / p95)`,
        `${ms(w.p50Ms)} / ${ms(w.p95Ms)}`,
        `\`make bench\`: the ${w.decisions} writes above, ${bench.meta.machine}; extraction, policy and ledger commit`,
      ]);
    }
  }
  rows.push([
    'Lines of code (source / tests)',
    stats.loc === null
      ? 'not measured yet'
      : `${stats.loc.source.toLocaleString('en-US')} / ${stats.loc.tests.toLocaleString('en-US')}`,
    stats.loc === null
      ? '`make stats` with `scc` installed'
      : `scc: ${Object.entries(stats.loc.languages)
          .sort((a, b) => b[1] - a[1])
          .map(([l, n]) => `${l} ${n}`)
          .join(', ')}`,
  ]);
  rows.push([
    'Tests',
    `${stats.tests.unit} unit, ${stats.tests.integration} integration and end-to-end`,
    'Vitest, `make test` (integration needs Postgres)',
  ]);
  if (stats.coveragePct !== null)
    rows.push([
      'Line coverage (unit tests)',
      `${stats.coveragePct.toFixed(1)}%`,
      'Vitest v8 coverage of `src/` and the client',
    ]);
  if (stats.wallSeconds !== null) {
    rows.push([
      'Test suite wall time',
      `${stats.wallSeconds.unit} s unit${stats.wallSeconds.integration === null ? '' : `, ${stats.wallSeconds.integration} s integration`}`,
      `\`make stats\` on ${at}`,
    ]);
  }
  rows.push([
    'Direct runtime dependencies',
    `${stats.dependencies.service} service, ${stats.dependencies.client} client, ${stats.dependencies.inspector} inspector, ${stats.dependencies.playground} playground`,
    '`dependencies` in each package.json',
  ]);
  rows.push([
    'Docker image (API)',
    stats.imageMb === null ? 'not measured yet' : `${stats.imageMb} MB`,
    'runtime target, `docker image inspect` in CI',
  ]);
  return [
    START,
    '',
    '| Metric | Value | How it was measured |',
    '|---|---|---|',
    ...rows.map((r) => `| ${r.join(' | ')} |`),
    '',
    END,
  ].join('\n');
}

function replaceBlock(readme: string, block: string): string {
  const start = readme.indexOf(START);
  const end = readme.indexOf(END);
  if (start === -1 || end === -1) throw new Error(`README.md has no ${START} … ${END} block`);
  return readme.slice(0, start) + block + readme.slice(end + END.length);
}

if (CHECK) {
  if (previous === null) throw new Error(`${STATS_FILE} is missing: run make stats`);
  const problems: string[] = [];
  const readme = readFileSync('README.md', 'utf8');
  if (replaceBlock(readme, render(previous)) !== readme)
    problems.push('README table does not match stats/stats.json and the result files');
  const loc = linesOfCode();
  if (loc === null) problems.push('scc is not installed');
  else if (JSON.stringify(loc) !== JSON.stringify(previous.loc))
    problems.push(
      `lines of code changed: ${JSON.stringify(loc)} (recorded ${JSON.stringify(previous.loc)})`,
    );
  if (JSON.stringify(dependencies()) !== JSON.stringify(previous.dependencies))
    problems.push('dependency counts changed');
  const unit = vitest(null).tests;
  if (unit !== previous.tests.unit)
    problems.push(`unit test count is ${unit} (recorded ${previous.tests.unit})`);
  if (process.env['DATABASE_URL']) {
    const integration = vitest('vitest.config.e2e.ts').tests;
    if (integration !== previous.tests.integration)
      problems.push(
        `integration test count is ${integration} (recorded ${previous.tests.integration})`,
      );
  }
  if (problems.length > 0) {
    console.error(
      `By the numbers is out of date; run make stats and commit:\n- ${problems.join('\n- ')}`,
    );
    process.exit(1);
  }
  console.log('By the numbers is up to date.');
} else {
  const stats = RENDER ? refreshCounts() : collect();
  mkdirSync('stats', { recursive: true });
  writeFileSync(STATS_FILE, `${JSON.stringify(stats, null, 2)}\n`);
  writeFileSync('README.md', replaceBlock(readFileSync('README.md', 'utf8'), render(stats)));
  console.log(render(stats));
}
