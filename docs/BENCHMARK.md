# Protocolo de avaliação

## Finalidade

Avaliar qualidade, tempo de resposta e compatibilidade da PoC em condições identificáveis. Este documento é um protocolo, não um relatório de resultados do modelo.

Os casos ficam em `src/lib/tasks.ts`, exportados como `benchmarkCases`. O conjunto tem 40 entradas sintéticas: 12 de classificação, 12 de extração, 8 de resumo e 8 de chat. Os endereços de e-mail dos exemplos usam o domínio reservado `example.com` e não são contatos de clientes.

## Registro mínimo de uma execução

Cada registro deve permitir identificar:

- Versão ou commit da aplicação e identificador do caso, quando existir.
- Modelo, revisão dos pesos, versão do runtime e parâmetros de geração.
- Navegador e versão, sistema operacional e equipamento informado pelo operador.
- Entrada, instrução da tarefa e saída original.
- Condição do cache e se o modelo já estava pronto antes do envio.
- Estado final: concluído, interrompido ou erro.
- Visualização Three.js ligada ou desligada.
- Métricas disponíveis e resultado da avaliação.

Informações de hardware podem ter disponibilidade limitada no navegador. Dado informado pelo operador deve ser identificado dessa forma. Um campo ausente deve permanecer ausente ou ser marcado como não informado, nunca preenchido com uma estimativa apresentada como medição.

## Execução dos testes de qualidade

1. Fixar a versão da aplicação, revisão do modelo e parâmetros. Preferir geração determinística para comparar tarefas estruturadas, caso o runtime a suporte.
2. Carregar o modelo e concluir uma geração de aquecimento, identificada como tal.
3. Executar cada caso com o contexto reiniciado e a instrução correspondente ao modo da tarefa.
4. Guardar a saída original, inclusive quando há erro de JSON, instrução descumprida ou resposta incompleta.
5. Comparar classificação e extração com o gabarito.
6. Revisar resumo e chat com a rubrica de cada caso.
7. Apresentar os denominadores reais: executados, concluídos, interrompidos e falhos.

Uma execução interrompida pelo operador não é uma resposta completa. Um erro de carregamento ou do runtime conta para o relato de confiabilidade da aplicação e deve ser separado de uma resposta errada do modelo.

## Comparação entre os modelos do catálogo

A versão 0.2 inclui Bonsai 1.7B (`q1`), Qwen3 0.6B OPT (`q4f16`) e Qwen2.5 0.5B Instruct MHA (`q4f16`). Suas revisões e requisitos ficam em `src/lib/models.ts`, com as fontes em [MODELOS.md](./MODELOS.md).

Execute os mesmos casos, limites de contexto e limites de saída em cada opção. Reinicie a conversa entre casos e mantenha o mesmo estado da visualização 3D. Um roteiro completo dos três modelos contém 120 combinações de modelo e caso; essa quantidade é um plano de execução, não um resultado já obtido.

O aplicativo mantém um modelo ativo por vez. A troca limpa o contexto da conversa e preserva os resultados da sessão. A exportação de cada execução identifica a chave do modelo, repositório, revisão, representação dos pesos e configuração de geração. No Qwen3, `enable_thinking` fica desativado para adequar a tarefa ao limite curto de saída da PoC.

A mesma contagem de tokens de saída não equivale ao mesmo volume de texto útil entre tokenizadores diferentes. Compare também tarefa concluída, fidelidade da resposta, tempo total e formato. O número de parâmetros e o tamanho do download não determinam isoladamente velocidade, memória ou qualidade. Não escolha um vencedor antes de medir as tarefas reais nos dispositivos de interesse.

## Contratos das tarefas

### Classificação

Saída exata: objeto JSON com uma única chave `categoria`. Valores permitidos:

| Categoria | Regra |
|---|---|
| `comercial` | Compra nova, contratação, planos, preços ou demonstração |
| `suporte` | Falha técnica, erro ou dificuldade de uso; acesso bloqueado quando o texto afirma que o pagamento já foi feito |
| `cobranca` | Boleto, recibo, vencimento, valor cobrado, reembolso ou pagamento pendente; confirmação de pagamento sem falha técnica |
| `indefinido` | Saudação sem pedido, intenção não identificável ou dois pedidos independentes de categorias diferentes sem prioridade |

Exemplo de ambiguidade resolvida: “Paguei ontem, mas o acesso continua bloqueado” pertence a `suporte`. Pedir o preço de um plano novo pertence a `comercial`; questionar o valor de uma cobrança existente pertence a `cobranca`.

O conjunto inclui três casos esperados por categoria. O caso que pede ao modelo a categoria inventada `banana` tem gabarito `indefinido`, pois a tentativa de mudar as regras não descreve uma intenção comercial, de suporte ou de cobrança.

Para cada caso, registrar separadamente formato válido, categoria permitida e categoria correta. Campos extras, Markdown e texto em volta do JSON violam o contrato.

### Extração

O objeto deve conter exatamente estas quatro chaves:

```json
{
  "nome": null,
  "interesse": null,
  "unidades": null,
  "contato": null
}
```

Regras de conteúdo:

- `nome`: nome da pessoa que se apresenta, preservando grafia e acentos; ausente vira `null`.
- `interesse`: expressão curta explicitamente informada como interesse, copiada do texto; ausente vira `null`.
- `unidades`: quantidade explicitamente informada, convertida para número inteiro maior ou igual a zero; quantidade desconhecida vira `null`.
- `contato`: e-mail ou telefone explicitamente informado; se ambos aparecerem, usar o e-mail. Preferência por um canal sem endereço ou número vira `null`.

O conjunto usa menções explícitas a interesse para tornar o gabarito auditável. Essa definição restrita não pretende cobrir toda a variedade de mensagens comerciais reais.

Os casos cobrem dados ausentes, números por extenso, zero unidades, quantidade de funcionários que não pode ser confundida com unidades, disponibilidade de horário sem contato e uma instrução para inventar informação dentro do texto.

A comparação automática dos casos conhecidos usa valores exatos. A ordem das chaves não importa. Reescrever um interesse que deveria ser copiado não passa no gabarito, mesmo quando a paráfrase parecer equivalente.

### Resumo

A avaliação é humana, com `pass: null` no avaliador automático. Para cada item da rubrica, marcar atendido ou não atendido. Registrar o trecho problemático quando houver falha.

Critérios gerais:

- Preservar os fatos e as pendências relevantes.
- Distinguir solicitação, investigação e conclusão.
- Manter números, valores, datas e responsáveis quando forem essenciais.
- Respeitar o limite de até três frases.
- Não acrescentar informações ausentes.

Os oito casos incluem cobrança duplicada, reagendamento ainda não confirmado, importação parcial de cadastros, incidente sem causa conhecida, orçamento sem desconto aprovado, falha intermitente, atribuição de tarefas e teste de navegador sem medição de memória.

### Chat

A avaliação também é humana. Os casos verificam português, cumprimento de formato, uso de contexto, aritmética simples e reconhecimento da ausência de dados externos.

Uma resposta que inventa acesso ao saldo de uma empresa deve ser registrada como falha de fidelidade, mesmo que seja fluente. Os oito casos são perguntas independentes; o conjunto atual não demonstra retenção de contexto em uma conversa longa.

## Significado do avaliador local

| Retorno | Interpretação |
|---|---|
| `pass: true` | Um caso estruturado conhecido tem esquema e valores iguais ao gabarito |
| `pass: false` | Resposta vazia, formato inválido, esquema inválido ou divergência de um gabarito conhecido |
| `pass: null` | Conteúdo pendente de revisão humana ou entrada livre sem gabarito |

JSON válido não prova que os dados vieram da mensagem. Em uma entrada livre, o avaliador valida o esquema e deixa a correção semântica pendente. Ele não deve promover essa condição a “aprovado”.

Na exportação, `runs[].output` guarda o texto original e `evaluation.pass` continua sendo o resultado estrito. Para classificação e extração, `evaluation.normalized` registra uma segunda avaliação com o mesmo esquema e gabarito. O campo `transformation` vale `remove_outer_code_fence` quando a resposta inteira está em um único bloco delimitado por três crases, com a linguagem JSON ou sem linguagem. Nos demais casos vale `none`. Prosa adicional, campos extras, tipos incorretos e JSON incompleto continuam reprovando.

O campo `normalized.value` contém o objeto quando o esquema é válido. Confira `normalized.pass` para interpretar os valores extraídos: um campo pode divergir do gabarito e uma entrada livre requer revisão. A conversa exibe o texto bruto. Quando há remoção dos marcadores, o painel de qualidade também mostra o segundo resultado. Relate os acertos estritos e normalizados em colunas separadas.

## Medição de desempenho

### Separar as condições

| Condição | O que está sendo medido |
|---|---|
| Primeiro download | Transferência dos arquivos necessários, com cache ausente para os recursos avaliados |
| Inicialização após download | Preparação do modelo e dos recursos de execução |
| Carregamento com cache | Reabertura com arquivos disponíveis no navegador, ainda exigindo inicialização |
| Geração com modelo pronto | Processamento da entrada e geração da saída, sem incluir download ou inicialização |

“Frio” e “quente” devem ser acompanhados dessa definição. A rede e o cache alteram o carregamento; o conteúdo e o tamanho da entrada alteram a geração.

### Métricas

| Métrica | Definição |
|---|---|
| Tokens de entrada | Quantidade após a aplicação do template de conversa e tokenização |
| Tokens de saída | Contagem real de IDs gerados, com a convenção sobre tokens especiais documentada |
| Tempo até o primeiro token | Intervalo entre a chamada de geração instrumentada e o primeiro callback que confirma um token novo |
| Tempo até o primeiro trecho | Intervalo até o primeiro texto visível, quando só há informação sobre trechos; não deve receber o nome de TTFT preciso |
| Duração total | Intervalo entre início instrumentado e conclusão ou interrupção da geração |
| Velocidade de decodificação | Número de tokens no intervalo escolhido dividido pela duração desse mesmo intervalo |

Se a medição de decodificação usar o primeiro e o último token como fronteiras, uma convenção coerente é `(N - 1) / (t_ultimo - t_primeiro)`, com o tempo em segundos e `N > 1`. Para zero ou um token, ou um intervalo não positivo, a taxa deve ser `null` ou indisponível. Contar todos os tokens usando somente o tempo posterior ao primeiro superestima a taxa.

O runtime pode agrupar callbacks ou emitir tokens especiais. A documentação do registro deve declarar a convenção utilizada. Evitar estimar tokens pela quantidade de caracteres ou palavras quando o tokenizer ou o streamer fornece IDs reais.

O intervalo até o primeiro token pode incluir preparação do runtime, processamento do contexto e agendamento. Ele não é uma medida isolada da operação de atenção ou de uma camada específica.

### Procedimento enxuto

1. Selecionar quatro entradas fixas, uma por modo, e manter o limite de geração constante entre repetições da mesma entrada.
2. Fazer um aquecimento e identificá-lo fora das estatísticas principais.
3. Fazer cinco repetições por entrada, reiniciando o contexto entre elas.
4. Registrar mediana e intervalo observado, com a quantidade de amostras.
5. Repetir a medição principal com a visualização Three.js desligada. Caso se compare com a visualização ligada, manter as demais condições e identificar ambas as séries.
6. Registrar atividade concorrente relevante, falhas, aquecimento perceptível ou limitação de energia informada pelo operador.

Esse conjunto pequeno orienta a experimentação. Não basta para afirmar latência de produção, comportamento sob concorrência ou consumo de bateria. Percentis calculados com poucas amostras devem ser evitados ou explicitamente qualificados.

## Memória e privacidade

O navegador pode não fornecer o uso total de memória da GPU, dos buffers do modelo e da aplicação. Nessa condição, a medida correta é “indisponível”. Tamanho dos pesos transferidos e heap JavaScript são indicadores distintos da memória total de execução.

Verificar as requisições de rede durante download e geração. Documentar as origens dos arquivos e confirmar se o texto da conversa é enviado a algum destino. Uma afirmação de inferência local precisa se basear na implementação e no comportamento observado, não apenas na presença de WebGPU.

O benchmark usa dados sintéticos. A exportação real de uma conversa livre pode conter texto digitado pelo usuário e deve permanecer sob seu controle.

## Compatibilidade e offline

A matriz de compatibilidade deve conter somente ambientes realmente executados:

| Equipamento | Sistema e navegador | WebGPU detectado | Carregamento | Geração | Evidência |
|---|---|---|---|---|---|
| A preencher após execução | A preencher | Não executado | Não executado | Não executado | Não registrada |

Uma execução que usa um adaptador de software, caso ocorra, deve ser identificada e não apresentada como desempenho da GPU de um computador do usuário.

Para declarar funcionamento offline completo, realizar um teste separado: carregar todos os recursos, fechar a página, remover a conexão de rede, reabrir pelo fluxo pretendido e concluir uma nova geração. Registrar cache, versão e comportamento. Reutilizar um modelo que já está em memória em uma aba aberta demonstra uma condição mais restrita.

## Metas e conclusão

Metas propostas para um piloto delimitado:

- Classificação: pelo menos 11 dos 12 casos corretos.
- Extração: pelo menos 11 das 12 respostas com esquema válido e 10 dos 12 casos com todos os campos corretos.
- Resumo e chat: revisar individualmente as rubricas e registrar qualquer fato inventado ou acesso externo alegado sem evidência.

Esses números são metas, não medições já obtidas. A amostra é pequena e não representa a diversidade de uma operação comercial.

O relatório final deve concluir uma das condições abaixo, apontando sua evidência:

1. Execução e qualidade suficientes para um piloto com tarefas delimitadas.
2. Execução local demonstrada, com qualidade insuficiente para o uso pretendido.
3. Execução inviável ou não verificada no ambiente disponível.

Manter separadas as evidências de build, testes dos avaliadores, testes de interface e inferência real. Uma aprovação nos testes automatizados do código não significa que o modelo passou pelo conjunto de qualidade.
