// Renders the game's sounds and music to public/audio (Windows only: it uses the system's mp3 encoder).
//   node tools/audio/build.mjs            everything
//   node tools/audio/build.mjs hit coin   only names that contain one of the words
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { loudness, makeRng, toWav } from './dsp.mjs';
import { MUSIC } from './music.mjs';
import { SFX } from './sfx.mjs';

const SOUNDS = { ...SFX, ...MUSIC };
const seedOf = (name) => [...name].reduce((h, c) => Math.imul(h, 31) + c.charCodeAt(0), 7);

function render(name, folder) {
  const m = SOUNDS[name](makeRng(seedOf(name)));
  const { max, all, peak } = loudness(m);
  if (!Number.isFinite(max + all + peak)) throw new Error(`${name} did not render`);
  fs.writeFileSync(path.join(folder, `${name}.wav`), toWav(m));
  return `${name.padEnd(18)} ${(m.n / 44100).toFixed(3)}s  loud ${max.toFixed(1)}  all ${all.toFixed(1)}  peak ${peak.toFixed(2)}`;
}

async function build(words) {
  const target = path.resolve(import.meta.dirname, '../../public/audio');
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'coin-audio-'));
  // Music takes the longest, so it goes first
  const wanted = Object.keys(SOUNDS).filter((name) => words.length === 0 || words.some((w) => name.includes(w))).sort((a, b) => Number(b in MUSIC) - Number(a in MUSIC));
  const queue = [...wanted];
  const workers = Math.min(wanted.length, Math.max(1, Math.floor(os.cpus().length / 2)));
  await Promise.all(
    Array.from({ length: workers }, () => new Promise((done, fail) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: work });
      const next = () => (queue.length > 0 ? worker.postMessage(queue.shift()) : worker.terminate().then(done));
      worker.on('message', (line) => {
        console.log(line);
        next();
      });
      worker.on('error', fail);
      next();
    }))
  );
  execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(import.meta.dirname, 'encode.ps1'), '-Folder', work], { stdio: 'inherit' });
  fs.mkdirSync(target, { recursive: true });
  for (const name of wanted) fs.copyFileSync(path.join(work, `${name}.mp3`), path.join(target, `${name}.mp3`));
  fs.rmSync(work, { recursive: true });
}

if (isMainThread) await build(process.argv.slice(2));
else parentPort.on('message', (name) => parentPort.postMessage(render(name, workerData)));
