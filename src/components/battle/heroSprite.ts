import { HERO_RIG, WEAPON_KIND, type HeroPose } from '../../data/heroRig';
import { art } from '../../data/townData';
import type { ClassId, Gear } from '../../types/game';
import { image } from './sprites';

/** The finished sprite has the feet at its bottom centre and room for a raised greatsword. */
const WIDTH = 1500;
const HEADROOM = 170;
/** Painted smaller than the source art: four poses in full size would eat a phone's memory. */
export const SPRITE_SCALE = 0.6;
const cache = new Map<string, HTMLCanvasElement>();
const CACHE_MAX = 12;

/**
 * The hero wearing this gear: cloak, weapon, body, helm, painted back to front.
 * Null until every layer has loaded, so nobody sees a half-dressed hero.
 */
export function heroSprite(heroClass: ClassId | null, gear: Gear, pose: HeroPose): HTMLCanvasElement | null {
  const key = [heroClass, gear.weapon, gear.armor, gear.helm, gear.cloak, pose].join();
  const known = cache.get(key);
  if (known) return known;

  const kind = WEAPON_KIND[heroClass ?? 'novice'];
  const body = image(art.body(heroClass, gear.armor ?? 'common', pose));
  const weapon = image(art.gear(kind, gear.weapon ?? 'common'));
  const helm = gear.helm ? image(art.gear('helm', gear.helm)) : undefined;
  const cloak = gear.cloak ? image(art.gear('cloak', gear.cloak)) : undefined;
  if (!body || !weapon || helm === null || cloak === null) return null;

  const { hand, head, neck, centre } = HERO_RIG.poses[pose];
  const sprite = document.createElement('canvas');
  sprite.width = WIDTH * SPRITE_SCALE;
  sprite.height = (HERO_RIG.feet + HEADROOM) * SPRITE_SCALE;
  const c = sprite.getContext('2d')!;
  c.imageSmoothingQuality = 'high';
  c.scale(SPRITE_SCALE, SPRITE_SCALE);
  c.translate(WIDTH / 2 - centre, HEADROOM);
  /** Runs `paint` with the origin on a joint of the body. */
  const at = (joint: { x: number; y: number; angle: number }, paint: () => void) => {
    c.save();
    c.translate(joint.x, joint.y);
    c.rotate((joint.angle * Math.PI) / 180);
    paint();
    c.restore();
  };

  /** Draws a layer so that its own pixel (x, y) lands on the origin. */
  const pin = (layer: HTMLImageElement, scale: number, x: number, y: number) =>
    c.drawImage(layer, -x * scale, -y * scale, layer.width * scale, layer.height * scale);

  if (cloak) at(neck, () => pin(cloak, HERO_RIG.cloak.scale, ...HERO_RIG.cloak.neck[gear.cloak!]));
  const { scale, grip, haft } = HERO_RIG.weapons[kind];
  at(hand, () => pin(weapon, scale, haft[gear.weapon ?? 'common'], weapon.height - grip));

  // The body goes through its own layer: hair above the helm's brim has to be cut away first
  const skin = document.createElement('canvas');
  skin.width = body.width;
  skin.height = body.height;
  const b = skin.getContext('2d')!;
  b.drawImage(body, 0, 0);
  if (helm) {
    b.translate(head.x, head.y);
    b.rotate((head.angle * Math.PI) / 180);
    b.clearRect(-400, -600, 800, 600 + HERO_RIG.helm.brim);
  }
  c.drawImage(skin, 0, 0);
  if (helm) at(head, () => pin(helm, HERO_RIG.helm.scale, ...HERO_RIG.helm.face[gear.helm!]));

  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
  cache.set(key, sprite);
  return sprite;
}
