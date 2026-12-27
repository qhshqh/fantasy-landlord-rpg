import { TUTORIALS } from '../data/tutorialData';
import type { SaveState } from '../types/game';
import { computeDerivedStats } from './format';
import { rankReached } from './rank';
import { createEnemy, migrateSave } from './rpg';

const PREFIX = 'CROWN1.';
const FIRST_ZONE_DONE = 30;
const NO_BUFFS = { blessing: false, goldRush: false, frenzy: false };

/** Brings any stored save up to date. Players past the first zone are not walked through what they already use. */
export function loadSave(raw: Partial<SaveState>): SaveState {
  const old = migrateSave(raw);
  const s = raw.rank === undefined ? { ...old, rank: rankReached(old, computeDerivedStats(old, NO_BUFFS).atk) } : old;
  if (raw.tutorials !== undefined || s.bestProgress < FIRST_ZONE_DONE) return s;
  return { ...s, tutorials: TUTORIALS.filter((t) => t.when(s)).map((t) => t.id) };
}

const pipe = (data: Uint8Array<ArrayBuffer>, through: CompressionStream | DecompressionStream) =>
  new Response(new Blob([data]).stream().pipeThrough(through)).arrayBuffer();

/** Text a player can keep or send to another phone. */
export async function encodeSave(s: SaveState): Promise<string> {
  const bytes = new Uint8Array(await pipe(new TextEncoder().encode(JSON.stringify(s)), new CompressionStream('gzip')));
  return PREFIX + btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''));
}

/** Throws unless the text is a whole save that the game can run. */
export async function decodeSave(code: string): Promise<SaveState> {
  const text = code.replace(/\s/g, '');
  if (!text.startsWith(PREFIX)) throw new Error('not a save code');
  const bytes = Uint8Array.from(atob(text.slice(PREFIX.length)), (c) => c.charCodeAt(0));
  const raw = JSON.parse(new TextDecoder().decode(await pipe(bytes, new DecompressionStream('gzip')))) as Partial<SaveState>;
  if (typeof raw?.heroLevel !== 'number' || typeof raw.buildings !== 'object') throw new Error('not a save');
  const s = loadSave(raw);
  const { atk } = computeDerivedStats(s, NO_BUFFS);
  createEnemy(s.currentZone, s.stageInZone, s.difficulty);
  if (!Number.isFinite(atk)) throw new Error('broken save');
  return s;
}
