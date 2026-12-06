export const CONTEXT_SLIDER_STEP = 128;

export function explainContextOverflow(input: number, output: number, context: number, ceiling: number) {
  const format = (count: number) => count.toLocaleString('pt-BR');
  const required = input + output;
  const next = Math.ceil(required / CONTEXT_SLIDER_STEP) * CONTEXT_SLIDER_STEP;
  const actions: string[] = [];
  if (next <= ceiling) {
    actions.push(`aumentar o contexto para ${format(next)}`);
  } else if (ceiling > context && input < ceiling) {
    actions.push(`aumentar o contexto para ${format(ceiling)} e reduzir a reserva para ${format(ceiling - input)}`);
  }
  if (input < context) actions.push(`reduzir a reserva para ${format(context - input)}`);
  actions.push('encurtar a conversa');
  const alternatives = new Intl.ListFormat('pt-BR', { type: 'disjunction' }).format(actions);
  return `O total excede o contexto em ${format(required - context)} tokens. Você pode ${alternatives}.`;
}
