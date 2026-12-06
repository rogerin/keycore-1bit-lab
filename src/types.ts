import type { ModelKey, ModelSpec } from './lib/models.ts';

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
  | { type: 'generate'; modelKey: ModelKey; requestId: string; messages: ChatMessage[]; maxNewTokens: number }
  | { type: 'stop' }
  | { type: 'reset' }
  | { type: 'dispose' };
export type WorkerEvent =
  | { type: 'capability'; supported: boolean; shaderF16: boolean; reason?: string; adapter?: string }
  | { type: 'phase'; phase: Phase; detail?: string; requestId?: string }
  | { type: 'progress'; loaded: number; total: number; file?: string }
  | { type: 'ready'; modelKey: ModelKey; loadMs: number; modelId: string; revision: string; runtimeVersion: string; dtype: ModelSpec['dtype'] }
  | { type: 'token'; requestId: string; tokenId: number; generatedTokens: number; ttftMs: number; decodeTps: number | null; elapsedMs: number }
  | { type: 'text'; requestId: string; textDelta: string }
  | { type: 'complete'; requestId: string; text: string; metrics: Metrics; stopped: boolean }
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
  generation: { maxNewTokens: number; doSample: false; contextLimit: number; maxInputTokens?: number; enableThinking?: boolean };
  visualizationEnabled: boolean;
  caseId: string | null;
};
