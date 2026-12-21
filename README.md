# KeyCore IA Lab

Laboratório de IA local em português, com modelos selecionáveis, WebGPU e visualização 3D do pipeline em Three.js. Compare pesos binários, ternários e de 4 bits, busque trechos em documentos e transcreva áudio em português. Analise imagens e quadros de vídeo na CPU ou teste o MedGemma 2 com casos fictícios.

Uma aplicação estática para conversar, classificar mensagens, extrair dados em JSON e resumir textos. O processamento de geração está implementado em um Web Worker, no navegador. O modo didático pode ser explorado antes de baixar o modelo.

## Versão e histórico

Clique na versão ao lado da marca para abrir **O que mudou?**. Veja as novidades da versão em uso e expanda as anteriores para comparar. O histórico acompanha o aplicativo, inclusive no HTML portátil, e funciona sem rede. O registro JSON de cada teste do Korino inclui `appVersion`, separado da revisão do modelo.

Para cada nova entrega, atualize o número do pacote e do arquivo de bloqueio com `npm version patch --no-git-tag-version` ou o incremento apropriado. Insira a versão no início de `src/lib/releases.ts` com a data e as mudanças visíveis para o usuário. A suíte confere a correspondência das versões e a ordem das notas.

## Conversar com o Korino

Clique no Korino no canto inferior direito de qualquer área. O **Guia** oferece respostas prontas e sugestões conforme a área, sem baixar modelos. Use o botão de carinha para pedir um aceno, um abraço, uma arrancada ou um cochilo. Para minimizar, use o botão do cabeçalho ou a tecla Esc. As mensagens e os rascunhos ficam na aba até você limpar a conversa ou recarregar a página. Se a resposta chegar com o chat fechado, o Korino exibe um aviso.

Na seção **Korino** (`#korino`), clique em **Reproduzir** ou avance pelas seis perguntas. A simulação usa um roteiro sobre WebGPU, privacidade, atendimento e velocidade. O histórico de exemplo e o registro do teste real ficam separados da geração ao vivo.

Para fazer uma nova pergunta, escolha **Modelo local** e clique em **Baixar e carregar**. O Qwen3 0.6B vem selecionado. O primeiro carregamento usa a rede para buscar o modelo e o runtime. As mensagens são processadas pelo Worker de texto do laboratório. Ao abrir o Korino, o gerador da área Texto só sai da memória se você iniciar uma carga. O modelo continua em memória ao minimizar ou mudar de seção. Use **Liberar modelo** para encerrar o Worker e voltar a usar outro experimento. Trocar de modelo apaga o histórico do modo local. Tempos e velocidade aparecem nas respostas locais concluídas. O contexto combina a identidade da KeyCore, dados do modelo, notas sobre o assunto e os turnos válidos desta conversa.

Com Node 24 e as dependências instaladas, `npm run build:korino` cria `dist/Korino-Flutuante.html`. A simulação funciona sem baixar o modelo. Para o chat livre, use um navegador com WebGPU. Se o navegador restringir a GPU em arquivos locais, sirva a aplicação em localhost ou HTTPS. O cache depende da origem e do navegador.

A demonstração usa o [Korino da KeyCore Tech Hub](https://github.com/KeyCoreSH/korino) com animações, imagem alternativa para movimento reduzido ou WebGL indisponível e [créditos do projeto](public/korino/CREDITOS.md).

### Comparar o modelo e o Korino

**Apoio local** vem ligado no chat do modo **Modelo local**. O modelo continua gerando uma saída em todas as perguntas. A origem de cada resposta aparece abaixo do balão. Os tokens e tempos se referem à geração original. Desmarque **Apoio local** para usar o fluxo anterior sem revisão. As mensagens do Guia ficam separadas.

- Na conversa assistida, o Korino usa até quatro pares recentes e completos. Para perguntas independentes reconhecidas, prepara uma solicitação sem o diálogo anterior. Por exemplo, depois de uma pergunta sobre uma capital da UE, “E a da Espanha?” passa a ser “Qual é a capital da Espanha?”. O histórico visível continua intacto.
- Uma calculadora local cobre uma operação entre inteiros, com divisão apenas quando exata. A referência de capitais cobre os 27 países da [tabela de Estados-Membros da União Europeia](https://op.europa.eu/o/opportal-service/download-handler?format=pdf&identifier=7eee7159-da2b-11f0-8da2-01aa75ed71a1&language=en&part=&productionSystem=cellar#page=63). Nesses casos a resposta final vem da referência ou da calculadora, mesmo se o modelo chegou ao mesmo resultado.
- O Korino confere formatos simples e remove cercas Markdown quando o conteúdo é JSON válido. A validação sintática não comprova os valores dos campos. Saídas que falham na validação recebem aviso e ficam fora do contexto assistido.
- Em casos reconhecidos de falha de catraca, o Korino pede uma investigação baseada nos registros. Uma verificação por termos procura indícios de orientação útil. Quando faltam, aparece um roteiro local identificado. O Korino não consulta a academia. Pedidos de classificação e extração seguem o fluxo próprio.

Para reproduzir uma sequência, limpe a conversa, escolha o mesmo modelo e envie os mesmos textos na mesma ordem. Use **Ver saída original e teste** e **Baixar registro JSON** em cada resposta. O arquivo contém a pergunta digitada, as mensagens efetivas com as instruções e o histórico, a revisão do modelo, a configuração de geração, as métricas e os dois textos. Use exemplos fictícios e revise o arquivo antes de compartilhá-lo.

Repita a sequência com o apoio desligado. Para medir a influência do histórico, mantenha o texto completo da pergunta idêntico e altere apenas as mensagens anteriores. Registre separadamente acerto factual, formato, utilidade e intervenções locais. Inclua também casos novos, sem resposta única e fora da cobertura das regras. Uma resposta corrigida por ferramenta não conta como acerto do modelo.

## Estado da versão anterior

A versão **0.7.0** reúne cinco áreas. [Texto](https://rogerin.github.io/keycore-1bit-lab/#texto) compara seis geradores por modelo, tarefa e uso da cena 3D. [Imagem](https://rogerin.github.io/keycore-1bit-lab/#imagem) e [Vídeo](https://rogerin.github.io/keycore-1bit-lab/#video) usam YOLOS Tiny ou ResNet-18 quantizados. [Medicina](https://rogerin.github.io/keycore-1bit-lab/#medicina) é um ambiente isolado para consultas simuladas com MedGemma 2. Não insira dados de pacientes nem use os resultados para decisões clínicas.

Em [GPT-Live-1.2](https://rogerin.github.io/keycore-1bit-lab/#gpt-live), teste áudio, câmera e compartilhamento de tela com transcrição, latência e custo estimado. A demonstração de 30 segundos roda na aba com um roteiro de exemplo. Para conversar com a OpenAI, execute `npm run live:server` em um terminal, insira a chave ali e use no navegador apenas o token gerado. [Guia de uso, segurança e preços](./docs/GPT-LIVE.md).

Para testar Medicina, selecione **E4B** e clique em **Baixar e carregar**. No primeiro download, libere o [acesso ao modelo](https://huggingface.co/litert-community/medgemma-2-e4b-it-litert-lm) e use um token de leitura do Hugging Face. O navegador salva os 4,69 GB do E4B e usa WebGPU para executar os testes. Também é possível selecionar um arquivo local ou usar o Ollama para baixar e carregar E4B ou 26B MoE. Hugging Face e Vertex AI exigem implantação compatível e envio autorizado em cada teste. [Configuração, limites, privacidade e exemplos](./docs/VISAO-E-MEDICINA.md).

No Mac com Ollama, abra [Medicina com Ollama](https://rogerin.github.io/keycore-1bit-lab/?ollama=1#medicina) e use **Testar conexão com o Ollama**. Se a API abrir e o site falhar, confira [como testar a origem e corrigir o erro 403 no Mac](./docs/VISAO-E-MEDICINA.md#ollama-no-mac). A porta padrão é 11434. Há uma [sessão temporária opcional](https://rogerin.github.io/keycore-1bit-lab/?ollama=1&porta=11435#medicina) para quem prefere manter o aplicativo com a configuração original.

O SmolLM2 135M é uma referência de baixo consumo. Na validação em CPU falhou nos 24 casos de classificação e extração em português. Para comparar qualidade, execute os mesmos exemplos com outros modelos e confira os acertos junto à taxa de geração.

A versão 0.5.0 acrescentou o **Ternary-Bonsai 1.7B** como opção experimental e mantém o Bonsai binário como seleção inicial. Na classificação e extração, a avaliação registra o resultado estrito e também reconhece um objeto JSON envolvido em um único bloco Markdown. A resposta bruta continua disponível no chat e nos resultados exportados.

Em **Ferramentas locais · RAG, Áudio e IA Nativa do Navegador**, o E5 busca até três trechos de um texto (colado ou carregado de `.txt`/`.md`, com escore de similaridade e inserção de contexto RAG top-3), o Whisper transcreve áudio curto em português e as abas **Chrome Built-in AI** detectam e executam `LanguageDetector`, `Translator` e `LanguageModel` (Prompt API) quando disponíveis no navegador. O laboratório também expõe 8 ferramentas via **WebMCP** (`navigator.modelContext`) com inspetor integrado. [Detalhes de IA Nativa e WebMCP](./docs/WEB-AI-E-WEBMCP.md)

Os controles permitem ajustar **Contexto total** e **Reserva de saída** junto à mensagem. Depois de carregar o modelo, o contador usa o tokenizador da revisão selecionada e inclui instruções, histórico e formatação da conversa.

Qwen3 e Bonsai concluíram o caso de 2.923 tokens de entrada e 256 reservados em Chrome com WebGPU, usando contexto de 4.096. O Qwen2.5 bloqueou a entrada acima da sua guarda e continuou disponível para a próxima mensagem. Os 40 casos sintéticos e os avaliadores continuam disponíveis para comparar a qualidade do catálogo. [Condições e resultados dos testes](./docs/VALIDACAO.md)

**[Abrir demonstração](https://rogerin.github.io/keycore-1bit-lab/)** · [Ver publicações e testes](https://github.com/rogerin/keycore-1bit-lab/actions) · [Registro de validação](./docs/VALIDACAO.md)

Na conferência da versão 0.3.0, o navegador da equipe estava sem WebGL e sem adaptador WebGPU. Nele foram verificados o site, os temas e o mapa alternativo 2D. A primeira abertura permaneceu no topo, e o layout de 1348 pixels não apresentou transbordamento horizontal. Esse ambiente não executou inferência nem renderizou a cena 3D; os prints do usuário constituem evidência separada.

## O que está implementado

- Temas claro e escuro, preferência persistida e logotipos oficiais da KeyCore.
- Validação antes da execução, diagnóstico exportável e recuperação limitada do motor após falha de GPU.
- Catálogo com Bonsai 1.7B, Ternary-Bonsai 1.7B, Qwen3 0.6B, Qwen2.5 0.5B Instruct, Gemma 3 1B e SmolLM2 135M, com revisões fixas.
- Botão **Baixar e carregar** em cada opção, progresso real e cache próprio.
- Um modelo ativo por vez, com liberação da memória e limpeza da conversa ao trocar.
- Links para consultar as fichas e baixar os arquivos manualmente na origem.
- Chat em português, histórico em memória da sessão e resposta em streaming.
- Classificação, extração estruturada e resumo, com exemplos editáveis.
- Interrupção de geração, limpeza de conversa e liberação do modelo.
- Pipeline Three.js com dois modos: explicação passo a passo e eventos reais de alto nível.
- Controles de reprodução, pausa, próxima etapa e desligamento da cena 3D.
- IDs reais dos tokens emitidos, TTFT, contagem e velocidade de geração.
- Exportação local de entradas, contexto, saídas, configuração, métricas e avaliação.
- 40 casos sintéticos versionados e avaliadores locais para tarefas estruturadas.
- Layout responsivo e alternativa textual quando WebGL não está disponível.

O gráfico representa conceitualmente texto, tokens, contexto, pesos compactos, geração e resposta. Os rótulos acompanham a quantização selecionada: Bonsai usa `q1`, Ternary-Bonsai usa `q2f16` e os Qwen, Gemma 3 e SmolLM2 usam `q4f16`. A cena não exibe matrizes de atenção, ativações internas ou uma interpretação causal de cada palavra. O modo didático não alimenta métricas nem produz respostas simuladas no chat.

## Identidade visual

A interface usa a marca oficial e referências de [keycore.com.br](https://keycore.com.br/): Inter, navy e acentos magenta e ciano. O seletor no cabeçalho alterna entre claro e escuro e salva a preferência no navegador; cada tema usa a variante oficial correspondente do logotipo. O chat, o catálogo e o pipeline compartilham os mesmos componentes e critérios de legibilidade. A origem do logotipo e os tokens observados estão em [docs/DESIGN.md](./docs/DESIGN.md).

## Escolher, baixar e carregar

1. Abra a demonstração e escolha um dos cartões do catálogo.
2. Clique em **Baixar e carregar**. O aplicativo obtém os arquivos necessários do Hugging Face, inicializa o modelo e faz um aquecimento curto.
3. Quando aparecer **Modelo pronto**, selecione uma tarefa e envie uma mensagem.
4. Para comparar, carregue outra opção e execute o mesmo exemplo. Os resultados exportados identificam o modelo e sua representação.

Não é necessário baixar arquivos nem configurar caminhos manualmente. O cache do navegador pode reutilizar recursos já obtidos; sua permanência depende das políticas e do espaço disponível no navegador. Apenas selecionar um cartão não inicia o download.

| Modelo | Representação usada | Download aproximado do pacote | Proposta para a PoC |
|---|---|---:|---|
| Bonsai 1.7B | `q1`, pesos binários e escalas | 301 MB | Explorar a proposta original de 1 bit |
| Qwen3 0.6B, conversão ONNX OPT | `q4f16`, 4 bits com componentes FP16 | 365 MB | Comparar conversação e tarefas curtas em português |
| Qwen2.5 0.5B Instruct, conversão ONNX MHA | `q4f16`, 4 bits com componentes FP16 | 488 MB | Comparar seguimento de instruções, classificação e JSON |
| Ternary-Bonsai 1.7B | `q2f16`, pesos ternários em 2 bits com componentes FP16 | 480 MB | Experimentar classificação e extração em português |
| Gemma 3 1B Instruct, ONNX GQA (experimental) | `q4f16`, 4 bits com componentes FP16 e 1 cabeça K/V | 784 MB | Comparar qualidade multilíngue e velocidade WebGPU contra 1-bit e Qwen |
| SmolLM2 135M Instruct, experimental | `q4f16`, cache FP32 | 121 MB | Medir custo e testar os limites de um modelo pequeno |

Os valores arredondados incluem os arquivos do modelo na variante escolhida, tokenizador e configurações. Não incluem o aplicativo nem seu runtime e não representam RAM/VRAM. A qualidade observada varia por tarefa. Os dois Qwen, o Ternary-Bonsai, o Gemma 3 e o SmolLM2 exigem o recurso `shader-f16` da GPU. O catálogo permanece consultável quando o navegador não permite inferência.

O link **Ver arquivos do modelo** abre a origem para download manual. Modelos com dados externos precisam do grafo ONNX e dos arquivos de dados correspondentes, além do tokenizador e das configurações. Um arquivo `.onnx` isolado pode não ser suficiente. Veja [modelos e fontes](./docs/MODELOS.md).

## Pesquisar em documentos e transcrever áudio

Abra **Ferramentas para documentos e áudio** abaixo dos cartões dos modelos. A busca recebe um texto de até 24.000 caracteres e uma pergunta. O E5 classifica trechos de até 512 tokens com os prefixos do modelo. Cada resultado conserva o texto e o número do parágrafo (linhas em branco são ignoradas). **Inserir pergunta e trecho na mensagem** acrescenta os dois ao rascunho. O contador do modelo de conversa considera o conteúdo inserido.

A transcrição com Whisper é experimental. Confira nomes, números e datas. Ele aceita áudio de até 30 segundos e 8 MiB em um formato que o navegador consiga decodificar. Escolha **Transcrever em português**, revise a transcrição e insira o texto na mensagem se desejar. As duas ferramentas têm opção de CPU, com um Worker local e uma thread WASM. O Whisper também oferece um perfil Turbo em WebGPU. O documento, a pergunta e o áudio são processados em memória. O download inicial é de aproximadamente 136 MB para E5 ou 80 MB para Whisper, além do runtime. Uma ferramenta libera o gerador residente ao iniciar. O histórico e o rascunho ficam disponíveis para a próxima carga do mesmo gerador.

## Validação, diagnóstico e recuperação

Com **2.923 tokens de entrada** e **256 reservados para a saída**, a execução precisa de **3.179 tokens**. Em um aparelho elegível, escolha Bonsai ou Qwen3 e mova **Contexto total** para **4.096**. O contador mostrará **917 tokens livres**. O Worker confere a soma novamente antes da inferência. Reduzir a reserva também libera espaço quando a entrada já cabe na janela.

A janela começa em até 2.048 tokens. O teto depende da configuração fixada do modelo, da estimativa de memória do sistema que o navegador disponibiliza e das restrições de alocação da GPU. Uma janela maior é experimental e a geração pode falhar. Com informações parciais, o teto fica em até 2.048. No Qwen2.5 MHA e no SmolLM2 135M, a etapa inicial gera logits para cada posição e a entrada completa permanece limitada a **até 512 tokens**, mesmo com espaço no contexto total. O orçamento do aparelho pode reduzir essa guarda. [Configurações e cálculo do orçamento](./docs/MODELOS.md#janela-de-contexto-e-orçamento-experimental)

Se a execução ou o dispositivo GPU falhar, o aplicativo invalida a sessão, registra o diagnóstico e recria o Worker. Há uma tentativa automática de recarregar o mesmo modelo usando o cache quando disponível. A geração que falhou não é repetida automaticamente. Se a recuperação também falhar, o ciclo para e oferece **Recarregar modelo**; a página e os controles continuam acessíveis.

A conversa, a seleção e os resultados permanecem durante a recuperação. A mensagem interrompida volta ao campo de entrada quando ele está vazio. Uma troca normal de modelo continua iniciando uma nova conversa.

**Exportar diagnóstico** salva um JSON local com eventos, erros, modelo, runtime e compatibilidade. Essa exportação não inclui os prompts nem as respostas. A exportação de resultados continua sendo separada e inclui o conteúdo das execuções por ação do usuário. Nenhum log é enviado a um servidor.

Uma exportação da versão 0.3.0 foi baixada e inspecionada. O marcador sintético digitado na interface não apareceu no arquivo, e a inspeção recursiva não encontrou campos de conversa. Essa amostra continha quatro eventos e nenhum erro, com GPU indisponível e sem modelo carregado; ela confirma o comportamento observado dessa exportação, sem validar inferência ou recuperação após falha real da GPU.

Veja [RECUPERACAO.md](./docs/RECUPERACAO.md) para os fatos confirmados, a hipótese de carga excessiva, a guarda do Qwen2.5 e as limitações de validação. Recuperar o aplicativo não garante que todo modelo e todo tamanho de entrada funcionarão em qualquer GPU.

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
| Catálogo | `src/lib/models.ts`, com modelo, variante, revisão e requisitos por opção |
| Modelo inicial | Bonsai 1.7B, conversão ONNX da comunidade Hugging Face |
| Runtime | Transformers.js 4.3.2 |
| ONNX Runtime Web resolvido | `1.31.0-dev.20260914-8d85527a0` |
| Representação | `q1` para Bonsai, `q2f16` para Ternary-Bonsai e `q4f16` para Qwen, Gemma 3 e SmolLM2 |
| Contexto total | Ajustável a partir de 256 tokens, com padrão de até 2.048 e teto experimental de 4.096 em Bonsai e Qwen3 elegíveis |
| Guarda do Qwen2.5 MHA e SmolLM2 135M | Até 512 tokens de entrada, incluindo instruções e histórico |
| Reserva de saída | De 1 a 512 tokens, com padrão de 256 e pelo menos um token de contexto disponível para entrada |
| Amostragem | Determinística, `do_sample: false` |
| Qwen3 | `enable_thinking: false`, para priorizar a resposta dentro do limite curto da PoC |
| Cache | `keycore-1bit-lab-model-v1` |

O Bonsai q1 possui aproximadamente 291 MB de dados, 504 kB de grafo e 9,12 MB de tokenizador, mais configurações. O runtime WASM do build ocupa aproximadamente 26,9 MB antes da compressão de transporte. A memória total de execução é indicada como indisponível na interface.

Os pesos do catálogo de texto, visão e áudio são baixados do Hugging Face e ficam fora do repositório. Essas áreas não usam uma API remota para inferência. Medicina permite escolher explicitamente um provedor externo ou executar localmente. A aplicação e os recursos estáticos também fazem requisições de rede; isso deve ser distinguido do conteúdo das mensagens. A versão atual usa fontes do Google Fonts, que podem fazer requisições adicionais de recursos tipográficos.

As conversas permanecem em memória até recarregar a página. A exportação JSON é iniciada pelo usuário e pode conter o texto que ele digitou. O cache do modelo não contém a conversa. O armazenamento completo da aplicação para reabrir offline é uma evolução futura, condicionada a teste específico.

## Métricas e qualidade

Os timestamps da geração vêm de `performance.now()` no mesmo Worker. A primeira latência inclui a preparação e tokenização da requisição. O TPS usa `(N - 1) / intervaloEntrePrimeiroEUltimoToken`, em segundos, e fica indisponível com menos de dois tokens ou sem intervalo válido. A contagem usa IDs emitidos, inclusive tokens especiais que podem não produzir texto visível.

A tabela de comparação agrupa as últimas 100 execuções por modelo, tarefa e configuração da cena. Mostra a mediana e a maior taxa de uma execução concluída. Os casos de classificação e extração com gabarito recebem uma verificação de JSON estrito. Conversas, resumos e entradas livres exigem revisão humana. As velocidades informadas por um usuário em um aparelho específico não constituem promessa de desempenho para outras configurações.

O Worker continua registrando todos os IDs. A interface agrupa atualizações por 50 ms e descarrega o restante ao terminar. A cena Three.js usa partículas instanciadas, limita a renderização a 12 quadros por segundo durante a decodificação ao vivo e suspende o desenho fora da tela. O tamanho do conjunto de pesos acompanha o progresso de download. Os rótulos da cena são clicáveis.

A exportação identifica a visualização 3D ligada ou desligada. Compare velocidades com a cena desligada para reduzir a interferência de renderização na GPU. Desligar apenas o avanço didático não equivale a desligar o renderizador.

JSON válido em uma entrada livre não prova fidelidade semântica. Somente os casos sintéticos conhecidos podem receber aprovação automática por gabarito. Resumo e chat têm rubrica humana. Erros e saídas incompletas devem ser registrados sem correções silenciosas.

### Leituras enviadas pelo usuário

Em 6 de dezembro de 2026, o usuário enviou dois prints que identificam Qwen3 0.6B em 4 bits, com a cena 3D ativa, e exibem os valores abaixo:

| Print | Tokens exibidos | TTFT | Velocidade exibida | Tempo total |
|---|---:|---:|---:|---:|
| 1 | 47 | 0,24 s | 68,9 tokens/s | 0,91 s |
| 2 | 156 | 0,83 s | 63,8 tokens/s | 3,26 s |

São evidências fornecidas pelo usuário, sem confirmação de versão do aplicativo, hardware ou navegador. Não foram reproduzidas no navegador de validação da equipe e não formam um benchmark geral. Também não demonstram que a falha de GPU anteriormente relatada foi eliminada. O protocolo para medições comparáveis está em [BENCHMARK.md](./docs/BENCHMARK.md), e a separação das evidências está em [VALIDACAO.md](./docs/VALIDACAO.md).

## Publicação no GitHub Pages

A configuração está em `.github/workflows/pages.yml` e valida o projeto antes de publicar `dist/`. A origem **GitHub Actions** já está habilitada no repositório `rogerin/keycore-1bit-lab`.

O workflow de publicação executa instalação pelo lockfile, testes, build e deploy a partir da branch `main`. Também pode ser iniciado manualmente. Em um fork, selecione **Pages > Build and deployment > Source > GitHub Actions** antes da primeira publicação.

As Actions estão fixadas em commits. O workflow tem leitura de conteúdo, e a etapa de deploy recebe apenas `pages: write` e `id-token: write`.

O Vite usa caminhos relativos para a aplicação funcionar no subdiretório do projeto. Os arquivos grandes do modelo continuam no Hugging Face; a publicação entrega somente o aplicativo e seu runtime.

## Organização

| Caminho | Responsabilidade |
|---|---|
| `src/App.tsx` | Interface, contexto da sessão, eventos e exportação |
| `src/worker/inference.worker.ts` | Modelo, GPU, geração, interrupção e descarte |
| `src/worker/specialist.worker.ts` | Busca por significado com E5 e transcrição local com Whisper |
| `src/components/VisionLab.tsx`, `src/worker/vision.worker.ts` | Amostragem, detecção e classificação de quadros |
| `src/components/MedicineLab.tsx`, `src/lib/medicine.ts`, `src/worker/medicine.worker.ts` | Casos simulados, clientes Chat Completions e execução WebGPU por arquivo |
| `src/components/LiveLab.tsx`, `src/lib/live-*.ts` | Sessões WebRTC, prévia, transcrição e métricas de voz |
| `scripts/live-server.mjs` | Servidor opcional de sinalização com chave restrita ao processo Node |
| `src/lib/models.ts` | Catálogo, revisões fixas, formatos e requisitos |
| `src/lib/context-limits.ts` | Orçamento estimado de memória e limites efetivos por modelo e aparelho |
| `src/components/PipelineScene.tsx` | Cena Three.js e alternativa textual |
| `src/lib/tasks.ts` | Tarefas, 40 casos e avaliadores |
| `src/lib/metrics.ts` | Métricas reais de geração |
| `src/lib/chrome-ai.ts` | Detecção e wrappers para Chrome Built-in AI (`LanguageModel`, `LanguageDetector`, `Translator`, `Summarizer`) |
| `src/lib/webmcp.ts` | Registro de 8 ferramentas WebMCP via `navigator.modelContext` com degradação graciosa |
| `src/components/WebMcpPanel.tsx` | Inspetor local das ferramentas WebMCP expostas para agentes no navegador |
| `docs/WEB-AI-E-WEBMCP.md` | Documentação de Chrome Built-in AI, WebMCP e RAG local |
| `docs/PLANEJAMENTO.md` | Escopo, arquitetura, sprints e critérios |
| `docs/BENCHMARK.md` | Protocolo de medição e qualidade |
| `docs/MODELOS.md` | Critérios de seleção, tamanhos e fontes dos modelos |
| `docs/RECUPERACAO.md` | Diagnóstico, recuperação limitada e limites da mitigação |
| `docs/VALIDACAO.md` | Evidência de validação e itens pendentes |

## Referências e atribuições

- [Modelo e exemplo q1 com WebGPU](https://huggingface.co/onnx-community/Bonsai-1.7B-ONNX)
- [Demonstração de referência](https://huggingface.co/spaces/webml-community/bonsai-webgpu)
- [Transformers.js](https://github.com/huggingface/transformers.js)
- [Three.js](https://threejs.org/)
- [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)

As dependências e o modelo mantêm suas próprias licenças. Consulte [THIRD_PARTY.md](./THIRD_PARTY.md). A disponibilização pública deste código não altera os termos dos componentes utilizados.
