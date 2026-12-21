// Newest first. The version test keeps the first entry in sync with package.json.
export const releases = [
  {
    version: '0.8.0', date: '2026-12-21', title: 'Korino em todas as áreas',
    changes: [
      'Abra o chat no canto inferior direito. O Korino mantém a conversa quando você muda de área ou minimiza a janela.',
      'Compare a resposta original do modelo com o Apoio local. Ele confere contas simples, capitais da União Europeia e formatos de resposta.',
      'Baixe o registro de cada teste com a versão do laboratório, as instruções, as respostas e as métricas.',
    ],
  },
  {
    version: '0.7.0', date: '2026-12-18', title: 'Conversas ao vivo',
    changes: ['O GPT-Live ganhou uma demonstração local com microfone, câmera e compartilhamento de tela. No modo OpenAI, acompanhe a transcrição, a latência e o custo estimado.'],
  },
  {
    version: '0.6.3', date: '2026-12-13', title: 'Ollama no Mac',
    changes: ['A área Medicina passou a explicar bloqueios de conexão e como iniciar uma sessão local do Ollama no Mac.'],
  },
  {
    version: '0.6.2', date: '2026-12-13', title: 'Teste de conexão',
    changes: ['Confira se o navegador consegue acessar o Ollama antes de carregar o modelo.'],
  },
  {
    version: '0.6.1', date: '2026-12-13', title: 'Reutilização de modelos',
    changes: ['A área Medicina passou a permitir o download e a reutilização de modelos já salvos.'],
  },
  {
    version: '0.6.0', date: '2026-12-13', title: 'Imagem, vídeo e Medicina',
    changes: ['O laboratório ganhou análise local de fotos e quadros de vídeo, além de testes com casos fictícios no MedGemma 2.'],
  },
  {
    version: '0.5.0', date: '2026-12-06', title: 'Bonsai ternário e áudio',
    changes: ['Chegaram o Ternary-Bonsai, a busca em documentos e a transcrição de áudio em português.'],
  },
] as const;
