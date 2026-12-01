// LongMemEval recall eval: `pnpm eval:longmemeval` (after `make eval-data`). Needs DATABASE_URL.
// Writes eval/results/longmemeval.json and eval/results/longmemeval.md.
import 'reflect-metadata';
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import { basename } from 'node:path';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { z } from 'zod';
import { AppModule } from '../../app.module.js';
import { AddMemory } from '../../memories/application/memory-use-cases.js';
import { Recall } from '../../retrieval/application/recall.js';
import { loadQuestions, selectSubset } from './dataset.js';
import { renderReport } from './report.js';
import { evaluateQuestion, summarise } from './run-eval.js';
import { emitEvaluationResults } from '../../telemetry/evaluation.js';

const env = z
  .object({
    LONGMEMEVAL_FILE: z.string().default('eval/data/longmemeval_s_cleaned.json'),
    LONGMEMEVAL_PER_TYPE: z.coerce.number().int().positive().default(10),
    LONGMEMEVAL_OUT: z.string().default('eval/results'),
  })
  .parse(process.env);

const commit = (() => {
  try {
    return execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
})();

const raw = await readFile(env.LONGMEMEVAL_FILE);
const sha256 = createHash('sha256').update(raw).digest('hex');
const questions = selectSubset(await loadQuestions(env.LONGMEMEVAL_FILE), env.LONGMEMEVAL_PER_TYPE);

Logger.overrideLogger(['error', 'warn']);
const app = await NestFactory.createApplicationContext(AppModule);
const addMemory = app.get(AddMemory);
const recall = app.get(Recall);
const tenantId = `eval-${Date.now().toString()}`;

const results = [];
try {
  for (const [i, question] of questions.entries()) {
    const result = await evaluateQuestion(question, tenantId, addMemory, recall);
    results.push(result);
    console.log(
      `[${i + 1}/${questions.length}] ${result.questionId} ${result.questionType}: all@5=${result.session['@5'].recallAll} any@5=${result.session['@5'].recallAny}`,
    );
  }
} finally {
  await app.close();
}

const summary = summarise(results);
const meta = {
  dataset: basename(env.LONGMEMEVAL_FILE),
  sha256,
  perType: env.LONGMEMEVAL_PER_TYPE,
  commit,
  date: new Date().toISOString(),
  machine: `${cpus()[0]?.model ?? 'unknown cpu'} × ${cpus().length}, Node ${process.version}`,
};
await mkdir(env.LONGMEMEVAL_OUT, { recursive: true });
await writeFile(
  `${env.LONGMEMEVAL_OUT}/longmemeval.json`,
  `${JSON.stringify({ meta, summary, questions: results }, null, 2)}\n`,
);
await writeFile(`${env.LONGMEMEVAL_OUT}/longmemeval.md`, renderReport(meta, summary, results));
emitEvaluationResults(
  Object.entries(summary.session).map(([name, value]) => ({
    name: `longmemeval.session.${name}`,
    value,
    explanation: `${summary.questions} questions, embedder ${summary.embedder}`,
  })),
  commit,
);
console.log(JSON.stringify(summary.session, null, 2));
