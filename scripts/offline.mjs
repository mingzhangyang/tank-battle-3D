import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';

// Include lazy chunks too. Integrity checks reject mixed releases and HTML fallbacks.
// The share image is only for link previews on other sites.
const files = (await readdir('dist', { recursive: true, withFileTypes: true })).filter(
  (entry) => entry.isFile() && !['sw.js', '_headers', 'share.jpg'].includes(entry.name),
);
const digest = (data) => createHash('sha256').update(data).digest('base64');
const assets = {};
for (const file of files) {
  const path = file.parentPath + '/' + file.name;
  const name = path.replaceAll('\\', '/').slice('dist/'.length);
  assets[name === 'index.html' ? './' : name] = 'sha256-' + digest(await readFile(path));
}
const source = await readFile('scripts/worker.js', 'utf8');
const manifest = JSON.stringify(assets);
await writeFile(
  'dist/sw.js',
  `const revision = "${digest(source + manifest)}", assets = ${manifest};\n${source}`,
);
