import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateDecodeTps, GenerationMetricsTracker } from './metrics.ts';

test('separates first-token latency from decode throughput without the N/N-1 bias', () => {
  const tracker = new GenerationMetricsTracker(1000, 42);
  assert.deepEqual(tracker.recordToken(1400), {
    generatedTokens: 1,
    ttftMs: 400,
    decodeTps: null,
    elapsedMs: 400,
  });
  tracker.recordToken(1500);
  const progress = tracker.recordToken(1600);
  assert.equal(progress.generatedTokens, 3);
  assert.equal(progress.decodeTps, 10);
  assert.equal(progress.ttftMs, 400);

  // A slow final decode/UI flush must not silently change decode throughput.
  assert.deepEqual(tracker.finish(2000, '2026-12-06T12:00:00.000Z'), {
    inputTokens: 42,
    outputTokens: 3,
    ttftMs: 400,
    totalMs: 1000,
    decodeTps: 10,
    completedAt: '2026-12-06T12:00:00.000Z',
  });
});

test('stopping before the first token reports zero output and unknown token latency', () => {
  const tracker = new GenerationMetricsTracker(200, 12);
  const result = tracker.finish(320);
  assert.equal(result.outputTokens, 0);
  assert.equal(result.ttftMs, null);
  assert.equal(result.decodeTps, null);
  assert.equal(result.totalMs, 120);
});

test('one token or equal-resolution timestamps never produce infinite throughput', () => {
  const tracker = new GenerationMetricsTracker(0, 8);
  tracker.recordToken(20);
  assert.equal(tracker.finish(30).decodeTps, null);
  tracker.recordToken(20);
  assert.equal(tracker.finish(30).decodeTps, null);
  assert.equal(calculateDecodeTps(2, 20, Number.NaN), null);
  assert.equal(calculateDecodeTps(2, 30, 20), null);
});
