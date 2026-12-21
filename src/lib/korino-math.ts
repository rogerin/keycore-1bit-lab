// Match the whole request. A calculation quoted in a story or a JSON task
// must not take over the conversation.
const format = '(?:(?:responda|retorne|diga|mostre|quero|pedindo):? (?:com )?)?' +
  '(?:so|somente|apenas) (?:com )?(?:o )?(?:numero|resultado|valor)(?: numerico| em algarismos)?';
const before = new RegExp('^' + format + '[:.,!?]? +');
const after = new RegExp('[:.,!? ]+' + format + '$');
const parenthetical = new RegExp(' *[(]' + format + '[)]$');
const instruction = /^(?:quanto (?:e|da|vale|faz)|qual (?:e )?o (?:resultado|valor) de|calcule|resolva)[: ]+/;

/** One integer operation. Ambiguous requests and non-integral quotients stay with the model. */
export function calculateLocal(question: string): string | undefined {
  if (question.length > 300) return;
  const request = question.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/−/g, '-').replace(/\s+/g, ' ').trim()
    .replace(/^korino[, ]+/, '').replace(/^por favor[, ]+/, '')
    .replace(/[?!.]+$/, '').replace(/,? por favor$/, '')
    .replace(before, '').replace(parenthetical, '').replace(after, '').replace(/[?!=. ]+$/, '');
  const expression = request.replace(instruction, '')
    .replace(/^(?:some|(?:qual (?:e )?a )?soma de) (-?\d+) e (-?\d+)$/, '$1 + $2');
  const match = /^(-?(?:0|[1-9]\d{0,17})) *([+*/x×÷-]|mais|menos|vezes|multiplicado por|dividido por) *(-?(?:0|[1-9]\d{0,17}))$/.exec(expression);
  if (!match) return;
  const [, left, operator, right] = match;

  // Bare compact day/month and month/year pairs could be dates.
  if (expression === request && /^\d+[/-]\d+$/.test(expression)) {
    const [a, b] = [Number(left), Number(right)];
    if ((a >= 1 && a <= 31 && b >= 1 && b <= 12) ||
        (a >= 1 && a <= 12 && right.length === 4) ||
        (left.length === 4 && b >= 1 && b <= 12)) return;
  }
  const a = BigInt(left);
  const b = BigInt(right);
  switch (operator) {
    case '+': case 'mais': return String(a + b);
    case '-': case 'menos': return String(a - b);
    case '*': case 'x': case '×': case 'vezes': case 'multiplicado por': return String(a * b);
    case '/': case '÷': case 'dividido por':
      if (b !== 0n && a % b === 0n) return String(a / b);
  }
}
