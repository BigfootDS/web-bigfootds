import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const base = new URL('../docs/wireframes/', import.meta.url);

test('each release candidate view has an indexed PNG review copy', () => {
  const index = readFileSync(new URL('README.md', base), 'utf8').split('## Nameplate and cosmetics design review')[0];
  for (let i = 1; i <= 25; i++) {
    const code = 'R' + String(i).padStart(2, '0');
    const file = 'previews/' + code + '.png';
    assert.ok(index.includes('](' + file + ')'), code + ' is missing from the screen index');
    const image = readFileSync(new URL(file, base));
    assert.equal(image.toString('ascii', 1, 4), 'PNG', file);
    assert.ok(image.readUInt32BE(16) >= 1394 && image.readUInt32BE(20) >= 950, file);
  }
});
