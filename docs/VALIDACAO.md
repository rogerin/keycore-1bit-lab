# Registro de validação

Atualização de 13 de dezembro de 2026. Registro acumulado das versões 0.1.0 a 0.6.3.

## Versão 0.6.3 · GitHub Pages e Ollama no Mac

O build e 83 testes passaram no Node 24. As verificações novas cobrem as duas portas locais, restrição de destino, resposta opaca, cancelamento e ausência de repetição de POST. A renderização estática foi verificada com uma identificação de Safari simulada, com os links antigo, temporário, inválido e de WebGPU. A cópia ZIP foi comparada com os arquivos do build e servida em 127.0.0.1.

No Linux, dois processos reais do Ollama 0.40.22 com um catálogo vazio atenderam simultaneamente. O primeiro usou a configuração padrão de origens. O segundo recebeu a origem do Pages na porta 11435. As chamadas diretas a `/api/tags` retornaram 200 nas duas portas. Com `Origin: https://rogerin.github.io`, o catálogo retornou 403 na primeira e 200 na segunda com a origem autorizada. Os pedidos OPTIONS para download, preparação e chat retornaram 403 e 204, respectivamente. Uma origem externa de controle recebeu 403 em ambas as portas.

Esses resultados verificam as regras HTTP do servidor. A permissão do navegador, a execução real no Safari e a inferência com os pesos do MedGemma não fazem parte desse teste.

## Versão 0.6.2 · Conexão com o Ollama

O build e os 78 testes passaram com Node 24. A validação usa um servidor HTTP de teste na interface local para confirmar a ordem de consulta do catálogo, preparação sem relato e envio único de um caso sintético. Foram testadas recusas HTTP, permissão negada, tempo esgotado, cancelamento e compatibilidade com navegadores que não reconhecem a opção de loopback.

O ZIP gerado pelo build foi descompactado, comparado com os 25 arquivos da versão estática e servido via Python em 127.0.0.1. Foram conferidos o HTML e o JavaScript principal. A validação não abrange a configuração do Mac do usuário nem a execução dos pesos médicos.

## Versão 0.6.1 · Carregamento local do MedGemma 2

O build de produção e os 73 testes passaram com Node 24. Os nove testes novos cobrem credenciais, falhas de acesso, escrita, integridade, espaço, remoção e reuso da cópia, carregamento das duas variantes no Ollama, cancelamento e separação dos casos com o motor residente. O armazenamento, a rede e a GPU dos testes automatizados são simulados.

Em uma verificação adicional, o hash incremental de um fluxo sintético de 4.692.606.976 bytes coincidiu com o SHA-256 calculado pelo Node. O Worker compilado também carregou o JavaScript e o WASM reais do LiteRT-LM até a etapa de solicitar o adaptador gráfico, com um arquivo sintético pequeno e armazenamento de teste. A requisição sem autenticação ao repositório restrito retornou HTTP 401. Faltaram acesso autorizado aos pesos, Ollama local e GPU compatível para verificar inferência real no dispositivo. Esses testes não avaliam desempenho em iPhone ou qualidade clínica.

## Versão 0.6.0 · Visão, medicina e custo de geração

Foram executados 64 testes com Node 24 e o build de produção. O servidor HTTP em loopback dos testes valida o formato de Chat Completions, sem carregar pesos médicos. Os demais cenários cobrem restrições de envio, nomes de modelo, cancelamento, falhas, limites de memória, amostragem, caixas e comparação dos resultados.

**Texto.** O SmolLM2 135M Instruct q4f16 foi carregado no Transformers.js 4.3.2 com ONNX Runtime em CPU. Nos casos de classificação e extração de `src/lib/tasks.ts`, com as mesmas instruções da aplicação, sem histórico, geração determinística e reserva de 128 tokens, houve 0/12 acertos em classificação e 0/12 em extração. As 24 saídas eram JSON inválido, inclusive após o tratamento de cercas Markdown. As entradas tokenizadas ficaram entre 429 e 475 tokens. O objetivo dessa opção é medir limites de custo e qualidade, sem recomendação para automação em português.

**Visão.** As duas revisões q8 foram carregadas no Transformers.js em CPU com a [foto de demonstração](https://huggingface.co/datasets/Xenova/transformers.js-docs/resolve/main/cats.jpg). ResNet-18 indicou “Egyptian cat” como classe principal e YOLOS Tiny localizou dois gatos. Em uma segunda verificação dos grafos pelo ONNX Runtime Web em WASM com uma thread no Node, duas inferências consecutivas da mesma imagem reproduziram a classe principal e as duas detecções. O detector também encontrou os dois gatos nas duas execuções com resolução reduzida a 320/512 px. Essa amostra não estima acurácia geral nem valida a decodificação de vídeos em todos os navegadores.

**Limites.** O ambiente de validação não tinha adaptador WebGPU, Ollama com os pesos do MedGemma ou implantações autenticadas. Os testes de integração não medem a qualidade médica nem reproduzem as taxas de 50 a 100 tokens/s relatadas pelo usuário. Não há dados de pacientes nos testes.

## Versão 0.5.0 · Modelos e ferramentas locais

A comparação dos geradores somou 114 execuções em um aparelho com Chrome 158 no macOS, WebGPU Apple Metal 3 e `shader-f16`. Cada modelo recebeu as mesmas 20 mensagens inéditas de classificação (cinco por categoria), 20 de extração, oito diálogos, oito resumos e um documento longo. Os casos curtos usaram geração determinística, contexto de 2.048 e reserva de 128, sem histórico. As 114 respostas brutas, entradas, gabaritos, tempos e revisões estão nos [dados do ensaio](avaliacao-0.5.json).

| Modelo | Classificação estrita | Classificação após remover cerca | Extração estrita | Extração após remover cerca |
|---|---:|---:|---:|---:|
| Ternary-Bonsai 1.7B q2f16 | 9/20 | 9/20 | 10/20 | 10/20 |
| Qwen3 0.6B OPT q4f16 | 0/20 | 10/20 | 0/20 | 6/20 |

Um acerto exige o objeto inteiro, com chaves, tipos e valores iguais ao gabarito. A segunda leitura aceita apenas uma cerca Markdown externa. No conjunto guiado anterior de 12 classificações e 12 extrações por modelo, o mesmo avaliador reproduziu 8 e 5 acertos estritos no Ternary e 0 e 2 no Qwen. Com a cerca removida, o Qwen chegou a 7 e 7. As amostras têm dificuldades diferentes.

Com 2.923 tokens de entrada e 256 reservados em uma janela de 4.096, os dois geradores recuperaram os códigos OPALA, JADE e RUBI na ordem pedida. Cada código aparecia em uma posição diferente do documento. Ambos acrescentaram texto ou formatação ao responder. O tempo total foi de 19,89 s no Ternary e 5,14 s no Qwen. Na interface integrada, o contador barrou a entrada a 2.048 e permitiu gerar a 4.096. A exportação preservou os limites efetivos, o texto original e as duas leituras do JSON.

Os diálogos e resumos estão disponíveis com rubricas para revisão humana. No resumo sobre o estorno, o Ternary preservou a pendência. No pedido de reformulação profissional, repetiu a frase informal. A variedade de resultados justifica apresentar o Ternary como opção experimental. A revisão cega por dois leitores e a reprodução em um segundo aparelho continuam pendentes.

### Busca em documentos e transcrição

As ferramentas foram executadas na interface com modelos INT8 em CPU/WASM e uma thread. Em uma FAQ sintética com oito parágrafos, o E5 recuperou o parágrafo correto entre os três primeiros em 8/8 perguntas. Em 5/8 foi o primeiro. A mediana foi 1,75 s com arquivos em cache, incluindo nova indexação da FAQ. A inserção da pergunta e do trecho preservou o rascunho.

O Whisper transcreveu dois arquivos de voz sintética em português. Houve 12 edições para 22 palavras de referência (WER de 54,5%). O modelo alterou um horário e um dia da semana. A interface permite revisar o texto antes de inseri-lo. O ensaio cobriu também silêncio, áudio acima de 30 segundos, troca de arquivo e cancelamento das duas ferramentas. As frases, vozes, transcrições, critérios de pontuação e rankings da busca acompanham os [dados do ensaio](avaliacao-0.5.json).

Temas claro e escuro foram conferidos em larguras de 320, 390, 768 e 1.280 px. Os cartões, controles de documento e áudio permaneceram dentro da largura da página. Os testes de política exercitaram perfis com pouca RAM e ausência de FP16.

## Versão 0.4.0 · Contexto e reserva ajustáveis

O teste usou mensagens sintéticas, o build de produção, Chrome 158 no macOS e um adaptador WebGPU com `shader-f16`. O navegador informou 16 GiB de RAM aproximada. A VRAM livre não foi medida.

| Verificação | Resultado observado |
|---|---|
| Reprodução na página pública 0.3 | O Qwen3 carregado recusou 2.923 tokens de entrada mais 256 de saída na janela de 2.048. |
| Qwen3 na versão 0.4 | Uma colagem sintética de 16.838 caracteres resultou em 2.923 tokens após aplicar a instrução e o template. O botão de geração ficou desabilitado a 2.048. A 4.096, o saldo foi de 917 e o modelo gerou 3 tokens. |
| Bonsai 1.7B | O mesmo texto ocupou 2.923 tokens. Com 256 reservados e janela de 4.096, gerou 3 tokens. |
| Controles e histórico | Ajustar a reserva com o teclado e alternar o tema preservou a entrada. A pergunta seguinte custou 2.939 tokens com o histórico e 111 após limpar a conversa. |
| Qwen2.5 MHA | Uma entrada completa de 703 tokens foi barrada mesmo com espaço na janela. Na mesma sessão, uma entrada de 110 tokens gerou 2. |
| Layout | Ambos os controles ficaram dentro da largura útil de 375 px e de 1.280 px, sem rolagem horizontal nessas larguras. |
| Exportação | O JSON de resultados registrou modelo, contagem, contexto de 4.096 e reserva de 256. O diagnóstico registrou os limites sem os textos sintéticos de controle. |
| Testes automatizados | Os 34 testes passaram no Node 24. Cobrem as configurações fixadas, os limites de memória, o Worker, as métricas e os avaliadores. O build de produção passou. |

Para reproduzir o caso Qwen3 em uma conversa vazia, o texto sintético pode ser montado com a expressão abaixo. O aplicativo acrescenta a instrução da tarefa **Conversar** e aplica o template da revisão fixada.

```js
'Responda somente OK. Texto de teste:' + ' teste'.repeat(2798) + '. Responda OK.'
```

O tokenizador da mesma revisão também foi executado separadamente e confirmou a contagem de 2.923. Nos testes de ciclo de vida, as falhas de dispositivo e a recuperação limitada foram simuladas. Uma geração concluída neste aparelho não estabelece um limite estável para outros equipamentos.

## Versão 0.3.0: temas, validação e recuperação

Implementados seletor Claro/Escuro com preferência persistida, variantes oficiais do logotipo, adaptação da cena sem recriar o renderer, validador de entrada e recuperação limitada após falha do backend. O diagnóstico técnico é exportado separadamente dos resultados, sem campos de prompts ou respostas.

- `npm test`: 20 testes passaram, 0 falharam.
- TypeScript e build de produção concluídos.
- Nove testes novos executam o código real do Worker transpilado, com as fronteiras nativas simuladas: três gerações seguidas; rejeição de OrtRun; falha de descarte de um tensor; limite global; limite específico do Qwen2.5; perda de dispositivo com chamada pendente; erro no aquecimento; descarte intencional; perda do dispositivo na transição para pronto.
- Os testes conferem a liberação antes de anunciar conclusão, a recusa de reaproveitar um Worker inválido e a ausência de respostas atrasadas após erro terminal.
- A guarda Qwen2.5 recusa 513 tokens e aceita a fronteira de 512 no harness, sem truncar e sem invalidar um modelo saudável.
- A revisão da integração confirmou orçamento de uma recarga automática, preservação do histórico e resultados, descarte de mensagens de Worker antigo e cancelamento por troca de seleção.
- O problema concreto da cadeia de promises rejeitada foi confirmado no código do Transformers.js 4.3.2. A recuperação usa uma nova instância de Worker.

Esses testes validam o comportamento do aplicativo diante de falhas simuladas. Eles não reproduzem o driver nem comprovam a correção da causa original do erro GPU relatado. A causa da primeira falha permanece sem confirmação no aparelho do usuário.

### Publicação e conferência no navegador

A versão 0.3.0 foi publicada no commit [`94b4d1b1265b9b12e6f576d9086017f17813bbe6`](https://github.com/rogerin/keycore-1bit-lab/commit/94b4d1b1265b9b12e6f576d9086017f17813bbe6). O [workflow 47639299276](https://github.com/rogerin/keycore-1bit-lab/actions/runs/47639299276) concluiu build e deploy com sucesso. A [página pública](https://rogerin.github.io/keycore-1bit-lab/) foi aberta no navegador do ambiente de validação.

| Verificação da versão 0.3.0 | Evidência observada |
|---|---|
| Primeira abertura no topo | `scrollY = 0` |
| Tema claro e logotipo | Tema claro visível, arquivo do logotipo com dimensões naturais de 256 × 81 pixels |
| Persistência do tema escuro | Após selecionar escuro e recarregar, a página manteve o tema escuro e carregou a variante do logotipo com dimensões naturais de 384 × 121 pixels |
| Retorno ao tema claro | A troca preservou o texto sintético digitado e a seleção Qwen2.5 |
| Layout desktop | `clientWidth = 1348` e `scrollWidth = 1348`, sem transbordamento horizontal nessa largura |
| Tema escuro e alternativa 2D | Apresentação visual conferida no navegador sem WebGL |
| Guarda Qwen2.5 | Limite de 512 tokens de entrada visível na interface |
| Exportação de diagnóstico | Arquivo JSON baixado pela interface e inspecionado, conforme detalhado abaixo |

O navegador desse ambiente não disponibilizou WebGL nem adaptador WebGPU. Assim, a conferência visual utilizou o mapa 2D e não executou inferência. A troca de tema preservou texto e seleção na sessão observada; isso não demonstra persistência da conversa após recarregar a página.

### Inspeção do diagnóstico exportado

Foi inspecionado um JSON de 2.329 bytes, com `schemaVersion: 1`, `appVersion: "0.3.0"`, quatro eventos e nenhum erro. A leitura do arquivo inteiro confirmou a ausência do marcador sintético de controle digitado na interface. A inspeção recursiva não encontrou campos de conversa como `chat`, `messages`, `input`, `output`, `prompt`, `response` ou `textDelta`.

O arquivo registrou Transformers.js 4.3.2, backend WebGPU, Qwen2.5 MHA na revisão `b1e71b59c0c33ee49eb562303578961795624293`, `dtype: "q4f16"`, contexto de 2.048 tokens e `maxInputTokens: 512`. Também registrou `loadedModel: null`, GPU indisponível e nenhuma tentativa automática de recuperação utilizada.

Essa evidência confirma a exportação técnica e a ausência dos dados de conversa procurados nessa amostra. Como não houve modelo carregado nem erro de execução, ela não exercita os detalhes de uma falha real de GPU ou o ciclo de recuperação no dispositivo. O arquivo de diagnóstico não foi incorporado ao repositório.

### Prints enviados pelo usuário: evidência separada

O usuário enviou dois prints em 6 de dezembro de 2026 que identificam Qwen3 0.6B em 4 bits, com a cena 3D ativa. As métricas visíveis são:

| Print do usuário | Tokens exibidos | TTFT | Velocidade exibida | Tempo total |
|---|---:|---:|---:|---:|
| 1 | 47 | 0,24 s | 68,9 tokens/s | 0,91 s |
| 2 | 156 | 0,83 s | 63,8 tokens/s | 3,26 s |

Essas leituras são atribuídas aos prints do usuário. A versão do aplicativo, o hardware, o navegador e as condições de medição não foram confirmados. Os prints não foram incorporados ao repositório. Eles mostram resultados e uma cena 3D ativa naquele registro, sem substituir a inspeção interativa da cena ou uma medição reproduzível em ambiente identificado.

Não são resultados obtidos no navegador de validação da equipe, que estava sem WebGL e WebGPU. Também não constituem benchmark dos três modelos, avaliação dos 40 casos ou prova de resolução definitiva do erro GPU. A confirmação da recuperação em GPU real permanece pendente.

## Redesign com a identidade KeyCore

A versão clara usa o logotipo exibido pelo site oficial, Inter, superfícies brancas, texto navy e acentos magenta e ciano. A referência e a origem do asset estão em [DESIGN.md](./DESIGN.md). Os materiais da cena Three.js e o mapa alternativo 2D foram alinhados à mesma paleta.

Esta etapa é uma atualização de apresentação sobre a versão 0.2.0. O Worker, o catálogo de modelos, as revisões fixadas e as fórmulas de métricas permanecem os mesmos. O build de produção e os 11 testes existentes passaram. A revisão confirmou a preservação dos fluxos de seleção, carregamento, geração, métricas e exportação. A inspeção visual posterior levou a um ajuste na rolagem da conversa: ela só acontece quando já existem mensagens, mantendo o cabeçalho visível ao abrir a página ou selecionar um modelo. A revisão estática identificou e corrigiu o nome acessível do link GitHub em telas estreitas; os seletores de tarefa e modo também expõem o estado pressionado. Os rótulos de etapas e unidades das métricas passaram a usar texto secundário com contraste de aproximadamente 4,76:1 sobre branco. A primeira publicação do tema foi concluída no commit [`dc13801f2ac45cde94a20868c1119efaa2b92cf1`](https://github.com/rogerin/keycore-1bit-lab/commit/dc13801f2ac45cde94a20868c1119efaa2b92cf1), com build e deploy aprovados no [workflow 47636929489](https://github.com/rogerin/keycore-1bit-lab/actions/runs/47636929489).

Na página pública, foram observados o logotipo carregado em 144 × 45,56 pixels, fundo branco, família Inter e CTA navy. A largura do documento e a largura útil do viewport eram iguais, 1348 pixels. A seleção de Qwen3 atualizou modelo e rótulo de 4 bits; seleção direta da etapa 4, avanço para a 5, detalhes de tokens, modo ao vivo e exemplos de classificação e extração funcionaram. O desligamento da cena também foi observado.

A inspeção identificou setas de links externos sem glifo disponível nessa fonte e a rolagem automática inicial do chat. Os ícones foram substituídos por SVG, e a rolagem passou a exigir mensagens. Essas correções foram publicadas no commit `9849dea124d30e9a74bef1be8667a2c7ad5e45fb`, com build e deploy aprovados no [workflow 47637318899](https://github.com/rogerin/keycore-1bit-lab/actions/runs/47637318899). A versão 0.3 preserva esses ajustes.

O navegador permaneceu sem WebGL e WebGPU. A conferência foi do layout e do mapa alternativo 2D; ela não comprova renderização 3D nem inferência. As larguras de 320, 375 e 768 pixels foram revisadas no CSS, sem medição visual nesses tamanhos.

## Catálogo da versão 0.2.0

Implementado catálogo com Bonsai 1.7B `q1`, Qwen3 0.6B OPT `q4f16` e Qwen2.5 0.5B Instruct MHA `q4f16`. A interface oferece seleção sem download e botão de baixar e carregar para cada opção. O Worker mantém um modelo ativo, libera a sessão anterior ao trocar e verifica o recurso `shader-f16` quando exigido.

- `npm test`: 11 testes passaram, 0 falharam, na versão 0.2.0.
- TypeScript e build de produção concluídos para o catálogo integrado.
- Revisão estática da troca de modelos e dos metadados por execução: nenhum problema concreto encontrado no escopo revisado.
- Revisões e tamanhos conferidos pela API pública do Hugging Face.
- Requisições HEAD dos cinco arquivos principais fixados, três grafos e dois arquivos de dados externos, retornaram HTTP 200 e `Access-Control-Allow-Origin: *`.
- Publicação do catálogo concluída: commit [`7708c2ac09ea8018aa52d208daada612b840bbd8`](https://github.com/rogerin/keycore-1bit-lab/commit/7708c2ac09ea8018aa52d208daada612b840bbd8), [workflow 47634712719](https://github.com/rogerin/keycore-1bit-lab/actions/runs/47634712719), com sucesso em 30 segundos.
- Catálogo aberto no [endereço público](https://rogerin.github.io/keycore-1bit-lab/): três cartões, botões de carregamento e links das revisões fixadas presentes.
- Seleção de Qwen3, Qwen2.5 e retorno a Bonsai verificadas. O resumo do modelo, o tamanho de download e os rótulos de pesos acompanharam a escolha, distinguindo 1 bit e 4 bits.
- Etapa 4 no modo didático atualizou a explicação para o modelo selecionado.
- Sem adaptador WebGPU, os três botões de carregamento ficaram desabilitados com motivo explícito, mantendo seleção e links acessíveis.
- Layout do catálogo inspecionado em desktop com largura de 1348 pixels. A largura do documento também foi de 1348 pixels, sem transbordamento horizontal nessa condição.

As verificações de arquivos demonstram disponibilidade, sem comprovar inferência. O navegador da inspeção continuou sem WebGL e WebGPU. Não houve download completo acionado pelo aplicativo, carregamento em GPU, renderização 3D real ou execução de modelo nesta etapa. A seleção do catálogo e os rótulos foram verificados no mapa alternativo 2D. [MODELOS.md](./MODELOS.md) contém os arquivos, revisões e fontes.

## Primeira publicação, versão 0.1.0

Evidência de publicação: commit [`6473f5254e4591f05ad1835028a5db9026a6e050`](https://github.com/rogerin/keycore-1bit-lab/commit/6473f5254e4591f05ad1835028a5db9026a6e050), [workflow 47633286185](https://github.com/rogerin/keycore-1bit-lab/actions/runs/47633286185). Build e deploy concluíram com sucesso; a duração total do workflow foi de 37 segundos. Essa duração é da publicação, não uma medição de inferência.

A [demonstração no GitHub Pages](https://rogerin.github.io/keycore-1bit-lab/) foi aberta com sucesso no Chrome do ambiente de validação. A evidência abaixo se refere a esse commit; mudanças posteriores exigem nova conferência.

## Evidências da primeira publicação

| Verificação | Estado | Evidência |
|---|---|---|
| Dependências instaladas com lockfile | Concluído | `npm install --ignore-scripts` |
| TypeScript e build de produção | Concluído | `npm run build`, saída estática gerada pelo Vite |
| Fórmulas de geração | Concluído | 3 testes: N versus N-1, primeiro token e intervalos inválidos |
| Avaliadores de tarefas | Concluído | 8 testes: contratos, gabaritos, campos inventados e revisão humana |
| Total dos testes automatizados | Concluído | 11 passaram, 0 falharam |
| Revisão estática da integração | Concluído | Correções de estado, exportação de contexto, pausa da cena e etapas de espera |
| Interface publicada no Chrome do ambiente de validação | Concluído no escopo descrito | Página aberta, controles didáticos e exemplos de entrada inspecionados; detalhes abaixo |
| Layout desktop em viewport de 1348 pixels | Concluído nessa largura | Largura do documento igual a 1348 pixels, sem transbordamento horizontal observado |
| Layout em celular e outras larguras | Pendente | Ainda não há evidência de validação mobile |
| Fallback 2D sem WebGL | Concluído | O navegador informou `GL Disabled`; alternativa 2D permaneceu utilizável |
| Renderização real da cena Three.js | Pendente | WebGL desabilitado no navegador usado; não houve validação visual da cena 3D |
| Ausência de adaptador WebGPU | Concluído | Compatibilidade indisponível comunicada e botão de carregar modelo desabilitado |
| Geração real com WebGPU | Pendente | Nenhum resultado de inferência real foi registrado neste ambiente |
| Benchmark dos 40 casos | Pendente | Casos e avaliadores foram preparados; qualidade do modelo ainda não medida |
| Repositório público | Concluído | [`rogerin/keycore-1bit-lab`](https://github.com/rogerin/keycore-1bit-lab) criado como público |
| Origem do GitHub Pages | Concluído | GitHub Actions selecionado na configuração de Pages pela interface do GitHub |
| Deploy da aplicação no GitHub Pages | Concluído | [Workflow 47633286185](https://github.com/rogerin/keycore-1bit-lab/actions/runs/47633286185) concluiu build e deploy com sucesso |
| Endereço público aberto e verificado | Concluído | [Demonstração pública](https://rogerin.github.io/keycore-1bit-lab/) aberta no Chrome do ambiente de validação |

A publicação e os controles observados no fallback 2D foram verificados nessa etapa. A primeira publicação não incluiu validação da renderização 3D, da combinação modelo/runtime/GPU, da qualidade das respostas ou do desempenho do modelo. As evidências posteriores estão nas seções das versões correspondentes.

## Interações observadas na primeira publicação

- Avanço automático do modo didático e controle de pausa.
- Seleção direta da etapa 1, seguida de avanço para a etapa 2.
- Seleção direta da etapa 6.
- Mudança para o modo ao vivo, com estado de espera.
- Controles para desligar e religar a opção 3D, no ambiente que usava o fallback 2D.
- Seleção de Classificar e carregamento da entrada do primeiro exemplo.
- Seleção de Extrair dados e carregamento da entrada do primeiro exemplo.

Selecionar exemplos e avançar etapas didáticas não executa nem avalia o modelo. O teste dos controles de 3D também não comprova que a cena foi renderizada: WebGL estava desabilitado.

## Verificações pendentes ao término da versão 0.3

1. Abrir a página em navegador identificado com WebGL disponível e inspecionar a cena Three.js, animação, pausa, etapas, temas e movimento reduzido. Os prints enviados pelo usuário não cobrem essa inspeção interativa.
2. Conferir layout em celular e outras larguras, incluindo ausência de rolagem horizontal inesperada.
3. Inspecionar a rede e confirmar as origens dos arquivos, o início do download por ação do usuário e a ausência de envio das mensagens a um serviço de geração.
4. Carregar cada opção do catálogo em um navegador identificado com WebGPU e concluir gerações reais em português, registrando versões, revisão e hardware. Essa reprodução deve complementar as duas leituras de Qwen3 fornecidas pelo usuário.
5. Conferir que a geração funciona com a rede desligada depois de carregar todos os recursos necessários na aba; não extrapolar esse teste para uma nova abertura offline.
6. Interromper uma resposta, iniciar nova conversa e confirmar ausência de contexto residual.
7. Executar um exemplo de cada tarefa e exportar o JSON de uma execução real.
8. Conferir texto, contexto, parâmetros, modelo, tokens e métricas do arquivo exportado.
9. Registrar falhas de formato ou semântica e executar o protocolo completo de benchmark, distinguindo visualização ligada e desligada.
10. Reproduzir o cenário de falha relatado e verificar em GPU real o encerramento do Worker, a única tentativa automática de recarga, a ausência de repetição automática da geração e a parada caso a recarga também falhe.
11. Conferir o diagnóstico de uma sessão com geração e falha reais, incluindo fase e contagem de entrada, sem incorporar conteúdo da conversa ao arquivo técnico.

Os resultados de CI, build e navegação comprovam partes do software. A compatibilidade da combinação modelo/runtime/GPU exige a execução real acima. Até a versão 0.3, nenhuma taxa de geração, latência de inferência ou medição de memória tinha sido obtida pelo navegador de validação da equipe. As duas leituras de velocidade e latência disponíveis vieram exclusivamente dos prints do usuário e mantêm as limitações de atribuição registradas na seção da versão 0.3.0.

O catálogo solicitado após a primeira publicação está registrado na seção da versão 0.2.0. As evidências de interface da versão 0.1 acima não são estendidas automaticamente ao catálogo novo.
