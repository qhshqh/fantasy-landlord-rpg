import type { BuildingDef, BuildingId, ClassId, DungeonId, RaceId, Rarity, SaveState, SkillId } from '../types/game';
import { DUNGEONS } from './dungeonData';
import { BUILDINGS, ZONES } from './gameData';
import type { HeroPose } from './heroRig';
import { TRIALS, ZONES_PER_DIFFICULTY } from './rpgData';

/** The town itself is 1536x1024; every position below is measured on it. */
export const MAP_W = 1536;
export const MAP_H = 1024;
/** The picture carries on this far above and below the town, so tall phones see no cut edge. */
export const MAP_PAD = 640;
/** Paved ring around the fountain. People keep to it so nobody wades through the water. */
export const PLAZA = { x: 758, y: 503, rx: 212, ry: 120 };

/** Front corner of each paved lot, and the lot's width. */
export const BUILDING_SPOTS: Record<BuildingId, { x: number; y: number; size: number }> = {
  shanty: { x: 319, y: 836, size: 345 },
  tavern: { x: 765, y: 923, size: 360 },
  forge: { x: 1210, y: 836, size: 345 },
  alchemy: { x: 266, y: 460, size: 315 },
  bank: { x: 1262, y: 462, size: 315 },
  spire: { x: 587, y: 338, size: 280 },
  citadel: { x: 938, y: 338, size: 310 },
  // The second town is painted over the same lots
  dock: { x: 319, y: 836, size: 345 },
  arcade: { x: 765, y: 923, size: 360 },
  hotel: { x: 1210, y: 836, size: 345 },
  gatelab: { x: 266, y: 460, size: 315 },
  arena: { x: 1262, y: 462, size: 315 },
  skytower: { x: 587, y: 338, size: 280 },
  palace: { x: 938, y: 338, size: 310 },
};

/** Town n opens with difficulty n. The last one keeps growing through the difficulties after it. */
export const TOWNS = ['헌터 타운', '스카이 하버'];
export const townOf = (b: Pick<BuildingDef, 'unlockZone'>): number => Math.min(TOWNS.length - 1, Math.floor(b.unlockZone / ZONES_PER_DIFFICULTY));
/** Older saves may already own a building there. */
export const isTownOpen = (s: SaveState, town: number): boolean =>
  s.difficulty >= town || BUILDINGS.some((b) => townOf(b) === town && s.buildings[b.id].level > 0);

const MONSTER_FILES = new Map([
  ...ZONES.flatMap((z) => [[z.boss.name, `boss${z.id}`] as const, ...z.monsters.map((m, i) => [m.name, `mob${z.id}-${i}`] as const)]),
  ...DUNGEONS.map((d) => [d.boss.name, `dboss-${d.id}`] as const),
  ...TRIALS.map((t, i) => [t.boss.name, `trial${i + 1}`] as const),
]);

/** Everyone's picture is the same height, so their race decides how tall they stand. */
export const RACE_HEIGHT: Record<RaceId, number> = {
  human: 1, elf: 1.02, beastkin: 0.97, demon: 1.02, undead: 1.02, orc: 1.12, dragonkin: 1.1, dwarf: 0.82, goblin: 0.84,
};

const dir = `${import.meta.env.BASE_URL}art/`;
export const art = {
  map: (town: number) => `${dir}town/map${town || ''}.webp`,
  building: (id: BuildingId) => `${dir}buildings/${id}.webp`,
  npc: (id: string) => `${dir}npcs/${id}.webp`,
  npcStrike: (id: string) => `${dir}npcs/${id}-strike.webp`,
  /** The bare hero in this class's armour of that rarity: no weapon, helm or cloak. */
  body: (id: string | null, armor: Rarity, pose: HeroPose) => `${dir}heroes/${id ?? 'novice'}-${armor}-${pose}.webp`,
  /** Used both as an inventory icon and as a layer on the hero. */
  gear: (kind: string, rarity: Rarity) => `${dir}gear/${kind}-${rarity}.webp`,
  /** The two highest promotions have a picture of their own. */
  classArt: (id: ClassId, tier = 0) => `${dir}classes/${id}${tier >= 3 ? `-${tier}` : ''}.webp`,
  icon: (name: string) => `${dir}icons/${name}.webp`,
  /** Elites carry a prefix ("거대한 들쥐"), so match on the end of the name. */
  monster: (name: string) => {
    const file = MONSTER_FILES.get(name) ?? [...MONSTER_FILES].find(([base]) => name.endsWith(base))?.[1];
    return `${dir}monsters/${file}.webp`;
  },
  zone: (id: number) => `${dir}battle/zone${id}.webp`,
  shop: (name: string) => `${dir}shop/${name}.webp`,
  /** Four moments of a skill in one picture, two by two. */
  fx: (kind: string) => `${dir}battle/fx-${kind}.webp`,
  dungeon: (id: DungeonId) => `${dir}battle/dungeon-${id}.webp`,
};

/** The ultimate wears the class's own icon, or a lock before the hero has a class. */
export const skillIcon = (id: SkillId, heroClass: ClassId | null): string =>
  id === 'class_ultimate' ? `skill-${heroClass ?? 'lock'}` : `skill-${id}`;
