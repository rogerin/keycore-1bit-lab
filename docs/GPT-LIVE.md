# GPT-Live-1.2 no KeyCore IA Lab

[Abrir a seção](https://rogerin.github.io/keycore-1bit-lab/#gpt-live) · [Código do servidor](../scripts/live-server.mjs) · [Referência da API](https://developers.openai.com/api/docs/models/gpt-live-1.2)

## Testar sem credenciais

Escolha **Demonstração** e **Iniciar demo**. A sessão dura 30 segundos e usa falas de exemplo. Se houver voz local em português brasileiro, o navegador lê as respostas. A demonstração começa sem pedir acesso aos dispositivos. Experimente ligar o microfone, mostrar um objeto e trocar a câmera por uma janela. Confira com **Encerrar** se o navegador libera os dispositivos.

A mídia da demo fica na aba. Dois pares WebRTC locais permitem testar os controles e medir a rede quando o navegador permite a conexão. Se a rede bloquear essa negociação, o laboratório mantém a prévia local e informa a ausência de RTT. O valor exibido é uma simulação. As falas do roteiro são independentes da sua voz.

## Conversar com o modelo

Use um projeto de API com acesso ao GPT-Live-1.2 e saldo disponível. O uso real pode gerar cobrança. O GitHub Pages hospeda a interface. Um pequeno servidor Node.js abre a sessão com a OpenAI e mantém a chave fora do site.

1. No computador com Node.js 22 ou superior, baixe apenas [live-server.mjs](https://github.com/rogerin/keycore-1bit-lab/raw/refs/heads/main/scripts/live-server.mjs). Verifique o código e, na pasta do arquivo, execute `node live-server.mjs`. Se já tiver o repositório, use `npm run live:server` na raiz. O servidor usa apenas módulos nativos.
2. Cole a chave de projeto no **terminal** quando solicitado. A entrada fica oculta. Se `OPENAI_API_KEY` já estiver disponível no ambiente do processo, o servidor usará essa variável.
3. No mesmo computador, abra a [seção no Pages](https://rogerin.github.io/keycore-1bit-lab/#gpt-live), escolha **OpenAI** e mantenha `http://127.0.0.1:8787`. Cole somente o **token do servidor** mostrado no terminal. O token muda a cada execução padrão. A página limpa o campo ao iniciar e não salva o token em armazenamento local.
4. Selecione **Iniciar chamada** e permita o microfone e o acesso local quando solicitado. Comece falando. Se o navegador bloquear a reprodução automática, use **Ouvir áudio**.
5. Para validar a visão, escreva três palavras em um papel e mostre-o com **Câmera**. Peça a leitura, desligue o vídeo, mude uma palavra e mostre novamente. Para testar **Tela**, escolha uma janela com dados fictícios e sem segredos. Uma fonte substitui a outra na mesma sessão. O áudio da tela não é capturado.
6. Clique em **Encerrar**, aguarde o uso final e copie a transcrição se desejar. Ao sair da seção ou iniciar outra chamada, a interface descarta o texto anterior. Use Ctrl+C no terminal para desligar o servidor. Desligar apenas o servidor de sinalização não termina uma conexão WebRTC ativa.

### Quando a conexão falhar

- **O site não alcança o computador**. Confira a porta, o token e a permissão de rede local do navegador. Caso o navegador bloqueie o acesso do Pages a localhost, sirva a interface na própria máquina. Com Node.js 24, execute `npm ci --ignore-scripts --no-audit --no-fund` e `npm run dev` no repositório. Mantenha o servidor em outro terminal. Acesse [localhost](http://127.0.0.1:5173/#gpt-live).
- **iPhone ou outro aparelho**. O endereço 127.0.0.1 aponta para o próprio dispositivo. Para conectar outro equipamento, use um servidor seu com HTTPS, autenticação e origem permitida. Use apenas servidores de confiança. O navegador pode não oferecer captura de tela. Nesse caso, use o computador para este teste.
- **Microfone ou câmera recusados**. Confira as permissões do site. Recusar câmera ou tela mantém o áudio. O vídeo depende de negociação WebRTC compatível com H.264. Evite compartilhar texto pequeno ou em movimento.
- **Erro após iniciar**. Confira o projeto, o acesso ao modelo e os limites da API. Não há repetição automática do pedido de criação. Se a conexão cair, confira o consumo no painel da OpenAI antes de repetir.

## Como ler os números

| Medida | Origem |
|---|---|
| Duração | Relógio monotônico após `session.started`. Cada `session.usage.updated` substitui o acumulado. O encerramento usa `session.closed.usage.seconds` quando disponível. |
| Latência (RTT) | `currentRoundTripTime` do par ICE selecionado, em milissegundos. A demo local pode medir 0 ms. Sem amostra, aparecem três pontos. |
| Intervalo de fala | Diferença estimada entre o fim da fala do usuário e o início da fala do assistente na linha do tempo da transcrição. Omitido em falas sobrepostas. Não mede o instante exato de reprodução no alto-falante. |
| Tempo com vídeo | Soma dos períodos de câmera ou tela ativa, medida no navegador após a troca de trilha. |
| Custo | Estimativa em USD. Confira o faturamento na conta de API. |

Tarifas verificadas em 18/12/2026 no [guia de custos](https://developers.openai.com/api/docs/guides/voice-latency-cost?api=live). O WebRTC padrão cobra 15 segundos iniciais creditados na duração. A PoC não configura espera em standby. Silenciar o microfone mantém a sessão ativa.

```text
USD = (5 × max(15, segundos ativos) + 2 × segundos de vídeo) / 6000
```

Exemplo com dois minutos ativos e um minuto de vídeo. O áudio custa US$ 0,10 e o vídeo acrescenta US$ 0,02. Total estimado de US$ 0,12. Se a sessão for criada e a resposta for perdida antes de chegar ao navegador, o painel pode desconhecer uma cobrança. Ferramentas e outros modelos não entram no cálculo.

## Arquitetura e segurança

- O navegador negocia áudio, vídeo de envio e canal de dados `oai-events` na mesma oferta. O servidor recebe apenas `{sdp}` em `POST /session` com token Bearer e troca a oferta em `POST https://api.openai.com/v1/live/sessions`. A resposta ao navegador contém apenas o SDP. O servidor fixa modelo, voz Bossa, delegação ao cliente e `store: false`. A PoC informa quando uma solicitação exigiria um serviço externo. Não há ferramentas de negócio.
- A mídia da sessão real vai do navegador à OpenAI. O servidor de sinalização não grava mídia, SDP ou transcrições. A opção de armazenamento desativada não garante retenção zero pelo provedor. Nunca coloque a chave no código, em variável `VITE_*`, na URL ou no Pages.
- O cliente organiza deltas por interlocutor e tempo da mídia. Envia `session.close` e espera até 15 s pelo uso final, já com o microfone desabilitado e o vídeo parado. Sair abruptamente da página pode impedir a confirmação.
- A configuração padrão escuta somente no endereço local, autoriza o Pages e as origens de desenvolvimento nas portas 5173 e 4173, exige token e limita a seis tentativas autenticadas por minuto. Para outros ambientes use `LIVE_HOST`, `LIVE_PORT`, `LIVE_TOKEN` e `LIVE_ORIGINS` (origens separadas por vírgula, sem barra final). Selecione um token aleatório de 32 a 128 caracteres alfanuméricos, hífen ou sublinhado. Um serviço compartilhado precisa de autenticação por usuário, cotas e acompanhamento de gastos. Mantenha o servidor privado.

## Validação

`npm test` executa os testes do laboratório e do servidor com a API simulada. `npm run build` valida tipos e produz o pacote estático. Para testar o fluxo real, siga os passos acima com um projeto autorizado. Valide áudio em ambas as direções, interrupções, transcrição, desligamento do vídeo pelo navegador, mudança de área e encerramento com uso final.

[WebRTC](https://developers.openai.com/api/docs/guides/voice-webrtc?api=live) · [Transcrição e eventos](https://developers.openai.com/api/docs/guides/live-conversations) · [Delegação](https://developers.openai.com/api/docs/guides/live-delegation)
