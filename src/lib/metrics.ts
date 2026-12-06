import type { Metrics } from '../types.ts';

export type TokenMetrics = {
  generatedTokens: number;
  ttftMs: number | null;
  decodeTps: number | null;
  elapsedMs: number;
};

/** Throughput after the first token. There are N - 1 intervals for N tokens. */
export function calculateDecodeTps(
  outputTokens: number,
  firstTokenAt: number | null,
  lastTokenAt: number | null,
): number | null {
  if (
    outputTokens < 2 ||
    firstTokenAt === null ||
    lastTokenAt === null ||
    !Number.isFinite(firstTokenAt) ||
    !Number.isFinite(lastTokenAt) ||
    lastTokenAt <= firstTokenAt
  ) {
    return null;
  }
  return ((outputTokens - 1) * 1000) / (lastTokenAt - firstTokenAt);
}

/** All timestamps must come from performance.now() in the same Worker. */
export class GenerationMetricsTracker {
  private readonly startedAt: number;
  private readonly inputTokens: number;
  private firstTokenAt: number | null = null;
  private lastTokenAt: number | null = null;
  private outputTokens = 0;

  constructor(startedAt: number, inputTokens: number) {
    this.startedAt = startedAt;
    this.inputTokens = inputTokens;
  }

  recordToken(at: number): TokenMetrics {
    this.firstTokenAt ??= at;
    this.lastTokenAt = at;
    this.outputTokens += 1;
    return this.snapshot(at);
  }

  snapshot(at: number): TokenMetrics {
    return {
      generatedTokens: this.outputTokens,
      ttftMs: this.firstTokenAt === null ? null : this.firstTokenAt - this.startedAt,
      decodeTps: calculateDecodeTps(this.outputTokens, this.firstTokenAt, this.lastTokenAt),
      elapsedMs: Math.max(0, at - this.startedAt),
    };
  }

  finish(at: number, completedAt = new Date().toISOString()): Metrics {
    const snapshot = this.snapshot(at);
    return {
      inputTokens: this.inputTokens,
      outputTokens: this.outputTokens,
      ttftMs: snapshot.ttftMs,
      totalMs: snapshot.elapsedMs,
      decodeTps: snapshot.decodeTps,
      completedAt,
    };
  }
}
