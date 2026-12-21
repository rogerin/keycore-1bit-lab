// Local reference, independent from the model. EU, "EU Member States",
// Publications Office, https://op.europa.eu/o/opportal-service/download-handler?format=pdf&identifier=7eee7159-da2b-11f0-8da2-01aa75ed71a1&language=en&part=&productionSystem=cellar#page=63
// Names localized for Portuguese. No web requests at inference time.
const countries = [
  ['da Alemanha', 'Berlim'], ['da Áustria', 'Viena'], ['da Bélgica', 'Bruxelas'],
  ['da Bulgária', 'Sófia'], ['da Chéquia', 'Praga'], ['de Chipre', 'Nicósia'],
  ['da Croácia', 'Zagreb'], ['da Dinamarca', 'Copenhague'], ['da Eslováquia', 'Bratislava'],
  ['da Eslovênia', 'Liubliana'], ['da Espanha', 'Madrid'], ['da Estônia', 'Tallinn'],
  ['da Finlândia', 'Helsinque'], ['da França', 'Paris'], ['da Grécia', 'Atenas'],
  ['da Hungria', 'Budapeste'], ['da Irlanda', 'Dublin'], ['da Itália', 'Roma'],
  ['da Letônia', 'Riga'], ['da Lituânia', 'Vilnius'], ['de Luxemburgo', 'Luxemburgo'],
  ['de Malta', 'Valeta'], ['dos Países Baixos', 'Amsterdã'], ['da Polônia', 'Varsóvia'],
  ['de Portugal', 'Lisboa'], ['da Romênia', 'Bucareste'], ['da Suécia', 'Estocolmo'],
] as const;

type Country = typeof countries[number];
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const byName = new Map<string, Country>(countries.map(row => [fold(row[0].split(' ').slice(1).join(' ')), row]));

// Resolve a short follow-up only if the last accepted user turn concerned a capital.
// Never infer the country from an assistant's answer or a quoted correction.
export function capitalRequest(question: string, previous?: Country): Country | undefined {
  if (question.length > 350) return;
  const q = fold(question).replace(/\s+/g, ' ').trim()
    .replace(/^(?:korino[, ]+|por favor[, ]+)/, '')
    .replace(/[?.!]+$/, '')
    .replace(/[?.!, ]+(?:(?:responda|diga|retorne) )?(?:(?:somente|so|apenas) )?(?:(?:em|com) )?(?:uma palavra|uma unica palavra|o nome)$/, '')
    .replace(/[?.!]+$/, '');
  const correction = /^(?:(?:nao|errado|voce errou)[.! ,]+)?[a-z ]{1,50} e (?:a )?capital d(?:a|e|o|os|as) [a-z ]{1,40}[.!,]+ +/;
  const target = q.replace(correction, '');
  const explicit = /^(?:e )?(?:(?:qual (?:e |seria )?|me diga |diga )?(?:a )?capital) d(?:a|e|o|os|as) ([a-z ]+)$/.exec(target);
  const follow = previous && /^(?:e |mas e )(?:a )?d(?:a|e|o|os|as) ([a-z ]+)$/.exec(target);
  const match = explicit ?? follow;
  if (match) return byName.get(match[1]);
  if (previous && target !== q && /^(?:tente de novo|responda (?:novamente|de novo))$/.test(target)) return previous;
}
