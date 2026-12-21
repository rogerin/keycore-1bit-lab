import type { ChatMessage } from '../types.ts';
import type { ModelSpec } from './models.ts';

// The guided conversation is an authored example. It is never a model response,
// a training sample, an inference metric or part of the live chat history.
export const tour = [
  {
    title: 'IA no navegador', event: 'session.opened',
    question: 'Korino, se eu desligar o Wi-Fi, você ainda responde?',
    answer: 'Sim, com o modelo já carregado nesta aba. Bora testar? Abra “Modelo local”, clique em “Baixar e carregar” e espere ficar pronto. Aí desligue o Wi-Fi e me faça uma pergunta nova.',
  },
  {
    title: 'Processamento local', event: 'model.explaining',
    question: 'Peraí, quem faz as contas se a internet tá desligada?',
    answer: 'A GPU do seu aparelho. O navegador usa a WebGPU pra acessar essa placa. O modelo lê sua pergunta em pedacinhos, os tokens, e vai gerando a resposta um por vez.',
  },
  {
    title: 'Privacidade', event: 'check.running',
    question: 'E o que eu escrevo vai pra onde?',
    answer: 'Nesta conversa local, fica na aba. O navegador baixa os arquivos do modelo pela internet e processa a mensagem no seu aparelho. Quer testar com um atendimento fictício?',
  },
  {
    title: 'Um teste de atendimento', event: 'idea.exploring',
    question: 'Chegou essa na academia. “Já paguei e a catraca não liberou.” Pra quem eu mando?',
    answer: 'Eu mandaria pro suporte. A pista é “já paguei”. O que falta é liberar a entrada. Agora me pede a segunda via do boleto.',
  },
  {
    title: 'Mudança de intenção', event: 'input.needed',
    question: '“Preciso da segunda via do boleto.” E agora?',
    answer: 'Agora é cobrança. Viu como o pedido mudou? Dá pra usar essas duas frases pra conferir se o modelo entende a intenção ou se ele só viu uma palavra sobre dinheiro.',
  },
  {
    title: 'Velocidade e acerto', event: 'work.accelerating',
    question: 'Fechou. Como a gente escolhe o modelo mais rápido?',
    answer: 'Meu lado de piloto quer olhar o cronômetro. Mas primeiro eu confiro se ele acertou as duas filas. Aí eu comparo o tempo até o primeiro token e os tokens por segundo, no mesmo aparelho.',
  },
] as const;

export const sampleQuestion = [
  'A) Já paguei e a catraca não liberou.',
  'B) Preciso da segunda via do boleto.',
  'Responda em duas linhas, uma por caso, usando apenas A) e B) com a categoria suporte ou cobrança.',
].join('\n');

const notes: [RegExp, string][] = [
  [/catraca|boleto|classific|cobranca|suporte|academia/, 'Regra de triagem da academia: falhas de acesso, inclusive depois de um pagamento, vão para suporte. Pedidos de documentos financeiros vão para cobrança. Considere o que a pessoa precisa resolver agora.'],
  [/internet|wi[ -]?fi|rede|nuvem|privac|offline|cache|fechar|servidor|dados|conex|mensage|envia|sai do|escrevo/, 'O primeiro carregamento precisa de internet. Com o modelo pronto, respondo na mesma aba sem internet. Se fechar a aba e apagar o cache, é preciso baixar de novo. As mensagens ficam neste aparelho.'],
  [/veloc|rapid|token|latencia|ttft|desempenho|segundo|medir|compar/, 'Token é um fragmento de texto. TTFT mede a espera pelo primeiro token. Tokens/s medem a geração. Compare acertos e tempo com a mesma entrada e aparelho. Sem velocidade garantida.'],
  [/memoria|\bram\b|espaco|peso|quantiz|bit|tamanho/, 'Quantização compacta pesos. O tamanho baixado não mede a memória de execução. O contexto e os cálculos também ocupam memória.'],
  [/webgpu|gpu|placa|funciona|navegador|browser|chrome|safari/, 'WebGPU dá acesso à GPU. Um Web Worker executa a geração fora da interface. Compatibilidade e memória variam. O modelo gera um token por vez.'],
  [/baix|carreg|comec|test|instal|escolh|modelo|qwen|bonsai/, 'Em Modelo local, selecione o modelo e use Baixar e carregar. Teste uma pergunta curta. Modelos pequenos podem errar em português.'],
];

export function korinoMessages(spec: ModelSpec, history: ChatMessage[], question: string): ChatMessage[] {
  const normalized = question.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const facts = notes.filter(([test]) => test.test(normalized)).slice(0, 2).map(([, fact]) => fact);
  const prompt = [
    'Você é Korino, assistente da KeyCore Tech Hub. Fale em português do Brasil, em primeira pessoa. Seja breve, curioso e bem-humorado.',
    `No KeyCore IA Lab, rodo localmente no navegador com WebGPU. Modelo atual: ${spec.name}, ${spec.quantizationLabel}, download estimado de ${spec.downloadMB} MB.`,
    ...facts,
    'Não invente medições, ações nem acessos. Se faltar informação, pergunte.',
  ].join('\n');
  return [{ role: 'system', content: prompt }, ...history, { role: 'user', content: question.trim() }];
}
