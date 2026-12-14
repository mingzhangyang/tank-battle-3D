import type { Benchmark } from './benchmark';

/** Proxy counts offered by the performance laboratory: normal and two stress fixtures. */
export const LAB_FIXTURES = [6, 19, 49];
export const parseFixture = (value: string) =>
  LAB_FIXTURES.includes(Number(value)) ? Number(value) : 6;

/** Saves a completed three-run report as a JSON download. */
export function downloadReport(benchmark: Benchmark) {
  const blob = new Blob([JSON.stringify(benchmark.report(), null, 2) + '\n'], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'pocket-battlefield-' + benchmark.tier + '-' + benchmark.proxies + '-benchmark.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
