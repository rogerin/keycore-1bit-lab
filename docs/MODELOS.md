# Catálogo de modelos

Consulta das fontes: 6 de dezembro de 2026. Configuração executável: `src/lib/models.ts`.

A versão 0.3 acrescenta uma guarda específica de entrada para Qwen2.5 MHA e diagnóstico de falhas do motor. O funcionamento e os limites da recuperação estão em [Recuperação e diagnóstico](RECUPERACAO.md).

O catálogo reúne três opções de texto com arquivos ONNX e metadados para Transformers.js. O navegador mantém um modelo ativo por vez. Ao carregar outra opção, a aplicação precisa liberar o modelo anterior e identificar o novo modelo nos resultados.

As opções foram selecionadas por formato, configuração e documentação disponíveis. **Não há vencedor medido, resultado de qualidade em português ou benchmark de GPU obtido para este catálogo.** A compatibilidade final depende da combinação de modelo, runtime, navegador e dispositivo.

## Opções selecionadas

| Opção | Repositório de origem | Representação | Estimativa exibida de download |
|---|---|---|---:|
| Bonsai 1.7B, padrão | [onnx-community/Bonsai-1.7B-ONNX](https://huggingface.co/onnx-community/Bonsai-1.7B-ONNX) | `q1` | 301 MB |
| Qwen2.5 0.5B Instruct | [onnx-community/Qwen2.5-0.5B-Instruct-ONNX-MHA](https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct-ONNX-MHA) | `q4f16` | 488 MB |
| Qwen3 0.6B | [onnx-community/Qwen3-0.6B-ONNX-OPT](https://huggingface.co/onnx-community/Qwen3-0.6B-ONNX-OPT) | `q4f16` | 365 MB |

Os valores representam a soma dos arquivos do modelo relacionados abaixo, em MB decimais, arredondada para cima. Incluem tokenizer e configurações. Excluem aplicação, runtime, sobrecarga de transporte e qualquer uso de RAM ou VRAM. São estimativas do pacote, não uma medição do tráfego de cada carregamento. Arquivos já presentes no cache podem reduzir a transferência.

O número de parâmetros, a arquitetura e a representação mudam entre as opções. A comparação permite avaliar a experiência de uso desses modelos; ela não isola o efeito causal de trocar somente 1 bit por 4 bits no mesmo modelo.

## Revisões fixadas

| Chave | Revisão |
|---|---|
| `bonsai-1.7b` | `89d9efdafdad2249a8c8f1568ecf2f1707866d31` |
| `qwen2.5-0.5b` | `b1e71b59c0c33ee49eb562303578961795624293` |
| `qwen3-0.6b` | `4799e655597b49210adb5c1ebe5b9d3bd04005a0` |

Os SHAs foram obtidos pela API pública do Hugging Face. Os caminhos de configuração, grafo e arquivos externos usam a mesma revisão, evitando misturar tokenizer e pesos de versões diferentes.

## Composição do download

Tamanhos em bytes informados pelos metadados dos repositórios consultados:

| Arquivo | Bonsai 1.7B | Qwen2.5 0.5B MHA | Qwen3 0.6B OPT |
|---|---:|---:|---:|
| Grafo ONNX selecionado | 503.681 | 478.355.493 | 357.297 |
| Dados externos `.onnx_data` | 290.552.764 | Não usados nesta variante | 355.155.968 |
| `tokenizer.json` | 9.117.036 | 9.116.490 | 9.117.036 |
| `tokenizer_config.json` | 5.261 | 7.849 | 5.051 |
| `config.json` | 1.981 | 845 | 1.770 |
| `generation_config.json` | 290 | 242 | 249 |
| `added_tokens.json` | Não listado | 605 | Não listado |
| `special_tokens_map.json` | Não listado | 613 | Não listado |
| **Total relacionado** | **300.181.013** | **487.482.137** | **364.637.371** |

O total de Qwen2.5 inclui os dois arquivos pequenos de metadados de tokens disponíveis no repositório. A necessidade de requisições individuais depende do carregador e de seu cache.

Fontes dos tamanhos e revisões:

- [API de metadados do Bonsai, com tamanhos](https://huggingface.co/api/models/onnx-community/Bonsai-1.7B-ONNX?blobs=true)
- [API de metadados do Qwen2.5 MHA, com tamanhos](https://huggingface.co/api/models/onnx-community/Qwen2.5-0.5B-Instruct-ONNX-MHA?blobs=true)
- [API de metadados do Qwen3 OPT, com tamanhos](https://huggingface.co/api/models/onnx-community/Qwen3-0.6B-ONNX-OPT?blobs=true)

Esses endpoints sem uma revisão no caminho refletem o estado atual do repositório. A tabela registra a consulta nas revisões fixadas acima. As pastas e configurações vinculadas a seguir mantêm essas revisões nos seus URLs.

## Bonsai 1.7B

O Bonsai permanece como padrão para preservar a proposta original da PoC: experimentar um modelo com pesos binários. Sua ficha ONNX apresenta o uso de `device: "webgpu"` com `dtype: "q1"`. A configuração informa o formato de dados externos necessário ao carregamento.

- [Configuração fixada](https://huggingface.co/onnx-community/Bonsai-1.7B-ONNX/resolve/89d9efdafdad2249a8c8f1568ecf2f1707866d31/config.json)
- [Pasta ONNX fixada](https://huggingface.co/onnx-community/Bonsai-1.7B-ONNX/tree/89d9efdafdad2249a8c8f1568ecf2f1707866d31/onnx)
- [Grafo `model_q1.onnx`](https://huggingface.co/onnx-community/Bonsai-1.7B-ONNX/resolve/89d9efdafdad2249a8c8f1568ecf2f1707866d31/onnx/model_q1.onnx)
- [Dados `model_q1.onnx_data`](https://huggingface.co/onnx-community/Bonsai-1.7B-ONNX/resolve/89d9efdafdad2249a8c8f1568ecf2f1707866d31/onnx/model_q1.onnx_data)

A inspeção do pequeno grafo ONNX identificado acima encontrou entradas de cache em `FLOAT` e inicializadores `FLOAT`, `UINT8` e `INT64`. O catálogo não exige a capacidade `shader-f16` para essa opção. Isso não substitui o teste de execução dos operadores no dispositivo.

A ficha do [Bonsai ONNX](https://huggingface.co/onnx-community/Bonsai-1.7B-ONNX) identifica a licença Apache-2.0. A qualidade em português deve ser avaliada com os casos da PoC, sem presumir equivalência com resultados de outros modelos da família Qwen.

## Qwen2.5 0.5B Instruct

Foi escolhida a conversão `ONNX-MHA`, que identifica o modelo original Qwen como base e declara explicitamente `kv_cache_dtype.q4f16 = "float16"`. Ela contém o arquivo `model_q4f16.onnx` e sua ficha declara compatibilidade com Transformers.js.

- [Ficha da conversão](https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct-ONNX-MHA)
- [Configuração fixada](https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct-ONNX-MHA/resolve/b1e71b59c0c33ee49eb562303578961795624293/config.json)
- [Pasta ONNX fixada](https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct-ONNX-MHA/tree/b1e71b59c0c33ee49eb562303578961795624293/onnx)
- [Grafo e pesos `model_q4f16.onnx`](https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct-ONNX-MHA/resolve/b1e71b59c0c33ee49eb562303578961795624293/onnx/model_q4f16.onnx)

O arquivo ONNX dessa variante contém os pesos, mas continua dependendo de tokenizer e configurações para ser utilizado na aplicação. O carregador da PoC deve obter o conjunto necessário.

A [ficha original do Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) declara suporte multilíngue, incluindo português, e licença Apache-2.0. O catálogo identifica a licença como a do modelo base, pois os metadados consultados da conversão não incluíam uma declaração de licença própria.

Essa opção foi incluída para comparar instruções curtas, classificação e extração. Sua presença no catálogo não demonstra que a quantização atingiu as metas de qualidade.

## Qwen3 0.6B otimizado

A [ficha da conversão anterior](https://huggingface.co/onnx-community/Qwen3-0.6B-ONNX) indica a variante `ONNX-OPT` como uma versão mais nova. O catálogo usa essa variante com uma revisão fixada e o pacote `q4f16`, cujo grafo e dados externos são informados na configuração.

- [Ficha da variante OPT](https://huggingface.co/onnx-community/Qwen3-0.6B-ONNX-OPT)
- [Configuração fixada](https://huggingface.co/onnx-community/Qwen3-0.6B-ONNX-OPT/resolve/4799e655597b49210adb5c1ebe5b9d3bd04005a0/config.json)
- [Pasta ONNX fixada](https://huggingface.co/onnx-community/Qwen3-0.6B-ONNX-OPT/tree/4799e655597b49210adb5c1ebe5b9d3bd04005a0/onnx)
- [Grafo `model_q4f16.onnx`](https://huggingface.co/onnx-community/Qwen3-0.6B-ONNX-OPT/resolve/4799e655597b49210adb5c1ebe5b9d3bd04005a0/onnx/model_q4f16.onnx)
- [Dados `model_q4f16.onnx_data`](https://huggingface.co/onnx-community/Qwen3-0.6B-ONNX-OPT/resolve/4799e655597b49210adb5c1ebe5b9d3bd04005a0/onnx/model_q4f16.onnx_data)

A configuração declara cache FP16 e um arquivo de dados externos para `model_q4f16.onnx`. O README da variante OPT consultado ainda usa o ID anterior em seu exemplo de código; por isso, a seleção usa os arquivos e a configuração da revisão fixada, mantendo a inferência real como validação pendente.

O [blog oficial Qwen3](https://qwenlm.github.io/blog/qwen3/) inclui português entre os idiomas da família. A [ficha original Qwen3-0.6B](https://huggingface.co/Qwen/Qwen3-0.6B) identifica Apache-2.0 e documenta `enable_thinking: false`. A PoC usa esse modo para comparar respostas curtas e tarefas estruturadas sem reservar a saída ao modo de raciocínio. Assim como em Qwen2.5, a indicação de licença refere-se ao modelo base.

## Requisitos e download

`q4f16` combina quantização dos pesos em 4 bits com partes do processamento em FP16. As duas opções Qwen exigem que o adaptador WebGPU disponibilize `shader-f16`; essa condição deve ser verificada antes de iniciar o download. A [documentação de quantizações do Transformers.js](https://huggingface.co/docs/transformers.js/guides/dtypes) descreve a seleção por `dtype`.

O botão principal da aplicação carrega o pacote pelo runtime e utiliza o cache do navegador quando disponível. Os links diretos de ONNX são referências técnicas, não pacotes completos de instalação. Isso é especialmente relevante para Bonsai e Qwen3 OPT, cujos grafos dependem dos arquivos `.onnx_data` correspondentes.

Download, cache e inferência devem ser apresentados como estados diferentes. A estimativa de MB não informa a memória total necessária. Troca de modelo, erro de carregamento, inicialização e execução devem ser validados em um navegador com GPU antes de declarar compatibilidade real para cada opção.

## Entrada, prefill e proteção de alocação na versão 0.3

Prefill é a etapa que processa o prompt antes do primeiro token gerado. Os três grafos fixados têm contratos diferentes para essa etapa. A inspeção abaixo foi feita nos arquivos ONNX vinculados nas seções de cada modelo, nas mesmas revisões do catálogo.

| Modelo | Entrada `num_logits_to_keep` | Saída de logits | Cache K/V |
|---|---|---|---|
| Bonsai 1.7B `q1` | INT64 escalar | FLOAT, `[batch, num_logits_to_keep, 151669]` | 28 camadas, FLOAT, `[batch, 8, tokens, 128]` |
| Qwen2.5 0.5B MHA `q4f16` | Não existe no grafo | FLOAT, `[batch, sequence_length, 151936]` | 24 camadas, FLOAT16, `[batch, 2, tokens, 64]` |
| Qwen3 0.6B OPT `q4f16` | INT64 escalar | FLOAT16, `[batch, num_logits_to_keep, 151936]` | 28 camadas, FLOAT16, `[batch, 8, tokens, 128]` |

No [código publicado do Transformers.js 4.3.2](https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/src/models/modeling_utils.js), `generate()` define `num_logits_to_keep = 1` quando a sessão declara essa entrada. Assim, Bonsai e Qwen3 podem produzir apenas os logits da última posição na geração normal. O grafo Qwen2.5 MHA produz logits para todas as posições do prefill. Passar uma opção JavaScript não acrescenta uma entrada inexistente ao grafo.

Para Qwen2.5 MHA, batch 1 e logits FLOAT de 4 bytes, o tamanho de um tensor de saída é calculado por:

```text
bytes de logits = tokens de entrada × 151.936 × 4
```

| Tokens de entrada | Bytes de um tensor de logits | MB decimais aproximados |
|---:|---:|---:|
| 256 | 155.582.464 | 156 MB |
| 512 | 311.164.928 | 311 MB |
| 1.536 | 933.494.784 | 933 MB |

**Esses valores são cálculos do formato declarado, não medições de RAM ou VRAM.** Excluem pesos, cache K/V, intermediários, runtime e eventuais cópias entre GPU e CPU. O rótulo `q4f16` dos pesos não torna esse tensor de logits FP16. Da mesma forma, os pesos binários do Bonsai não tornam seu cache K/V binário.

O catálogo define `maxInputTokens: 512` somente para Qwen2.5 MHA. O Worker aplica essa guarda depois de renderizar o template e contar os tokens reais, antes de executar o modelo. A contagem inclui a instrução de sistema, o histórico, a mensagem atual e os tokens do template. Uma entrada maior é rejeitada com `MODEL_INPUT_LIMIT`, sem truncamento silencioso e sem invalidar o modelo já carregado. O usuário pode reduzir o texto, iniciar outra conversa ou selecionar outro modelo.

**512 é uma escolha conservadora da PoC para reduzir a alocação de logits no prefill. Não é um limite de memória segura medido, nem o limite de contexto da arquitetura.** A execução ainda depende dos recursos do navegador e do dispositivo. Todos os modelos continuam sujeitos ao limite geral da PoC de 2.048 tokens, calculado como entrada mais reserva máxima de saída. Bonsai e Qwen3 não recebem uma guarda adicional de entrada específica no catálogo.

A assinatura de Qwen2.5 foi confirmada sem baixar o arquivo completo: leitura HTTP 206 dos metadados ONNX no intervalo `478230000-478248999` do grafo fixado. Foram identificadas 51 entradas, incluindo `position_ids` e 48 tensores K/V, e 49 saídas. Bonsai e Qwen3 foram inspecionados por seus grafos pequenos, que utilizam dados externos.

## Prefill em blocos e limites da mitigação

O [issue oficial Transformers.js #1836](https://github.com/huggingface/transformers.js/issues/1836) propõe uma API de prefill em blocos e descreve um workaround com chamadas manuais a `forward()` e cache. A versão 4.3.2 instalada não oferece essa opção pública em `generate()`. A versão 0.3 da PoC mantém a geração normal e não implementa esse workaround.

Uma adaptação futura precisará validar máscaras, posições, transferência e descarte do cache em cada modelo. A guarda de entrada atual reduz um custo conhecido do grafo Qwen2.5, mas não demonstra a causa de toda falha WebGPU nem substitui a reprodução no dispositivo afetado. O [PR oficial #1681](https://github.com/huggingface/transformers.js/pull/1681) e o código publicado ajudam a distinguir a seleção de logits já presente no runtime de uma alteração necessária no próprio grafo.
