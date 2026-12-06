# Identidade visual do laboratório

## Referência

O visual do KeyCore IA Lab foi adaptado a partir da interface pública de [keycore.com.br](https://keycore.com.br/), inspecionada em 6 de dezembro de 2026. Os valores abaixo foram lidos dos estilos computados da página. São referências da implementação atual do site, não uma transcrição de um manual de marca.

## Tokens da referência

| Elemento | Valor observado |
|---|---|
| Família tipográfica nos títulos e botões | Inter |
| Fundo | `#FFFFFF` |
| Texto principal | `#020817` |
| Primária e CTA | `#0F172A` |
| Superfície suave | `#F1F5F9` |
| Texto secundário | `#64748B` |
| Borda | `#E2E8F0` |
| Acento magenta | `#A800A3` |
| Acento rosa | `#DC3E90` |
| Acento ciano | `#1096C6` |
| Raio base da raiz CSS | `0.5rem` |
| CTAs principais | Navy, texto branco e formato pill |
| Botão Entrar | Magenta e raio de 6 pixels |

A fonte do H1 e do botão Entrar foi confirmada como Inter. O gradiente do título institucional combina magenta, rosa e ciano nessa ordem.

## Adaptação ao produto

A PoC oferece temas claro e escuro, com tipografia legível e acentos pontuais. O tema claro é o padrão inicial. O escuro adapta as superfícies para navy e ardósia, com texto claro e a variante oficial branca do logotipo. O logotipo oficial substitui o símbolo provisório. O cabeçalho identifica a marca e o produto, com navegação curta para modelos, laboratório e resultados.

O fluxo principal permanece escolher um modelo, baixar e carregar, experimentar uma tarefa e acompanhar o processo. Detalhes técnicos ficam em áreas expansíveis. O catálogo mantém a distinção entre selecionar, carregar e liberar um modelo.

A cena Three.js e a alternativa 2D usam a mesma família de cores. O magenta destaca etapas e pesos; o ciano pontua o fluxo de geração. As conexões são uma representação conceitual. O modo ao vivo acompanha eventos de alto nível do runtime.

Os espaçamentos, tamanhos dos cartões e adaptação responsiva são decisões do laboratório. O site institucional é a referência de identidade, enquanto a hierarquia atende ao uso como ferramenta.

## Arquivos

- `public/brand/keycore-logo.png`: marca oficial para fundo claro, preservada sem alterações.
- `public/brand/keycore-logo-dark.png`: variante oficial para fundo escuro, preservada sem alterações.
- `public/brand/README.md`: origem, dimensões e hash do asset.
- `src/styles.css`: tokens e componentes da interface.
- `src/components/pipeline-scene.css`: visualização e alternativa 2D.
- `src/components/PipelineScene.tsx`: cores dos materiais Three.js.

A fonte Inter é obtida do Google Fonts; o logotipo é servido localmente pela aplicação. O uso de fontes externas não transmite o texto das conversas.

## Preferência de tema

O seletor Claro/Escuro fica no cabeçalho e informa o estado selecionado por `aria-pressed`. A preferência é armazenada na chave `keycore-ia-lab-theme`, com tratamento para navegadores que bloqueiam `localStorage`. Um pequeno script aplica a preferência antes da montagem da interface, evitando um primeiro quadro claro quando a pessoa escolheu o tema escuro.

A troca de tema recolore os materiais da cena Three.js existente e a alternativa 2D. Não recria o renderizador nem interfere no Worker de inferência. Os tokens do tema escuro são uma adaptação do laboratório, não um manual oficial de marca.
