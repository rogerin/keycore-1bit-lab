import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildLabWebMcpTools, registerLabWebMcp, type LabWebMcpHandlers } from './webmcp.ts';

function makeHandlers(): LabWebMcpHandlers {
  return {
    getLabStatus: () => ({ phase: 'ready', selectedModel: 'bonsai-1.7b', runs: 1 }),
    selectModel: (modelKey) => ({ ok: true, message: `Selecionado ${modelKey}`, selectedModel: modelKey }),
    prepareTaskPrompt: ({ mode = 'chat', prompt = '' }) => ({
      ok: true,
      message: 'Rascunho atualizado',
      mode,
      promptLength: prompt.length,
    }),
    getSessionResults: () => ({ total: 0, runs: [] }),
    getDiagnosticsSnapshot: () => ({ schemaVersion: 1, privacy: 'sanitized' }),
  };
}

test('buildLabWebMcpTools exposes 8 validated tools and evaluates deterministic outputs', async () => {
  const tools = buildLabWebMcpTools(makeHandlers());
  assert.equal(tools.length, 8);

  const catalogTool = tools.find((t) => t.name === 'list_model_catalog')!;
  const catalog = await catalogTool.execute({}) as { total: number; models: Array<{ key: string }> };
  assert.equal(catalog.total, 6);
  assert.ok(catalog.models.some((m) => m.key === 'smollm2-135m'));
  assert.ok(catalog.models.some((m) => m.key === 'bonsai-1.7b'));
  assert.ok(catalog.models.some((m) => m.key === 'gemma-3-1b'));

  const selectTool = tools.find((t) => t.name === 'select_model')!;
  const invalid = await selectTool.execute({ modelKey: 'unknown-model' }) as { ok: boolean };
  assert.equal(invalid.ok, false);
  const valid = await selectTool.execute({ modelKey: 'qwen3-0.6b' }) as { ok: boolean; selectedModel: string };
  assert.equal(valid.ok, true);
  assert.equal(valid.selectedModel, 'qwen3-0.6b');

  const casesTool = tools.find((t) => t.name === 'list_benchmark_cases')!;
  const classifyCases = await casesTool.execute({ mode: 'classify' }) as { total: number };
  assert.equal(classifyCases.total, 12);

  const evalTool = tools.find((t) => t.name === 'evaluate_output')!;
  const verdict = await evalTool.execute({
    mode: 'classify',
    output: '{"categoria":"suporte"}',
    input: 'Entrada livre',
  }) as { pass: boolean | null };
  assert.equal(verdict.pass, null);
});

test('registerLabWebMcp registers tools on navigator.modelContext and cleans up on dispose', () => {
  const tools = buildLabWebMcpTools(makeHandlers());
  const registered: string[] = [];
  const unregistered: string[] = [];
  let aborted = false;

  const registration = registerLabWebMcp(tools, {
    modelContext: {
      registerTool: (tool, options) => {
        registered.push(tool.name);
        options?.signal?.addEventListener('abort', () => { aborted = true; });
      },
      unregisterTool: (name) => {
        unregistered.push(name);
      },
    },
  });

  assert.equal(registration.supported, true);
  assert.equal(registration.registeredNames.length, 8);
  assert.deepEqual(registered, tools.map((t) => t.name));

  registration.dispose();
  assert.equal(aborted, true);
  assert.deepEqual(unregistered, tools.map((t) => t.name));
});

test('registerLabWebMcp degrades gracefully when navigator.modelContext is unavailable', () => {
  const tools = buildLabWebMcpTools(makeHandlers());
  const registration = registerLabWebMcp(tools, {});
  assert.equal(registration.supported, false);
  assert.deepEqual(registration.registeredNames, []);
  assert.doesNotThrow(() => registration.dispose());
});
