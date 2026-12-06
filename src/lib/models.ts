export type ModelKey = 'bonsai-1.7b' | 'qwen2.5-0.5b' | 'qwen3-0.6b';

export type ModelSpec = {
  key: ModelKey;
  modelId: string;
  revision: string;
  name: string;
  family: string;
  parameters: string;
  dtype: 'q1' | 'q4f16';
  quantizationLabel: string;
  downloadMB: number;
  description: string;
  bestFor: string;
  note: string;
  sourceUrl: string;
  filesUrl: string;
  downloadUrl: string;
  license: string;
  requiresShaderF16: boolean;
  // Position limit and dimensions from the pinned config. Element sizes follow
  // the selected ONNX graph, independently of weight quantization.
  context: {
    positions: number;
    layers: number;
    attentionHeads: number;
    kvHeads: number;
    headDim: number;
    kvElementBytes: number;
    intermediateSize: number;
    fullLogitBytesPerInputToken?: number;
  };
  enableThinking?: boolean;
  maxInputTokens?: number;
};

/**
 * Public Hugging Face metadata and pinned config files checked on 2026-12-06.
 * downloadMB estimates the selected graph, external data, tokenizer and config
 * files in decimal MB, rounded up. It excludes app/runtime downloads, transport
 * overhead and RAM/VRAM use. The runtime downloads all required model assets.
 *
 * Each downloadUrl is ONLY the pinned ONNX graph, not a complete offline model.
 * Bonsai and Qwen3 OPT additionally require the matching .onnx_data file.
 *
 * Metadata: https://huggingface.co/api/models/{modelId}?blobs=true
 * Original model licenses and Portuguese support:
 * https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct
 * https://huggingface.co/Qwen/Qwen3-0.6B
 * https://qwenlm.github.io/blog/qwen3/
 */
function links(modelId: string, revision: string, file: string) {
  const sourceUrl = `https://huggingface.co/${modelId}`;
  return {
    sourceUrl,
    filesUrl: `${sourceUrl}/tree/${revision}/onnx`,
    downloadUrl: `${sourceUrl}/resolve/${revision}/onnx/${file}?download=true`,
  };
}

const bonsaiId = 'onnx-community/Bonsai-1.7B-ONNX';
const bonsaiRevision = '89d9efdafdad2249a8c8f1568ecf2f1707866d31';
const qwen25Id = 'onnx-community/Qwen2.5-0.5B-Instruct-ONNX-MHA';
const qwen25Revision = 'b1e71b59c0c33ee49eb562303578961795624293';
const qwen3Id = 'onnx-community/Qwen3-0.6B-ONNX-OPT';
const qwen3Revision = '4799e655597b49210adb5c1ebe5b9d3bd04005a0';

export const DEFAULT_MODEL_KEY: ModelKey = 'bonsai-1.7b';

export const MODELS: readonly ModelSpec[] = [
  {
    key: 'bonsai-1.7b',
    modelId: bonsaiId,
    revision: bonsaiRevision,
    name: 'Bonsai 1.7B',
    family: 'Bonsai',
    parameters: '1,7B',
    dtype: 'q1',
    quantizationLabel: '1 bit',
    // Selected graph + external data + tokenizer + configs: 300,181,013 bytes.
    downloadMB: 301,
    description: 'Modelo binário que demonstra a redução dos pesos para 1 bit.',
    bestFor: 'Explorar a proposta original da PoC e comparar tarefas curtas.',
    note: 'O pacote inclui dados externos ao grafo ONNX. O botão carrega os arquivos necessários; o link direto do grafo é apenas parte do modelo. Qualidade em português ainda precisa de avaliação local.',
    ...links(bonsaiId, bonsaiRevision, 'model_q1.onnx'),
    license: 'Apache-2.0',
    requiresShaderF16: false,
    context: { positions: 32768, layers: 28, attentionHeads: 16, kvHeads: 8, headDim: 128, kvElementBytes: 4, intermediateSize: 6144 },
    enableThinking: false,
  },
  {
    key: 'qwen2.5-0.5b',
    modelId: qwen25Id,
    revision: qwen25Revision,
    name: 'Qwen2.5 0.5B Instruct',
    family: 'Qwen2.5',
    parameters: '0,5B',
    dtype: 'q4f16',
    quantizationLabel: '4 bits + FP16',
    // Graph + tokenizer + configs and token metadata: 487,482,137 bytes.
    downloadMB: 488,
    description: 'Modelo de instruções compacto com suporte a português declarado pelos autores.',
    bestFor: 'Comparar classificação, extração JSON e instruções simples.',
    note: 'Conversão ONNX-MHA com cache FP16 declarado. Requer shader-f16. O download do grafo não inclui tokenizer e configurações. A qualidade desta quantização será avaliada na PoC.',
    ...links(qwen25Id, qwen25Revision, 'model_q4f16.onnx'),
    license: 'Apache-2.0 (modelo base)',
    requiresShaderF16: true,
    context: {
      positions: 32768, layers: 24, attentionHeads: 14, kvHeads: 2, headDim: 64, kvElementBytes: 2,
      intermediateSize: 4864, fullLogitBytesPerInputToken: 151936 * 4,
    },
    // This graph returns FP32 logits for every prompt position. Limit prefill
    // conservatively until GPU validation, without silently truncating input.
    maxInputTokens: 512,
  },
  {
    key: 'qwen3-0.6b',
    modelId: qwen3Id,
    revision: qwen3Revision,
    name: 'Qwen3 0.6B',
    family: 'Qwen3',
    parameters: '0,6B',
    dtype: 'q4f16',
    quantizationLabel: '4 bits + FP16',
    // Selected graph + external data + tokenizer + configs: 364,637,371 bytes.
    downloadMB: 365,
    description: 'Versão ONNX otimizada de um modelo multilíngue da família Qwen3.',
    bestFor: 'Comparar conversação e respostas curtas com o modo thinking desativado.',
    note: 'Requer shader-f16 e um arquivo de dados externo ao grafo. O botão carrega o pacote necessário. Português está entre os idiomas da família; desempenho e qualidade locais ainda não foram medidos.',
    ...links(qwen3Id, qwen3Revision, 'model_q4f16.onnx'),
    license: 'Apache-2.0 (modelo base)',
    requiresShaderF16: true,
    context: { positions: 40960, layers: 28, attentionHeads: 16, kvHeads: 8, headDim: 128, kvElementBytes: 2, intermediateSize: 3072 },
    enableThinking: false,
  },
];

export function getModel(key: string): ModelSpec {
  const model = MODELS.find((item) => item.key === key);
  if (!model) throw new Error(`Modelo não reconhecido: ${key}`);
  return model;
}
