# KeyCore 1-Bit Lab

Laboratório de IA local em português, com Bonsai 1.7B, WebGPU e visualização 3D do pipeline em Three.js.

Uma aplicação estática para conversar, classificar mensagens, extrair dados em JSON e resumir textos. O processamento de geração está implementado em um Web Worker, no navegador. O modo didático pode ser explorado antes de baixar o modelo.

## Estado desta versão

Versão experimental 0.1.0. O código, os 40 casos sintéticos e a configuração de publicação estão preparados. Build de produção e 11 testes de métricas/avaliadores passaram. A inferência real e a compatibilidade precisam ser verificadas em um navegador com WebGPU; este repositório não apresenta resultados de desempenho do modelo como já medidos.

O destino previsto da demonstração é `https://rogerin.github.io/keycore-1bit-lab/`. Confirme a execução de publicação no GitHub antes de tratar esse endereço como disponível.

## O que está implementado

- Modelo `onnx-community/Bonsai-1.7B-ONNX`, `dtype: q1`, WebGPU.
- Carregamento por ação do usuário, com progresso real e cache próprio.
- Chat em português, histórico em memória da sessão e resposta em streaming.
- Classificação, extração estruturada e resumo, com exemplos editáveis.
- Interrupção de geração, limpeza de conversa e liberação do modelo.
- Pipeline Three.js com dois modos: explicação passo a passo e eventos reais de alto nível.
- Controles de reprodução, pausa, próxima etapa e desligamento da cena 3D.
- IDs reais dos tokens emitidos, TTFT, contagem e velocidade de geração.
- Exportação local de entradas, contexto, saídas, configuração, métricas e avaliação.
- 40 casos sintéticos versionados e avaliadores locais para tarefas estruturadas.
- Layout responsivo e alternativa textual quando WebGL não está disponível.

O gráfico representa conceitualmente texto, tokens, contexto, pesos compactos, geração e resposta. A cena não exibe matrizes de atenção, ativações internas ou uma interpretação causal de cada palavra. O modo didático não alimenta métricas nem produz respostas simuladas no chat.

## Executar localmente

Recomendação: Node.js 24 e um navegador com WebGPU, usando HTTPS ou localhost.

```bash
npm ci --ignore-scripts
npm run dev
```

O endereço local é exibido no terminal. Para gerar e servir a versão de produção:

```bash
npm test
npm run build
npm run preview
```

O projeto utiliza o runtime de navegador. `--ignore-scripts` evita o download de binários nativos do `onnxruntime-node`, uma dependência transitiva que não é usada na aplicação web. Os binários WASM do navegador continuam sendo incluídos pelo build.

## Modelo, download e memória

| Item | Configuração |
|---|---|
| Modelo | Bonsai 1.7B, conversão ONNX da comunidade Hugging Face |
| Revisão fixa | `89d9efdafdad2249a8c8f1568ecf2f1707866d31` |
| Runtime | Transformers.js 4.3.2 |
| ONNX Runtime Web resolvido | `1.31.0-dev.20260914-8d85527a0` |
| Representação | `q1` |
| Contexto da PoC | 2.048 tokens, incluindo entrada e orçamento da saída |
| Saída | 256 tokens por padrão; opções de 128, 256 ou 512 |
| Amostragem | Determinística, `do_sample: false` |
| Cache | `keycore-1bit-lab-model-v1` |

O artefato q1 possui aproximadamente 291 MB de dados, 504 kB de grafo e 9,12 MB de tokenizador, mais configurações. O runtime WASM do build ocupa aproximadamente 26,9 MB antes da compressão de transporte. Esses tamanhos não representam a RAM ou VRAM necessária para executar o modelo. A memória total é indicada como indisponível na interface.

Os pesos são baixados do Hugging Face. Não são armazenados no repositório e não há chave de API ou endpoint remoto para gerar respostas. A aplicação e os recursos estáticos também fazem requisições de rede; isso deve ser distinguido do conteúdo das mensagens. A versão atual usa fontes do Google Fonts, que podem fazer requisições adicionais de recursos tipográficos.

As conversas permanecem em memória até recarregar a página. A exportação JSON é iniciada pelo usuário e pode conter o texto que ele digitou. O cache do modelo não contém a conversa. O armazenamento completo da aplicação para reabrir offline é uma evolução futura, condicionada a teste específico.

## Métricas e qualidade

Os timestamps da geração vêm de `performance.now()` no mesmo Worker. A primeira latência inclui a preparação e tokenização da requisição. O TPS usa `(N - 1) / intervaloEntrePrimeiroEUltimoToken`, em segundos, e fica indisponível com menos de dois tokens ou sem intervalo válido. A contagem usa IDs emitidos, inclusive tokens especiais que podem não produzir texto visível.

A exportação identifica a visualização 3D ligada ou desligada. Compare velocidades com a cena desligada para reduzir a interferência de renderização na GPU. Desligar apenas o avanço didático não equivale a desligar o renderizador.

JSON válido em uma entrada livre não prova fidelidade semântica. Somente os casos sintéticos conhecidos podem receber aprovação automática por gabarito. Resumo e chat têm rubrica humana. Erros e saídas incompletas devem ser registrados sem correções silenciosas.

## Publicação no GitHub Pages

A configuração está em `.github/workflows/pages.yml` e valida o projeto antes de publicar `dist/`.

1. Criar o repositório público `rogerin/keycore-1bit-lab` e enviar este código à branch `main`.
2. Nas configurações do repositório, selecionar **Pages > Build and deployment > Source > GitHub Actions**.
3. Executar o workflow ou enviar um commit à `main`.
4. Abrir o endereço retornado pelo deploy e verificar os assets, o Worker e uma geração real.

As Actions estão fixadas em commits. O workflow tem leitura de conteúdo, e a etapa de deploy recebe apenas `pages: write` e `id-token: write`. A configuração local do workflow, por si só, não comprova que Pages já foi ativado na conta.

O Vite usa caminhos relativos para a aplicação funcionar no subdiretório do projeto. Os arquivos grandes do modelo continuam no Hugging Face; a publicação entrega somente o aplicativo e seu runtime.

## Organização

| Caminho | Responsabilidade |
|---|---|
| `src/App.tsx` | Interface, contexto da sessão, eventos e exportação |
| `src/worker/inference.worker.ts` | Modelo, GPU, geração, interrupção e descarte |
| `src/components/PipelineScene.tsx` | Cena Three.js e alternativa textual |
| `src/lib/tasks.ts` | Tarefas, 40 casos e avaliadores |
| `src/lib/metrics.ts` | Métricas reais de geração |
| `docs/PLANEJAMENTO.md` | Escopo, arquitetura, sprints e critérios |
| `docs/BENCHMARK.md` | Protocolo de medição e qualidade |
| `docs/VALIDACAO.md` | Evidência de validação e itens pendentes |

## Referências e atribuições

- [Modelo e exemplo q1 com WebGPU](https://huggingface.co/onnx-community/Bonsai-1.7B-ONNX)
- [Demonstração de referência](https://huggingface.co/spaces/webml-community/bonsai-webgpu)
- [Transformers.js](https://github.com/huggingface/transformers.js)
- [Three.js](https://threejs.org/)
- [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)

As dependências e o modelo mantêm suas próprias licenças. Consulte [THIRD_PARTY.md](./THIRD_PARTY.md). A disponibilização pública deste código não altera os termos dos componentes utilizados.
