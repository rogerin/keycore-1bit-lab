export type ModelKey = 'bonsai-1.7b' | 'qwen2.5-0.5b' | 'qwen3-0.6b' | 'ternary-bonsai-1.7b' | 'gemma-3-1b' | 'smollm2-135m';

export type ModelSpec = {
  key: ModelKey;
  modelId: string;
  revision: string;
  name: string;
  family: string;
  parameters: string;
  dtype: 'q1' | 'q4f16' | 'q2f16';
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
  experimental?: boolean;
  // Policy estimates for weights and engine workspaces. Cold initialization
  // can stage copies of the weights before the decoding session is ready.
  memory: { sessionMiB: number; loadMiB: number };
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
const ternaryId = 'onnx-community/Ternary-Bonsai-1.7B-ONNX';
const ternaryRevision = '8beb5ca724ad1489e02c7834d065cfce1a759628';
const gemma3Id = 'onnx-community/gemma-3-1b-it-ONNX-GQA';
const gemma3Revision = 'd8ea201246f6ce6f94e4dbb1d8354bdd1d6732a0';

const smolId = 'onnx-community/SmolLM2-135M-Instruct-ONNX';
const smolRevision = 'b8a5c0f183b78c55955a5364f610c36668b5e681';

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
    memory: { sessionMiB: 768, loadMiB: 768 },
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
    memory: { sessionMiB: 768, loadMiB: 1024 },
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
    note: 'Requer shader-f16. Nos testes em português, o modelo por vezes envolveu o JSON em um bloco Markdown. A avaliação mostra o formato original e se o conteúdo pôde ser aproveitado.',
    ...links(qwen3Id, qwen3Revision, 'model_q4f16.onnx'),
    license: 'Apache-2.0 (modelo base)',
    requiresShaderF16: true,
    memory: { sessionMiB: 768, loadMiB: 896 },
    context: { positions: 40960, layers: 28, attentionHeads: 16, kvHeads: 8, headDim: 128, kvElementBytes: 2, intermediateSize: 3072 },
    enableThinking: false,
  },
  {
    key: 'ternary-bonsai-1.7b',
    modelId: ternaryId,
    revision: ternaryRevision,
    name: 'Ternary-Bonsai 1.7B',
    family: 'Bonsai',
    parameters: '1,7B',
    dtype: 'q2f16',
    quantizationLabel: 'Ternário · 2 bits + FP16',
    // Graph, external weights, tokenizer, template and configs: 479,531,332 bytes.
    downloadMB: 480,
    description: 'Modelo da Prism ML com pesos de três valores (−1, 0 e +1) armazenados em 2 bits.',
    bestFor: 'Experimentar classificação e extração de dados em português.',
    note: 'Requer shader-f16. Em um aparelho, completou uma entrada de 2.923 tokens com uma janela de 4.096. A velocidade e o tamanho da janela dependem do dispositivo.',
    ...links(ternaryId, ternaryRevision, 'model_q2f16.onnx'),
    license: 'Apache-2.0 (modelo original da Prism ML)',
    requiresShaderF16: true,
    experimental: true,
    memory: { sessionMiB: 1024, loadMiB: 1536 },
    context: { positions: 32768, layers: 28, attentionHeads: 16, kvHeads: 8, headDim: 128, kvElementBytes: 2, intermediateSize: 6144 },
    enableThinking: false,
  },
  {
    key: 'gemma-3-1b',
    modelId: gemma3Id,
    revision: gemma3Revision,
    name: 'Gemma 3 1B Instruct',
    family: 'Gemma 3',
    parameters: '1,0B',
    dtype: 'q4f16',
    quantizationLabel: '4 bits + FP16',
    // Graph, external weights, tokenizer, chat template and configs: 783,859,033 bytes.
    downloadMB: 784,
    description: 'Modelo multilíngue da família Gemma 3 com atenção GQA (1 cabeça K/V) e cache leve em WebGPU.',
    bestFor: 'Comparar qualidade em português e velocidade WebGPU contra modelos 1-bit e Qwen.',
    note: 'Conversão ONNX-GQA com cache FP16 declarado (26 KiB/token). Requer shader-f16 e inclui arquivo externo .onnx_data. Sujeito aos termos de uso do Gemma.',
    ...links(gemma3Id, gemma3Revision, 'model_q4f16.onnx'),
    license: 'Gemma Terms of Use (Google)',
    requiresShaderF16: true,
    experimental: true,
    memory: { sessionMiB: 1024, loadMiB: 1536 },
    context: { positions: 32768, layers: 26, attentionHeads: 4, kvHeads: 1, headDim: 256, kvElementBytes: 2, intermediateSize: 6912 },
    enableThinking: false,
  },
  {
    key: 'smollm2-135m',
    modelId: smolId,
    revision: smolRevision,
    name: 'SmolLM2 135M Instruct',
    family: 'SmolLM2',
    parameters: '135M',
    dtype: 'q4f16',
    quantizationLabel: '4 bits + FP16',
    downloadMB: 121,
    description: 'Menor download de texto. Em CPU, não gerou JSON válido em 24 testes em português.',
    bestFor: 'Medir latência e testar instruções curtas com gabarito.',
    note: 'Requer shader-f16. No teste local, falhou nos 12 exemplos de classificação e nos 12 de extração. Use para medir custo e latência.',
    ...links(smolId, smolRevision, 'model_q4f16.onnx'),
    license: 'Apache-2.0 (modelo base)',
    requiresShaderF16: true,
    experimental: true,
    memory: { sessionMiB: 384, loadMiB: 512 },
    context: {
      positions: 8192, layers: 30, attentionHeads: 9, kvHeads: 3, headDim: 64, kvElementBytes: 4,
      intermediateSize: 1536, fullLogitBytesPerInputToken: 49152 * 4,
    },
    maxInputTokens: 512,
  },
];

export function getModel(key: string): ModelSpec {
  const model = MODELS.find((item) => item.key === key);
  if (!model) throw new Error(`Modelo não reconhecido: ${key}`);
  return model;
}
