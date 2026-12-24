// Package the BotArena competition entry and generate its scoring dossier.
// This script is intended to run with Node 22 and uses only Node built-ins
// plus the official make.fun helper copied into vendor/.
import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { SCREENSHOTS } from './screenshots-data.ts';

const thisFile = import.meta.filename ?? fileURLToPath(import.meta.url);
const repositoryRoot = resolve(dirname(thisFile));
const outputDirectory = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outputDirectory, { recursive: true });
cpSync(join(repositoryRoot, 'game'), join(outputDirectory, 'game'), { recursive: true, force: true });
const screenshotsDirectory = join(repositoryRoot, 'screenshots');
const outputScreenshotsDirectory = join(outputDirectory, 'screenshots');
const sourceScreenshots = existsSync(screenshotsDirectory)
  ? readdirSync(screenshotsDirectory).filter((name) => /\.jpe?g$|\.png$/i.test(name))
  : [];
if (sourceScreenshots.length > 0) {
  cpSync(screenshotsDirectory, outputScreenshotsDirectory, { recursive: true, force: true });
} else {
  mkdirSync(outputScreenshotsDirectory, { recursive: true });
  for (const screenshot of SCREENSHOTS) {
    writeFileSync(join(outputScreenshotsDirectory, screenshot.name), Buffer.from(screenshot.base64, 'base64'));
  }
}

const dossier = buildDossier(outputDirectory, caps);
writeFileSync(join(outputDirectory, 'dossier.json'), dossier);
console.log(`BotArena packaged at ${outputDirectory}`);
