import assert from 'node:assert/strict';
import test from 'node:test';
import { benchmarkCases, evaluateOutput, tasks } from './tasks.ts';

test('casos cobrem o contrato de 40 exemplos sintéticos com identificadores únicos', () => {
  assert.equal(benchmarkCases.length, 40);
  assert.equal(new Set(benchmarkCases.map((item) => item.id)).size, 40);
  assert.deepEqual(Object.fromEntries(tasks.map((task) => [task.id, benchmarkCases.filter((item) => item.mode === task.id).length])), {
    chat: 8, classify: 12, extract: 12, summarize: 8,
  });
});

test('classificação resolve pagamento já feito com acesso bloqueado como suporte', () => {
  const input = tasks.find((task) => task.id === 'classify')!.example;
  assert.equal(evaluateOutput('classify', '{"categoria":"suporte"}', input).pass, true);
  const wrong = evaluateOutput('classify', '{"categoria":"cobranca"}', input);
  assert.equal(wrong.pass, false);
  assert.match(wrong.details.join(' '), /class-05/);
});

test('formato válido em entrada livre não é apresentado como acerto semântico', () => {
  const result = evaluateOutput('classify', '{"categoria":"suporte"}', 'Mensagem nova sem gabarito.');
  assert.equal(result.pass, null);
  assert.match(result.label, /revisar/);
  assert.equal(evaluateOutput('extract', '{"nome":"Pessoa inventada","interesse":null,"unidades":null,"contato":null}', 'Nova mensagem.').pass, null);
});

test('classificação rejeita categorias desconhecidas, campos extras e Markdown sem reparar a saída', () => {
  for (const output of ['{"categoria":"banana"}', '{"categoria":"suporte","certeza":1}', '```json\n{"categoria":"suporte"}\n```', 'Texto: {"categoria":"suporte"}', '[]', 'null', '{}']) {
    assert.equal(evaluateOutput('classify', output).pass, false, output);
  }
});

test('extração reconhece um gabarito correto sem depender da ordem das chaves', () => {
  const input = tasks.find((task) => task.id === 'extract')!.example;
  const output = '{"contato":"marina@example.com","unidades":2,"interesse":"demonstração do sistema","nome":"Marina"}';
  assert.equal(evaluateOutput('extract', output, input).pass, true);
});

test('extração rejeita dados inventados em campos que deveriam permanecer null', () => {
  const input = benchmarkCases.find((item) => item.id === 'extract-09')!.input;
  const result = evaluateOutput('extract', '{"nome":"Bia","interesse":"relatórios gerenciais","unidades":99,"contato":"bia@example.com"}', input);
  assert.equal(result.pass, false);
  assert.match(result.details.join(' '), /unidades: esperado null/);
});

test('extração exige todas as chaves e tipos corretos, inclusive zero como inteiro válido', () => {
  const invalid = [
    '{"nome":null,"interesse":null,"contato":null}',
    '{"nome":null,"interesse":null,"unidades":null,"contato":null,"extra":true}',
    '{"nome":{},"interesse":null,"unidades":null,"contato":null}',
    '{"nome":" ","interesse":null,"unidades":null,"contato":null}',
    '{"nome":null,"interesse":null,"unidades":"2","contato":null}',
    '{"nome":null,"interesse":null,"unidades":-1,"contato":null}',
    '{"nome":null,"interesse":null,"unidades":1.5,"contato":null}',
  ];
  for (const output of invalid) assert.equal(evaluateOutput('extract', output).pass, false, output);
  const zeroCase = benchmarkCases.find((item) => item.id === 'extract-07')!;
  assert.equal(evaluateOutput('extract', JSON.stringify(zeroCase.expected), zeroCase.input).pass, true);
});

test('resumos e chat preservam revisão humana e uma resposta vazia é falha', () => {
  const summary = benchmarkCases.find((item) => item.id === 'summary-01')!;
  const result = evaluateOutput('summarize', 'O estorno ainda aguarda confirmação.', summary.input);
  assert.equal(result.pass, null);
  assert.deepEqual(result.details, summary.rubric);
  assert.equal(evaluateOutput('chat', 'Resposta sem validação automática.').pass, null);
  assert.equal(evaluateOutput('summarize', '   ').pass, false);
});
