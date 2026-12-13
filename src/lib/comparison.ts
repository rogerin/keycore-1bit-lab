import type { RunResult } from '../types.ts';
import { evaluateOutput } from './tasks.ts';

export function compareRuns(runs: RunResult[]) {
  const groups = new Map<string, RunResult[]>();
  for (const run of runs) {
    if (run.stopped) continue;
    const key = [run.model.key, run.mode, run.visualizationEnabled].join('/');
    const group = groups.get(key) ?? [];
    group.push(run);
    groups.set(key, group);
  }
  return [...groups.entries()].map(([key, group]) => {
    const speeds = group.map(r => r.metrics.decodeTps)
      .filter((s): s is number => s !== null && Number.isFinite(s) && s > 0).sort((a, b) => a - b);
    const mid = Math.floor(speeds.length / 2);
    const median = speeds.length ? (speeds[mid] + speeds[Math.floor((speeds.length - 1) / 2)]) / 2 : null;
    const graded = group.filter(r => r.caseId && (r.mode === 'extract' || r.mode === 'classify')).map(r => evaluateOutput(r.mode, r.output, r.input).pass).filter(p => p !== null);
    return {
      key, model: group[0].model.key, mode: group[0].mode, scene: group[0].visualizationEnabled,
      count: group.length, measured: speeds.length, median, peak: speeds.at(-1) ?? null,
      passed: graded.filter(Boolean).length, graded: graded.length,
    };
  });
}
