import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createFileLinks } from '../src/modules/files/file-links.js';

function parse(path) {
  const url = new URL(path, 'https://api.example.test');
  return {
    pathname: url.pathname,
    exp: url.searchParams.get('exp'),
    sig: url.searchParams.get('sig'),
  };
}

test('un lien créé est valable pour son cours pendant sa durée de vie', () => {
  let now = Date.UTC(2026, 11, 6, 12, 0, 0);
  const links = createFileLinks({ secret: 'secret', ttlSeconds: 60, now: () => now });

  const { path, expiresInSeconds } = links.create(12);
  const { pathname, exp, sig } = parse(path);

  assert.equal(pathname, '/api/files/courses/12');
  assert.equal(expiresInSeconds, 60);
  assert.equal(links.verify(12, exp, sig), true);

  now += 59_000;
  assert.equal(links.verify(12, exp, sig), true);

  now += 2_000;
  assert.equal(links.verify(12, exp, sig), false, 'expiré après 60 s');
});

test('le lien ne vaut que pour le cours et l’heure signés', () => {
  const now = Date.UTC(2026, 11, 6, 12);
  const links = createFileLinks({ secret: 'secret', now: () => now });
  const { exp, sig } = parse(links.create(12).path);

  assert.equal(links.verify(13, exp, sig), false, 'autre cours');
  assert.equal(links.verify(12, Number(exp) + 3600, sig), false, 'durée rallongée');
  assert.equal(links.verify(12, exp, `${sig.slice(0, -1)}x`), false, 'signature modifiée');
  assert.equal(links.verify(12, exp, ''), false);
  assert.equal(links.verify(12, exp, undefined), false);
  assert.equal(links.verify(12, exp, ['a', 'b']), false);
  assert.equal(links.verify(12, 'abc', sig), false);
  assert.equal(links.verify(12, undefined, sig), false);
});

test('un autre secret (autre serveur ou redémarrage) invalide les liens', () => {
  const now = () => Date.UTC(2026, 11, 6, 12);
  const first = createFileLinks({ secret: 'un', now });
  const second = createFileLinks({ secret: 'deux', now });
  const { exp, sig } = parse(first.create(12).path);

  assert.equal(first.verify(12, exp, sig), true);
  assert.equal(second.verify(12, exp, sig), false);
});

test('sans secret fourni, une clé aléatoire distincte est créée à chaque instance', () => {
  const now = () => Date.UTC(2026, 11, 6, 12);
  const first = createFileLinks({ now });
  const second = createFileLinks({ now });
  const { exp, sig } = parse(first.create(1).path);

  assert.equal(first.verify(1, exp, sig), true);
  assert.equal(second.verify(1, exp, sig), false);
});