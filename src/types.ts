import type { ModelKey, ModelSpec } from './lib/models.ts';
import type { CapacityHints, ContextLimits } from './lib/context-limits.ts';

export type Phase = 'idle' | 'checking' | 'download' | 'initializing' | 'ready' | 'tokenizing' | 'prefill' | 'decoding' | 'complete' | 'stopped' | 'error';
export type TaskMode = 'chat' | 'classify' | 'extract' | 'summarize';
export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };
export type Metrics = {
  inputTokens: number;
  outputTokens: number;
  ttftMs: number | null;
  totalMs: number;
  decodeTps: number | null;
  completedAt: string;
};
export type WorkerCommand =
  | { type: 'check' }
  | { type: 'load'; modelKey: ModelKey }
  | { type: 'count'; modelKey: ModelKey; previewId: string; messages: ChatMessage[] }
  | { type: 'generate'; modelKey: ModelKey; requestId: string; messages: ChatMessage[]; contextLimit: number; maxNewTokens: number }
  | { type: 'stop' }
  | { type: 'reset' }
  | { type: 'dispose' };
export type WorkerEvent =
  | { type: 'capability'; supported: boolean; shaderF16: boolean; reason?: string; adapter?: string; hints?: CapacityHints }
  | { type: 'phase'; phase: Phase; detail?: string; requestId?: string }
  | { type: 'progress'; loaded: number; total: number; file?: string }
  | { type: 'ready'; modelKey: ModelKey; loadMs: number; modelId: string; revision: string; runtimeVersion: string; dtype: ModelSpec['dtype']; limits: ContextLimits }
  | { type: 'counted'; modelKey: ModelKey; previewId: string; inputTokens: number }
  | { type: 'count-error'; modelKey: ModelKey; previewId: string; message: string }
  | { type: 'token'; requestId: string; tokenId: number; generatedTokens: number; ttftMs: number; decodeTps: number | null; elapsedMs: number }
  | { type: 'text'; requestId: string; textDelta: string }
  | { type: 'complete'; requestId: string; text: string; metrics: Metrics; stopped: boolean; generation: RunResult['generation'] }
  | { type: 'error'; message: string; requestId?: string; code?: string; detail?: string; phase?: Phase; modelKey?: ModelKey; inputTokens?: number; recovery?: 'reload-worker' };
export type RunResult = {
  id: string;
  mode: TaskMode;
  input: string;
  output: string;
  metrics: Metrics;
  stopped: boolean;
  model: { key: ModelKey; id: string; revision: string; runtimeVersion: string; dtype: ModelSpec['dtype'] };
  messages: ChatMessage[];
  generation: { maxNewTokens: number; doSample: false; contextLimit: number; maxInputTokens: number; enableThinking: boolean; limits: ContextLimits };
  visualizationEnabled: boolean;
  caseId: string | null;
};
