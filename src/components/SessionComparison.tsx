import { useMemo } from 'react';
import { compareRuns } from '../lib/comparison';
import { getModel } from '../lib/models';
import { tasks } from '../lib/tasks';
import type { RunResult } from '../types';

const speed = (value: number | null) => value?.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) ?? 'N/D';

export default function SessionComparison({ runs }: { runs: RunResult[] }) {
  const groups = useMemo(() => compareRuns(runs), [runs]);
  if (!groups.length) return null;
  return <div className="panel session-comparison">
    <h3>Velocidade e qualidade por modelo</h3>
    <div className="compare-scroll">
      <table>
        <thead><tr><th>Modelo</th><th>Tarefa</th><th>Cena</th><th>Com taxa / concluídas</th><th>Mediana (tok/s)</th><th>Pico¹ (tok/s)</th><th>Acertos no gabarito</th></tr></thead>
        <tbody>{groups.map(row => <tr key={row.key}>
          <th scope="row">{getModel(row.model).name}</th>
          <td>{tasks.find(t => t.id === row.mode)?.title}</td><td>{row.scene ? 'Ativa' : 'Desligada'}</td>
          <td>{row.measured} / {row.count}</td><td>{speed(row.median)}</td><td>{speed(row.peak)}</td>
          <td>{row.graded ? `${row.passed} / ${row.graded}` : 'Revisão humana'}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <p>¹ Melhor taxa de uma execução completa. Repita os mesmos exemplos com os mesmos limites para comparar. Só contam acertos em testes guiados com gabarito estrito. Os últimos 100 resultados da sessão ficam disponíveis.</p>
  </div>;
}
