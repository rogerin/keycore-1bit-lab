import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { releases } from './releases.ts';

const read = (file: string) => JSON.parse(readFileSync(new URL('../../' + file, import.meta.url), 'utf8'));

test('a versão visível tem notas e corresponde ao pacote e aos registros exportados', () => {
  const pkg = read('package.json');
  const lock = read('package-lock.json');
  assert.equal(releases[0].version, pkg.version);
  assert.equal(lock.version, pkg.version);
  assert.equal(lock.packages[''].version, pkg.version);
});

test('as versões têm datas válidas, são únicas e aparecem da mais recente para a mais antiga', () => {
  for (const [index, entry] of releases.entries()) {
    assert.match(entry.version, /^\d+\.\d+\.\d+$/);
    assert.equal(new Date(entry.date).toISOString().slice(0, 10), entry.date);
    assert.ok(entry.title.trim() && entry.changes.length && entry.changes.every(item => item.trim()));
    if (index) {
      const prev = releases[index - 1];
      assert.ok(prev.date >= entry.date);
      assert.ok(prev.version.localeCompare(entry.version, 'en', { numeric: true }) > 0);
    }
  }
});
