#!/usr/bin/env node
/**
 * Holt in der CI das Daten-Bündel, das `.github/ci-daten.json` nennt (gepackt mit tools/ci-buendel.mjs, Plan D54), prüft Größe und SHA-256
 * und packt es erst dann unter `$HAINRICH2_DATEN` aus; in der CI gibt es keine `.env.local`, also ist das `.daten/` im Repo (lib/orte.js).
 * In ein Verzeichnis, das nicht leer ist, packt es nicht aus: Am Laptop läge dort sonst das Bündel über den echten Daten.
 *
 *   node tools/ci-daten-holen.mjs                    aus dem Release
 *   node tools/ci-daten-holen.mjs --datei <archiv>   ein Archiv von der Platte, zum Probieren, mit HAINRICH2_DATEN auf ein leeres Verzeichnis
 */
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { DATEN } from '../lib/orte.js';

const repo = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const pin = JSON.parse(fs.readFileSync(path.join(repo, '.github/ci-daten.json'), 'utf8'));
const { values: args } = parseArgs({ options: { datei: { type: 'string' } } });

if (fs.existsSync(DATEN) && fs.readdirSync(DATEN).length) throw new Error(`${DATEN} ist nicht leer, dort packe ich nichts aus`);

async function lade() {
  for (let versuch = 1; ; versuch++) {
    try {
      const antwort = await fetch(pin.url, { signal: AbortSignal.timeout(120_000) });
      if (!antwort.ok) throw new Error(`${pin.url}: ${antwort.status} ${antwort.statusText}`);
      return Buffer.from(await antwort.arrayBuffer());
    } catch (error) {
      if (versuch === 3) throw error;
      console.log(`Versuch ${versuch}: ${error.message}, noch einmal in ${10 * versuch} s`);
      await new Promise(resolve => setTimeout(resolve, 10_000 * versuch));
    }
  }
}

const archiv = args.datei ? fs.readFileSync(args.datei) : await lade();
const ist = crypto.createHash('sha256').update(archiv).digest('hex');
if (archiv.length !== pin.bytes || ist !== pin.sha256) {
  throw new Error(`${pin.datei}: ${archiv.length} Byte mit SHA-256 ${ist}, erwartet ${pin.bytes} Byte mit ${pin.sha256}. Nichts ausgepackt.`);
}
fs.mkdirSync(DATEN, { recursive: true });
execFileSync('tar', ['-xzf', '-', '-C', DATEN, '--no-same-owner'], { input: archiv, maxBuffer: 1 << 20 });
console.log(`${pin.datei} geprüft und ausgepackt: Modell ${pin.inhalt.modell}, ${pin.inhalt.korpus} vom ${pin.inhalt.korpusGelesen}, Stand vom ${pin.inhalt.stand} mit ${pin.inhalt.fragen} Fragen`);
