# Recuperação e diagnóstico de falhas

Contrato da versão 0.3. Fontes e código consultados em 6 de dezembro de 2026.

O Worker, a guarda de entrada, o fluxo de interface, o validador e a exportação de logs descritos aqui estão integrados no código da versão 0.3.0. O build e os 20 testes automatizados passaram, incluindo nove cenários de ciclo de vida do Worker com fronteiras nativas simuladas. A implementação de tratamento de erro não equivale a uma validação de inferência em GPU. Evidências de execução e limitações do ambiente devem ser registradas em [VALIDACAO.md](VALIDACAO.md).

## Problema observado e alcance da correção

Foi reportada uma falha após duas ou três gerações, com `BufferManager::Download`, `map_async_result.status != Success` e `WGPU MapAsyncStatus value: 3`. O texto identifica uma falha ao obter dados de um buffer. Isoladamente, não informa se a origem foi pressão de memória, perda do dispositivo, duração de uma operação, driver ou outro problema do backend.

A investigação examinou Transformers.js 4.3.2 e ONNX Runtime Web `1.31.0-dev.20260914-8d85527a0`, mantendo versões e revisões de modelos. Há um problema de recuperação verificável no [código publicado de `backends/onnx.js` da versão 4.3.2](https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/src/backends/onnx.js): as execuções no navegador são encadeadas em uma promise por `webInferenceChain.then(run)`, sem recuperar a rejeição antes da próxima execução. Depois que uma chamada rejeita, uma nova pipeline no mesmo Worker não repara essa cadeia.

Por esse motivo, uma falha do motor invalida a instância atual e solicita um Worker novo. Essa correção trata a recuperação após o erro; ela não comprova a causa da primeira falha nem promete eliminá-la em todos os dispositivos.

## Fluxo de recuperação definido para a interface

1. Ao receber uma falha com `recovery: 'reload-worker'`, a interface interrompe a operação e encerra o Worker afetado. Eventos atrasados dessa instância não podem restaurar o estado de modelo pronto.
2. A interface cria um Worker novo e tenta uma vez carregar o mesmo modelo, respeitando a revisão e o dtype do catálogo. A seleção, o texto digitado e os resultados da sessão permanecem na interface.
3. Se a carga concluir, o usuário pode iniciar outra geração. A geração que falhou não é repetida automaticamente e sua saída parcial não é declarada uma execução concluída.
4. Se essa tentativa de recuperação falhar, a recuperação automática para e a interface oferece uma ação manual. Não há repetição automática ilimitada de carga ou geração.

Uma ação manual de recarga ou uma geração concluída rearma o orçamento de uma tentativa automática. Trocar a seleção de modelo cancela a carga automática pendente. Ausência de WebGPU ou do recurso `shader-f16` necessário também interrompe a tentativa, preservando a ação manual disponível conforme a compatibilidade do ambiente.

Recarregar o modelo pode reutilizar arquivos presentes no cache do navegador. Isso não garante ausência de novas transferências. O cache de arquivos, a sessão de inferência e o cache K/V de uma geração têm ciclos de vida diferentes.

## Contrato de erro do Worker

O evento de erro preserva uma mensagem para a interface e permite os seguintes campos técnicos:

```ts
{
  type: 'error';
  message: string;
  requestId?: string;
  code?: string;
  detail?: string;
  phase?: Phase;
  modelKey?: ModelKey;
  inputTokens?: number;
  recovery?: 'reload-worker';
}
```

`phase` identifica a etapa anterior à falha. `inputTokens` é a contagem real após tokenização, quando disponível. Para falhas do motor, `detail` contém JSON com código, fase, contagens de tokens, modelo, revisão, dtype, limite específico de entrada, versões dos runtimes, erro e stack técnico, falhas de descarte, horário e indicação de chamada nativa ainda pendente. O conteúdo do prompt e a resposta não são campos desse objeto de diagnóstico.

| Código | Situação identificada pelo Worker |
|---|---|
| `GPU_DEVICE_LOST` | A promise `lost` do dispositivo usado pelo runtime informou perda do dispositivo. |
| `GPU_UNCAPTURED_ERROR` | O dispositivo emitiu `uncapturederror`. |
| `MODEL_EXECUTION_FAILED` | A execução do modelo rejeitou. |
| `MODEL_WARMUP_FAILED` | A geração curta de aquecimento rejeitou. |
| `MODEL_LOAD_FAILED` | A criação ou inicialização da pipeline falhou após iniciar o carregamento. |
| `MODEL_DISPOSE_FAILED` | A liberação de uma pipeline falhou. |
| `RESOURCE_CLEANUP_FAILED` | Não foi possível concluir a liberação dos recursos de uma execução ou do aquecimento. |

Esses códigos invalidam o motor e podem solicitar `reload-worker`. O primeiro motivo registrado é preservado; uma falha posterior de descarte pode aparecer em `cleanupErrors`, sem substituir a causa inicialmente capturada.

As validações `MODEL_INPUT_LIMIT` e `CONTEXT_LIMIT` acontecem antes de executar o modelo. Elas informam ao usuário como ajustar a entrada e não solicitam recuperação do Worker. Falhas de capacidade, como ausência de WebGPU ou de `shader-f16` para os modelos que o exigem, também precisam ser apresentadas como condições de compatibilidade.

## Perda do dispositivo e descarte de recursos

O Worker observa o dispositivo real exposto por `env.backends.onnx.webgpu.device`, quando disponível, e acompanha `device.lost` e `uncapturederror`. Uma perda detectada durante a execução pode encerrar a espera da aplicação mesmo se a chamada nativa de inferência não resolver. Esse mecanismo responde a um sinal do dispositivo; não usa um tempo arbitrário de geração como prova de falha.

Cada solicitação e cada aquecimento têm seu próprio `DynamicCache`. No encerramento normal ou em erro, o Worker tenta liberar os recursos individualmente e deduplica referências ao mesmo tensor ORT. Um erro ao liberar um recurso não impede a tentativa de liberar os demais. O evento `complete` só é enviado depois do descarte e da liberação da operação atual para a próxima solicitação.

Se uma perda do dispositivo deixar a chamada nativa pendente, o Worker evita liberar uma sessão enquanto ela ainda está em uso. Ele informa `pendingNativeCall` e solicita encerramento da instância pela interface. A instância inválida deixa de aceitar novos comandos e de encaminhar resultados tardios. A observação do dispositivo é desligada antes de uma liberação intencional ou troca de modelo, para não interpretar o próprio encerramento como uma nova falha inesperada.

A [documentação oficial de ciclo de vida de tensores GPU do ONNX Runtime](https://onnxruntime.ai/docs/tutorials/web/ep-webgpu.html#gpu-tensor-life-cycle-management) explica a propriedade dos buffers e a necessidade de liberar explicitamente os tensores de saída. O [código de `DynamicCache` em 4.3.2](https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/src/cache_utils.js) descarta tensores GPU substituídos por `update()` e oferece `dispose()`. O [código de geração](https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/src/models/modeling_utils.js) mantém vivo o cache fornecido pelo chamador, que continua responsável por liberá-lo.

O aquecimento usa uma geração curta de um token e descarte próprio. Ele prepara uma chamada inicial, mas não demonstra estabilidade com contexto longo ou com várias gerações consecutivas.

## Validador e logs exportáveis

O validador de diagnóstico registra a verificação da GPU, o estado de carga do modelo, eventos de Worker obsoleto descartados e os passos e resultados da recuperação. Entre os registros previstos estão `GPU_CAPABILITY_OK`, `GPU_UNAVAILABLE` e `MODEL_READY`. As validações dos limites de tokens são informadas pelo Worker. Essa verificação registra condições e transições da sessão; a avaliação da qualidade das respostas continua sendo uma etapa separada.

O JSON de diagnóstico contém:

- `schemaVersion`, `appVersion` e `exportedAt`.
- Runtime, versão, backend e identificação da instância do Worker.
- Modelo selecionado e carregado, com ID, revisão, dtype e limites da PoC.
- Capacidade informada pelo navegador, `userAgent` e `isSecureContext`.
- Estado atual e estado da recuperação.
- Até 250 eventos recentes e 50 erros, com horário, nível, código, fase, modelo, detalhes técnicos e contagem de entrada quando disponível. Os erros preservam um snapshot do modelo relacionado à falha.

A exportação usa os registros técnicos e não inclui os campos `chat`, `messages`, `input` ou `output`, nem o estado interno usado para restaurar mensagens após falhas. Prompts, mensagens do histórico, respostas e fragmentos de streaming não são incorporados ao log de diagnóstico. O erro técnico e seu stack podem constar no detalhe recebido do runtime.

Uma execução interrompida por falha deve constar como falha. A recuperação automática de carga não transforma aquela execução em sucesso e não autoriza repetir sua geração. O validador também deve distinguir verificação estrutural de saída, como JSON válido, de julgamento de qualidade ou fidelidade em português.

Logs de uma sessão demonstram o comportamento observado naquela combinação de modelo, revisão, runtime, navegador e dispositivo. Não constituem uma medição de RAM ou VRAM nem garantem o mesmo resultado em outro ambiente. Os cenários efetivamente executados devem ser registrados junto às evidências da versão.

## Guarda de entrada do Qwen2.5 MHA

O catálogo define `maxInputTokens?: number`, com o valor 512 apenas para `qwen2.5-0.5b`, na revisão `b1e71b59c0c33ee49eb562303578961795624293`. A checagem ocorre depois de aplicar o template e contar a entrada completa, incluindo sistema, histórico e tokens de formatação. Não há truncamento silencioso. Uma entrada maior recebe `MODEL_INPUT_LIMIT` e o modelo continua carregado.

O motivo é o contrato do grafo: logits FLOAT com formato `[batch, sequence_length, 151936]`, sem entrada `num_logits_to_keep`. Para batch 1, 512 tokens correspondem a `512 × 151936 × 4 = 311164928` bytes de um tensor de logits, aproximadamente 311 MB decimais. Com 1.536 tokens, o mesmo cálculo chega a aproximadamente 933 MB.

**Esse limite é uma guarda conservadora de alocação da PoC, não uma quantidade de RAM segura medida.** A conta exclui os demais recursos da execução. A matriz dos três grafos, as revisões fixadas e a metodologia da inspeção estão em [MODELOS.md](MODELOS.md#entrada-prefill-e-proteção-de-alocação-na-versão-03). Na versão 0.3, o contexto geral era de 2.048 tokens. A partir da 0.4, a janela e a reserva de saída são ajustáveis. A guarda de prefill do Qwen2.5 continua aplicada e pode diminuir conforme o orçamento do aparelho.

## Fatos confirmados e hipóteses ainda abertas

Foi confirmado no código o encadeamento de promises sem recuperação da rejeição e, nos grafos, a diferença de alocação de logits entre Qwen2.5 MHA, Bonsai e Qwen3 OPT. Esses fatos orientam as medidas de recuperação e a guarda de entrada.

O [issue oficial Transformers.js #1836](https://github.com/huggingface/transformers.js/issues/1836) relata a mesma combinação de versões e uma falha de prefill longo em Safari, além de um workaround manual em blocos. O [issue ONNX Runtime #33753](https://github.com/microsoft/onnxruntime/issues/33753) relaciona a mesma mensagem de mapeamento de buffer à perda de dispositivo naquele cenário. São relatos primários úteis para investigação; não demonstram que a falha desta PoC ocorreu no mesmo navegador ou pela mesma causa.

Não foi identificada, apenas pela mensagem recebida, uma prova de vazamento de cache entre gerações. Crescimento do histórico, alocações temporárias, perda do dispositivo e falhas específicas do backend precisam ser separados por reprodução e diagnóstico. O Worker já tinha descarte explícito de cache no fluxo normal antes desta investigação.

A versão 0.3 não implementa prefill em blocos. Em Transformers.js 4.3.2, essa adaptação exige `forward()` manual, máscara e posições corretas, transferência de cache, liberação de temporários e pelo menos um token restante para `generate()`. Não é uma opção pública que possa ser ativada apenas acrescentando `prefill_chunk_size`.

Para validar o comportamento em GPU, ainda é necessário registrar gerações repetidas com uma entrada curta constante, gerações com histórico crescente dentro dos limites, falha seguida de recuperação e a parada após falha da tentativa automática. Os resultados precisam identificar o modelo e separar erro antes do primeiro token de erro durante a decodificação. Nenhum sucesso de build, simulação de runtime ou teste de interface substitui essas execuções reais.
