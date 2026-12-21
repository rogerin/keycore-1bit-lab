import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculateLocal } from './korino-math.ts';

test('retorna só o número solicitado, com instruções antes ou depois da soma', () => {
  for (const request of [
    'Quanto é 17 + 28? Responda só o número.',
    '17 + 28, só o número',
    '17 + 28, pedindo só o número',
    '17 + 28 (só o número)',
    'Quanto é 17 + 28? Responda: só o número.',
    '17+28=?',
    'Korino, responda apenas com o número: quanto dá 17 mais 28?',
    'Qual é a soma de 17 e 28? Só o resultado.',
    'Some 17 e 28. Responda com apenas o número.',
  ]) assert.equal(calculateLocal(request), '45', request);
});

test('calcula com inteiros exatos, inclusive acima do limite seguro de Number', () => {
  for (const [request, answer] of [
    ['123+9', '132'], ['Quanto é 12-7?', '5'], ['7 menos 10', '-3'],
    ['-6 × 7', '-42'], ['8 x 9', '72'], ['42 dividido por 7', '6'],
    ['Calcule: 8/2', '4'], ['0 ÷ 4', '0'], ['8 vezes -3', '-24'],
    ['9007199254740993 + 2', '9007199254740995'],
  ]) assert.equal(calculateLocal(request), answer, request);
});

test('preserva o fluxo normal para datas, textos, instruções incompatíveis e cálculos não suportados', () => {
  for (const request of [
    '12/6', '2026-12', '12/2026', '21/12/2026', '2026-12-21', '01/02',
    'Ana tem 27 anos', '{"soma":"17 + 28"}', '17+28 em JSON',
    'Tenho 17 + 28 reais', 'Explique 17 + 28', '17 + 28 e 4 + 5?',
    '17 + 28? E a capital da Espanha?', '17+28; alert(1)', '17+28 = 35?',
    '1/0', '1 ÷ 3', '2,5 + 3', '2 + 3 * 4', '1'.repeat(300) + '+1',
  ]) assert.equal(calculateLocal(request), undefined, request);
});
