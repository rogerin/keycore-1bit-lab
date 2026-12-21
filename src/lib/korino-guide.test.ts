import assert from 'node:assert/strict';
import { test } from 'node:test';
import { guideReply, suggestions } from './korino-guide.ts';

test('as 18 sugestões abrem respostas da área e usam gestos sem confirmação', () => {
  const topics = {
    texto: ['modelo', 'webgpu', 'velocidade'],
    imagem: ['foto', 'detectar', 'confianca'],
    video: ['video', 'quadros', 'audio'],
    medicina: ['consulta', 'medgemma', 'ficticio'],
    'gpt-live': ['live', 'chamada', 'tela'],
    korino: ['korino', 'offline', 'triagem'],
  };
  const events = new Set(['session.opened', 'model.explaining', 'idea.exploring', 'work.accelerating',
    'input.needed', 'prototype.building', 'check.running', 'support.comfort']);
  for (const [area, expected] of Object.entries(topics)) {
    const answers = suggestions(area).map(q => guideReply(q, area));
    assert.deepEqual(answers.map(a => a.topic), expected, area);
    for (const answer of answers) {
      assert.ok(events.has(answer.event));
      assert.ok(answer.text.length > 0 && answer.text.length <= 240);
    }
  }
  assert.deepEqual(suggestions('desconhecida'), suggestions('texto'));
});

test('o Guia distingue respostas prontas, modelo carregado, cache e conversa livre', () => {
  assert.match(guideReply('Quem é você?', 'korino').text, /respostas prontas/);
  assert.match(guideReply('Oi Korino!', 'texto').text, /Opa/);
  assert.match(guideReply('Dá pra ficar sem Wi-Fi?', 'korino').text, /mesma aba/);
  assert.match(guideReply('E se eu apagar o cache?', 'texto').text, /precisa de internet/);
  assert.match(guideReply('O que são TOKENS?', 'texto').text, /pedaço de texto/);
  assert.equal(guideReply('Me conta uma piada', 'korino').event, 'work.accelerating');
  const outside = guideReply('Quem é o autor de Dom Casmurro?', 'korino');
  assert.equal(outside.topic, 'limite');
  assert.match(outside.text, /Modelo local/);
});

test('privacidade depende da área e o Guia não reproduz dados do usuário', () => {
  const question = 'Meus dados ficam aqui? contato-ficticio@example.com';
  assert.match(guideReply(question, 'texto').text, /no aparelho/);
  assert.match(guideReply(question, 'video').text, /CPU/);
  assert.match(guideReply(question, 'gpt-live').text, /OpenAI.*envia/);
  assert.match(guideReply(question, 'medicina').text, /nuvem.*fictícios/);
  assert.doesNotMatch(guideReply(question, 'korino').text, /example.com/);
  assert.match(guideReply('Tenho dados de um paciente real', 'medicina').text, /casos fictícios/);
});

test('a demonstração acompanha a mudança de assunto sem guardar a conversa', () => {
  const demo = guideReply('Me mostra uma demonstração', 'korino');
  assert.match(demo.text, /catraca/);
  const first = guideReply('Já paguei e a catraca travou', 'korino');
  assert.match(first.text, /suporte/);
  assert.match(guideReply('E depois?', 'korino', first.topic).text, /cobrança/);
  assert.match(guideReply('Segunda via do boleto', 'korino').text, /cobrança/);
  assert.equal(guideReply('E depois?', 'korino').topic, 'limite');
});

test('pedidos diretos disparam gestos sem desviar perguntas técnicas', () => {
  assert.equal(guideReply('Korino, acena pra mim!', 'texto').event, 'session.opened');
  assert.equal(guideReply('Me dá um abraço', 'imagem').event, 'support.comfort');
  assert.equal(guideReply('Ativa o turbo!', 'korino').event, 'work.accelerating');
  assert.equal(guideReply('Tira um cochilo', 'korino').event, 'session.sleep');
  assert.notEqual(guideReply('O modo turbo da GPU acelera o modelo?', 'texto').topic, 'turbo');
});
