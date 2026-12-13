import type { ModelSpec } from './models.ts';

export const MIN_CONTEXT_TOKENS = 256;
export const DEFAULT_CONTEXT_TOKENS = 2048;
export const DEFAULT_MAX_NEW_TOKENS = 256;
export const MAX_NEW_TOKENS = 512;
const EXPERIMENTAL_CONTEXT_TOKENS = 4096;
const MIB = 1024 ** 2;
const GIB = 1024 ** 3;

export type CapacityHints = {
  deviceMemoryGiB?: number;
  maxBufferSize?: number;
  maxStorageBufferBindingSize?: number;
};

export type ContextLimits = {
  maxContextTokens: number;
  maxOutputTokens: number;
  maxInputTokens?: number;
  modelContextTokens: number;
  kvBytesPerToken: number;
  kvBudgetBytes: number;
  sessionReserveBytes: number;
  loadReserveBytes: number;
  reason: string;
};

function positive(value?: number) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
}

export function getContextLimits(model: ModelSpec, hints: CapacityHints = {}): ContextLimits {
  const config = model.context;
  const oneKvTensorPerToken = config.kvHeads * config.headDim * config.kvElementBytes;
  const kvBytesPerToken = 2 * config.layers * oneKvTensorPerToken;
  // A decoding step can retain past and present K/V at the same time.
  const peakKvBytesPerToken = 2 * kvBytesPerToken;

  const memoryGiB = positive(hints.deviceMemoryGiB);
  const buffer = positive(hints.maxBufferSize);
  const binding = positive(hints.maxStorageBufferBindingSize);
  const singleAllocation = Math.min(buffer ?? Infinity, binding ?? Infinity);
  const fullLogits = config.fullLogitBytesPerInputToken;
  const maxLogitBytes = (model.maxInputTokens ?? 0) * (fullLogits ?? 0);
  // Leave half of approximate system RAM for the browser/OS. Initialization
  // and decoding are separate phases: use the larger cold-start estimate to
  // admit the load, and subtract only the resident reserve when sizing K/V.
  const ramBudget = memoryGiB === undefined ? undefined : Math.floor(memoryGiB * GIB / 2);
  const sessionReserveBytes = model.memory.sessionMiB * MIB;
  const loadReserveBytes = model.memory.loadMiB * MIB;
  const insufficientLoadBudget = ramBudget !== undefined && ramBudget < loadReserveBytes;
  const dynamicBudget = ramBudget === undefined
    ? DEFAULT_CONTEXT_TOKENS * peakKvBytesPerToken + maxLogitBytes
    : Math.min(2 * GIB, Math.max(0, ramBudget - sessionReserveBytes));
  const logitBudget = memoryGiB === undefined ? maxLogitBytes : Math.min(maxLogitBytes, Math.floor(dynamicBudget / 2));
  const kvBudgetBytes = dynamicBudget - logitBudget;
  const maxInputTokens = fullLogits && model.maxInputTokens !== undefined
    ? Math.min(model.maxInputTokens, Math.floor(Math.min(logitBudget, singleAllocation) / fullLogits))
    : model.maxInputTokens;

  const hasExtendedProfile = memoryGiB !== undefined && buffer !== undefined && binding !== undefined;
  const appCeiling = hasExtendedProfile && !fullLogits ? EXPERIMENTAL_CONTEXT_TOKENS : DEFAULT_CONTEXT_TOKENS;
  const kvCeiling = Math.floor(kvBudgetBytes / peakKvBytesPerToken);
  // Individual tensor checks, independent of the aggregate RAM heuristic.
  // Allow four bytes per intermediate MLP element even on mixed-precision graphs.
  const tensorCeiling = Math.floor(singleAllocation / Math.max(oneKvTensorPerToken, 4 * config.intermediateSize));
  const ceiling = Math.min(appCeiling, config.positions, kvCeiling, tensorCeiling);
  const linearCeiling = Math.floor(ceiling / MIN_CONTEXT_TOKENS) * MIN_CONTEXT_TOKENS;
  let maxContextTokens = insufficientLoadBudget || maxInputTokens === 0 ? 0 : linearCeiling;
  // Some WebGPU attention kernels materialize [batch, heads, prompt, prompt].
  // During prefill this tensor can coexist with one cache for the whole prompt.
  // At most 16 candidate window sizes; also respect an independent prompt guard.
  while (maxContextTokens > 0) {
    const prompt = Math.min(maxContextTokens, maxInputTokens ?? maxContextTokens);
    const attentionBytes = config.attentionHeads * config.kvElementBytes * prompt ** 2;
    if (attentionBytes <= singleAllocation && prompt * kvBytesPerToken + attentionBytes <= kvBudgetBytes) break;
    maxContextTokens -= MIN_CONTEXT_TOKENS;
  }
  let reason: string;
  if (insufficientLoadBudget) {
    reason = `A carga inicial desta variante exige uma reserva estimada de ${model.memory.loadMiB} MiB, acima do orçamento calculado para este aparelho.`;
  } else if (maxContextTokens === 0) {
    reason = 'O orçamento estimado do aparelho é insuficiente para a menor janela.';
  } else if (maxContextTokens < linearCeiling) {
    reason = 'O tamanho estimado do tensor de atenção durante o prefill restringe a janela neste aparelho.';
  } else if (tensorCeiling < appCeiling && tensorCeiling <= kvCeiling) {
    reason = 'O tamanho máximo de um tensor na GPU restringe a janela.';
  } else if (kvCeiling < appCeiling) {
    reason = 'O orçamento de cache calculado a partir da RAM aproximada restringe a janela.';
  } else if (fullLogits) {
    reason = `${model.name} tem um limite adicional para a entrada durante o prefill.`;
  } else if (!hasExtendedProfile) {
    reason = 'O navegador informou dados parciais de RAM ou de buffers da GPU. O teto conservador é de 2.048 tokens.';
  } else {
    reason = 'A estimativa de RAM e os limites de buffer da GPU permitem a janela experimental.';
  }
  return {
    modelContextTokens: config.positions, maxContextTokens, maxInputTokens,
    maxOutputTokens: Math.max(0, Math.min(MAX_NEW_TOKENS, maxContextTokens - 1)),
    kvBytesPerToken, kvBudgetBytes, sessionReserveBytes, loadReserveBytes, reason,
  };
}
