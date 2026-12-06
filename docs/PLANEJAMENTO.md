# Planejamento da PoC: KeyCore 1-bit Lab

## Objetivo

Demonstrar a execução de um modelo de linguagem com pesos de 1 bit no navegador, acompanhar suas etapas em uma visualização Three.js e avaliar tarefas curtas em português brasileiro com critérios reproduzíveis. A versão 0.2 acrescenta alternativas Qwen em 4 bits para comparação de uso.

A pergunta da PoC é: **o Bonsai consegue realizar tarefas úteis no dispositivo do usuário com qualidade, latência e compatibilidade suficientes para um piloto delimitado?**

Este documento define o escopo e os critérios. Resultados só devem ser apresentados como medidos quando acompanhados de evidência de execução. Compilar a aplicação, validar seus avaliadores ou simular eventos não demonstra a qualidade ou a velocidade do modelo.

## Decisões de produto

| Item | Decisão |
|---|---|
| Produto | Laboratório genérico de IA local, com identidade KeyCore |
| Público | Pessoas interessadas em experimentar e entender IA executada no navegador |
| Idioma | Português brasileiro |
| Repositório criado | [`rogerin/keycore-1bit-lab`](https://github.com/rogerin/keycore-1bit-lab), público |
| Hospedagem | GitHub Pages para aplicação estática, com publicação e abertura das versões 0.1 e 0.2 verificadas; evidência de cada versão registrada separadamente |
| Modelo padrão | `onnx-community/Bonsai-1.7B-ONNX`, representação `q1` |
| Catálogo da versão 0.2 | Bonsai 1.7B, Qwen2.5 0.5B Instruct ONNX-MHA e Qwen3 0.6B ONNX-OPT |
| Execução | WebGPU em Web Worker, usando Transformers.js |
| Interface | React, TypeScript e Vite |
| Explicação visual | Three.js, com etapas reais de alto nível e modo didático explicitamente identificado |
| Dados de exemplo | Somente dados sintéticos versionados |
| Avaliação | Gabaritos para tarefas estruturadas e rubricas humanas para respostas abertas |

O repositório público foi criado e a origem de publicação do GitHub Pages foi configurada como GitHub Actions. O primeiro [workflow de publicação da versão 0.1](https://github.com/rogerin/keycore-1bit-lab/actions/runs/47633286185) concluiu build e deploy com sucesso, com duração total de 37 segundos, para o commit `6473f5254e4591f05ad1835028a5db9026a6e050`.

A [demonstração pública](https://rogerin.github.io/keycore-1bit-lab/) foi aberta com sucesso no Chrome do ambiente de validação. Foram verificados controles didáticos e o fallback 2D, em viewport desktop de 1348 pixels, sem transbordamento horizontal nessa largura.

Esse navegador estava com WebGL desabilitado e sem adaptador WebGPU. Portanto, a renderização 3D real, a geração com o modelo e o benchmark continuam pendentes, assim como a validação em celular. O [registro de validação](./VALIDACAO.md) detalha o alcance da evidência. As verificações se referem ao commit publicado acima; alterações posteriores precisam de nova conferência.

As versões das dependências devem ser fixadas no manifesto e no arquivo de lock. Cada relatório de execução deve identificar modelo, revisão dos pesos, representação utilizada, versão do runtime e versão da aplicação.

## Catálogo implementado na versão 0.2

O catálogo, a seleção de modelo e o fluxo de download/carregamento foram implementados. A pesquisa usou fichas, configurações e metadados públicos do Hugging Face, com revisões fixadas de 40 caracteres. Os detalhes e as fontes estão em [MODELOS.md](./MODELOS.md).

| Modelo | Representação | Download estimado do pacote | Requisito adicional à disponibilidade de WebGPU |
|---|---|---:|---|
| Bonsai 1.7B, padrão | `q1` | 301 MB | O catálogo não exige `shader-f16` |
| Qwen2.5 0.5B Instruct ONNX-MHA | `q4f16` | 488 MB | `shader-f16` |
| Qwen3 0.6B ONNX-OPT | `q4f16` | 365 MB | `shader-f16` |

Os tamanhos incluem grafo, dados externos quando necessários, tokenizer e configurações, arredondados para cima em MB decimais. Não representam RAM ou VRAM e não incluem os arquivos da aplicação e do runtime.

O fluxo implementado permite selecionar uma opção e iniciar seu download e carregamento pelo botão principal. O runtime obtém os arquivos necessários e reutiliza o cache quando disponível. Um link técnico direto para o grafo ONNX não equivale ao pacote completo, especialmente nas opções com dados externos.

Somente um modelo fica ativo por vez. Na troca, o fluxo libera a sessão anterior e reinicia o contexto da conversa. Cada execução registra o modelo, a revisão e o `dtype` efetivamente utilizados, preservando a identificação do resultado mesmo depois de outra opção ser selecionada. As opções `q4f16` verificam `shader-f16` antes do carregamento. Qwen3 usa `enable_thinking: false` para o escopo de respostas curtas da PoC.

Foram verificadas por requisições HEAD as cinco URLs fixadas dos grafos e dados externos selecionados: todas responderam HTTP 200 e apresentaram `Access-Control-Allow-Origin: *`. Essa verificação comprova disponibilidade dos arquivos e os cabeçalhos observados. Ela não comprova download completo, criação de sessão WebGPU ou inferência.

A versão 0.2 foi publicada pelo [workflow 47634712719](https://github.com/rogerin/keycore-1bit-lab/actions/runs/47634712719), no commit `7708c2ac09ea8018aa52d208daada612b840bbd8`. O catálogo foi aberto no endereço público, com seleção das três opções, atualização de nomes, tamanhos e rótulos de quantização, e bloqueio de carregamento quando WebGPU está indisponível. O escopo está em [VALIDACAO.md](./VALIDACAO.md). A geração real, a renderização 3D, a compatibilidade por modelo, a qualidade em português, a memória e o desempenho continuam pendentes de avaliação em equipamento com GPU disponível. Nenhum modelo foi declarado vencedor.

## Experiência do usuário

### Preparação

Ao abrir a página, a pessoa encontra uma explicação curta da PoC, o catálogo de modelos, o tamanho esperado do download e a condição de compatibilidade do navegador. O carregamento da opção selecionada começa por ação explícita.

O progresso distingue o download dos arquivos da inicialização do motor. Se WebGPU não estiver disponível ou ocorrer um erro de inicialização, a interface apresenta a condição observada e mantém a explicação didática utilizável quando possível.

O modo didático deve comunicar que usa uma sequência ilustrativa. Ele não constitui uma resposta produzida pelo modelo e não pode alimentar os indicadores de desempenho real.

### Experimentação

A pessoa pode selecionar uma tarefa, carregar um exemplo sintético e editar a entrada:

| Tarefa | Saída esperada |
|---|---|
| Conversar | Texto em português, obedecendo à instrução |
| Classificar | JSON com uma categoria entre `comercial`, `suporte`, `cobranca` e `indefinido` |
| Extrair dados | JSON com `nome`, `interesse`, `unidades` e `contato` |
| Resumir | Até três frases, preservando fatos e pendências |

A resposta aparece em streaming. Os controles permitem interromper a geração, limpar a conversa e iniciar uma nova execução. As métricas correspondem à execução exibida e permanecem associadas à sua entrada, saída e configuração.

Para a primeira versão, a conversa pode permanecer apenas na sessão. Um novo contexto precisa ser realmente reiniciado, sem mensagens residuais de execuções anteriores.

### Inspeção e exportação

O painel de resultados apresenta as métricas observadas e a avaliação apropriada à tarefa. É possível exportar os registros localmente para revisão. A exportação deve distinguir execuções concluídas, interrompidas, falhas e etapas didáticas, caso estas últimas sejam exportadas.

## Visualização Three.js

A visualização serve para tornar o processamento compreensível. Há dois tipos de informação que precisam permanecer identificáveis:

| Informação | Origem | Significado |
|---|---|---|
| Compatibilidade, progresso, início da geração, tokens emitidos e conclusão | Eventos instrumentados da aplicação e do runtime | Atividade observada durante a execução |
| Camadas, blocos, conexões e fluxo interno ilustrado | Representação didática | Explicação conceitual de um Transformer |

O diagrama conceitual pode mostrar texto, tokenização, processamento do contexto, escolha do próximo token e montagem da resposta. A quantidade de elementos desenhados não representa os bilhões de pesos do modelo.

O modo passo a passo avança pela explicação. Ele não implica pausar a GPU entre camadas, revelar matrizes de atenção, mostrar ativações reais ou apresentar uma explicação causal de cada palavra gerada. Uma representação dessas informações exigiria instrumentação própria, ausente do escopo inicial.

Quando o estado `prefill` for exibido a partir do intervalo entre a entrada tokenizada e o primeiro token produzido, deve ser tratado como uma fase observada de alto nível. Esse intervalo não é uma medição isolada de kernels internos do modelo.

A visualização precisa de alternativa textual e controles acessíveis. Animações devem respeitar preferências de movimento reduzido. Como renderização e inferência podem disputar recursos gráficos, a avaliação de desempenho deve registrar se a visualização estava ligada e incluir uma execução com ela desligada.

## Arquitetura de execução

| Componente | Responsabilidade |
|---|---|
| Interface React | Catálogo, seleção, entrada, estado de carregamento, tarefas, streaming, controles e resultados |
| Catálogo versionado | IDs, revisões, representações, requisitos e fontes dos três modelos |
| Web Worker | Preparação do runtime, verificação dos requisitos, carregamento, troca de modelo, tokenização e geração |
| Modelo ONNX selecionado | Pesos e configuração fixados em `q1` ou `q4f16`, conforme a opção |
| WebGPU | Execução acelerada no dispositivo compatível |
| Visualização Three.js | Explicação das etapas e representação dos eventos observados |
| Avaliadores locais | Validação de JSON e comparação com gabaritos sintéticos |
| GitHub Pages | Entrega dos arquivos estáticos da aplicação |

O navegador baixa os recursos necessários. A inferência planejada acontece no dispositivo. A ausência de chamadas a serviços de geração externos precisa ser conferida por inspeção de rede durante a validação.

Arquivos de aplicação, recursos do runtime e pesos podem ter origens diferentes. A documentação de privacidade deve distinguir o download desses arquivos do processamento das mensagens. Não basta a presença de WebGPU para afirmar que toda requisição de rede foi eliminada.

## Conjunto de avaliação

O conjunto inicial contém 40 casos sintéticos:

| Grupo | Casos | Tipo de verificação |
|---|---:|---|
| Classificação | 12 | JSON, categoria permitida e gabarito |
| Extração | 12 | JSON, esquema, tipos e valores esperados |
| Resumo | 8 | Rubrica humana de fatos, pendências e concisão |
| Chat | 8 | Rubrica humana de instrução, clareza e limites de informação |

Os casos e as instruções das tarefas ficam em `src/lib/tasks.ts`. O protocolo detalhado está em [BENCHMARK.md](./BENCHMARK.md).

O avaliador pode declarar um acerto semântico somente quando há um gabarito associado à entrada conhecida. Em entradas livres, um JSON válido significa que o formato foi atendido; a fidelidade dos campos continua pendente de revisão.

## Três sprints com checkpoints

### Sprint 1: fundação e geração local

Entregas previstas:

- Estrutura React, TypeScript e Vite com caminho base compatível com Pages.
- Verificação de WebGPU, carregamento por ação do usuário e progresso compreensível.
- Modelo e runtime com versões identificáveis.
- Geração em Web Worker e streaming de uma resposta real.
- Controles de interrupção e reinício, com tratamento de erros.

**Checkpoint:** executar uma pergunta em português no ambiente de referência e guardar entrada, saída, configuração e evidência de execução local. Build e testes de utilitários sozinhos não satisfazem esse checkpoint.

### Sprint 2: tarefas, métricas e pipeline visual

Entregas previstas:

- Quatro modos de tarefa, com exemplos e contratos de saída.
- Visualização Three.js com navegação passo a passo e distinção entre eventos reais e explicação didática.
- Métricas obtidas da execução e registro de estados interrompidos ou falhos.
- Avaliadores locais e conjunto sintético versionado.
- Exportação dos resultados sem alterar a saída original do modelo.

**Checkpoint:** verificar a coerência entre estado visual, eventos recebidos e registro exportado; rodar os testes dos avaliadores; realizar uma amostra real de cada tarefa. Validar as tarefas do conjunto completo é parte do protocolo de benchmark.

### Sprint 3: publicação e avaliação reproduzível

Entregas previstas:

- Repositório público com README, documentação, licença do código e atribuições dos componentes.
- Build estático publicado no GitHub Pages.
- Verificação de carregamento pelo endereço publicado, incluindo caminhos de assets e do Worker.
- Matriz dos ambientes efetivamente testados.
- Relatório de execução com resultados observados e limitações.

**Checkpoint:** reproduzir a demonstração pelo endereço final e registrar quais critérios passaram, falharam ou permaneceram sem execução. Uma validação em um computador não deve ser extrapolada para todos os navegadores ou celulares.

## Critérios de conclusão

### Funcionamento da aplicação

- Uma resposta real é produzida em português em pelo menos um ambiente identificado.
- A geração pode ser interrompida e uma conversa pode ser reiniciada.
- Falhas e incompatibilidades são comunicadas com base no erro observado.
- Exemplos didáticos não aparecem como inferência real.
- Dados exportados correspondem às entradas e saídas exibidas.
- A publicação foi aberta e verificada no endereço final.

### Evidência de desempenho e qualidade

- Resultados distinguem primeiro download, carregamento em cache e geração com modelo pronto.
- Contagens de tokens vêm do runtime ou são explicitamente identificadas como indisponíveis.
- A velocidade usa um intervalo de tempo definido e uma contagem compatível com esse intervalo.
- A memória total é apresentada como indisponível quando não existe medição apropriada.
- A qualidade é avaliada por tarefa, sem transformar um exemplo correto em estimativa geral de precisão.

As metas de qualidade propostas para um piloto são 11 acertos em 12 casos de classificação, 11 respostas em 12 com esquema de extração válido e 10 em 12 com todos os campos extraídos corretamente. Esses alvos são hipóteses de planejamento, não resultados já atingidos nem prova de prontidão para produção.

## Limites e evolução

A pesquisa de fontes e a implementação do catálogo estão concluídas no escopo da versão 0.2. A presença de uma opção e a disponibilidade de seus arquivos não substituem a validação de inferência no navegador. O próximo checkpoint é executar cada modelo em um ambiente compatível e comparar os resultados pelo mesmo protocolo, sem presumir ganho de qualidade ou velocidade pelo nome, pelo tamanho ou pela quantização.

Treinamento do modelo, ajuste fino, RAG, login, banco de dados, integrações com WhatsApp ou CRM, automações e execução de ações externas ficam para incrementos posteriores. Um fallback para um modelo na nuvem só deve ser avaliado separadamente, com a origem de cada resposta identificada.

Funcionamento offline completo é uma evolução condicionada a teste específico. Pesos em cache não garantem que uma nova abertura da página funcione sem rede. Para essa afirmação, será necessário verificar também a disponibilidade offline do aplicativo, do Worker e dos recursos do runtime.

## Referências técnicas

- [Modelo Bonsai em ONNX e exemplo de uso com WebGPU e q1](https://huggingface.co/onnx-community/Bonsai-1.7B-ONNX)
- [Demonstração de referência Bonsai WebGPU](https://huggingface.co/spaces/webml-community/bonsai-webgpu)
- [Documentação de WebGPU no Transformers.js](https://huggingface.co/docs/transformers.js/guides/webgpu)
- [Descrição do formato dos pesos e memória do Bonsai](https://huggingface.co/prism-ml/Bonsai-1.7B-mlx-1bit)

Essas referências descrevem os componentes e o formato do modelo. Os resultados desta PoC devem ser medidos na aplicação publicada e identificados separadamente dos números divulgados pelos autores.
