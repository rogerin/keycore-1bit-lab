import { MODELS, type ModelKey } from './models.ts';
import { benchmarkCases, evaluateOutput } from './tasks.ts';
import type { TaskMode } from '../types.ts';

export type WebMcpJsonSchema = {
  type: 'object';
  properties: Record<string, { type: string; description: string; enum?: readonly string[] }>;
  required?: readonly string[];
};

export type WebMcpToolDefinition = {
  name: string;
  description: string;
  inputSchema: WebMcpJsonSchema;
  readOnly?: boolean;
  execute: (input: Record<string, unknown>) => Promise<unknown> | unknown;
};

export type ModelContextApi = {
  registerTool: (tool: {
    name: string;
    description: string;
    inputSchema: WebMcpJsonSchema;
    execute: (input: Record<string, unknown>) => Promise<unknown> | unknown;
  }, options?: { signal?: AbortSignal }) => void;
  unregisterTool?: (name: string) => void;
};

export type NavigatorWithModelContext = {
  modelContext?: ModelContextApi;
};

export type LabWebMcpHandlers = {
  getLabStatus: () => unknown;
  selectModel: (modelKey: ModelKey) => { ok: boolean; message: string; selectedModel: ModelKey };
  prepareTaskPrompt: (params: { mode?: TaskMode; caseId?: string; prompt?: string }) => { ok: boolean; message: string; mode: TaskMode; promptLength: number };
  getSessionResults: () => unknown;
  getDiagnosticsSnapshot: () => unknown;
};

const VALID_MODEL_KEYS = MODELS.map((item) => item.key);
const VALID_TASK_MODES: readonly TaskMode[] = ['chat', 'classify', 'extract', 'summarize'];

export function buildLabWebMcpTools(handlers: LabWebMcpHandlers): WebMcpToolDefinition[] {
  return [
    {
      name: 'get_lab_status',
      description: 'Retorna o estado atual do KeyCore IA Lab: modelo selecionado/carregado, fase, WebGPU/FP16, APIs nativas do Chrome e total de execuções.',
      readOnly: true,
      inputSchema: { type: 'object', properties: {} },
      execute: () => handlers.getLabStatus(),
    },
    {
      name: 'list_model_catalog',
      description: 'Lista todos os modelos ONNX do catálogo local (1-bit, ternário 2-bit e 4-bit) com revisões fixadas, tamanhos e requisitos de GPU.',
      readOnly: true,
      inputSchema: { type: 'object', properties: {} },
      execute: () => ({
        total: MODELS.length,
        models: MODELS.map((spec) => ({
          key: spec.key,
          name: spec.name,
          modelId: spec.modelId,
          revision: spec.revision,
          parameters: spec.parameters,
          dtype: spec.dtype,
          quantizationLabel: spec.quantizationLabel,
          downloadMB: spec.downloadMB,
          requiresShaderF16: spec.requiresShaderF16,
          experimental: Boolean(spec.experimental),
          license: spec.license,
        })),
      }),
    },
    {
      name: 'select_model',
      description: 'Seleciona um modelo do catálogo local para a sessão sem iniciar o download automaticamente.',
      inputSchema: {
        type: 'object',
        properties: {
          modelKey: {
            type: 'string',
            description: 'Identificador do modelo no catálogo.',
            enum: VALID_MODEL_KEYS,
          },
        },
        required: ['modelKey'],
      },
      execute: (input) => {
        const key = String(input.modelKey ?? '');
        if (!VALID_MODEL_KEYS.includes(key as ModelKey)) {
          return { ok: false, message: `Modelo inválido: ${key}. Opções: ${VALID_MODEL_KEYS.join(', ')}` };
        }
        return handlers.selectModel(key as ModelKey);
      },
    },
    {
      name: 'list_benchmark_cases',
      description: 'Lista os 40 casos sintéticos em português brasileiro usados para avaliação reproduzível, com filtro opcional por tarefa.',
      readOnly: true,
      inputSchema: {
        type: 'object',
        properties: {
          mode: {
            type: 'string',
            description: 'Filtro opcional de tarefa (chat, classify, extract, summarize).',
            enum: VALID_TASK_MODES,
          },
        },
      },
      execute: (input) => {
        const mode = input.mode ? String(input.mode) : undefined;
        if (mode && !VALID_TASK_MODES.includes(mode as TaskMode)) {
          return { ok: false, message: `Modo inválido: ${mode}.` };
        }
        const cases = mode ? benchmarkCases.filter((item) => item.mode === mode) : benchmarkCases;
        return {
          total: cases.length,
          cases: cases.map((item) => ({ id: item.id, mode: item.mode, input: item.input })),
        };
      },
    },
    {
      name: 'prepare_task_prompt',
      description: 'Seleciona a tarefa e preenche um caso sintético (caseId) ou texto livre (prompt) no campo de entrada para revisão.',
      inputSchema: {
        type: 'object',
        properties: {
          mode: {
            type: 'string',
            description: 'Modo de tarefa desejado.',
            enum: VALID_TASK_MODES,
          },
          caseId: {
            type: 'string',
            description: 'ID de um caso sintético de list_benchmark_cases (opcional).',
          },
          prompt: {
            type: 'string',
            description: 'Texto livre para preencher no compositor (ignorado se caseId for informado).',
          },
        },
      },
      execute: (input) => {
        const mode = input.mode ? String(input.mode) as TaskMode : undefined;
        if (mode && !VALID_TASK_MODES.includes(mode)) {
          return { ok: false, message: `Modo inválido: ${mode}.` };
        }
        const caseId = typeof input.caseId === 'string' && input.caseId.trim() ? input.caseId.trim() : undefined;
        const prompt = typeof input.prompt === 'string' ? input.prompt : undefined;
        return handlers.prepareTaskPrompt({ mode, caseId, prompt });
      },
    },
    {
      name: 'evaluate_output',
      description: 'Executa o avaliador determinístico local sobre uma saída (JSON estrito, normalização de code fence Markdown e gabarito sintético).',
      readOnly: true,
      inputSchema: {
        type: 'object',
        properties: {
          mode: { type: 'string', description: 'Tarefa avaliada.', enum: VALID_TASK_MODES },
          output: { type: 'string', description: 'Texto bruto retornado pelo modelo.' },
          input: { type: 'string', description: 'Entrada correspondente para cruzar com o gabarito sintético.' },
        },
        required: ['mode', 'output'],
      },
      execute: (input) => {
        const mode = String(input.mode ?? '') as TaskMode;
        if (!VALID_TASK_MODES.includes(mode)) {
          return { ok: false, message: `Modo inválido: ${mode}.` };
        }
        const output = typeof input.output === 'string' ? input.output : '';
        const prompt = typeof input.input === 'string' ? input.input : '';
        return evaluateOutput(mode, output, prompt);
      },
    },
    {
      name: 'get_session_results',
      description: 'Retorna o resumo estruturado das execuções locais registradas na sessão (modelo, métricas TTFT/TPS e avaliação).',
      readOnly: true,
      inputSchema: { type: 'object', properties: {} },
      execute: () => handlers.getSessionResults(),
    },
    {
      name: 'get_diagnostics_snapshot',
      description: 'Retorna o snapshot sanitizado de diagnóstico técnico (WebGPU, limites de contexto, eventos e erros, sem prompts ou respostas).',
      readOnly: true,
      inputSchema: { type: 'object', properties: {} },
      execute: () => handlers.getDiagnosticsSnapshot(),
    },
  ];
}

export function registerLabWebMcp(
  tools: readonly WebMcpToolDefinition[],
  nav: NavigatorWithModelContext | undefined = typeof navigator !== 'undefined' ? (navigator as unknown as NavigatorWithModelContext) : undefined,
): { supported: boolean; registeredNames: string[]; dispose: () => void } {
  const modelContext = nav?.modelContext;
  if (!modelContext || typeof modelContext.registerTool !== 'function') {
    return { supported: false, registeredNames: [], dispose: () => {} };
  }

  const controller = new AbortController();
  const registeredNames: string[] = [];

  for (const tool of tools) {
    try {
      modelContext.registerTool(
        {
          name: tool.name,
          description: tool.description,
          inputSchema: tool.inputSchema,
          execute: tool.execute,
        },
        { signal: controller.signal },
      );
      registeredNames.push(tool.name);
    } catch {
      // Ignore individual registration failures so remaining tools stay available.
    }
  }

  return {
    supported: true,
    registeredNames,
    dispose: () => {
      controller.abort();
      if (typeof modelContext.unregisterTool === 'function') {
        for (const name of registeredNames) {
          try {
            modelContext.unregisterTool(name);
          } catch {
            // Tool may already have been unregistered via AbortSignal.
          }
        }
      }
    },
  };
}
