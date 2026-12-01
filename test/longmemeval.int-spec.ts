import { NestFactory } from '@nestjs/core';
import { Logger, type INestApplicationContext } from '@nestjs/common';
import { AppModule } from '../src/app.module.js';
import { loadQuestions, selectSubset } from '../src/eval/longmemeval/dataset.js';
import { renderReport } from '../src/eval/longmemeval/report.js';
import { evaluateQuestion, summarise } from '../src/eval/longmemeval/run-eval.js';
import { AddMemory } from '../src/memories/application/memory-use-cases.js';
import { Recall } from '../src/retrieval/application/recall.js';
import { testDatabaseUrl } from './support/database.js';

/** The eval harness end to end on the mini fixture: real recall on Postgres, official metrics. */
describe('LongMemEval harness', () => {
  let app: INestApplicationContext;

  beforeAll(async () => {
    process.env['DATABASE_URL'] = testDatabaseUrl();
    delete process.env['LLM_API_KEY'];
    Logger.overrideLogger(['error']);
    app = await NestFactory.createApplicationContext(AppModule);
  });

  afterAll(async () => {
    await app.close();
  });

  it('produces a number and a per-question report', async () => {
    const questions = selectSubset(await loadQuestions('eval/fixtures/longmemeval-mini.json'), 10);
    const tenant = `eval-test-${Date.now().toString()}`;
    const results = [];
    for (const q of questions) {
      results.push(await evaluateQuestion(q, tenant, app.get(AddMemory), app.get(Recall)));
    }
    const dog = results.find((r) => r.questionId === 'mini_001');
    // Its other turn ("I just adopted a dog") counts as the separate session noans_mini_001.
    expect(dog?.topSessions.slice(0, 2)).toContain('answer_mini_001');
    expect(dog?.session['@5'].recallAll).toBe(1);

    const summary = summarise(results);
    expect(summary.questions).toBe(2);
    expect(summary.embedder).toBe('hashing-256');
    expect(summary.session['recallAny@5']).toBe(1);

    const report = renderReport(
      { dataset: 'mini', sha256: '0'.repeat(64), perType: 10, commit: 'test', date: 'today' },
      summary,
      results,
    );
    expect(report).toContain('| `mini_001` What breed is my dog?');
    expect(report).toContain('## By question type');
  });
});
