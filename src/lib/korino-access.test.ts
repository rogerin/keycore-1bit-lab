import assert from 'node:assert/strict';
import { test } from 'node:test';
import { accessAdvice } from './korino-access.ts';
import { sampleQuestion } from './korino.ts';

test('orienta a investigação a partir da falha e preserva as premissas', () => {
  const answer = accessAdvice('Caso fictício de catraca que não abria para um aluno com plano ativo. O que fazer?');
  assert.ok(answer);
  assert.match(answer, /registro de acesso.*motivo/);
  assert.match(answer, /outros alunos.*permissão.*sincronização do controlador/);
  assert.match(answer, /suporte.*unidade.*horário.*código de erro.*sem dados pessoais/);
  assert.doesNotMatch(answer, /plano|aberta|fechada|libere|desbloqueie|causa é|já verifiquei/i);
});

test('aceita variações de falha sem copiar identificadores do aluno', () => {
  for (const question of [
    'Um aluno tem plano ativo, mas a catraca não abre. O que verificar primeiro?',
    'A aluna 12345 não consegue passar pela catraca. Como investigar?',
    'Catraca da academia não está liberando o acesso. E agora?',
    'O aluno pagou e a catraca travou.',
    'A catraca está bloqueando o aluno, o que fazer?',
    'Aluno com plano ativo não passa na catraca.',
    'ACESSO NEGADO NA CATRACA PARA ALUNO COM PLANO ATIVO',
    'Minha matrícula está em dia e a catraca não me reconhece. Como resolver?',
  ]) {
    const answer = accessAdvice(question);
    assert.ok(answer, question);
    assert.doesNotMatch(answer, /12345/);
  }
});

test('não substitui classificação, transformação de texto ou outros assuntos', () => {
  for (const question of [
    sampleQuestion,
    'Aluno com plano ativo, catraca não abre. Classifique em suporte ou financeiro.',
    'Catraca não abriu para um aluno. É financeiro ou suporte?',
    'Para quem mando o aluno se a catraca não abrir?',
    'Qual equipe cuida de um aluno com o acesso negado na catraca?',
    'Extraia em JSON: a catraca não abriu para a aluna Ana.',
    'Traduza “a catraca não abre para o aluno” para o inglês.',
    'O aluno passou na catraca e quer saber como renovar o plano ativo.',
    'A catraca está funcionando, mas o aluno não abre o app.',
    'Aluno com passe livre, a catraca do ônibus não abriu.',
    'Catraca não abre. E agora?',
    'O aluno tem plano ativo e a catraca abriu.',
    'Quanto é 17 + 28?',
  ]) assert.equal(accessAdvice(question), undefined, question);
});
