import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const repo = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const read = name => fs.readFileSync(path.join(repo, name), 'utf8');
const workflow = read('.github/workflows/smoke.yml');
const pin = JSON.parse(read('.github/ci-daten.json'));

/** Der Smoke in der CI (Plan D54): Was er lädt, ist gepinnt, und er liest nur */
test('der Smoke-Workflow pinnt Image und Actions, liest nur und baut wie vor dem Ausspielen', () => {
  assert.match(workflow, /^permissions:\n {2}contents: read\n\n/m, 'nur lesen, kein Secret');
  assert.doesNotMatch(workflow, /secrets\./);
  for (const [, ref] of workflow.matchAll(/uses: ([^\s#]+)/g)) assert.match(ref, /@[0-9a-f]{40}$/, `${ref}: per Commit-SHA, ein Tag lässt sich verschieben`);
  const image = workflow.match(/image: mcr\.microsoft\.com\/playwright:v([\d.]+)-noble@sha256:([0-9a-f]{64})$/m);
  assert.ok(image, 'Playwrights Image, per Digest gepinnt');
  const playwright = JSON.parse(read('package.json')).devDependencies['@playwright/test'];
  assert.equal(image[1], playwright, 'die Browser im Image gehören zu genau dieser Fassung von @playwright/test');
  const schritte = [...workflow.matchAll(/^\s+run: (.+)$/gm)].map(m => m[1].trim());
  assert.deepEqual(schritte, [
    'npm ci --ignore-scripts',
    'node tools/ci-daten-holen.mjs',
    'node site/build.mjs --stand .daten/work/stand-vom-host.json --stimmen --fragen --release',
    'npm run smoke',
    'npm run smoke:mod',
  ], 'erst prüfen, dann bauen, dann testen; gebaut wird, was ausgespielt würde');
  assert.match(workflow, /browser: \[chromium, firefox, webkit\]/);
});

test('das Daten-Bündel ist mit Adresse, Größe und SHA-256 gepinnt', () => {
  assert.match(pin.tag, /^ci-daten-\d{4}-\d{2}-\d{2}[a-z]?$/);
  assert.equal(pin.datei, `hainrich2-${pin.tag}.tar.gz`);
  assert.equal(pin.url, `https://github.com/konradvoelkel/hainrich2/releases/download/${pin.tag}/${pin.datei}`);
  assert.match(pin.sha256, /^[0-9a-f]{64}$/);
  assert.ok(Number.isInteger(pin.bytes) && pin.bytes > 1e6);
});

test('ein Archiv, das nicht zur Prüfsumme passt, wird nicht ausgepackt, und über vorhandene Daten auch keins', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hainrich2-ci-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const falsch = path.join(dir, 'falsch.tar.gz');
  fs.writeFileSync(falsch, 'kein Bündel');
  const ziel = path.join(dir, 'daten');
  const holen = env => spawnSync(process.execPath, [path.join(repo, 'tools/ci-daten-holen.mjs'), '--datei', falsch], { env: { ...process.env, HAINRICH2_DATEN: ziel, ...env }, encoding: 'utf8' });
  const lauf = holen();
  assert.notEqual(lauf.status, 0);
  assert.match(lauf.stderr, /Nichts ausgepackt/);
  assert.ok(!fs.existsSync(ziel), 'nichts angelegt');

  fs.mkdirSync(ziel);
  fs.writeFileSync(path.join(ziel, 'echt.json'), '{}');
  const voll = holen();
  assert.notEqual(voll.status, 0);
  assert.match(voll.stderr, /nicht leer/);
  assert.deepEqual(fs.readdirSync(ziel), ['echt.json']);
});
