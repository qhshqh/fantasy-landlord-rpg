import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Lock, Maximize2, Minus, Plus, X } from 'lucide-react';
import { BUILDINGS, NPCS, RACES } from '../data/gameData';
import { difficultyName } from '../data/rpgData';
import { art, BUILDING_SPOTS, MAP_H, MAP_PAD, MAP_W, PLAZA, RACE_HEIGHT, isTownOpen, townOf, TOWNS } from '../data/townData';
import { CONSUMABLES, PRODUCE, TREND_MS } from '../data/estateData';
import type { BuildingId, DerivedStats, SaveState } from '../types/game';
import type { GameActions } from '../useGame';
import { formatNum, getBuildingCost } from '../utils/format';
import { harvestReady, trendOf } from '../utils/estate';
import { gearLook, isContentUnlocked, ownedBuildings } from '../utils/rpg';
import { GameIcon } from './GameIcon';
import { HeroFigure } from './HeroFigure';
import { BuildingSheet, HeroSheet, NpcSheet } from './TownSheets';

export type TownPick = { kind: 'building'; id: BuildingId } | { kind: 'npc'; id: string } | { kind: 'hero' };

interface Props {
  state: SaveState;
  stats: DerivedStats;
  actions: GameActions;
  slot: number; // the running half hour, which decides the city trend
  onFight: () => void;
}
interface Point {
  x: number;
  y: number;
}
interface Walker extends Point {
  home: Point;
  route: Point[];
  rest: number;
  flip: boolean;
}
interface OverlapMenu {
  x: number; // screen-relative inside .town
  y: number;
  items: TownPick[];
}

const MAX_ZOOM = 1.65;
const SWIPE_PX = 60;
const WORLD_H = MAP_H + MAP_PAD * 2;
const WALK_SPEED = 46; // map pixels per second
const CHAT_SEC = 7;
const HERO = 'hero';
/** More job seekers than this crowd the plaza; the guild menu lists them all. */
const MAX_STRANGERS = 4;

const nearby = (p: Point, spread: number): Point => ({
  x: p.x + (Math.random() - 0.5) * spread,
  y: p.y + (Math.random() - 0.5) * spread * 0.45,
});
/** Stand slightly outside the front corner so NPCs crowd buildings less. */
const besideLot = (id: BuildingId, order: number): Point => {
  const { x, y, size } = BUILDING_SPOTS[id];
  const side = order % 2 ? 1 : -1;
  return { x: x + side * size * (0.56 - Math.floor(order / 2) * 0.1), y: y + 22 + Math.floor(order / 2) * 38 };
};
/** A spot on the plaza ring, on the side facing `from` so the walk never crosses the fountain. */
const plazaSpot = (from: Point, spread: number): Point => {
  const angle = Math.atan2((from.y - PLAZA.y) / PLAZA.ry, (from.x - PLAZA.x) / PLAZA.rx) + (Math.random() - 0.5) * spread;
  return { x: PLAZA.x + Math.cos(angle) * PLAZA.rx, y: PLAZA.y + Math.sin(angle) * PLAZA.ry };
};
const strollNear = (home: Point, at: Point, spread: number): Point =>
  home === PLAZA ? plazaSpot(at, 1.1) : nearby(home, spread);

const pickKey = (p: TownPick) => (p.kind === 'hero' ? 'hero' : `${p.kind}:${p.id}`);

/** The towns side by side: swipe or use the arrows to go from one to the next. */
export const TownMap: React.FC<Props> = (props) => {
  const { state, actions, slot } = props;
  const raided = BUILDINGS.find((b) => b.id === state.raid?.buildingId);
  const raidTown = raided ? townOf(raided) : -1;
  const [{ town, from }, setTown] = useState(() => ({ town: Math.max(0, raidTown), from: Math.max(0, raidTown) }));
  const trend = trendOf(slot);
  const now = Date.now();
  const owned = ownedBuildings(state).map((b) => b.id);
  const ready = owned.reduce((sum, id) => sum + harvestReady(state, id, now), 0);
  const turn = (step: number) =>
    setTown((cur) => (TOWNS[cur.town + step] && isTownOpen(state, cur.town + step) ? { town: cur.town + step, from: cur.town } : cur));
  return (
    <div className="town">
      <TownScene key={town} {...props} town={town} enter={Math.sign(town - from)} onTurn={turn} />
      <nav className="town-nav" aria-label="타운 이동">
        <button className={`icon-btn ${raidTown >= 0 && raidTown < town ? 'alarm' : ''}`} aria-label="이전 타운" disabled={town === 0} onClick={() => turn(-1)}>
          <ChevronLeft size={18} />
        </button>
        <span aria-live="polite">
          <b>{TOWNS[town]}</b>
          {town + 1 < TOWNS.length && !isTownOpen(state, town + 1) ? `${TOWNS[town + 1]}는 ${difficultyName(town + 1)}부터` : `${town + 1} / ${TOWNS.length}`}
        </span>
        <button className={`icon-btn ${raidTown > town ? 'alarm' : ''}`} aria-label="다음 타운" disabled={!isTownOpen(state, town + 1)} onClick={() => turn(1)}>
          {town + 1 < TOWNS.length && !isTownOpen(state, town + 1) ? <Lock size={16} /> : <ChevronRight size={18} />}
        </button>
      </nav>
      <div className="town-trend">
        <b>{trend.name}</b> {trend.buildings.filter((id) => state.buildings[id].level > 0 || isContentUnlocked(state, BUILDINGS.find((b) => b.id === id)!.unlockZone)).map((id) => BUILDINGS.find((b) => b.id === id)!.name).join('·')} {trend.desc}{' '}
        <em>{Math.ceil(((slot + 1) * TREND_MS - now) / 60_000)}분 남음</em>
      </div>
      <div className="town-harvest">
        {state.consumables.goldTicket > 0 && (
          <button className="btn-outline" title={CONSUMABLES.goldTicket.desc} onClick={actions.useTicket}>
            <GameIcon name="item-ticket" size={24} /> 월세 10분 <b>×{state.consumables.goldTicket}</b>
          </button>
        )}
        {owned.length > 0 && (
          <button className="btn-gold" disabled={ready < 1} onClick={() => actions.harvest(owned)}>
            전체 수확{ready > 0 && ` ${ready}`}
          </button>
        )}
      </div>
    </div>
  );
};

const TownScene: React.FC<Props & { town: number; enter: number; onTurn: (step: number) => void }> = ({ state, stats, actions, slot, onFight, town, enter, onTurn }) => {
  const frameRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const view = useRef({ x: 0, y: 0, scale: 0 });
  /** Fingers (or the mouse) currently on the map. */
  const pointers = useRef(new Map<number, Point>());
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const swipe = useRef<Point | null>(null); // where a one-finger drag began
  const walkers = useRef(new Map<string, Walker>());
  const walkerEls = useRef(new Map<string, HTMLButtonElement>());
  const [pick, setPick] = useState<TownPick | null>(null);
  const [overlap, setOverlap] = useState<OverlapMenu | null>(null);
  const [chat, setChat] = useState<string | null>(null);

  // Everyone who could be met right now: hired companions plus those still looking for a lord.
  const buildings = useMemo(() => BUILDINGS.filter((b) => townOf(b) === town), [town]);
  const people = useMemo(() => {
    let strangers = 0;
    return NPCS.filter((n) => {
      const { recruited, assignedBuilding } = state.npcs[n.id];
      const work = BUILDINGS.find((b) => b.id === assignedBuilding);
      // Idle members rest in the first town; job seekers wait in the town that opened to them
      if ((work ? townOf(work) : recruited ? 0 : townOf(BUILDINGS.find((b) => b.id === n.preferredBuilding)!)) !== town) return false;
      return recruited || (isContentUnlocked(state, n.unlockZone) && ++strangers <= MAX_STRANGERS);
    });
  }, [state, town]);
  const homes = useRef(new Map<string, Point>());
  useEffect(() => {
    const next = new Map<string, Point>([[HERO, PLAZA]]);
    const crowd: Partial<Record<BuildingId, number>> = {};
    for (const n of people) {
      const own = state.npcs[n.id];
      const wish = buildings.find((b) => b.id === n.preferredBuilding)?.id;
      const at = own.recruited ? own.assignedBuilding : wish;
      if (at) crowd[at] = (crowd[at] ?? 0) + 1;
      next.set(n.id, at ? besideLot(at, crowd[at]! - 1) : PLAZA);
    }
    homes.current = next;
  }, [people, buildings, state.npcs]);

  /** Minimum scale always fits the full width of the 1536px estate so buildings are never cropped on phones. */
  const getFitScale = (frame: HTMLDivElement) => {
    const byW = (frame.clientWidth / MAP_W) * 0.99;
    const byH = (frame.clientHeight / MAP_H) * 0.98;
    // On portrait screens (frame taller than 3:2), fit by width so extended top/bottom terrain fills the screen
    return frame.clientHeight / Math.max(1, frame.clientWidth) > MAP_H / MAP_W ? byW : Math.min(byW, byH);
  };

  const applyView = (next: Partial<typeof view.current>) => {
    const frame = frameRef.current;
    const world = worldRef.current;
    if (!frame || !world) return;
    const fit = getFitScale(frame);
    const v = { ...view.current, ...next };
    v.scale = Math.min(MAX_ZOOM, Math.max(fit, v.scale));
    const scaledW = MAP_W * v.scale;
    const scaledH = WORLD_H * v.scale;
    v.x =
      scaledW <= frame.clientWidth
        ? (frame.clientWidth - scaledW) / 2
        : Math.min(0, Math.max(frame.clientWidth - scaledW, v.x));
    v.y =
      scaledH <= frame.clientHeight
        ? (frame.clientHeight - scaledH) / 2
        : Math.min(0, Math.max(frame.clientHeight - scaledH, v.y));
    view.current = v;
    world.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.scale})`;
    world.style.setProperty('--zoom', String(Math.max(0.42, v.scale)));
  };

  const resetOverview = () => {
    const frame = frameRef.current;
    if (!frame) return;
    const fit = getFitScale(frame);
    applyView({
      scale: fit,
      x: (frame.clientWidth - MAP_W * fit) / 2,
      y: frame.clientHeight / 2 - (MAP_PAD + MAP_H / 2) * fit,
    });
  };

  // Always re-center camera and close stale sheets when switching between Town 1 & Town 2
  useEffect(() => {
    setPick(null);
    setOverlap(null);
    resetOverview();
  }, [town]);

  const zoomAt = (factor: number, cx?: number, cy?: number) => {
    const frame = frameRef.current;
    if (!frame) return;
    const px = cx ?? frame.clientWidth / 2;
    const py = cy ?? frame.clientHeight / 2;
    const { x, y, scale } = view.current;
    const fit = getFitScale(frame);
    const next = Math.min(MAX_ZOOM, Math.max(fit, scale * factor));
    applyView({ scale: next, x: px - ((px - x) / scale) * next, y: py - ((py - y) / scale) * next });
  };

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    let lastW = 0;
    const centre = () => {
      const fit = getFitScale(frame);
      const widthChanged = Math.abs(frame.clientWidth - lastW) > 12;
      lastW = frame.clientWidth;
      const scale = !view.current.scale || widthChanged ? fit : Math.max(fit, view.current.scale);
      applyView({
        scale,
        x: (frame.clientWidth - MAP_W * scale) / 2,
        y: frame.clientHeight / 2 - (MAP_PAD + MAP_H / 2) * scale,
      });
    };
    centre();
    const watcher = new ResizeObserver(centre);
    watcher.observe(frame);
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const box = frame.getBoundingClientRect();
      zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - box.left, e.clientY - box.top);
    };
    frame.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      watcher.disconnect();
      frame.removeEventListener('wheel', onWheel);
    };
  }, []);

  // People stroll between their workplace and the plaza
  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      for (const [id, home] of homes.current) {
        let w = walkers.current.get(id);
        if (!w) {
          w = { ...(home === PLAZA ? plazaSpot(PLAZA, Math.PI * 2) : nearby(home, 50)), home, route: [], rest: Math.random() * 5, flip: false };
          walkers.current.set(id, w);
        }
        if (w.home.x !== home.x || w.home.y !== home.y) {
          w.home = home;
          w.route = [plazaSpot(w, 0.4), strollNear(home, home, 40)];
        }
        const target = w.route[0];
        if (still) {
          if (w.route.length) Object.assign(w, w.route.at(-1), { route: [] });
        } else if (target) {
          const dx = target.x - w.x;
          const dy = target.y - w.y;
          const dist = Math.hypot(dx, dy);
          const move = WALK_SPEED * dt;
          if (dist <= move) w.route.shift();
          else {
            w.x += (dx / dist) * move;
            w.y += (dy / dist) * move;
            if (Math.abs(dx) > 4) w.flip = dx < 0;
          }
          if (!w.route.length) w.rest = 3 + Math.random() * 7;
        } else if ((w.rest -= dt) <= 0) {
          const visit = Math.random() < 0.35;
          w.route = visit ? [plazaSpot(w, 0.8), strollNear(home, w, 50)] : [strollNear(home, w, 60)];
        }
        const el = walkerEls.current.get(id);
        if (!el) continue;
        el.style.transform = `translate(${w.x}px, ${w.y}px) translate(-50%, -100%)`;
        el.style.zIndex = String(Math.round(w.y));
        el.classList.toggle('walking', w.route.length > 0);
        el.classList.toggle('flip', w.flip);
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      const ids = [...homes.current.keys()].filter((key) => key !== HERO);
      setChat(ids[Math.floor(Math.random() * ids.length)] ?? null);
    }, CHAT_SEC * 1000);
    return () => clearInterval(id);
  }, []);

  const release = (e: React.PointerEvent) => {
    const start = swipe.current;
    swipe.current = null;
    // The whole width is on screen, so a sideways drag has nothing to pan and turns to the next town instead
    if (start && frameRef.current && view.current.scale <= getFitScale(frameRef.current) * 1.02) {
      const dx = e.clientX - start.x;
      if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(e.clientY - start.y) * 1.5) onTurn(dx < 0 ? 1 : -1);
    }
    pointers.current.delete(e.pointerId);
    const [left] = pointers.current.values();
    if (left && drag.current) drag.current = { ...left, moved: true };
  };
  const pinch = (still: Point, from: Point, to: Point) => {
    const box = frameRef.current!.getBoundingClientRect();
    const gap = (p: Point) => Math.max(1, Math.hypot(p.x - still.x, p.y - still.y));
    applyView({ x: view.current.x + (to.x - from.x) / 2, y: view.current.y + (to.y - from.y) / 2 });
    zoomAt(gap(to) / gap(from), (to.x + still.x) / 2 - box.left, (to.y + still.y) / 2 - box.top);
  };

  /**
   * Overlap-aware targeting: when buildings and NPCs overlap or stand close together,
   * show a compact quick-picker right where the user tapped so either can be selected in 1 tap.
   */
  const choose = (primary: TownPick) => (e: React.MouseEvent) => {
    e.stopPropagation();
    if (drag.current?.moved) return;

    const frame = frameRef.current;
    if (!frame || e.detail === 0) {
      // Keyboard Enter/Space activation opens directly
      setOverlap(null);
      setPick(primary);
      return;
    }

    const box = frame.getBoundingClientRect();
    const sx = e.clientX - box.left;
    const sy = e.clientY - box.top;
    const mx = (sx - view.current.x) / view.current.scale;
    const my = (sy - view.current.y) / view.current.scale - MAP_PAD;

    const found: TownPick[] = [primary];
    const seen = new Set<string>([pickKey(primary)]);
    const add = (p: TownPick) => {
      const k = pickKey(p);
      if (!seen.has(k)) {
        seen.add(k);
        found.push(p);
      }
    };

    // Check nearby walkers (NPCs & Hero) within generous touch radius
    const personRadius = Math.max(58, 42 / Math.max(0.4, view.current.scale));
    for (const [id, w] of walkers.current) {
      const dist = Math.hypot(mx - w.x, my - (w.y - 54));
      if (dist <= personRadius) {
        add(id === HERO ? { kind: 'hero' } : { kind: 'npc', id });
      }
    }

    // Check nearby buildings whose footprint overlaps the click point
    for (const b of buildings) {
      const spot = BUILDING_SPOTS[b.id];
      const halfW = spot.size * 0.44;
      const topY = spot.y - spot.size * 0.82;
      const botY = spot.y + 30;
      if (mx >= spot.x - halfW && mx <= spot.x + halfW && my >= topY && my <= botY) {
        add({ kind: 'building', id: b.id });
      }
    }

    if (found.length <= 1) {
      setOverlap(null);
      setPick(primary);
    } else {
      setPick(null);
      setOverlap({
        x: Math.max(110, Math.min(box.width - 110, sx)),
        y: Math.max(70, Math.min(box.height - 90, sy)),
        items: found.slice(0, 5),
      });
    }
  };

  const setWalkerEl = (id: string) => (el: HTMLButtonElement | null) => {
    if (el) walkerEls.current.set(id, el);
    else walkerEls.current.delete(id);
  };

  return (
    <>
      <div
        ref={frameRef}
        className={`town-frame ${enter > 0 ? 'from-right' : enter < 0 ? 'from-left' : ''}`}
        onClick={() => {
          if (!drag.current?.moved && overlap) setOverlap(null);
        }}
        onPointerDown={(e) => {
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          const alone = pointers.current.size === 1;
          swipe.current = alone ? { x: e.clientX, y: e.clientY } : null;
          if (alone) drag.current = { x: e.clientX, y: e.clientY, moved: false };
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onPointerLeave={release}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || !pointers.current.has(e.pointerId)) return;
          const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
          const before = pointers.current.get(e.pointerId)!;
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (other) {
            pinch(other, before, { x: e.clientX, y: e.clientY });
            d.moved = true;
            return;
          }
          if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
          if (!d.moved) e.currentTarget.setPointerCapture(e.pointerId);
          applyView({ x: view.current.x + e.clientX - d.x, y: view.current.y + e.clientY - d.y });
          drag.current = { x: e.clientX, y: e.clientY, moved: true };
        }}
      >
        <div ref={worldRef} className="town-world" style={{ width: MAP_W, height: WORLD_H, backgroundImage: `url(${art.map(town)})` }}>
          <div className="town-map-core" style={{ top: MAP_PAD, width: MAP_W, height: MAP_H }}>
            {buildings.map((b) => {
              const spot = BUILDING_SPOTS[b.id];
              const level = state.buildings[b.id].level;
              const open = level > 0 || isContentUnlocked(state, b.unlockZone);
              const cost = getBuildingCost(b.id, level);
              const active = pick?.kind === 'building' && pick.id === b.id;
              const raid = state.raid?.buildingId === b.id;
              return (
                <button
                  key={b.id}
                  className={`town-building ${raid ? 'raided' : ''} ${trendOf(slot).buildings.includes(b.id) && level ? 'hot' : ''} ${level ? 'owned' : open ? 'for-sale' : 'closed'} ${active ? 'active' : ''}`}
                  style={{ left: spot.x, top: spot.y + 4, width: spot.size, zIndex: spot.y }}
                  onClick={choose({ kind: 'building', id: b.id })}
                  aria-label={`${raid ? '습격당함! ' : ''}${b.name}${level ? ` 레벨 ${level}` : open ? ' 매입 가능' : ' 잠김'}`}
                >
                  <img src={art.building(b.id)} alt="" draggable={false} />
                  {level > 0 && (
                    <span className="rent-coin" style={{ animationDelay: `${(spot.x % 7) * 0.4}s` }}>
                      +{formatNum(stats.buildingRents[b.id] * 4)}
                    </span>
                  )}
                  {raid && <span className="raid-badge">⚔️ 습격! 탈환</span>}
                  <span className="town-plate">
                    {!open && <Lock size="1em" />}
                    <b>{b.name}</b>
                    {level > 0 ? <em>Lv.{level}</em> : open ? <em>매입 {formatNum(cost)}G</em> : null}
                    {level > 0 && state.gold >= cost && <i title="증축 가능">▲</i>}
                  </span>
                </button>
              );
            })}

            {buildings.map((b) => {
              const count = harvestReady(state, b.id, Date.now());
              const { item } = PRODUCE[b.id];
              const spot = BUILDING_SPOTS[b.id];
              return count > 0 ? (
                <button
                  key={b.id}
                  className="harvest-bubble"
                  style={{ left: spot.x + spot.size * 0.3, top: spot.y - spot.size * 0.72 }}
                  aria-label={`${b.name} 수확 ${count}개`}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!drag.current?.moved) actions.harvest([b.id]);
                  }}
                >
                  <img src={art.icon(item === 'gems' ? 'ui-gem' : CONSUMABLES[item].icon)} alt="" draggable={false} />
                  <b>{count}</b>
                </button>
              ) : null;
            })}

            <button ref={setWalkerEl(HERO)} className="town-person lord" onClick={choose({ kind: 'hero' })} aria-label="내 영웅">
              <HeroFigure heroClass={state.heroClass} gear={gearLook(state.equipped)} />
              <span className="person-name">나</span>
            </button>
            {people.map((n) => {
              const own = state.npcs[n.id];
              return (
                <button
                  key={n.id}
                  ref={setWalkerEl(n.id)}
                  className={`town-person ${own.recruited ? '' : 'stranger'}`}
                  onClick={choose({ kind: 'npc', id: n.id })}
                  aria-label={`${n.name}, ${own.recruited ? `레벨 ${own.level}` : '영입 가능'}`}
                >
                  {chat === n.id && <span className="person-chat">{n.quote}</span>}
                  <img src={art.npc(n.id)} alt="" draggable={false} style={{ height: 150 * RACE_HEIGHT[n.race] }} />
                  <span className="person-name" style={{ color: RACES[n.race].color }}>
                    {own.recruited ? `${n.name} ${own.level}` : `${n.name} !`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Overlap quick-picker when buildings & NPCs are close */}
      {overlap && (
        <div
          className="town-chooser"
          style={{ left: overlap.x, top: overlap.y }}
          role="menu"
          aria-label="겹친 대상 선택"
        >
          <div className="town-chooser-head">
            <span>대상 선택</span>
            <button className="town-chooser-x" aria-label="닫기" onClick={() => setOverlap(null)}>
              <X size={13} />
            </button>
          </div>
          {overlap.items.map((item) => {
            if (item.kind === 'building') {
              const b = BUILDINGS.find((x) => x.id === item.id)!;
              const lv = state.buildings[item.id].level;
              return (
                <button
                  key={pickKey(item)}
                  className="town-chooser-item"
                  onClick={() => {
                    setOverlap(null);
                    setPick(item);
                  }}
                >
                  <img src={art.building(item.id)} alt="" />
                  <span>
                    <b>{b.name}</b>
                    <em>{lv > 0 ? `Lv.${lv}` : '건물'}</em>
                  </span>
                </button>
              );
            }
            if (item.kind === 'npc') {
              const n = NPCS.find((x) => x.id === item.id)!;
              const own = state.npcs[item.id];
              return (
                <button
                  key={pickKey(item)}
                  className="town-chooser-item"
                  onClick={() => {
                    setOverlap(null);
                    setPick(item);
                  }}
                >
                  <img src={art.npc(item.id)} alt="" />
                  <span>
                    <b style={{ color: RACES[n.race].color }}>{n.name}</b>
                    <em>{own.recruited ? `${RACES[n.race].name} Lv.${own.level}` : '영입 가능'}</em>
                  </span>
                </button>
              );
            }
            return (
              <button
                key="hero"
                className="town-chooser-item"
                onClick={() => {
                  setOverlap(null);
                  setPick(item);
                }}
              >
                <HeroFigure heroClass={state.heroClass} gear={gearLook(state.equipped)} className="chooser-hero" />
                <span>
                  <b>내 영웅</b>
                  <em>Lv.{state.heroLevel}</em>
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="town-zoom">
        <button className="icon-btn" aria-label="전체 타운 보기" title="전체 타운 보기" onClick={resetOverview}>
          <Maximize2 size={15} />
        </button>
        <button className="icon-btn" aria-label="지도 확대" onClick={() => zoomAt(1.25)}>
          <Plus size={16} />
        </button>
        <button className="icon-btn" aria-label="지도 축소" onClick={() => zoomAt(0.8)}>
          <Minus size={16} />
        </button>
      </div>

      {pick && (
        <aside className={`town-sheet ${pick.kind === 'building' && BUILDING_SPOTS[pick.id].x > MAP_W / 2 ? 'left' : ''}`}>
          <button className="icon-btn sheet-close" aria-label="닫기" onClick={() => setPick(null)}>
            <X size={16} />
          </button>
          {pick.kind === 'building' && <BuildingSheet id={pick.id} state={state} stats={stats} actions={actions} onPick={setPick} slot={slot} onFight={onFight} />}
          {pick.kind === 'npc' && <NpcSheet id={pick.id} state={state} actions={actions} onPick={setPick} />}
          {pick.kind === 'hero' && <HeroSheet state={state} stats={stats} />}
        </aside>
      )}
    </>
  );
};
