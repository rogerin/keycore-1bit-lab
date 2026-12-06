# Componentes de terceiros

O projeto usa os componentes abaixo e preserva os termos de seus autores. Os pesos do modelo são baixados da origem e não fazem parte do código-fonte deste repositório.

| Componente | Versão | Licença e fonte |
|---|---|---|
| Bonsai 1.7B ONNX | Revisão fixada em `src/lib/models.ts` | [Apache-2.0, ficha do modelo](https://huggingface.co/onnx-community/Bonsai-1.7B-ONNX) |
| Qwen2.5 0.5B Instruct | Conversão ONNX e revisão fixadas em `src/lib/models.ts` | [Apache-2.0, modelo original](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) |
| Qwen3 0.6B | Conversão ONNX e revisão fixadas em `src/lib/models.ts` | [Apache-2.0, modelo original](https://huggingface.co/Qwen/Qwen3-0.6B) |
| Transformers.js | 4.3.2 | [Apache-2.0](https://github.com/huggingface/transformers.js/blob/main/LICENSE) |
| ONNX Runtime | Resolvido pelo lockfile | [MIT](https://github.com/microsoft/onnxruntime/blob/main/LICENSE) |
| Three.js | 0.183.2 | [MIT](https://github.com/mrdoob/three.js/blob/dev/LICENSE) |
| React e React DOM | 19.2.4 | [MIT](https://github.com/facebook/react/blob/main/LICENSE) |
| Vite | 8.0.4 | [MIT](https://github.com/vitejs/vite/blob/main/LICENSE) |
| Inter | Google Fonts | [SIL Open Font License](https://github.com/google/fonts/tree/main/ofl/inter) |

Uma cópia dos avisos de licença das dependências de execução acompanha a pasta `public/licenses/`, incluída no build estático. As demais dependências constam do arquivo de lock e preservam suas licenças originais.

O logotipo KeyCore foi obtido do site oficial, com origem registrada em [public/brand/README.md](./public/brand/README.md). A identidade visual é descrita em [docs/DESIGN.md](./docs/DESIGN.md).
