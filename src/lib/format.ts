export function formatLatency(ms: number): string {
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

export function formatTokens(prompt?: number, completion?: number): string {
  if (prompt === undefined && completion === undefined) return '';
  const p = prompt ?? 0;
  const c = completion ?? 0;
  return `${p}+${c} tok`;
}

export function deriveTitle(prompt: string): string {
  const first = prompt.trim().split('\n')[0] ?? '';
  if (first.length <= 30) return first || 'New Chat';
  return first.slice(0, 30).trimEnd() + '…';
}
