# Catálogo de modelos

Atualizado em 13 de dezembro de 2026. Configuração executável: `src/lib/models.ts`.

A aplicação mantém a guarda específica de entrada do Qwen2.5 MHA e do SmolLM2 135M ao ajustar a janela de contexto. O funcionamento e os limites da recuperação estão em [Recuperação e diagnóstico](RECUPERACAO.md).

O catálogo reúne seis geradores de texto com arquivos ONNX e metadados para Transformers.js. O navegador mantém um modelo ativo por vez. Ao carregar outra opção, a aplicação precisa liberar o modelo anterior e identificar o novo modelo nos resultados.

As opções foram selecionadas por formato, configuração e documentação disponíveis. Os ensaios com entradas sintéticas em português e suas limitações estão no [registro de validação](VALIDACAO.md). A compatibilidade final depende da combinação de modelo, runtime, navegador e dispositivo.

## Opções selecionadas

| Opção | Repositório de origem | Representação | Estimativa exibida de download |
|---|---|---|---:|
| Bonsai 1.7B, padrão | [onnx-community/Bonsai-1.7B-ONNX](https://huggingface.co/onnx-community/Bonsai-1.7B-ONNX) | `q1` | 301 MB |
| Qwen2.5 0.5B Instruct | [onnx-community/Qwen2.5-0.5B-Instruct-ONNX-MHA](https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct-ONNX-MHA) | `q4f16` | 488 MB |
| Qwen3 0.6B | [onnx-community/Qwen3-0.6B-ONNX-OPT](https://huggingface.co/onnx-community/Qwen3-0.6B-ONNX-OPT) | `q4f16` | 365 MB |
| Ternary-Bonsai 1.7B, experimental | [onnx-community/Ternary-Bonsai-1.7B-ONNX](https://huggingface.co/onnx-community/Ternary-Bonsai-1.7B-ONNX) | `q2f16` | 480 MB |
| Gemma 3 1B Instruct, experimental | [onnx-community/gemma-3-1b-it-ONNX-GQA](https://huggingface.co/onnx-community/gemma-3-1b-it-ONNX-GQA) | `q4f16` | 784 MB |
| SmolLM2 135M Instruct, experimental | [onnx-community/SmolLM2-135M-Instruct-ONNX](https://huggingface.co/onnx-community/SmolLM2-135M-Instruct-ONNX) | `q4f16` | 121 MB |

Os valores representam a soma dos arquivos do modelo relacionados abaixo, em MB decimais, arredondada para cima. Incluem tokenizer e configurações. Excluem aplicação, runtime, sobrecarga de transporte e qualquer uso de RAM ou VRAM. São estimativas do pacote, não uma medição do tráfego de cada carregamento. Arquivos já presentes no cache podem reduzir a transferência.

O número de parâmetros, a arquitetura e a representação mudam entre as opções. A comparação permite avaliar a experiência de uso desses modelos; ela não isola o efeito causal de trocar somente 1 bit por 4 bits no mesmo modelo.

## Revisões fixadas

| Chave | Revisão |
|---|---|
| `bonsai-1.7b` | `89d9efdafdad2249a8c8f1568ecf2f1707866d31` |
| `qwen2.5-0.5b` | `b1e71b59c0c33ee49eb562303578961795624293` |
| `qwen3-0.6b` | `4799e655597b49210adb5c1ebe5b9d3bd04005a0` |
| `ternary-bonsai-1.7b` | `8beb5ca724ad1489e02c7834d065cfce1a759628` |
| `gemma-3-1b` | `d8ea201246f6ce6f94e4dbb1d8354bdd1d6732a0` |
| `smollm2-135m` | `b8a5c0f183b78c55955a5364f610c36668b5e681` |

Os SHAs foram obtidos pela API pública do Hugging Face. Os caminhos de configuração, grafo e arquivos externos usam a mesma revisão, evitando misturar tokenizer e pesos de versões diferentes.

## Janela de contexto e orçamento experimental

O Worker lê os limites do aparelho e consulta os dados da revisão carregada. A janela escolhida inclui o prompt renderizado e a reserva de saída. Os valores de `max_position_embeddings` abaixo vêm dos arquivos `config.json` fixados. O catálogo aplica o limite de posições de cada modelo e as restrições adicionais da PoC.

| Modelo e fonte | Posições do modelo | Cache K/V por token, batch 1 | Duas cópias do cache a 4.096 tokens |
|---|---:|---:|---:|
| [Bonsai 1.7B](https://huggingface.co/onnx-community/Bonsai-1.7B-ONNX/resolve/89d9efdafdad2249a8c8f1568ecf2f1707866d31/config.json) | 32.768 | 224 KiB | 1.792 MiB |
| [Qwen2.5 MHA](https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct-ONNX-MHA/resolve/b1e71b59c0c33ee49eb562303578961795624293/config.json) | 32.768 | 12 KiB | Janela desabilitada nesta variante |
| [Qwen3 OPT](https://huggingface.co/onnx-community/Qwen3-0.6B-ONNX-OPT/resolve/4799e655597b49210adb5c1ebe5b9d3bd04005a0/config.json) | 40.960 | 112 KiB | 896 MiB |
| [Ternary-Bonsai 1.7B](https://huggingface.co/onnx-community/Ternary-Bonsai-1.7B-ONNX/resolve/8beb5ca724ad1489e02c7834d065cfce1a759628/config.json) | 32.768 | 112 KiB | 896 MiB |
| [Gemma 3 1B GQA](https://huggingface.co/onnx-community/gemma-3-1b-it-ONNX-GQA/resolve/d8ea201246f6ce6f94e4dbb1d8354bdd1d6732a0/config.json) | 32.768 | 26 KiB | 208 MiB |
| [SmolLM2 135M](https://huggingface.co/onnx-community/SmolLM2-135M-Instruct-ONNX/resolve/b8a5c0f183b78c55955a5364f610c36668b5e681/config.json) | 8.192 | 45 KiB | Janela desabilitada nesta variante |

O Bonsai declara YaRN com 8.192 posições originais e fator 4. O custo de uma cópia do cache usa `2 × camadas × cabeças K/V × dimensão da cabeça × bytes por elemento × tokens`. O primeiro fator 2 conta chaves e valores. A estimativa de pico reserva duas cópias para o momento em que o runtime recebe o cache atualizado e ainda conserva o anterior.

A política usa metade da RAM aproximada informada pelo navegador, confere a reserva de carga inicial e desconta a reserva de sessão antes de limitar o saldo a 2 GiB. As estimativas de carga inicial e sessão são 768/768 MiB no Bonsai binário, 1.024/768 MiB no Qwen2.5, 896/768 MiB no Qwen3 e 1.536/1.024 MiB no Ternary-Bonsai. As duas fases usam a mesma cota em momentos distintos. No Qwen2.5 e no SmolLM2, até metade desse saldo pode financiar os logits do prefill, até o máximo correspondente a 512 tokens. O restante é o orçamento para cache e atenção. São margens experimentais. O consumo real varia com o runtime, o driver, as ativações e a memória ocupada por outras aplicações.

Os limites WebGPU de um buffer e de uma ligação de armazenamento restringem separadamente o tamanho de cada tensor. Para a janela total, a política considera um tensor K ou V de uma camada e um intermediário MLP com quatro bytes por elemento. Para Qwen2.5 e SmolLM2, também verifica se os logits de todas as posições de entrada cabem em uma alocação. O navegador pode arredondar ou omitir a RAM do sistema e WebGPU fornece limites por operação. A VRAM livre permanece desconhecida. [Definição de limites WebGPU](https://www.w3.org/TR/webgpu/#limits) · [Descrição de deviceMemory](https://www.w3.org/TR/device-memory/#sec-device-memory-js-api)

O prefill também pode criar um tensor de probabilidades de atenção com `cabeças × tokens de entrada²` elementos. A implementação WebGPU JSEP do ONNX Runtime usa a precisão da consulta para esse tensor. Durante o prefill, a política exige que o tensor caiba em um único buffer e que o saldo de memória comporte a soma desse tensor com uma cópia do cache. A 4.096 tokens, só o tensor de atenção pode exigir 1.024 MiB no Bonsai FP32 ou 512 MiB no Qwen3 FP16. [Código de atenção do runtime fixado](https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.0-dev.20260914-8d85527a0/lib/wasm/jsep/webgpu/ops/attention.ts)

O teto de contexto é arredondado para baixo em passos de 256. A janela inicial é de até 2.048 tokens e a reserva inicial é de até 256. Bonsai e Qwen3 oferecem até 4.096 quando há dados de RAM, de buffer e de ligação de armazenamento e os orçamentos permitem. Com dados parciais, o teto é de até 2.048. Um limite conhecido mais estreito pode reduzi-lo ainda mais. O Qwen2.5 e o SmolLM2 mantêm o perfil básico e a guarda de até 512 tokens de entrada. Um teto abaixo da menor janela de 256 desabilita a geração naquele perfil.

Uma entrada completa de 2.923 tokens com reserva de 256 pede 3.179 posições. Na janela de 4.096 sobram 917. A janela ampliada permite tentar a geração no Bonsai ou Qwen3 elegível. O resultado depende da memória disponível durante a execução.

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

## SmolLM2 135M

O [grafo q4f16](https://huggingface.co/onnx-community/SmolLM2-135M-Instruct-ONNX/tree/b8a5c0f183b78c55955a5364f610c36668b5e681/onnx) ocupa 117.266.133 bytes. Os metadados de entrada e saída inspecionados com ONNX Runtime indicam cache FP32, apesar da sugestão FP16 no arquivo de configuração. O orçamento usa o contrato do grafo. Os logits FP32 de 49.152 posições por token ocupam até 96 MiB com 512 tokens de entrada. A política reserva 512 MiB para a carga e 384 MiB em uso. O tamanho do pacote não mede a memória residente.

Para visão e MedGemma 2, consulte [Visão computacional e Medicina](VISAO-E-MEDICINA.md).

## Bonsai 1.7B

O Bonsai permanece como padrão para preservar a proposta original da PoC: experimentar um modelo com pesos binários. Sua ficha ONNX apresenta o uso de `device: "webgpu"` com `dtype: "q1"`. A configuração informa o formato de dados externos necessário ao carregamento.

- [Configuração fixada](https://huggingface.co/onnx-community/Bonsai-1.7B-ONNX/resolve/89d9efdafdad2249a8c8f1568ecf2f1707866d31/config.json)
- [Pasta ONNX fixada](https://huggingface.co/onnx-community/Bonsai-1.7B-ONNX/tree/89d9efdafdad2249a8c8f1568ecf2f1707866d31/onnx)
- [Grafo `model_q1.onnx`](https://huggingface.co/onnx-community/Bonsai-1.7B-ONNX/resolve/89d9efdafdad2249a8c8f1568ecf2f1707866d31/onnx/model_q1.onnx)
- [Dados `model_q1.onnx_data`](https://huggingface.co/onnx-community/Bonsai-1.7B-ONNX/resolve/89d9efdafdad2249a8c8f1568ecf2f1707866d31/onnx/model_q1.onnx_data)

A inspeção do pequeno grafo ONNX identificado acima encontrou entradas de cache em `FLOAT` e inicializadores `FLOAT`, `UINT8` e `INT64`. O catálogo não exige a capacidade `shader-f16` para essa opção. Isso não substitui o teste de execução dos operadores no dispositivo.

A ficha do [Bonsai ONNX](https://huggingface.co/onnx-community/Bonsai-1.7B-ONNX) identifica a licença Apache-2.0. A qualidade em português deve ser avaliada com os casos da PoC, sem presumir equivalência com resultados de outros modelos da família Qwen.

## Ternary-Bonsai 1.7B e ferramentas especializadas

O grafo `model_q2f16.onnx` tem 358.985 bytes e o arquivo de dados externos tem 470.044.188 bytes. Com tokenizador, template e configurações, o pacote estimado totaliza 479.531.332 bytes. Os pesos representam −1, 0 e +1. O grafo aceita `num_logits_to_keep`; a geração solicita a última posição. A cache K/V usa FP16 e a variante exige `shader-f16`. [Arquivos da revisão testada](https://huggingface.co/onnx-community/Ternary-Bonsai-1.7B-ONNX/tree/8beb5ca724ad1489e02c7834d065cfce1a759628/onnx)

A busca usa o [Multilingual E5 small INT8](https://huggingface.co/Xenova/multilingual-e5-small/tree/761b726dd34fb83930e26aab4e9ac3899aa1fa78/onnx). A pergunta leva o prefixo `query:` e o trecho leva `passage:`. A média dos embeddings é normalizada antes do cálculo da similaridade por produto escalar. O limite por trecho inclui tokens especiais e prefixo. A classificação recupera até três trechos da fonte para o usuário escolher.

O [Whisper base multilíngue INT8](https://huggingface.co/onnx-community/whisper-base/tree/27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c/onnx) usa um encoder e um decoder com cache. O navegador converte o áudio em 16 kHz mono e configura a tarefa de transcrição em português. Cada operação do E5 ou do Whisper utiliza um Worker temporário com WASM em CPU.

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

A configuração declara cache FP16 e um arquivo de dados externos para `model_q4f16.onnx`. O README da variante OPT consultado ainda usa o ID anterior em seu exemplo de código; por isso, a seleção usa os arquivos e a configuração da revisão fixada. A geração com a janela experimental está registrada em [VALIDACAO.md](./VALIDACAO.md).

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

O catálogo define `maxInputTokens: 512` para Qwen2.5 MHA e SmolLM2 135M. O Worker aplica essa guarda depois de renderizar o template e contar os tokens reais, antes de executar o modelo. A contagem inclui a instrução de sistema, o histórico, a mensagem atual e os tokens do template. Uma entrada maior é rejeitada com `MODEL_INPUT_LIMIT`, sem truncamento silencioso e sem invalidar o modelo já carregado. O usuário pode reduzir o texto, iniciar outra conversa ou selecionar outro modelo.

**O teto de 512 protege a etapa de prefill.** O orçamento de memória e o limite de um buffer podem reduzir a guarda efetiva. Na versão 0.3, o contexto total ficava fixo em 2.048 para todo o catálogo. A janela ajustável segue a política descrita acima.

A assinatura de Qwen2.5 foi confirmada sem baixar o arquivo completo: leitura HTTP 206 dos metadados ONNX no intervalo `478230000-478248999` do grafo fixado. Foram identificadas 51 entradas, incluindo `position_ids` e 48 tensores K/V, e 49 saídas. Bonsai e Qwen3 foram inspecionados por seus grafos pequenos, que utilizam dados externos.

## Prefill em blocos e limites da mitigação

O [issue oficial Transformers.js #1836](https://github.com/huggingface/transformers.js/issues/1836) propõe uma API de prefill em blocos e descreve um workaround com chamadas manuais a `forward()` e cache. A versão 4.3.2 instalada não oferece essa opção pública em `generate()`. A versão 0.3 da PoC mantém a geração normal e não implementa esse workaround.

Uma adaptação futura precisará validar máscaras, posições, transferência e descarte do cache em cada modelo. A guarda de entrada atual reduz um custo conhecido do grafo Qwen2.5, mas não demonstra a causa de toda falha WebGPU nem substitui a reprodução no dispositivo afetado. O [PR oficial #1681](https://github.com/huggingface/transformers.js/pull/1681) e o código publicado ajudam a distinguir a seleção de logits já presente no runtime de uma alteração necessária no próprio grafo.
