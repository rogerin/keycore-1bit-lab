// A checklist, not a reported device state. No student or access log is read.
const checklist = [
  'Procure a tentativa no registro de acesso pelo horário. Se houve recusa, veja o motivo registrado.',
  'Compare com outros alunos na mesma catraca. Se só um falhou, confira a permissão da unidade e do horário. Se vários falharam ou não há registro, confira a conexão e a última sincronização do controlador.',
  'Se persistir, envie ao suporte a unidade, a catraca, o horário e o código de erro, sem dados pessoais.',
].join('\n');

// Require an actual fault in an access scenario. A quotation in a routing or
// extraction task must still go through the requested task.
export function accessAdvice(question: string): string | undefined {
  const raw = question.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (/[{}]|\b[ab]\)|\b(?:json|xml|csv|yaml|html|sql|markdown)\b/.test(raw)) return;
  const q = raw.replace(/[^a-z0-9]+/g, ' ').trim();
  if (!/\bcatracas?\b/.test(q) || !/\b(?:alun[oa]s?|academias?|matricula|plano ativo|mensalidade)\b/.test(q)) return;
  if (/\b(?:metro|onibus|trem|estadio|boleto|cobranca|segunda via)\b/.test(q)) return;
  if (/\b(?:classifi|categori|rotul|encaminh|direcion|traduz|traduc|reescre|resum|extraia|extrair|redija|escreva|crie)/.test(q)) return;
  if (/\b(?:fila|setor|departamento|equipe|intencao|palavra|apenas|somente|formato|suporte ou|ou suporte|(?:pra|para) (?:onde|quem))\b/.test(q)) return;

  const device = q.replace(/\bcatracas?\b(?: (?:da academia|de acesso|de entrada|da unidade|eletronica|que|ainda|agora)){0,3}\b/g, 'catraca');
  const closed = /\bcatraca nao (?:(?:esta|estava|ta) )?(?:(?:me|o|a) )?(?:abre|abriu|abria|abrindo|liber\w*|funcion\w*|destrav\w*|reconhec\w*|permit\w*)\b/.test(device);
  const blocked = /\bcatraca (?:(?:esta|ficou|estava) )?(?:travou|travadas?|bloqueou|bloqueadas?|bloqueando|negou|negando|recusou|recusando)\b/.test(device);
  const denied = /\b(?:acesso|entrada|passagem) (?:foi |esta )?(?:negad[oa]|recusad[oa]|bloquead[oa]|nao liberad[oa])\b/.test(q);
  const unable = /\bnao (?:(?:consegue|conseguiu|consigo|pode) (?:entrar|passar)|passa|passou) (?:na|pela|em uma) catraca\b/.test(q);
  if (closed || blocked || denied || unable) return checklist;
}
