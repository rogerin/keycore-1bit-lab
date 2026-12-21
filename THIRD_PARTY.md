# Componentes de terceiros

O projeto usa os componentes abaixo e preserva os termos de seus autores. Os pesos do modelo são baixados da origem e não fazem parte do código-fonte deste repositório.

| Componente | Versão | Licença e fonte |
|---|---|---|
| Bonsai 1.7B ONNX | Revisão fixada em `src/lib/models.ts` | [Apache-2.0, ficha do modelo](https://huggingface.co/onnx-community/Bonsai-1.7B-ONNX) |
| Qwen2.5 0.5B Instruct | Conversão ONNX e revisão fixadas em `src/lib/models.ts` | [Apache-2.0, modelo original](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) |
| Qwen3 0.6B | Conversão ONNX e revisão fixadas em `src/lib/models.ts` | [Apache-2.0, modelo original](https://huggingface.co/Qwen/Qwen3-0.6B) |
| Ternary-Bonsai 1.7B | Conversão ONNX fixada em `src/lib/models.ts` | [Apache-2.0, aviso da Prism ML no modelo original](https://huggingface.co/prism-ml/Ternary-Bonsai-1.7B-unpacked/blob/3aca840085293d026ce6f6b80fafdae937fd2eeb/NOTICE.txt) |
| Multilingual E5 small | Conversão Xenova fixada em `src/lib/local-tools.ts` | [MIT, ficha do modelo original](https://huggingface.co/intfloat/multilingual-e5-small) |
| Whisper base | Conversão ONNX fixada em `src/lib/local-tools.ts` | [Apache-2.0, ficha da conversão](https://huggingface.co/onnx-community/whisper-base/tree/27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c) |
| Gemma 3 1B | Conversão ONNX do catálogo | [Termos do Gemma](https://ai.google.dev/gemma/terms) |
| SmolLM2 135M Instruct | Conversão ONNX do catálogo | [Apache-2.0, modelo original](https://huggingface.co/HuggingFaceTB/SmolLM2-135M-Instruct) |
| YOLOS Tiny e ResNet-18 | Conversões q8 em `src/lib/vision.ts` | [YOLOS](https://huggingface.co/Xenova/yolos-tiny) e [ResNet](https://huggingface.co/Xenova/resnet-18) |
| MedGemma 2 | E4B e 26B MoE | [Ficha, termos HAI-DEF e política de uso](https://developers.google.com/health-ai-developer-foundations/medgemma/model-card) |
| LiteRT-LM e @litertjs/utils | 0.20.1 e 2.6.0 | [Apache-2.0, Google LLC e autores do projeto](https://github.com/google-ai-edge/LiteRT-LM) |
| hash-wasm | 4.13.0 | [MIT, Dani Biró](./public/licenses/hash-wasm-LICENSE.txt) |
| Transformers.js | 4.3.2 | [Apache-2.0](https://github.com/huggingface/transformers.js/blob/main/LICENSE) |
| ONNX Runtime | Resolvido pelo lockfile | [MIT](https://github.com/microsoft/onnxruntime/blob/main/LICENSE) |
| [Korino da KeyCore Tech Hub](https://github.com/KeyCoreSH/korino) | SDK 2.0.0 | [Código MIT, personagem e animações CC BY 4.0](./public/korino/CREDITOS.md) |
| Three.js | 0.183.2 | [MIT](https://github.com/mrdoob/three.js/blob/dev/LICENSE) |
| React e React DOM | 19.2.4 | [MIT](https://github.com/facebook/react/blob/main/LICENSE) |
| fflate | 0.8.3, compactação durante o build | [MIT, Arjun Barrett](https://github.com/101arrowz/fflate/blob/master/LICENSE) |
| Vite | 8.0.4 | [MIT](https://github.com/vitejs/vite/blob/main/LICENSE) |
| Inter | Google Fonts | [SIL Open Font License](https://github.com/google/fonts/tree/main/ofl/inter) |

Uma cópia dos avisos de licença das dependências de execução acompanha a pasta `public/licenses/`, incluída no build estático. As demais dependências constam do arquivo de lock e preservam suas licenças originais.

O logotipo KeyCore foi obtido do site oficial, com origem registrada em [public/brand/README.md](./public/brand/README.md). A identidade visual é descrita em [docs/DESIGN.md](./docs/DESIGN.md).
