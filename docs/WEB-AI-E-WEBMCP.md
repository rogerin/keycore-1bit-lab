# IA Nativa do Navegador (Chrome Built-in AI) e WebMCP

Este documento registra as melhorias incorporadas ao **KeyCore IA Lab** a partir das práticas de IA nativa em navegadores apresentadas em *"A Revolução de IA Nativa nos Navegadores"* (Erick Wendel, DevFest Recife, 2026) e aplicadas no [LocalStudio.dev](https://localstudio.dev).

## 1. Chrome Built-in AI (`src/lib/chrome-ai.ts`)

O laboratório detecta de forma não-invasiva a disponibilidade real das APIs nativas do navegador:

| API | Global | Uso no KeyCore IA Lab |
|---|---|---|
| Prompt API (Gemini Nano) | `window.LanguageModel` | Execução local zero-download com streaming e medição de TTFT/tempo total para comparação com WebGPU (1-bit, 2-bit e 4-bit) |
| Language Detector API | `window.LanguageDetector` | Detecção automática do idioma de origem e confiança antes da tradução |
| Translator API | `window.Translator` | Tradução local instantânea (`pt`, `en`, `es`) sem baixar pesos ONNX nem descarregar o modelo WebGPU ativo |
| Summarizer API | `window.Summarizer` | Verificação de disponibilidade reportada no painel e no diagnóstico |

Os estados são normalizados para `available`, `downloadable`, `downloading` e `unavailable`. Todas as sessões nativas chamam `.destroy()` em blocos `finally` para evitar vazamento de memória.

## 2. WebMCP (`src/lib/webmcp.ts` e `src/components/WebMcpPanel.tsx`)

Quando o navegador expõe `navigator.modelContext.registerTool`, o laboratório registra automaticamente **8 ferramentas estruturadas** com limpeza garantida no unmount (`AbortController` + `unregisterTool`):

- `get_lab_status` — estado da sessão, modelo selecionado/carregado, WebGPU/FP16 e Chrome Built-in AI.
- `list_model_catalog` — catálogo de modelos ONNX com revisões fixadas, tamanhos e requisitos.
- `select_model` — seleciona um modelo válido sem disparar download automático.
- `list_benchmark_cases` — lista os 40 casos sintéticos em português (filtráveis por tarefa).
- `prepare_task_prompt` — seleciona tarefa e preenche um caso sintético ou rascunho para revisão.
- `evaluate_output` — executa o avaliador determinístico local (JSON estrito, remoção de code fence Markdown e gabarito).
- `get_session_results` — retorna métricas e avaliações da sessão.
- `get_diagnostics_snapshot` — retorna o diagnóstico sanitizado (sem prompts ou respostas).

Em navegadores sem suporte a `navigator.modelContext`, a aplicação degrada silenciosamente e mantém um inspetor local para testar as ferramentas de leitura e consultar os contratos JSON.

## 3. RAG Local Aprimorado (`src/lib/local-tools.ts` e `src/components/LocalTools.tsx`)

A busca semântica com **Multilingual E5 small** agora suporta:
- Upload direto de arquivos locais `.txt` e `.md` (respeitando o limite de 24.000 caracteres).
- Exibição do percentual de similaridade cosseno em cada trecho recuperado.
- Ação **Inserir top-3 trechos como contexto RAG** (`formatRagContext`) para montar um prompt estruturado pronto para enviar ao modelo ativo.

## 4. Expansão do Catálogo WebGPU (`src/lib/models.ts` e `src/worker/specialist.worker.ts`)

Inspirado diretamente nas demonstrações WebGPU da apresentação:
- **Gemma 3 1B Instruct (`onnx-community/gemma-3-1b-it-ONNX-GQA`, revisão `d8ea201246f6ce6f94e4dbb1d8354bdd1d6732a0`):** variante `q4f16` (~784 MB) com atenção GQA de 1 cabeça K/V (26 KiB/token de cache K/V FP16), permitindo janela experimental de 4.096 tokens com baixa pressão de cache em GPUs compatíveis com `shader-f16`.
- **Whisper Large v3 Turbo WebGPU (`onnx-community/whisper-large-v3-turbo`, revisão `360ebcde2559d60bb474678be3c1de9ef347d01a`):** opção experimental de transcrição acelerada em WebGPU (`q4f16`, ~568 MB) lado a lado com o `Whisper base` em CPU WASM (~80 MB).

## Limites e rigor de validação

- A presença das APIs Chrome Built-in AI e do WebMCP depende da versão e das flags do navegador do usuário; o aplicativo nunca simula resultados quando uma API está indisponível.
- Os testes unitários (`src/lib/chrome-ai.test.ts`, `src/lib/webmcp.test.ts` e `src/lib/local-tools.test.ts`) validam contratos, normalização de estados, liberação de recursos e degradação graciosa. A validação ponta a ponta com Gemini Nano e agentes WebMCP requer um navegador Chrome compatível.
