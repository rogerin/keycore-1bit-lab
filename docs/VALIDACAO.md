# Registro de validação

Data: 6 de dezembro de 2026. Versão: 0.1.0.

## Evidências disponíveis

| Verificação | Estado | Evidência |
|---|---|---|
| Dependências instaladas com lockfile | Concluído | `npm install --ignore-scripts` |
| TypeScript e build de produção | Concluído | `npm run build`, saída estática gerada pelo Vite |
| Fórmulas de geração | Concluído | 3 testes: N versus N-1, primeiro token e intervalos inválidos |
| Avaliadores de tarefas | Concluído | 8 testes: contratos, gabaritos, campos inventados e revisão humana |
| Total dos testes automatizados | Concluído | 11 passaram, 0 falharam |
| Revisão estática da integração | Concluído | Correções de estado, exportação de contexto, pausa da cena e etapas de espera |
| Teste de interface em navegador local | Pendente | O executável Chromium não está disponível neste ambiente; o wrapper existente aponta para um binário ausente |
| Layout inspecionado em desktop e celular | Pendente | Ainda não há screenshots ou evidência de navegador da versão integrada |
| Geração real com WebGPU | Pendente | Nenhum resultado de inferência real foi registrado neste ambiente |
| Benchmark dos 40 casos | Pendente | Casos e avaliadores foram preparados; qualidade do modelo ainda não medida |
| Repositório público | Concluído | [`rogerin/keycore-1bit-lab`](https://github.com/rogerin/keycore-1bit-lab) criado como público |
| Origem do GitHub Pages | Concluído | GitHub Actions selecionado na configuração de Pages pela interface do GitHub |
| Deploy da aplicação no GitHub Pages | Pendente | Origem configurada e workflow preparado; execução de publicação ainda não confirmada |
| Endereço público aberto e verificado | Pendente | `https://rogerin.github.io/keycore-1bit-lab/` ainda não foi verificado |

A criação do repositório e a configuração da origem de Pages não comprovam que o site já esteja publicado. A conclusão do deploy, a verificação pelo endereço final, a geração real com WebGPU e o benchmark dos 40 casos ainda precisam de evidência.

## Verificações a executar no endereço publicado

1. Abrir a página, explorar todas as etapas e verificar pausa, próxima etapa e modo ao vivo.
2. Desligar a cena 3D e confirmar que tarefas, métricas e controles continuam acessíveis.
3. Conferir layout em desktop e celular, incluindo ausência de rolagem horizontal inesperada.
4. Confirmar que a página não baixa os pesos antes da ação de carregar o modelo.
5. Carregar o modelo em um navegador com WebGPU e concluir uma geração real em português.
6. Conferir que a geração funciona com a rede desligada depois de carregar todos os recursos necessários na aba; não extrapolar esse teste para uma nova abertura offline.
7. Interromper uma resposta, iniciar nova conversa e confirmar ausência de contexto residual.
8. Executar um exemplo de cada tarefa e exportar o JSON.
9. Conferir texto, contexto, parâmetros, modelo, tokens e métricas do arquivo exportado.
10. Registrar falhas de formato ou semântica e executar o protocolo completo de benchmark.

Os resultados de CI e build comprovam partes do software. A compatibilidade da combinação modelo/runtime/GPU exige a execução real acima.
