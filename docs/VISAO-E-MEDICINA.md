# Visão computacional e Medicina

Versão 0.6.3 · [Imagem](https://rogerin.github.io/keycore-1bit-lab/#imagem) · [Vídeo](https://rogerin.github.io/keycore-1bit-lab/#video) · [Medicina](https://rogerin.github.io/keycore-1bit-lab/#medicina)

## O que roda no aparelho

| Área | Execução | Entrada e saída |
|---|---|---|
| Imagem e vídeo | Um Worker, uma thread de CPU, ONNX Runtime Web e WASM | YOLOS Tiny detecta e delimita objetos. ResNet-18 classifica o quadro inteiro. |
| Medicina com Ollama | API no mesmo dispositivo, em 127.0.0.1 | E4B com texto e imagem ou 26B MoE limitado a texto pela interface. |
| Medicina no navegador | Worker LiteRT-LM 0.20.1 e WebGPU | E4B de 4 bits por download direto ou arquivo local. O modelo fica em memória entre testes. |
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

A seção não grava casos, anexos, respostas ou tokens de acesso em armazenamento persistente, exportações, telemetria do chat ou ferramentas WebMCP. A troca de modelo, ambiente ou área e o botão **Limpar sessão** descartam o caso. A cópia dos pesos salva no navegador tem controle de remoção separado. Cancelar interrompe a espera no navegador. Um servidor que recebeu a requisição pode continuar processando e manter seus próprios registros.

### E4B no navegador

1. Abra [Medicina](https://rogerin.github.io/keycore-1bit-lab/#medicina) e escolha **E4B** com **LiteRT-LM · Neste navegador**. Use uma rede estável, de preferência Wi-Fi. Mantenha a aba aberta.
2. No primeiro download, entre no [repositório LiteRT do E4B](https://huggingface.co/litert-community/medgemma-2-e4b-it-litert-lm) pelo link na página. Revise os termos e, se concordar, autorize o acesso na sua conta do Hugging Face.
3. Crie um [token de leitura](https://huggingface.co/settings/tokens) com permissão para ler esse repositório restrito. Cole o token apenas no campo de download e clique em **Baixar e carregar**. A credencial segue para a URL fixa do Hugging Face no cabeçalho de autorização. O laboratório não grava o token. O relato e as imagens ficam no aparelho.
4. Aguarde **Carregado nesta sessão**. Clique em **Usar exemplo**, confirme o uso de dados fictícios e execute o teste. A cada novo caso, o laboratório cria e descarta uma conversa independente. A primeira imagem exige preparar também o encoder de visão.
5. Clique em **Liberar memória** para encerrar o motor. Na próxima visita, **Carregar do navegador** reutiliza a cópia local sem token. Para apagá-la, escolha **Remover do navegador** após liberar a memória.

A página verifica a cota disponível quando o navegador informa esse dado. O download de 4,69 GB é gravado em blocos no sistema de arquivos privado da origem (OPFS). Os dados do site podem ser removidos pelo usuário ou pelo navegador, especialmente em abas privadas. Outros projetos da mesma origem compartilham esse armazenamento. Use um perfil pessoal. Se o download for interrompido, inicie novamente. O botão de cancelar encerra o Worker. Os arquivos só são confirmados após conferir o tamanho e o SHA-256.

Se já possui o [arquivo oficial](https://huggingface.co/litert-community/medgemma-2-e4b-it-litert-lm/blob/077ef7b1dcf9f25bc846966d45fbe7f9264a3ddc/medgemma-2-e4b-it.litertlm), selecione **Já tenho o arquivo .litertlm** e depois **Carregar arquivo local**. Essa opção também aparece quando não há armazenamento compatível para o download direto. O laboratório lê o arquivo no disco sem copiá-lo para o cache. O download, o arquivo selecionado e o cache devem corresponder à [revisão fixada](https://huggingface.co/api/models/litert-community/medgemma-2-e4b-it-litert-lm/revision/077ef7b1dcf9f25bc846966d45fbe7f9264a3ddc?blobs=true), com 4.692.606.976 bytes e SHA-256 `559f7104cf562b26d201019879ab3f122b5566817915bdb3b86099c3e6f4d793`.

A [execução WebGPU do E4B](https://developers.google.com/edge/litert-lm/models/medgemma-2) é experimental. O laboratório reserva 4.096 tokens de contexto e até 768 de saída. O espaço no disco e a presença de WebGPU não garantem memória para a inferência. Em celulares, o sistema pode encerrar a aba. O GitHub Pages fornece a interface e o runtime, que podem precisar de rede mesmo com os pesos já salvos.

### Ollama no Mac

1. Abra o aplicativo [Ollama](https://ollama.com/library/medgemma2) no próprio Mac e, no mesmo navegador, confira [a lista local de modelos](http://127.0.0.1:11434/api/tags). O JSON pode ter uma lista vazia. Se a página não abrir, inicie o aplicativo ou use `ollama serve` no Terminal. Use apenas um servidor na porta 11434.
2. Abra [Medicina com Ollama](https://rogerin.github.io/keycore-1bit-lab/?ollama=1#medicina), selecione E4B ou 26B MoE e clique em **Testar conexão com o Ollama**. Se o navegador solicitar, permita o acesso local para o site. Esse teste usa `GET /v1/models`, sem relato, anexo ou download. A página só libera o teste do caso depois de confirmar a instalação ou a carga da variante.
3. Se o serviço responder sem a variante escolhida, clique em **Baixar e carregar**. O laboratório consulta o catálogo, usa `POST /api/pull` apenas quando necessário e mostra o progresso por camada. A preparação usa `POST /api/generate` com prompt vazio e `keep_alive` de cinco minutos. O Ollama controla os arquivos e a memória. Também é possível instalar pelo Terminal com `ollama pull medgemma2:e4b` ou `ollama pull medgemma2:26b`.
4. Clique em **Usar exemplo**, confirme que o material é fictício e execute. A API usa `POST /v1/chat/completions` na porta local selecionada, sem chaves de nuvem, sem redirecionamento e com limite de espera de 180 segundos. O laboratório não reenvia a solicitação a outro serviço.

#### Se a lista abre, mas a página não conecta

O acesso direto a `/api/tags` pode funcionar mesmo quando o Ollama recusa a origem do GitHub Pages. Se a consulta ao catálogo falhar sem status HTTP legível, a página pode fazer uma única verificação adicional com `HEAD /` na mesma porta. A resposta opaca indica apenas que houve resposta. Ela nunca libera o modelo nem inicia um download. O laboratório não repete envios de casos e não procura outras portas automaticamente.

Para verificar a origem sem exibir os nomes dos modelos, execute no Terminal do Mac

```bash
curl -sS --max-time 5 -o /dev/null -D - -H 'Origin: https://rogerin.github.io' http://127.0.0.1:11434/v1/models | grep -Ei '^(HTTP/|access-control-allow-origin:)'
```

| Resultado | Próxima ação |
| --- | --- |
| HTTP 403 ou resposta sem autorização para o site | Autorize a origem no aplicativo ou use a sessão temporária abaixo. |
| HTTP 200 com `Access-Control-Allow-Origin: https://rogerin.github.io` | Teste a conexão na página. No Chrome, permita o acesso local quando solicitado. |
| Falha de conexão | Confira se o Ollama está rodando no próprio Mac e na porta escolhida. |

O Safari pode bloquear pedidos do site HTTPS para a API HTTP local mesmo depois da autorização. Nesse caso, abra a mesma página no Chrome do Mac. Para continuar no Safari, experimente o [E4B com WebGPU](https://rogerin.github.io/keycore-1bit-lab/#medicina) ou a cópia local com Ollama.

#### Autorizar a origem no aplicativo do Mac

A autorização vale para todos os projetos publicados em `https://rogerin.github.io`. Use apenas se confiar nessa origem. Para o aplicativo iniciado pelo macOS, execute no Terminal com zsh ou bash

```bash
origens="$(launchctl getenv OLLAMA_ORIGINS)"
if [[ ",$origens," != *",https://rogerin.github.io,"* ]]; then
  launchctl setenv OLLAMA_ORIGINS "${origens:+$origens,}https://rogerin.github.io"
fi
```

Encerre o aplicativo pela barra de menus e abra novamente. Repita o teste com curl. Mantenha a porta 11434. Se iniciar o serviço manualmente no Terminal, defina a variável no próprio processo. A configuração de um novo processo não altera o que já estava rodando.

#### Sessão temporária sem reiniciar o aplicativo

Se preferir manter o aplicativo como está, autorize a mesma origem apenas em um segundo processo. Use o Terminal do Mac

```bash
OLLAMA_HOST=127.0.0.1:11435 OLLAMA_ORIGINS=https://rogerin.github.io OLLAMA_NO_CLOUD=1 ollama serve
```

Mantenha o Terminal aberto e abra [Medicina na porta 11435](https://rogerin.github.io/keycore-1bit-lab/?ollama=1&porta=11435#medicina). O catálogo, o download, o carregamento e o teste usam a porta escolhida. Para economizar memória, evite carregar o mesmo modelo nas duas sessões. O atalho no painel também permite mudar a porta. A troca cancela a verificação anterior e apaga o caso, os anexos e a resposta. Pressione Ctrl+C no Terminal ao terminar e volte à porta 11434. Não é necessário expor o serviço na rede.

**Opção local.** [Baixe a cópia estática](https://rogerin.github.io/keycore-1bit-lab/KeyCore-IA-Lab.zip) e descompacte em Downloads. O pacote inclui a interface e os motores, sem pesos ou credenciais. Não é necessário instalar dependências do projeto. Com Python 3 disponível, execute no Mac

```bash
cd "$HOME/Downloads/KeyCore-IA-Lab" && python3 -m http.server 4174 --bind 127.0.0.1
```

Abra [Medicina local](http://127.0.0.1:4174/?ollama=1#medicina) e teste a conexão novamente. Encerre com Ctrl+C. O endereço 127.0.0.1 aponta sempre para a máquina que abre a página. O cache do navegador pertence à origem e pode ser diferente entre a cópia local e o Pages. Os modelos instalados no Ollama são os mesmos nas duas páginas.

Referências de configuração do [Ollama](https://docs.ollama.com/faq), [acesso local no Chrome](https://developer.chrome.com/docs/modern-web-guidance/guides/security/local-network-access?hl=pt-br) e [restrições de conteúdo misto no WebKit](https://bugs.webkit.org/show_bug.cgi?id=171934).

### Implantação em nuvem

É preciso publicar o modelo previamente no provedor e habilitar o formato Chat Completions. A página não cria recursos, não aprovisiona GPUs e não aceita contratos por você. O cadastro de um modelo no Hub não garante sua disponibilidade em inferência hospedada. O provedor pode cobrar cada requisição.

- **Hugging Face** aceita um [Inference Endpoint](https://huggingface.co/docs/inference-endpoints/en/tutorials/chat_bot) em `*.endpoints.huggingface.cloud` ou o roteador `router.huggingface.co` quando houver suporte à variante. Exemplo de endereço de implantação dedicado `https://ID.REGIAO.aws.endpoints.huggingface.cloud/v1/chat/completions`.
- **Vertex AI** exige um endpoint [compatível com OpenAI](https://cloud.google.com/vertex-ai/generative-ai/docs/migrate/openai/overview) em `aiplatform.googleapis.com`, seu domínio regional ou `*.prediction.vertexai.goog`. Use a rota da implantação que termina em `/chat/completions`. Uma rota nativa de predição precisa de um adaptador e não funciona diretamente nesta tela.

Confirme o nome servido, como `google/medgemma-2-E4B-it` ou `google/medgemma-2-26B-A4B-it`. Informe a URL HTTPS completa e, se necessário, um token temporário restrito à implantação. Não use chaves de serviço. A URL não aceita credenciais, parâmetros ou fragmentos. O endpoint precisa autorizar CORS para a origem, POST com Content-Type e Authorization, e o formato image_url com data URL para imagem. A autorização de envio é específica para cada execução. O navegador não permite contornar um bloqueio CORS. Não há troca automática de destino.

O tempo informado inclui toda a requisição. A contagem remota aparece apenas quando a API retorna `usage.completion_tokens`. Dividir esse valor pelo tempo total misturaria rede, preparação e geração. Por isso, essa tela não compara sua taxa com os tokens/s do Worker de texto.
