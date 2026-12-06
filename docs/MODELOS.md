# Catálogo de modelos

Consulta das fontes: 6 de dezembro de 2026. Configuração executável: `src/lib/models.ts`.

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
