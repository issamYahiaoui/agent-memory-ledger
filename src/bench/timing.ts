import { percentile } from '../eval/longmemeval/run-eval.js';

export interface Timing {
  readonly runs: number;
  readonly warmup: number;
  readonly p50Ms: number;
  readonly p95Ms: number;
  readonly samplesMs: number[];
}

/** Warm-up runs, then `runs` measured runs on the monotonic clock. */
export async function measure(
  fn: (i: number) => Promise<unknown>,
  runs: number,
  warmup: number,
): Promise<Timing> {
  for (let i = 0; i < warmup; i++) await fn(i);
  const samples: number[] = [];
  for (let i = 0; i < runs; i++) {
    const start = process.hrtime.bigint();
    await fn(warmup + i);
    samples.push(Number(process.hrtime.bigint() - start) / 1e6);
  }
  return {
    runs,
    warmup,
    p50Ms: percentile(samples, 50),
    p95Ms: percentile(samples, 95),
    samplesMs: samples.map((s) => Math.round(s * 1000) / 1000),
  };
}
