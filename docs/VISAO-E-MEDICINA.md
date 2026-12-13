# Visão computacional e Medicina

Versão 0.6.0 · [Imagem](https://rogerin.github.io/keycore-1bit-lab/#imagem) · [Vídeo](https://rogerin.github.io/keycore-1bit-lab/#video) · [Medicina](https://rogerin.github.io/keycore-1bit-lab/#medicina)

## O que roda no aparelho

| Área | Execução | Entrada e saída |
|---|---|---|
| Imagem e vídeo | Um Worker, uma thread de CPU, ONNX Runtime Web e WASM | YOLOS Tiny detecta e delimita objetos. ResNet-18 classifica o quadro inteiro. |
| Medicina com Ollama | API no mesmo dispositivo, em 127.0.0.1 | E4B com texto e imagem ou 26B MoE limitado a texto pela interface. |
| Medicina no navegador | Worker LiteRT-LM 0.20.1 e WebGPU | E4B de 4 bits em arquivo local. O modelo é liberado após cada teste. |
| Medicina na nuvem | Implantação do usuário no Hugging Face ou Vertex AI | O navegador envia o exemplo e o anexo opcional somente após autorização. |

Cada teste libera o gerador de texto residente, preservando a conversa na memória da página. A aplicação mantém os pesos fora do repositório. GitHub Pages hospeda o front-end e os runtimes públicos. Não há servidor de inferência do projeto.

## Experimentar visão

Escolha uma foto JPEG, PNG ou WebP de até 12 MiB ou um vídeo de até 100 MiB e dois minutos, em formato que o navegador consiga decodificar. Na primeira execução, aguarde também o download do runtime. A análise é local. A classificação e a detecção são alternativas, cada uma com seu próprio modelo.

| Modelo e revisão | Variante | Grafo | Resultado |
|---|---|---:|---|
| [YOLOS Tiny](https://huggingface.co/Xenova/yolos-tiny/tree/4c9a10a995f309a4183e74e0f5e9963418e7462d) | q8 | 9.661.148 bytes | Até 12 caixas ordenadas por confiança. O limiar inicial é 50%. |
| [ResNet-18](https://huggingface.co/Xenova/resnet-18/tree/549a3007ab1a7a2a4d3af94c287ebbb27f8f65c5) | q8 | 11.770.741 bytes | Três classes de ImageNet por quadro. |

O vídeo é dividido em 1 a 8 intervalos de igual duração. O laboratório captura o ponto médio de cada intervalo e reaproveita o modelo para todos os quadros. A prévia preserva a proporção com até 960 px na foto e 768 px por quadro. O detector usa por padrão a resolução econômica de até 512 px no vídeo. A resolução original do processador pode melhorar a detecção de objetos pequenos, com custo de memória e tempo maior.

A amostragem pode omitir eventos. Não há rastreamento, compreensão temporal, análise de som nem geração de mídia. Os rótulos aparecem no idioma do modelo. O botão de envio ao chat prepara um rascunho com os rótulos, escores e tempos. Nenhum pixel é transferido ao chat. Para resumir o rascunho, carregue o gerador de texto e revise a mensagem antes de enviar.

## Medicina experimental

Somente para material sintético. Nunca insira um prontuário, uma imagem de paciente ou uma situação identificável. As respostas exigem revisão independente e não devem orientar decisões de saúde. Consulte a [ficha oficial](https://developers.google.com/health-ai-developer-foundations/medgemma/model-card), os termos HAI-DEF e as restrições do modelo antes de usá-lo.

O teste organiza um relato, sugere perguntas ou revisa inconsistências. A solicitação contém apenas uma instrução fixa e o caso atual com até 4.000 caracteres. O E4B aceita uma imagem opcional JPEG, PNG ou WebP de até 12 MiB. Ela é renderizada em canvas e recodificada em JPEG de até 1.024 px. O processo perde detalhes, preserva marcas visíveis e não anonimiza o conteúdo. DICOM e séries volumétricas não são suportados.

A seção não grava casos, anexos, respostas ou tokens de acesso em armazenamento persistente, exportações, telemetria do chat ou ferramentas WebMCP. A troca de ambiente ou de área e o botão **Limpar tudo** descartam o caso. Cancelar interrompe a espera no navegador. Um servidor que recebeu a requisição pode continuar processando e manter seus próprios registros.

### Ollama no Mac

Use uma versão recente do [Ollama](https://ollama.com/library/medgemma2). Para começar com o E4B, execute no Terminal do mesmo computador em que abrirá o site.

```bash
ollama pull medgemma2:e4b
```

Para testar o perfil de texto maior em equipamento com memória suficiente, use `ollama pull medgemma2:26b`. Os parâmetros ativos de um MoE por token não representam a memória necessária para carregar todos os pesos. Consulte os tamanhos com `ollama list` e a distribuição entre CPU e GPU com `ollama ps`.

1. Abra **Medicina**, escolha Ollama e a versão instalada.
2. Clique em **Verificar instalação local**. O laboratório consulta apenas a lista em `GET http://127.0.0.1:11434/v1/models`.
3. Se o navegador bloquear o acesso local, confira as permissões de rede local e de origem. Para evitar conceder acesso ao domínio público, execute o projeto localmente com `npm ci --ignore-scripts` e `npm run dev` e abra o endereço em 127.0.0.1.
4. Clique em **Usar exemplo**, confirme que o material é fictício e execute o teste. A API usa `POST http://127.0.0.1:11434/v1/chat/completions`, sem chave, redirecionamento ou fallback para a nuvem. O limite de espera é de 180 segundos.

Para habilitar a página pública no macOS, se necessário, use a [configuração de origens do Ollama](https://docs.ollama.com/faq). A autorização alcança todo o domínio indicado, inclusive outros projetos na mesma origem. Mantenha o serviço na interface local. Encerre o aplicativo e abra novamente depois de alterar a configuração.

```bash
launchctl setenv OLLAMA_ORIGINS "https://rogerin.github.io"
```

Para remover a configuração, use `launchctl unsetenv OLLAMA_ORIGINS` e reinicie o aplicativo. Se já havia um valor personalizado, restaure o valor anterior. Não é preciso abrir uma porta pública. Em um telefone, 127.0.0.1 aponta para o próprio telefone.

### E4B no navegador

Revise os termos no Hugging Face e baixe [medgemma-2-e4b-it.litertlm](https://huggingface.co/litert-community/medgemma-2-e4b-it-litert-lm/blob/077ef7b1dcf9f25bc846966d45fbe7f9264a3ddc/medgemma-2-e4b-it.litertlm). Escolha **LiteRT-LM** e selecione o arquivo de 4.692.606.976 bytes no disco. A conferência de tamanho detecta downloads incompletos e não autentica a origem do arquivo. Use somente o pacote oficial. A entrada File é lida em blocos pelo runtime. Não há upload do modelo. O aplicativo disponibiliza o carregador e variantes WASM pelo Pages. Só a variante compatível é requisitada ao iniciar o teste.

A [execução WebGPU do E4B](https://developers.google.com/edge/litert-lm/models/medgemma-2) é uma prévia. O laboratório reserva 4.096 tokens de contexto e até 768 de saída. Ativa o encoder de visão só quando há imagem. Memória insuficiente, limites do contexto e falta de suporte a operações da GPU podem impedir a geração.

### Implantação em nuvem

É preciso publicar o modelo previamente no provedor e habilitar o formato Chat Completions. A página não cria recursos, não aprovisiona GPUs e não aceita contratos por você. O cadastro de um modelo no Hub não garante sua disponibilidade em inferência hospedada. O provedor pode cobrar cada requisição.

- **Hugging Face** aceita um [Inference Endpoint](https://huggingface.co/docs/inference-endpoints/en/tutorials/chat_bot) em `*.endpoints.huggingface.cloud` ou o roteador `router.huggingface.co` quando houver suporte à variante. Exemplo de endereço de implantação dedicado `https://ID.REGIAO.aws.endpoints.huggingface.cloud/v1/chat/completions`.
- **Vertex AI** exige um endpoint [compatível com OpenAI](https://cloud.google.com/vertex-ai/generative-ai/docs/migrate/openai/overview) em `aiplatform.googleapis.com`, seu domínio regional ou `*.prediction.vertexai.goog`. Use a rota da implantação que termina em `/chat/completions`. Uma rota nativa de predição precisa de um adaptador e não funciona diretamente nesta tela.

Confirme o nome servido, como `google/medgemma-2-E4B-it` ou `google/medgemma-2-26B-A4B-it`. Informe a URL HTTPS completa e, se necessário, um token temporário restrito à implantação. Não use chaves de serviço. A URL não aceita credenciais, parâmetros ou fragmentos. O endpoint precisa autorizar CORS para a origem, POST com Content-Type e Authorization, e o formato image_url com data URL para imagem. A autorização de envio é específica para cada execução. O navegador não permite contornar um bloqueio CORS. Não há troca automática de destino.

O tempo informado inclui toda a requisição. A contagem remota aparece apenas quando a API retorna `usage.completion_tokens`. Dividir esse valor pelo tempo total misturaria rede, preparação e geração. Por isso, essa tela não compara sua taxa com os tokens/s do Worker de texto.
