import { useState } from 'react';
import type { WebMcpToolDefinition } from '../lib/webmcp';

type Props = {
  supported: boolean;
  registeredNames: readonly string[];
  tools: readonly WebMcpToolDefinition[];
};

export default function WebMcpPanel({ supported, registeredNames, tools }: Props) {
  const [selectedTool, setSelectedTool] = useState<string>(tools[0]?.name ?? '');
  const [output, setOutput] = useState<string>('');
  const [running, setRunning] = useState(false);

  const active = tools.find((item) => item.name === selectedTool) ?? tools[0];

  async function inspectTool(tool: WebMcpToolDefinition) {
    setSelectedTool(tool.name);
    if (!tool.readOnly) {
      setOutput(JSON.stringify({
        tool: tool.name,
        description: tool.description,
        inputSchema: tool.inputSchema,
        note: 'Esta ferramenta altera estado na interface. Pode ser invocada por agentes externos via navigator.modelContext.',
      }, null, 2));
      return;
    }
    setRunning(true);
    try {
      const result = await tool.execute({});
      setOutput(JSON.stringify(result, null, 2));
    } catch (error) {
      setOutput(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }, null, 2));
    } finally {
      setRunning(false);
    }
  }

  return (
    <details className="local-tools panel webmcp-panel" id="webmcp">
      <summary>
        <span>WebMCP · Ferramentas para agentes no navegador</span>
        <span className={`webmcp-badge ${supported ? 'is-ready' : ''}`}>
          {supported ? `Ativo (${registeredNames.length} ferramentas)` : `Catálogo pronto (${tools.length} ferramentas)`}
        </span>
      </summary>
      <div className="tools-content webmcp-content">
        <p>
          {supported
            ? 'Este navegador expõe navigator.modelContext. Agentes de IA integrados ao navegador podem descobrir e acionar as ferramentas abaixo sem raspar o DOM.'
            : 'Este navegador ainda não disponibiliza navigator.modelContext. O contrato de ferramentas já está registrado e pode ser inspecionado localmente abaixo.'}
        </p>
        <div className="webmcp-chips" role="group" aria-label="Ferramentas expostas via WebMCP">
          {tools.map((tool) => (
            <button
              key={tool.name}
              type="button"
              className={`webmcp-chip${active?.name === tool.name ? ' is-selected' : ''}`}
              disabled={running}
              onClick={() => void inspectTool(tool)}
            >
              <code>{tool.name}</code>
              <span>{tool.readOnly ? 'leitura' : 'ação'}</span>
            </button>
          ))}
        </div>
        {active && (
          <div className="webmcp-inspector">
            <div className="webmcp-inspector-head">
              <strong><code>{active.name}</code></strong>
              <button
                type="button"
                className="button-quiet"
                disabled={running}
                onClick={() => void inspectTool(active)}
              >
                {active.readOnly ? (running ? 'Executando…' : 'Testar ferramenta') : 'Ver contrato JSON'}
              </button>
            </div>
            <p>{active.description}</p>
            {output && <pre aria-label={`Saída da ferramenta ${active.name}`}>{output}</pre>}
          </div>
        )}
      </div>
    </details>
  );
}
