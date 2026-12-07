import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getContextLimits } from './context-limits.ts';
import { getModel } from './models.ts';

const MiB = 1024 ** 2;
const GiB = 1024 ** 3;
const eligible = { deviceMemoryGiB: 8, maxBufferSize: GiB, maxStorageBufferBindingSize: GiB };
const bonsai = getModel('bonsai-1.7b');
const qwen25 = getModel('qwen2.5-0.5b');
const qwen3 = getModel('qwen3-0.6b');
const ternary = getModel('ternary-bonsai-1.7b');
const gemma3 = getModel('gemma-3-1b');

test('pinned positions and batch-one K/V geometry are independent of weight quantization', () => {
  const limits = [bonsai, qwen25, qwen3, ternary, gemma3].map(model => getContextLimits(model));
  assert.deepEqual(limits.map(l => l.modelContextTokens), [32768, 32768, 40960, 32768, 32768]);
  assert.deepEqual(limits.map(l => l.kvBytesPerToken), [229376, 12288, 114688, 114688, 26624]);
  assert.deepEqual(limits.map(l => l.maxContextTokens), [2048, 2048, 2048, 2048, 2048]);
});

test('extended context fits 2923 prompt + 256 response on eligible Bonsai and Qwen3 profiles', () => {
  for (const model of [bonsai, qwen3, ternary, gemma3]) {
    const limits = getContextLimits(model, eligible);
    assert.equal(limits.maxContextTokens, 4096);
    assert.equal(limits.maxInputTokens, undefined);
    assert.equal(limits.maxOutputTokens, 512);
    assert.ok(2923 + 256 <= limits.maxContextTokens);
    assert.ok(4096 * 2 * limits.kvBytesPerToken <= limits.kvBudgetBytes);
  }
});

test('ternary model checks cold load separately from the steady-state session', () => {
  const small = getContextLimits(ternary, { ...eligible, deviceMemoryGiB: 2.5 });
  assert.ok(small.kvBudgetBytes > 0);
  assert.equal(small.loadReserveBytes, 1536 * MiB);
  assert.equal(small.sessionReserveBytes, 1024 * MiB);
  assert.equal(small.maxContextTokens, 0);
  assert.match(small.reason, /carga inicial/);
  assert.ok(getContextLimits(qwen3, { ...eligible, deviceMemoryGiB: 2.5 }).maxContextTokens >= 2048);

  // Once admitted, K/V may use the headroom freed after initialization.
  const fits = getContextLimits(ternary, { ...eligible, deviceMemoryGiB: 3 });
  assert.equal(fits.kvBudgetBytes, 512 * MiB);
  assert.ok(fits.maxContextTokens >= 2048);
  assert.equal(getContextLimits(ternary, { maxBufferSize: GiB, maxStorageBufferBindingSize: GiB }).maxContextTokens, 2048);
});

test('large buffer limits alone and partial or malformed hardware hints cannot unlock 4096', () => {
  for (const hints of [
    { ...eligible, deviceMemoryGiB: undefined },
    { ...eligible, deviceMemoryGiB: Infinity },
    { ...eligible, maxStorageBufferBindingSize: NaN },
    { ...eligible, maxBufferSize: -1 },
    { deviceMemoryGiB: 8 },
  ]) {
    assert.equal(getContextLimits(bonsai, hints).maxContextTokens, 2048);
  }
});

test('aggregate cache budget and per-allocation ceiling bound the window separately', () => {
  const smallRam = getContextLimits(bonsai, { ...eligible, deviceMemoryGiB: 2 });
  assert.equal(smallRam.kvBudgetBytes, 256 * MiB);
  assert.equal(smallRam.maxContextTokens, 512);
  assert.equal(getContextLimits(qwen3, { ...eligible, deviceMemoryGiB: 2 }).maxContextTokens, 1024);
  for (const key of ['maxBufferSize', 'maxStorageBufferBindingSize']) {
    const narrow = getContextLimits(bonsai, { ...eligible, [key]: 24 * MiB });
    assert.equal(narrow.maxContextTokens, 512);
    assert.equal(narrow.kvBudgetBytes, 2 * GiB);
  }
  const tiny = getContextLimits(bonsai, { ...eligible, deviceMemoryGiB: 1 });
  assert.equal(tiny.maxContextTokens, 0);
  assert.equal(tiny.maxOutputTokens, 0);
});

test('prefill attention fits a single allocation and the aggregate budget alongside its prompt cache', () => {
  assert.equal(getContextLimits(qwen3, { ...eligible, maxStorageBufferBindingSize: 512 * MiB }).maxContextTokens, 4096);
  assert.equal(getContextLimits(bonsai, { ...eligible, maxStorageBufferBindingSize: 512 * MiB }).maxContextTokens, 2816);
  // 128 MiB holds 2048² x 16 heads x FP16 per attention buffer.
  assert.equal(getContextLimits(qwen3, { ...eligible, maxStorageBufferBindingSize: 128 * MiB }).maxContextTokens, 2048);
  const constrained = getContextLimits(bonsai, { ...eligible, deviceMemoryGiB: 5 });
  assert.ok(4096 * 2 * constrained.kvBytesPerToken <= constrained.kvBudgetBytes);
  assert.ok(4096 * constrained.kvBytesPerToken + 4096 ** 2 * 16 * 4 > constrained.kvBudgetBytes);
  assert.equal(constrained.maxContextTokens, 3840);
});

test('Qwen2.5 full-sequence logits keep their 512-token prefill guard and fit the tighter known budget', () => {
  const original = getContextLimits(qwen25, eligible);
  assert.equal(original.maxInputTokens, 512);
  assert.equal(original.maxContextTokens, 2048);
  const byBinding = getContextLimits(qwen25, { ...eligible, maxStorageBufferBindingSize: 128 * MiB });
  const byRam = getContextLimits(qwen25, { ...eligible, deviceMemoryGiB: 2 });
  assert.equal(byBinding.maxInputTokens, Math.floor(128 * MiB / (151936 * 4)));
  assert.equal(byRam.maxInputTokens, byBinding.maxInputTokens);
  assert.equal(getContextLimits(qwen25, { ...eligible, maxBufferSize: 1024 }).maxContextTokens, 0);
});

test('model positions always cap the slider, even when the device admits larger windows', () => {
  const model = { ...bonsai, context: { ...bonsai.context, positions: 1024 } };
  assert.equal(getContextLimits(model, eligible).maxContextTokens, 1024);
});
