import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fitSize, sampleTimes, topPredictions, VISION_MODELS } from './vision.ts';
import { getModel } from './models.ts';
import { getContextLimits } from './context-limits.ts';
import { compareRuns } from './comparison.ts';
import { benchmarkCases } from './tasks.ts';

test('bounded midpoint sampling works for portrait, short and two-minute clips', () => {
  assert.deepEqual(sampleTimes(120, 4), [15, 45, 75, 105]);
  assert.deepEqual(sampleTimes(0.1, 1), [0.05]);
  assert.equal(sampleTimes(120, 8).length, 8);
  for (const bad of [0, -1, NaN, Infinity, 120.01]) assert.throws(() => sampleTimes(bad, 4));
  for (const bad of [0, 1.1, NaN, 9]) assert.throws(() => sampleTimes(12, bad));
  assert.deepEqual(fitSize(1080, 1920, 768), { width: 432, height: 768 });
  assert.deepEqual(fitSize(1920, 1080, 1024), { width: 1024, height: 576 });
  assert.deepEqual(fitSize(64, 48, 768), { width: 64, height: 48 });
  assert.throws(() => fitSize(10, 0, 768));
});

test('vision outputs stay on the image and keep scores ranked, including no detections', () => {
  const box = { xmin: -.04, ymin: .1, xmax: 1.04, ymax: .5 };
  const results = topPredictions([
    { label: 'N/A', score: .7 }, { label: 'bad', score: NaN },
    { label: 'invalid', score: .85, box: { ...box, xmin: 1 } },
    { label: 'cat', score: .6, box }, { label: 'dog', score: .9 },
  ]);
  assert.deepEqual(results, [{ label: 'dog', score: .9 }, { label: 'cat', score: .6, box: { xmin: 0, ymin: .1, xmax: 1, ymax: .5 } }]);
  assert.deepEqual(topPredictions([]), []);
  assert.equal(topPredictions(Array(20).fill({ label: 'cat', score: .6 })).length, 12);
  for (const spec of Object.values(VISION_MODELS)) assert.match(spec.revision, /^[a-f0-9]{40}$/);
});

test('SmolLM2 has a pinned graph, FP32 cache and independent prefill guard', () => {
  const model = getModel('smollm2-135m');
  assert.match(model.revision, /^[a-f0-9]{40}$/);
  const limits = getContextLimits(model, { deviceMemoryGiB: 2, maxStorageBufferBindingSize: 128 * 2 ** 20 });
  assert.equal(limits.kvBytesPerToken, 46080);
  assert.equal(limits.maxInputTokens, 512);
  assert.equal(limits.maxContextTokens, 2048);
  assert.match(limits.reason, /SmolLM2/);
});

test('output rates group by model, mode and scene, excluding stopped runs and scoring original JSON', () => {
  const input = benchmarkCases.find(c => c.id === 'class-01').input;
  const run = { mode: 'classify', input, output: '{"categoria":"comercial"}', caseId: 'class-01',
    metrics: { decodeTps: 50 }, model: { key: 'qwen3-0.6b' }, visualizationEnabled: true };
  const rows = compareRuns([run, { ...run, output: '```json\n' + run.output + '\n```', metrics: { decodeTps: 100 } },
    { ...run, stopped: true, metrics: { decodeTps: 120 } },
    { ...run, visualizationEnabled: false, metrics: { decodeTps: null } },
    { ...run, mode: 'chat', caseId: null }, { ...run, model: { key: 'smollm2-135m' } }]);
  assert.equal(rows.length, 4);
  assert.deepEqual([rows[0].median, rows[0].peak, rows[0].passed, rows[0].graded], [75, 100, 1, 2]);
  assert.equal(rows[1].median, null);
  assert.equal(rows[2].graded, 0);
});
