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

test('classificação mantém o escore estrito e avalia o mesmo conteúdo após remover apenas os marcadores', () => {
  const { input, expected } = benchmarkCases.find(item => item.id === 'class-05')!;
  const json = JSON.stringify(expected);
  const direct = evaluateOutput('classify', json, input);
  assert.equal(direct.pass, true);
  assert.equal(direct.normalized?.transformation, 'none');
  assert.equal(direct.normalized?.pass, true);
  assert.deepEqual(direct.normalized?.value, expected);

  const blocks = [
    ['```json', json, '```'].join('\n'),
    ['', '```JSON  ', json, '``` ', ''].join('\r\n'),
    ['```', json, '```'].join('\n'),
  ];
  for (const output of blocks) {
    const result = evaluateOutput('classify', output, input);
    assert.equal(result.pass, false);
    assert.equal(result.normalized?.transformation, 'remove_outer_code_fence');
    assert.equal(result.normalized?.pass, true);
    assert.deepEqual(result.normalized?.value, expected);
  }
});

test('extração distingue formato válido, divergência de conteúdo e dados livres sem gabarito', () => {
  const { input, expected } = benchmarkCases.find(item => item.id === 'extract-07')!;
  const fenced = (value: unknown) => ['```json', JSON.stringify(value), '```'].join('\n');
  assert.equal(evaluateOutput('extract', fenced(expected), input).normalized?.pass, true);
  const wrong = { ...expected, unidades: 17 };
  const mismatch = evaluateOutput('extract', fenced(wrong), input);
  assert.equal(mismatch.normalized?.pass, false);
  assert.deepEqual(mismatch.normalized?.value, wrong);
  assert.match(mismatch.normalized!.details.join(' '), /unidades/);
  const free = evaluateOutput('extract', fenced(expected), 'Texto sem gabarito');
  assert.equal(free.normalized?.pass, null);
  assert.deepEqual(free.normalized?.value, expected);
  for (const invalid of [{}, { ...expected, unidades: '0' }]) {
    const result = evaluateOutput('extract', fenced(invalid), input);
    assert.equal(result.normalized?.pass, false);
    assert.equal(result.normalized?.value, undefined);
  }
});

test('prosa, múltiplos blocos e conteúdo inválido continuam rejeitados', () => {
  const { input, expected } = benchmarkCases.find(item => item.id === 'class-05')!;
  const json = JSON.stringify(expected);
  const block = ['```json', json, '```'].join('\n');
  for (const output of ['Aqui está\n' + block, block + '\nFim', block + '\n' + block, block.replace('json', 'javascript'), block.slice(0, -3), json + '\n' + json]) {
    const result = evaluateOutput('classify', output, input);
    assert.equal(result.normalized?.transformation, 'none', output);
    assert.equal(result.normalized?.pass, false);
    assert.equal(result.normalized?.value, undefined);
  }
  for (const body of ['{"categoria":"suporte",}', '{"categoria":"banana"}', json + '\nComentário', '[]']) {
    const result = evaluateOutput('classify', ['```json', body, '```'].join('\n'), input);
    assert.equal(result.normalized?.pass, false);
    assert.equal(result.normalized?.value, undefined);
  }
  assert.equal(evaluateOutput('chat', block).normalized, undefined);
  assert.equal(evaluateOutput('summarize', block).normalized, undefined);
});
