import assert from 'node:assert/strict';
import { test } from 'node:test';
import { explainContextOverflow } from './context-feedback.ts';

test('suggests a reachable slider value for 2923+256, and only offers a smaller reserve when it fits', () => {
  const reported = explainContextOverflow(2923, 256, 2048, 4096);
  assert.match(reported, /aumentar o contexto para 3\.200/);
  assert.doesNotMatch(reported, /reduzir a reserva/);
  assert.match(explainContextOverflow(2047, 256, 2048, 2048), /reduzir a reserva para 1 ou/);
  assert.doesNotMatch(explainContextOverflow(2048, 256, 2048, 2048), /reserva|aumentar o contexto/);
});

test('can suggest a larger context and smaller reserve together when both changes are needed', () => {
  assert.match(explainContextOverflow(4000, 256, 2048, 4096), /4\.096 e reduzir a reserva para 96 ou/);
  assert.doesNotMatch(explainContextOverflow(4096, 256, 2048, 4096), /aumentar|reduzir a reserva/);
});
