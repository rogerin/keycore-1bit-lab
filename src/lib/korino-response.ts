import type { ChatMessage } from '../types.ts';
import type { ModelSpec } from './models.ts';
import { accessAdvice } from './korino-access.ts';
import { capitalRequest } from './korino-capitals.ts';
import { calculateLocal } from './korino-math.ts';
import { korinoMessages } from './korino.ts';

type Format = 'json' | 'number' | 'word';
export type ReplyPlan = {
  assisted: boolean;
  messages: ChatMessage[];
  format?: Format;
  country?: ReturnType<typeof capitalRequest>;
  arithmetic?: string;
  checklist?: string;
};
type Prior = {
  plan: ReplyPlan;
  question: string;
  answer: string;
  stopped?: boolean;
  pending: boolean;
  warning?: string;
};
export type ReviewedReply = { answer: string; source: string; warning?: string };

const normalized = (q: string) => q.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function outputFormat(question: string): Format | undefined {
  const q = normalized(question).replace(/\s+/g, ' ');
  if (/\bjson\b/.test(q) && !/\b(?:o que e|explique|sem|nao (?:use|utilize)) (?:o )?json\b/.test(q)
    && /\b(?:extraia|extrair|apenas|somente|so|retorne|responda|converta|devolva|gere|em json)\b/.test(q)) return 'json';
  if (/\b(?:em|com|so|apenas|somente) (?:uma|1) (?:unica )?palavra\b/.test(q)) return 'word';
  if (/\b(?:so|apenas|somente) (?:com )?(?:o |um )?numero\b/.test(q)) return 'number';
}

const diagnostic = 'Responda com orientações ao atendente. Comece pelo registro da tentativa e o motivo da recusa. Se não houver registro, confira a comunicação do controlador. Se houver recusa, confira a permissão da unidade e do horário.';

export function planReply(spec: ModelSpec, turns: Prior[], question: string, assisted: boolean): ReplyPlan {
  const history: ChatMessage[] = [];
  let previous: ReplyPlan | undefined;
  for (const t of turns) {
    if (t.pending || t.stopped || t.warning || !t.answer.trim()) continue;
    if (t.plan.assisted !== assisted) {
      history.length = 0;
      previous = undefined;
      continue;
    }
    // Store the resolved question, not a dangling "E a da ...?".
    const prompt = t.plan.country ? 'Qual é a capital ' + t.plan.country[0] + '?' : t.question;
    history.push({ role: 'user', content: prompt }, { role: 'assistant', content: t.answer });
    previous = t.plan;
  }
  if (!assisted) return { assisted, messages: korinoMessages(spec, history, question) };

  const format = outputFormat(question);
  const country = capitalRequest(question, previous?.country);
  const arithmetic = calculateLocal(question);
  const checklist = !format ? accessAdvice(question) : undefined;
  const extraction = format === 'json' && /\b(?:extraia|extrair|converta)\b/.test(normalized(question))
    && /[“"'«].+[”"'»]|\d+ anos\b/i.test(question);
  // Keep unrelated turns and erroneous assertions out of independent tasks.
  // For ordinary dialogue retain recent completed pairs, never just an orphan assistant turn.
  const independent = country || arithmetic !== undefined || checklist || extraction;
  const context = independent ? [] : history.slice(-8);
  let effective = question;
  if (country) effective = 'Qual é a capital ' + country[0] + '?' + (format === 'word' ? ' Responda em uma palavra.' : '');
  if (checklist) effective += '\n' + diagnostic;
  return { assisted, country, format, arithmetic, checklist, messages: korinoMessages(spec, context, effective) };
}

export function needsReview(plan: ReplyPlan): boolean {
  return Boolean(plan.country || plan.arithmetic !== undefined || plan.checklist || plan.format);
}

function readJson(raw: string) {
  const only = raw.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, '$1');
  try {
    JSON.parse(only);
    // Never reserialize arbitrary numbers through floating point or change key order.
    return only;
  } catch {
    return undefined;
  }
}

export function reviewReply(plan: ReplyPlan, raw: string): ReviewedReply {
  const model = { answer: raw, source: 'Modelo' };
  if (!plan.assisted || !raw.trim()) return model;
  const corrected = (answer: string, source: string) => ({ answer, source });
  if (plan.arithmetic !== undefined) return corrected(plan.arithmetic, 'Calculadora local');
  if (plan.country) return corrected(plan.country[1], 'Referência local · capitais da UE');
  if (plan.checklist) {
    const r = normalized(raw);
    const actionable = /\b(registro|historico|log)\b/.test(r) && /motivo|codigo/.test(r)
      && /controlador|sincronizacao|conexao/.test(r) && /permissao|horario|unidade/.test(r)
      && !/vou verificar|ja verifiquei|verifiq\w* se (?:o plano|a catraca)/.test(r);
    return actionable ? { answer: raw, source: 'Modelo com orientação de diagnóstico' }
      : corrected(plan.checklist, 'Roteiro local de diagnóstico');
  }
  if (!plan.format) return model;
  const text = raw.trim().replace(/\*\*/g, '').replace(/[.!]$/, '');
  let answer: string | undefined;
  if (plan.format === 'json') answer = readJson(raw);
  if (plan.format === 'word') {
    answer = /^(?:(?:a resposta|o nome) (?:é|e) )?([\p{L}][\p{L}\p{M}'-]*)$/iu.exec(text)?.[1];
  }
  if (plan.format === 'number') {
    answer = /^(?:(?:(?:a resposta|o resultado) é |[0-9+×÷/*()., -]+=\s*))?(-?\d+(?:[.,]\d+)?)$/i.exec(text)?.[1];
  }
  if (answer === undefined) return { ...model, warning: 'O modelo não seguiu o formato pedido. Confira a saída original.' };
  return answer === raw ? model : corrected(answer, 'Modelo · formato ajustado');
}
