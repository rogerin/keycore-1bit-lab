// The guide only matches the question, the active area and an optional topic.
// It never reads the screen, runs inference or sends data to a service.
const prompts = {
  texto: ['Qual modelo escolher?', 'O que é WebGPU?', 'Como medir a velocidade?'],
  imagem: ['Como testar uma foto?', 'Detectar ou classificar?', 'Não apareceu nada!'],
  video: ['Qual vídeo posso usar?', 'Quantos quadros?', 'E o áudio?'],
  medicina: ['Como testar o MedGemma?', 'E4B ou 26B?', 'Posso usar um caso real?'],
  'gpt-live': ['Como iniciar a demo?', 'A chamada é local?', 'Como compartilhar a tela?'],
  korino: ['Quem é o Korino?', 'Funciona sem Wi-Fi?', 'Catraca ou boleto?'],
};

export function suggestions(area: string): string[] {
  return [...(Object.hasOwn(prompts, area) ? prompts[area as keyof typeof prompts] : prompts.texto)];
}

type Event = 'session.opened' | 'model.explaining' | 'idea.exploring' | 'work.accelerating'
  | 'input.needed' | 'prototype.building' | 'check.running' | 'support.comfort' | 'session.sleep';

function reply(topic: string, text: string, event: Event = 'model.explaining') {
  return { topic, text, event };
}

export function guideReply(question: string, area: string, previousTopic?: string) {
  const q = question.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim();
  const next = /^(e )?(depois|agora|como|por que|sim|bora|quero|me mostra|mais um exemplo)$/.test(q);
  const demo = /\b(demo|demonstracao|simulacao|exemplo|testar|comecar|inicio|ajuda)\b/.test(q);
  const privacy = /privac|dados|mensage|envia|sai do|sai da|nuvem|servidor|vai pra onde|vai para onde/.test(q);
  const offline = /wi ?fi|offline|internet|sem rede|sem conexao/.test(q);

  // Short, explicit requests can trigger a gesture. Never interpret arbitrary text as an action.
  const request = q.replace(/^(?:oi )?korino /, '').replace(/ (?:korino|por favor)$/, '');
  if (/^(acena|acene|da (um )?(oi|tchau|tchauzinho))(( pra| para) mim)?$/.test(request))
    return reply('aceno', 'Opa! Tô aqui no cantinho. Qual ideia a gente vai testar hoje?', 'session.opened');
  if (/^(me (da|manda) (um )?abraco|me abraca|(um )?abraco)$/.test(request))
    return reply('abraco', 'Abraço daqui de Recife! Quando quiser, a gente continua.', 'support.comfort');
  if (/^((ativa |liga )?(o )?(modo )?turbo|acelera|vai de 0 a 100)$/.test(request))
    return reply('turbo', 'De 0 a 100! O lápis ainda tá quente e eu já quero testar a ideia.', 'work.accelerating');
  if (/^(dorme|dorme um pouco|descansa|tira (um )?cochilo|cochilo)$/.test(request))
    return reply('cochilo', 'Uma paradinha nos boxes… Já volto!', 'session.sleep');

  if (/quem (e |eh )?(o )?(korino|voce|vc|tu)\b|se apresente|seu nome|o que voce faz|como voce funciona/.test(q))
    return reply('korino', 'Sou o Korino, mascote da KeyCore Tech Hub. No Guia, uso respostas prontas sobre o laboratório. Em “Modelo local”, você pode comparar a saída do modelo com a resposta que passou pelo apoio local.', 'session.opened');
  if (/^(oi+|ola|opa|e ai|bom dia|boa tarde|boa noite|fala|salve)( korino)?( tudo bem)?$/.test(q))
    return reply('oi', `Opa! Sou o Korino. Bora explorar o laboratório? Uma boa pergunta pra começar é “${suggestions(area)[0]}”`, 'session.opened');

  if (area === 'medicina') {
    if (/real|paciente|diagnost|sintoma|receita|remedio|tratamento|dosagem/.test(q))
      return reply('ficticio', 'Use só casos fictícios e imagens sintéticas. Clique em “Usar exemplo” para começar. Este teste não serve para decidir um diagnóstico ou tratamento.', 'support.comfort');
    if (privacy || offline || /local|ambiente|ollama/.test(q))
      return reply('ambiente', 'LiteRT-LM roda no navegador e Ollama roda no computador. Hugging Face e Vertex AI enviam o caso à nuvem com sua autorização. Use só dados fictícios.', 'check.running');
    if (/e4b|26b|modelo/.test(q))
      return reply('medgemma', 'O E4B aceita texto e imagem sintética no navegador. O 26B MoE trabalha com texto e exige Ollama ou uma implantação na nuvem. Eu começaria pelo E4B.');
    if (demo || /medgemma|consulta/.test(q))
      return reply('consulta', 'Escolha E4B e “Neste navegador”. Carregue o modelo, clique em “Usar exemplo” e selecione “Revisar o registro”. Veja se ele aponta o que falta sem inventar detalhes.', 'idea.exploring');
  }
  if (area === 'gpt-live') {
    if (privacy || offline || /local|openai|custo|cobranca/.test(q))
      return reply('chamada', 'A demonstração usa falas prontas e a mídia fica na aba. No modo OpenAI, a chamada exige internet, envia o áudio e a mídia compartilhada ao serviço e usa créditos da API.', 'check.running');
    if (/tela|camera|compartilhar/.test(q))
      return reply('tela', 'Inicie a demo num navegador de computador compatível e clique em “Tela”. Escolha uma janela de teste sem conteúdo pessoal. Você pode encerrar o compartilhamento a qualquer hora.', 'prototype.building');
    if (demo || /live|chamada|voz/.test(q))
      return reply('live', 'Escolha “Demonstração” e clique em “Iniciar demo”. Em 30 segundos, dá pra acompanhar a transcrição e testar os controles. As falas seguem um roteiro.', 'idea.exploring');
  }
  if (area === 'imagem' || area === 'video') {
    if (privacy || /webgpu|\bgpu\b|\bcpu\b/.test(q))
      return reply('visao', 'A análise de visão roda na CPU do aparelho. O navegador baixa os arquivos do modelo no primeiro uso. Sua foto ou vídeo fica no aparelho.', 'check.running');
    if (area === 'video') {
      if (/audio|som|movimento|fala/.test(q))
        return reply('audio', 'Aqui o modelo vê fotos tiradas do vídeo em intervalos regulares. O áudio e o movimento ficam de fora. Uma cena rápida pode escapar entre dois quadros.');
      if (/quadro|frame|amostra/.test(q))
        return reply('quadros', 'Você escolhe de 1 a 8 quadros. Bora comparar o mesmo vídeo com 2 e depois com 8? Procure um objeto que apareça só por um instante.', 'idea.exploring');
      if (demo || /video|formato|arquivo|tamanho/.test(q))
        return reply('video', 'Tente um MP4 curto, de até 2 minutos e 100 MiB. Selecione o arquivo, escolha os quadros e clique em “Analisar vídeo”.', 'prototype.building');
    }
    if (/nada|nao (achou|encontrou|detectou)|confianca|limiar/.test(q))
      return reply('confianca', 'Tente reduzir um pouco a “Confiança mínima” do YOLOS Tiny e repita a análise. Confira as caixas com cuidado, porque podem aparecer falsos positivos.', 'check.running');
    if (/detec|classific|yolos|resnet|modelo/.test(q))
      return reply('detectar', 'YOLOS Tiny indica onde estão os objetos com caixas. ResNet-18 sugere três classes para a cena inteira. Eu testaria os dois com a mesma foto de uma bicicleta.');
    if (demo || /foto|imagem|arquivo|formato|tamanho/.test(q))
      return reply('foto', 'Escolha uma foto JPEG, PNG ou WebP de até 12 MiB. Selecione YOLOS Tiny e clique em “Analisar imagem”. Bora ver se ele encontra a bicicleta?', 'prototype.building');
  }

  if (/\bpoc\b|laboratorio|ia local|ia no navegador|como funciona (aqui|esse site)/.test(q) && !privacy && !offline)
    return reply('lab', 'Aqui dá pra testar IA no navegador. Na área Texto, baixe um modelo e mande uma pergunta. Seu aparelho calcula a resposta e você vê quanto tempo o primeiro token levou pra aparecer.');
  if (/catraca|boleto|segunda via|ja paguei/.test(q) || (next && previousTopic === 'triagem')) {
    if (/catraca|ja paguei/.test(q) && !/boleto|segunda via/.test(q))
      return reply('catraca', 'Já pagou e a catraca travou? Eu mandaria pro suporte. A pessoa precisa entrar na academia. E se o pedido fosse uma segunda via do boleto?', 'input.needed');
    if (!/catraca|ja paguei/.test(q))
      return reply('boleto', 'Pedir a segunda via do boleto é cobrança. A pista é o documento que a pessoa quer receber. Até eu tiro o pé do acelerador pra ler o pedido inteiro.', 'idea.exploring');
    return reply('triagem', 'Catraca bloqueada depois do pagamento vai pro suporte. Segunda via do boleto vai pra cobrança. A pista é o que a pessoa precisa resolver agora.', 'idea.exploring');
  }
  if (next && previousTopic === 'catraca')
    return reply('boleto', 'Nesse segundo caso, cobrança! O pedido é emitir um documento. No primeiro, era liberar o acesso.', 'idea.exploring');
  if (privacy)
    return reply('privacidade', 'O Guia usa respostas prontas nesta aba. No “Modelo local”, o navegador baixa os arquivos e processa suas mensagens no aparelho. Eu não leio o conteúdo de outras áreas.', 'check.running');
  if (/cache|fechar|apagar|baixar de novo/.test(q))
    return reply('cache', 'O navegador pode reutilizar os arquivos em cache. Se eles forem apagados, o próximo carregamento precisa de internet. O histórico da conversa é separado desses arquivos.');
  if (offline || (next && previousTopic === 'offline'))
    return reply('offline', 'Com a página aberta, o Guia funciona sem Wi-Fi. Para testar o “Modelo local”, baixe e carregue o modelo com internet. Depois desligue o Wi-Fi e faça outra pergunta na mesma aba.', 'check.running');
  if (/web ?gpu|\bgpu\b|placa de video|quem faz as contas/.test(q))
    return reply('webgpu', 'WebGPU permite ao navegador usar a GPU do aparelho para calcular as respostas. Se o modelo não carregar, confira a aceleração de hardware e a compatibilidade do navegador.');
  if (/piada|brincadeira|corrida|voce e rapido|voce corre/.test(q))
    return reply('piada', 'Fui apostar corrida com o Wi-Fi. Ele caiu na largada e eu segui correndo. Ainda bem que eu já tinha carregado o modelo!', 'work.accelerating');
  if (/veloc|rapid|desempenho|latencia|ttft|por segundo|tokens s|comparar/.test(q))
    return reply('velocidade', 'Eu adoro acelerar, mas confiro o acerto primeiro. Teste a mesma pergunta no mesmo aparelho. TTFT é a espera pelo primeiro token. Tokens por segundo mostram o ritmo da resposta.', 'work.accelerating');
  if (/token|contexto/.test(q))
    return reply('tokens', 'Token é um pedaço de texto, às vezes só parte de uma palavra. As instruções, o histórico, a pergunta e a resposta dividem o espaço disponível, chamado contexto.');
  if (area === 'texto' && /qual modelo|escolh|qwen|bonsai/.test(q))
    return reply('modelo', 'Eu começaria com Qwen3 0.6B para conversar em português. Clique em “Baixar e carregar” no cartão dele. Depois repita a pergunta com o Bonsai 1.7B e compare os acertos.', 'idea.exploring');
  if (/modelo|qwen|bonsai|baixar|carregar|conversar|pergunta livre/.test(q))
    return reply('modelo', 'Eu começaria pelo Qwen3 0.6B para conversar em português. Neste chat, escolha “Modelo local”, selecione o modelo e clique em “Baixar e carregar”. Quando ficar pronto, mande uma pergunta.', 'prototype.building');
  if (demo || /mostra|simule|simular|categoria|academia/.test(q) || (next && previousTopic === 'korino'))
    return reply('triagem', 'Bora brincar de atendimento? “Já paguei e a catraca não abriu.” Eu escolheria suporte, porque falta liberar a entrada. Agora me peça a segunda via do boleto.', 'idea.exploring');
  return reply('limite', 'No Guia, tenho respostas prontas sobre o laboratório. Pra conversar sobre outro assunto, escolha “Modelo local” aqui no chat e carregue um modelo.', 'input.needed');
}
