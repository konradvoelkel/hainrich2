#!/usr/bin/env node
/**
 * Packt, was die CI für Bau und Smoke braucht und nicht im Repo liegt (Plan D54): das Modell, den Korpus hinter `work/korpus-aktuell` und
 * den Stand der Beispielfragen vom Server. Das Archiv hängt an einem Release `ci-daten-<datum>` dieses Repos, Adresse und Prüfsumme
 * schreibt dieses Werkzeug nach `.github/ci-daten.json`, und `tools/ci-daten-holen.mjs` lädt und prüft es in der CI.
 *
 *   site/stand-holen.sh
 *   node tools/ci-buendel.mjs [--tag ci-daten-<datum>]
 *
 * Danach, nur auf Konrads Wort, weil das Release öffentlich ist: den Befehl `gh release create …` ausführen, den es am Ende nennt, und
 * `.github/ci-daten.json` im selben Push committen. Öffentlich wird dadurch nichts Neues, Modell, Passagen und die Antworten der
 * Beispielfragen liefert der Host schon aus. Deshalb bricht es ab, wenn der Stand etwas anderes enthält als Beispielfragen, und wenn
 * ihm eine Beispielfrage aus `seeds/fragen.json` fehlt: Dann bräche der Bau in der CI ab (`site/build.mjs`, `fromHost`).
 */
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import zlib from 'node:zlib';
import { MODEL_ID } from '../lib/model.js';
import { ort } from '../lib/orte.js';
import { berlinerTag } from '../lib/tag.js';
import { MODEL_SHA } from '../site/pruefsummen.mjs';

const REPO = 'konradvoelkel/hainrich2';
const repo = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const { values: args } = parseArgs({ options: {
  tag: { type: 'string', default: `ci-daten-${berlinerTag(Date.now())}` },
  stand: { type: 'string', default: ort('work', 'stand-vom-host.json') },
  korpus: { type: 'string', default: ort('work', 'korpus-aktuell') },
} });
if (!/^ci-daten-\d{4}-\d{2}-\d{2}[a-z]?$/.test(args.tag)) throw new Error(`--tag ${args.tag}: erwartet ci-daten-<JJJJ-MM-TT>, mit einem Buchstaben dahinter für ein zweites am selben Tag`);

const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const sha256 = data => crypto.createHash('sha256').update(data).digest('hex');

/** Der Stand: nur Beispielfragen, und keine aus den Seeds fehlt, die nicht zurückgezogen ist */
const stand = readJson(args.stand);
const fremd = stand.fragen.filter(f => f.herkunft !== 'beispiel');
if (fremd.length) throw new Error(`${args.stand}: ${fremd.length} Fragen sind keine Beispielfragen. Ins Bündel gehört nur, was ohnehin öffentlich ist.`);
const fehlt = readJson(path.join(repo, 'seeds/fragen.json')).map(s => s.id).filter(id => !stand.fragen.some(f => f.id === id) && !(stand.zurueckgezogen ?? []).includes(id));
if (fehlt.length) throw new Error(`${args.stand}: Es fehlen ${fehlt.join(', ')}. Erst site/stand-holen.sh.`);

const korpus = fs.realpathSync(args.korpus);
const { passages, fetched } = readJson(path.join(korpus, 'corpus.json'));
if (readJson(path.join(korpus, 'vectors.json')).length !== passages.length) throw new Error(`${korpus}: vectors.json passt nicht zu corpus.json`);

const modell = path.join(process.env.HAINRICH2_MODELS ?? ort('models', 'trim'), MODEL_ID);
for (const [name, soll] of Object.entries(MODEL_SHA)) {
  const ist = sha256(fs.readFileSync(path.join(modell, name)));
  if (ist !== soll) throw new Error(`${name}: SHA-256 ${ist} statt ${soll} (site/pruefsummen.mjs)`);
}

/** dieselben Orte wie unter `$HAINRICH2_DATEN`, also baut die CI mit den Vorgaben aus lib/orte.js */
const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'hainrich2-ci-daten-'));
process.on('exit', () => fs.rmSync(staging, { recursive: true, force: true }));
const lege = (from, name) => {
  fs.mkdirSync(path.dirname(path.join(staging, name)), { recursive: true });
  fs.copyFileSync(from, path.join(staging, name));
};
for (const name of Object.keys(MODEL_SHA)) lege(path.join(modell, name), `models/trim/${MODEL_ID}/${name}`);
/** Auch diese Kopie des Modells trägt seine Lizenz (MIT); der Bau nimmt sie aus site/lizenzen/, nicht von hier */
lege(path.join(repo, 'site/lizenzen', `${MODEL_ID}.txt`), `models/trim/${MODEL_ID}/LICENSE.txt`);
for (const name of ['corpus.json', 'vectors.json']) lege(path.join(korpus, name), `work/korpus-aktuell/${name}`);
lege(args.stand, 'work/stand-vom-host.json');
fs.writeFileSync(path.join(staging, 'LIESMICH.txt'), `Eingaben für Bau und Browser-Tests von hAInrich2 in der CI (.github/workflows/smoke.yml).
Kein Release der Software. Alles hier liefert https://hai.konradvoelkel.com/eidl/ ohnehin öffentlich aus.

models/trim/${MODEL_ID}/
  multilingual-e5-small (https://huggingface.co/intfloat/multilingual-e5-small), MIT-Lizenz,
  das Vokabular auf 16.384 Tokens geschnitten (research/2026-11-04-browsermodell im Repo).
  Die Lizenztexte mit Herkunft stehen in LICENSE.txt daneben.

work/korpus-aktuell/
  ${passages.length} Passagen aus dem Skript „Einführung in Deep Learning“ von Konrad Völkel, CC BY-SA 4.0,
  mit ihren Vektoren. Gelesen am ${fetched.slice(0, 10)} (${path.basename(korpus)}).

work/stand-vom-host.json
  die ${stand.fragen.length} Beispielfragen (CC0 1.0) und ihre Antworten (CC BY-SA 4.0, Quelle „hAInrich2“ und die
  Adresse der Frageseite), wie sie auf dem Server stehen, Stand ${stand.stand.slice(0, 10)}.
`);

const datei = `hainrich2-${args.tag}.tar.gz`;
const tar = path.join(staging, '..', `${path.basename(staging)}.tar`);
process.on('exit', () => fs.rmSync(tar, { force: true }));
/** ohne Zeitstempel und Besitzer: Dieselben Eingaben ergeben dasselbe Archiv */
execFileSync('tar', ['--sort=name', '--mtime=@0', '--owner=0', '--group=0', '--numeric-owner', '--mode=u=rwX,go=rX', '-C', staging, '-cf', tar, '.']);
const archiv = zlib.gzipSync(fs.readFileSync(tar), { level: 9 });
const aus = ort('work', 'ci');
fs.mkdirSync(aus, { recursive: true });
fs.writeFileSync(path.join(aus, datei), archiv);

const pin = {
  tag: args.tag,
  datei,
  url: `https://github.com/${REPO}/releases/download/${args.tag}/${datei}`,
  sha256: sha256(archiv),
  bytes: archiv.length,
  inhalt: { modell: MODEL_ID, korpus: path.basename(korpus), korpusGelesen: fetched.slice(0, 10), stand: stand.stand.slice(0, 10), fragen: stand.fragen.length },
};
fs.writeFileSync(path.join(repo, '.github/ci-daten.json'), `${JSON.stringify(pin, null, 1)}\n`);
console.log(`${datei}: ${(archiv.length / 1e6).toFixed(1)} MB, SHA-256 ${pin.sha256}`);
console.log(`liegt unter ${path.join(aus, datei)}, Adresse und Prüfsumme in .github/ci-daten.json`);
console.log('\nNur auf Konrads Wort, das Release ist öffentlich:');
console.log(`gh release create ${args.tag} "${path.join(aus, datei)}" --repo ${REPO} --prerelease --title "${args.tag}" --notes "Eingaben für den Smoke in der CI, kein Release der Software. Inhalt und Lizenzen in LIESMICH.txt im Archiv."`);
