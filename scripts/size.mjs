import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
async function walk(path) {
  const entries = await readdir(path, { withFileTypes: true });
  return (
    await Promise.all(
      entries.map((e) => (e.isDirectory() ? walk(join(path, e.name)) : join(path, e.name))),
    )
  ).flat();
}
const paths = await walk('dist');
let total = 0,
  code = 0,
  shell = 0;
for (const path of paths) {
  const n = gzipSync(await readFile(path)).length;
  total += n;
  if (/\.(js|css)$/.test(path)) {
    code += n;
    if (!/three-/.test(path)) shell += n;
  }
  console.log(path, n, 'gzip bytes');
}
console.log(
  JSON.stringify(
    {
      totalGzipBytes: total,
      codeGzipBytes: code,
      shellGzipBytes: shell,
      limits: { total: 5000000, code: 1500000, shell: 500000 },
    },
    null,
    2,
  ),
);
if (total > 5000000 || code > 1500000 || shell > 500000) process.exitCode = 1;
