import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { zipSync } from 'fflate';

// Bundle only public build assets. No executable launchers, credentials,
// model weights, project sources or npm install needed to serve this copy.
const dist = new URL('../dist/', import.meta.url);
const name = 'KeyCore-IA-Lab';
const entries = { 'index.html': readFileSync(new URL('index.html', dist)) };
for (const dir of ['assets', 'brand', 'korino', 'licenses', 'litert-0.20.1']) {
  const root = new URL(dir + '/', dist);
  for (const item of readdirSync(root, { withFileTypes: true })) {
    if (item.isFile() && !item.name.startsWith('.'))
      entries[dir + '/' + item.name] = readFileSync(new URL(item.name, root));
  }
}
const archive = zipSync({ [name]: entries }, { level: 4 });
writeFileSync(new URL(name + '.zip', dist), archive);
console.log(name + '.zip', (archive.length / 1e6).toFixed(1), 'MB');
