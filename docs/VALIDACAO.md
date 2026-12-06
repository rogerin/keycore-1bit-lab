# Registro de validação

Data: 6 de dezembro de 2026. Registro acumulado das versões 0.1.0, 0.2.0 e 0.3.0.

## Versão 0.3.0: temas, validação e recuperação

Implementados seletor Claro/Escuro com preferência persistida, variantes oficiais do logotipo, adaptação da cena sem recriar o renderer, validador de entrada e recuperação limitada após falha do backend. O diagnóstico técnico é exportado separadamente dos resultados, sem campos de prompts ou respostas.

- `npm test`: 20 testes passaram, 0 falharam.
- TypeScript e build de produção concluídos.
- Nove testes novos executam o código real do Worker transpilado, com as fronteiras nativas simuladas: três gerações seguidas; rejeição de OrtRun; falha de descarte de um tensor; limite global; limite específico do Qwen2.5; perda de dispositivo com chamada pendente; erro no aquecimento; descarte intencional; perda do dispositivo na transição para pronto.
- Os testes conferem a liberação antes de anunciar conclusão, a recusa de reaproveitar um Worker inválido e a ausência de respostas atrasadas após erro terminal.
- A guarda Qwen2.5 recusa 513 tokens e aceita a fronteira de 512 no harness, sem truncar e sem invalidar um modelo saudável.
- A revisão da integração confirmou orçamento de uma recarga automática, preservação do histórico e resultados, descarte de mensagens de Worker antigo e cancelamento por troca de seleção.
- O problema concreto da cadeia de promises rejeitada foi confirmado no código do Transformers.js4.3.2. A recuperação usa uma nova instância de Worker.

Esses testes validam o comportamento do aplicativo diante de falhas simuladas. Eles não reproduzem o driver nem comprovam a correção da causa original do erro GPU relatado. A causa da primeira falha permanece sem confirmação no aparelho do usuário. A publicação e a verificação visual desta versão serão registradas após sua conclusão.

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

## Evidências disponíveis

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

A publicação e os controles observados no fallback 2D estão verificados. A renderização 3D, a combinação modelo/runtime/GPU, a qualidade das respostas e o desempenho do modelo ainda não foram validados.

## Interações observadas na página publicada

- Avanço automático do modo didático e controle de pausa.
- Seleção direta da etapa 1, seguida de avanço para a etapa 2.
- Seleção direta da etapa 6.
- Mudança para o modo ao vivo, com estado de espera.
- Controles para desligar e religar a opção 3D, no ambiente que usava o fallback 2D.
- Seleção de Classificar e carregamento da entrada do primeiro exemplo.
- Seleção de Extrair dados e carregamento da entrada do primeiro exemplo.

Selecionar exemplos e avançar etapas didáticas não executa nem avalia o modelo. O teste dos controles de 3D também não comprova que a cena foi renderizada: WebGL estava desabilitado.

## Verificações ainda pendentes

1. Abrir a página em navegador com WebGL disponível e inspecionar a cena Three.js, animação, pausa, etapas e movimento reduzido.
2. Conferir layout em celular e outras larguras, incluindo ausência de rolagem horizontal inesperada.
3. Inspecionar a rede e confirmar as origens dos arquivos, o início do download por ação do usuário e a ausência de envio das mensagens a um serviço de geração.
4. Carregar o modelo em um navegador com WebGPU e concluir uma geração real em português.
5. Conferir que a geração funciona com a rede desligada depois de carregar todos os recursos necessários na aba; não extrapolar esse teste para uma nova abertura offline.
6. Interromper uma resposta, iniciar nova conversa e confirmar ausência de contexto residual.
7. Executar um exemplo de cada tarefa e exportar o JSON de uma execução real.
8. Conferir texto, contexto, parâmetros, modelo, tokens e métricas do arquivo exportado.
9. Registrar falhas de formato ou semântica e executar o protocolo completo de benchmark, distinguindo visualização ligada e desligada.

Os resultados de CI, build e navegação comprovam partes do software. A compatibilidade da combinação modelo/runtime/GPU exige a execução real acima. Nenhuma taxa de geração, latência de inferência ou medição de memória do modelo foi obtida nesta validação.

O catálogo solicitado após a primeira publicação está registrado na seção da versão 0.2.0. As evidências de interface da versão 0.1 acima não são estendidas automaticamente ao catálogo novo.
