export function markPerf(name: string): void {
  window.performance?.mark?.(name);
}
