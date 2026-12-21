import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getModel } from './models.ts';
import { korinoMessages, sampleQuestion } from './korino.ts';
import { planReply, needsReview, reviewReply } from './korino-response.ts';

const model = getModel('qwen3-0.6b');
const france = 'Qual é a capital da França? Responda em uma palavra.';
const spain = 'E a da Espanha?';
const correction = 'Lisboa é a capital de Portugal. Qual é a capital da Espanha?';
const math = 'Quanto é 17 + 28? Responda só o número.';
const json = 'Extraia nome e idade de “Ana tem 27 anos”. Retorne apenas JSON com as chaves nome e idade.';
const access = 'Caso fictício. A catraca da academia não abre para um aluno com plano ativo. O que devo verificar?';

function conversation() {
  const history: Parameters<typeof planReply>[1] = [];
  return (question: string, raw: string, assisted = true) => {
    const plan = planReply(model, history, question, assisted);
    const result = { question, plan, pending: false, ...reviewReply(plan, raw) };
    history.push(result);
    return result;
  };
}

test('sequência reportada, com erros injetados, sem atribuir consultas e contas ao modelo', () => {
  const turn = conversation();
  const paris = turn(france, 'A capital da França é Paris.');
  assert.equal(paris.answer, 'Paris');
  assert.match(paris.source, /capitais/);
  for (const q of [spain, correction]) {
    const madrid = turn(q, 'A capital da Espanha é Lisboa.');
    assert.equal(madrid.answer, 'Madrid');
    assert.deepEqual(madrid.plan.messages, korinoMessages(model, [], 'Qual é a capital da Espanha?'));
    assert.ok(needsReview(madrid.plan));
  }
  const result = turn(math, '35');
  assert.equal(result.answer, '45');
  assert.equal(result.source, 'Calculadora local');
  const data = turn(json, '{"nome":"Ana","idade":27}');
  assert.equal(data.answer, '{"nome":"Ana","idade":27}');
  assert.equal(data.source, 'Modelo');
  const guide = turn(access, 'Vou verificar se o aluno tem o plano ativo.');
  assert.equal(guide.source, 'Roteiro local de diagnóstico');
  assert.match(guide.answer, /registro de acesso/);
  assert.doesNotMatch(guide.answer, /plano ativo/);
  assert.equal(guide.plan.messages.length, 2);
});

test('o histórico bruto conserva as mensagens e erros no controle, sem misturar modos', () => {
  const turn = conversation();
  const first = turn(france, 'A capital da França é Paris.', false);
  const second = turn(spain, 'Lisboa', false);
  assert.equal(second.answer, 'Lisboa');
  assert.deepEqual(second.plan.messages, korinoMessages(model, [
    { role: 'user', content: france }, { role: 'assistant', content: first.answer },
  ], spain));
  assert.equal(turn(math, '35', false).answer, '35');
  const switched = turn('E a da Espanha?', 'Preciso de contexto.');
  assert.equal(switched.plan.messages.length, 2);
  assert.equal(switched.answer, 'Preciso de contexto.');
  assert.equal(turn('Me explica melhor', 'Resposta', false).plan.messages.length, 2);
});

test('exercita novos países e evita usar a capital em outro contexto', () => {
  const turn = conversation();
  assert.equal(turn('Qual é a capital da Itália?', 'Milão').answer, 'Roma');
  assert.equal(turn('E de Portugal?', 'Lisbona').answer, 'Lisboa');
  assert.equal(turn('E a dos Países Baixos?', 'Haia').answer, 'Amsterdã');
  assert.equal(turn('Qual a capital do Brasil?', 'Brasília').source, 'Modelo');
  turn('Qual é a população da França?', 'Não sei.');
  assert.equal(turn(spain, 'De qual ano?').answer, 'De qual ano?');
  assert.equal(turn('Qual é a capital da Espanha e a sua população?', 'Resposta').answer, 'Resposta');
  assert.equal(turn('Qual é a capital da Espanha em JSON?', '{"a":"b"}').source, 'Modelo');
});

test('uma saída JSON só é normalizada se o conteúdo for válido, sem inventar campos', () => {
  const turn = conversation();
  const valid = '{"nome":"João","idade":32}';
  const data = turn(json.replace('Ana', 'João').replace('27','32'), '```json\n' + valid + '\n```');
  assert.equal(data.answer, valid);
  assert.equal(data.plan.messages.length, 2);
  assert.match(data.source, /formato/);
  const invalid = turn(json, '{"nome":"Ana"');
  assert.ok(invalid.warning);
  assert.equal(invalid.answer, '{"nome":"Ana"');
  assert.ok(!turn('O que faltou?', 'Algo').plan.messages.some(m => m.content === invalid.answer));
  assert.equal(turn('O que é JSON?', 'Um formato de dados.').warning, undefined);
});

test('respeita respostas úteis, interrompidas e tarefas com outra intenção', () => {
  const turn = conversation();
  const answer = 'Veja o registro e o motivo da recusa. Confira a permissão da unidade e a conexão do controlador.';
  assert.equal(turn(access, answer).answer, answer);
  assert.equal(turn(sampleQuestion, 'A) Suporte\nB) Cobrança').source, 'Modelo');
  const plan = planReply(model, [], math, true);
  assert.equal(reviewReply(plan, '').answer, '');
  const next = planReply(model, [
    { question: math, plan, answer: '35', pending: false, stopped: true },
    { question: math, plan, answer: '34', pending: true },
  ], 'Olá', true);
  assert.equal(next.messages.length, 2);
  assert.ok(!needsReview(next));
});

test('a formatação geral sinaliza ambiguidade em vez de truncar respostas', () => {
  const turn = conversation();
  assert.equal(turn('Responda em uma palavra. Está ligado?', 'A resposta é sim.').answer, 'sim');
  assert.ok(turn('Responda em uma palavra. Dê uma cor.', 'Verde ou azul.').warning);
  assert.equal(turn('Quantos dias tem uma semana? Apenas o número.', 'O resultado é 7.').answer, '7');
  assert.ok(turn('Quantos? Apenas o número.', 'De 20 a 30.').warning);
  for (let i = 0; i < 8; i++) turn('Teste ' + i, 'OK');
  assert.equal(turn('E agora?', 'OK').plan.messages.length, 10);
});
