// main.ts — Cliffside Circuit entrypoint (program/v1).
// Copies game/ and screenshots/ beside this file into the output directory
// and writes dossier.json with buildDossier from the kit's vendor library.
// Node 22 standard library only: no third-party packages, no network, and
// the same bytes come out of every run.
import { cpSync, existsSync, mkdirSync, readdirSync, rmdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function repoRoot(): string {
  return dirname(fileURLToPath(import.meta.url));
}

function outputDir(): string {
  const env = process.env.MAKEFUN_OUTPUT_DIR;
  return resolve(env && env.length > 0 ? env : '/output');
}

function listOverCap(dir: string, maxBytes: number): string[] {
  const bad: string[] = [];
  const walk = (d: string): void => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      const st = statSync(p);
      if (st.isDirectory()) walk(p);
      else if (st.size > maxBytes) bad.push(p);
    }
  };
  walk(dir);
  return bad.sort();
}

function reportRefusal(err: DossierError, out: string): void {
  console.error(`dossier refused: ${err.message}`);
  const gameDir = join(out, 'game');
  const shotsDir = join(out, 'screenshots');
  if (!existsSync(gameDir)) console.error('game/: no such directory: a game is a directory of static files');
  if (!existsSync(shotsDir)) console.error('screenshots/: no such directory: an entry hands in 3 or 4 renders of its game');
  if (existsSync(gameDir) && !existsSync(join(gameDir, 'index.html'))) {
    console.error('game/index.html: no such file');
  }
  if (existsSync(gameDir)) {
    const walk = (d: string): void => {
      for (const name of readdirSync(d)) {
        const p = join(d, name);
        const rel = p.slice(gameDir.length + 1);
        const st = statSync(p);
        if (st.isDirectory()) { walk(p); continue; }
        if (new TextEncoder().encode(rel).length > CAPS.game_path_max_bytes) {
          console.error(`game/${rel}: a path over the ${CAPS.game_path_max_bytes} bytes allowed`);
        }
        if (rel === 'index.html' && st.size > 1024 * 1024) {
          console.error(`game/index.html: ${st.size} bytes, over the 1048576 a page may be`);
        }
      }
    };
    walk(gameDir);
    for (const p of listOverCap(gameDir, CAPS.game_max_bytes)) {
      console.error(`game/${p.slice(gameDir.length + 1)}: over the ${CAPS.game_max_bytes} game bytes allowed`);
    }
  }
  if (existsSync(shotsDir)) {
    const names = readdirSync(shotsDir).sort();
    if (names.length > CAPS.screenshots.max) {
      console.error(`screenshots/: holds ${names.length} files, over the ${CAPS.screenshots.max} allowed`);
    }
    for (const name of names) {
      if (!/^[A-Za-z0-9._-]+$/.test(name) || name.startsWith('.') || name.startsWith('-')) {
        console.error(`screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      const lower = name.toLowerCase();
      if (!lower.endsWith('.jpg') && !lower.endsWith('.jpeg') && !lower.endsWith('.png')) {
        console.error(`screenshots/${name}: neither a PNG nor a JPEG`);
      }
      const st = statSync(join(shotsDir, name));
      if (st.size > CAPS.screenshots.max_bytes) {
        console.error(`screenshots/${name}: ${st.size} bytes, over the ${CAPS.screenshots.max_bytes} allowed`);
      }
    }
  }
}

function clearDir(dir: string): void {
  // Clear only the files inside the output folder, never the folder itself:
  // the grader runs as sandbox user 65534 and recreates it otherwise.
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) {
      clearDir(p);
      rmdirSync(p);
    } else {
      unlinkSync(p);
    }
  }
}

function main(): void {
  const root = repoRoot();
  const out = outputDir();
  mkdirSync(out, { recursive: true });
  clearDir(out);
  cpSync(join(root, 'game'), join(out, 'game'), { recursive: true });
  cpSync(join(root, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  try {
    const dossier = buildDossier(out, CAPS);
    writeFileSync(join(out, 'dossier.json'), dossier);
  } catch (err) {
    if (err instanceof DossierError) {
      reportRefusal(err, out);
      process.exit(1);
    }
    throw err;
  }
}

main();
