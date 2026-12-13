// TIDEGLASS entry point (Node 22, type-stripping friendly).
// Copies game/ + screenshots/ into the output directory and writes
// dossier.json describing the entry for the make.fun judges.
import { cpSync, existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const root = dirname(fileURLToPath(import.meta.url));

function outputDir(): string {
  if (process.env.MAKEFUN_OUTPUT_DIR) return process.env.MAKEFUN_OUTPUT_DIR;
  if (existsSync('/output')) return '/output';
  return mkdtempSync(join(tmpdir(), 'tideglass-output-'));
}

const out = outputDir();
mkdirSync(out, { recursive: true });
cpSync(join(root, 'game'), join(out, 'game'), { recursive: true });
cpSync(join(root, 'screenshots'), join(out, 'screenshots'), { recursive: true });

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: Math.min(262144, DOSSIER_MAX_BYTES) },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`TIDEGLASS entry written to ${out}`);
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}
