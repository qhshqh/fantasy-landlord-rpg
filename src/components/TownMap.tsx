import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Lock, Minus, Plus, X } from 'lucide-react';
import { BUILDINGS, NPCS, RACES } from '../data/gameData';
import { art, BUILDING_SPOTS, MAP_H, MAP_W, PLAZA } from '../data/townData';
import type { BuildingId, DerivedStats, SaveState } from '../types/game';
import type { GameActions } from '../useGame';
import { formatNum, getBuildingCost } from '../utils/format';
import { gearLook, isContentUnlocked } from '../utils/rpg';
import { HeroFigure } from './HeroFigure';
import { BuildingSheet, HeroSheet, NpcSheet } from './TownSheets';

export type TownPick = { kind: 'building'; id: BuildingId } | { kind: 'npc'; id: string } | { kind: 'hero' };

interface Props {
  state: SaveState;
  stats: DerivedStats;
  actions: GameActions;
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

const MAX_ZOOM = 1.6;
const WALK_SPEED = 46; // map pixels per second
const CHAT_SEC = 7;
const HERO = 'hero';

const nearby = (p: Point, spread: number): Point => ({
  x: p.x + (Math.random() - 0.5) * spread,
  y: p.y + (Math.random() - 0.5) * spread * 0.45,
});
/** Beside the front corner of a lot, alternating sides so people do not cover the name plate. */
const besideLot = (id: BuildingId, order: number): Point => {
  const { x, y, size } = BUILDING_SPOTS[id];
  const side = order % 2 ? 1 : -1;
  return { x: x + side * size * (0.5 - Math.floor(order / 2) * 0.12), y: y + 8 + Math.floor(order / 2) * 40 };
};
/** A spot on the plaza ring, on the side facing `from` so the walk never crosses the fountain. */
const plazaSpot = (from: Point, spread: number): Point => {
  const angle = Math.atan2((from.y - PLAZA.y) / PLAZA.ry, (from.x - PLAZA.x) / PLAZA.rx) + (Math.random() - 0.5) * spread;
  return { x: PLAZA.x + Math.cos(angle) * PLAZA.rx, y: PLAZA.y + Math.sin(angle) * PLAZA.ry };
};
const strollNear = (home: Point, at: Point, spread: number): Point =>
  home === PLAZA ? plazaSpot(at, 1.1) : nearby(home, spread);

export const TownMap: React.FC<Props> = ({ state, stats, actions }) => {
  const frameRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const view = useRef({ x: 0, y: 0, scale: 0 });
  /** Fingers (or the mouse) currently on the map. */
  const pointers = useRef(new Map<number, Point>());
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const walkers = useRef(new Map<string, Walker>());
  const walkerEls = useRef(new Map<string, HTMLButtonElement>());
  const [pick, setPick] = useState<TownPick | null>(null);
  const [chat, setChat] = useState<string | null>(null);

  // Everyone who could be met right now: hired companions plus those still looking for a lord.
  const people = useMemo(
    () => NPCS.filter((n) => state.npcs[n.id].recruited || isContentUnlocked(state, n.unlockZone)),
    [state]
  );
  const homes = useRef(new Map<string, Point>());
  useEffect(() => {
    // Workers stay by their building, idle companions on the plaza, and newcomers wait
    // beside the building they would be best at.
    const next = new Map<string, Point>([[HERO, PLAZA]]);
    const crowd: Partial<Record<BuildingId, number>> = {};
    for (const n of people) {
      const own = state.npcs[n.id];
      const at = own.recruited ? own.assignedBuilding : n.preferredBuilding;
      if (at) crowd[at] = (crowd[at] ?? 0) + 1;
      next.set(n.id, at ? besideLot(at, crowd[at]! - 1) : PLAZA);
    }
    homes.current = next;
  }, [people, state.npcs]);

  const applyView = (next: Partial<typeof view.current>) => {
    const frame = frameRef.current;
    const world = worldRef.current;
    if (!frame || !world) return;
    const cover = Math.max(frame.clientWidth / MAP_W, frame.clientHeight / MAP_H);
    const v = { ...view.current, ...next };
    v.scale = Math.min(MAX_ZOOM, Math.max(cover, v.scale));
    v.x = Math.min(0, Math.max(frame.clientWidth - MAP_W * v.scale, v.x));
    v.y = Math.min(0, Math.max(frame.clientHeight - MAP_H * v.scale, v.y));
    view.current = v;
    world.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.scale})`;
    world.style.setProperty('--zoom', String(v.scale)); // labels divide by this to stay readable
  };

  const zoomAt = (factor: number, cx?: number, cy?: number) => {
    const frame = frameRef.current;
    if (!frame) return;
    const px = cx ?? frame.clientWidth / 2;
    const py = cy ?? frame.clientHeight / 2;
    const { x, y, scale } = view.current;
    const cover = Math.max(frame.clientWidth / MAP_W, frame.clientHeight / MAP_H);
    const next = Math.min(MAX_ZOOM, Math.max(cover, scale * factor));
    applyView({ scale: next, x: px - ((px - x) / scale) * next, y: py - ((py - y) / scale) * next });
  };

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const centre = () => {
      const cover = Math.max(frame.clientWidth / MAP_W, frame.clientHeight / MAP_H);
      const scale = view.current.scale || cover;
      applyView({ scale, x: frame.clientWidth / 2 - PLAZA.x * scale, y: frame.clientHeight / 2 - PLAZA.y * scale });
    };
    centre();
    const watcher = new ResizeObserver(centre);
    watcher.observe(frame);
    // React attaches wheel listeners as passive, which cannot stop the page from scrolling.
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
    // Reads the ref: `people` is rebuilt several times a second and would keep restarting the timer
    const id = setInterval(() => {
      const ids = [...homes.current.keys()].filter((key) => key !== HERO);
      setChat(ids[Math.floor(Math.random() * ids.length)] ?? null);
    }, CHAT_SEC * 1000);
    return () => clearInterval(id);
  }, []);

  const release = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    // The finger that stays down carries on panning from where it is
    const [left] = pointers.current.values();
    if (left && drag.current) drag.current = { ...left, moved: true };
  };
  /** One finger moved while the other stayed: zoom by the change in distance, around their midpoint. */
  const pinch = (still: Point, from: Point, to: Point) => {
    const box = frameRef.current!.getBoundingClientRect();
    const gap = (p: Point) => Math.max(1, Math.hypot(p.x - still.x, p.y - still.y));
    applyView({ x: view.current.x + (to.x - from.x) / 2, y: view.current.y + (to.y - from.y) / 2 });
    zoomAt(gap(to) / gap(from), (to.x + still.x) / 2 - box.left, (to.y + still.y) / 2 - box.top);
  };

  const choose = (next: TownPick) => () => {
    if (!drag.current?.moved) setPick(next);
  };
  const setWalkerEl = (id: string) => (el: HTMLButtonElement | null) => {
    if (el) walkerEls.current.set(id, el);
    else walkerEls.current.delete(id);
  };

  return (
    <div className="town">
      <div
        ref={frameRef}
        className="town-frame"
        onPointerDown={(e) => {
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pointers.current.size === 1) drag.current = { x: e.clientX, y: e.clientY, moved: false };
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
        <div ref={worldRef} className="town-world" style={{ width: MAP_W, height: MAP_H, backgroundImage: `url(${art.map})` }}>
          {BUILDINGS.map((b) => {
            const spot = BUILDING_SPOTS[b.id];
            const level = state.buildings[b.id].level;
            const open = isContentUnlocked(state, b.unlockZone);
            const cost = getBuildingCost(b.id, level);
            const active = pick?.kind === 'building' && pick.id === b.id;
            return (
              <button
                key={b.id}
                className={`town-building ${level ? 'owned' : open ? 'for-sale' : 'closed'} ${active ? 'active' : ''}`}
                style={{ left: spot.x, top: spot.y + 4, width: spot.size, zIndex: spot.y }}
                onClick={choose({ kind: 'building', id: b.id })}
                aria-label={`${b.name}${level ? ` 레벨 ${level}` : open ? ' 매입 가능' : ' 잠김'}`}
              >
                <img src={art.building(b.id)} alt="" draggable={false} />
                {level > 0 && (
                  <span className="rent-coin" style={{ animationDelay: `${(spot.x % 7) * 0.4}s` }}>
                    +{formatNum(stats.buildingRents[b.id] * 4)}
                  </span>
                )}
                <span className="town-plate">
                  {!open && <Lock size="1em" />}
                  <b>{b.name}</b>
                  {level > 0 ? <em>Lv.{level}</em> : open ? <em>매입 {formatNum(cost)}G</em> : null}
                  {level > 0 && state.gold >= cost && <i title="증축 가능">▲</i>}
                </span>
              </button>
            );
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
                <img src={art.npc(n.id)} alt="" draggable={false} />
                <span className="person-name" style={{ color: RACES[n.race].color }}>
                  {own.recruited ? `${n.name} ${own.level}` : `${n.name} !`}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="town-zoom">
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
          {pick.kind === 'building' && <BuildingSheet id={pick.id} state={state} stats={stats} actions={actions} onPick={setPick} />}
          {pick.kind === 'npc' && <NpcSheet id={pick.id} state={state} actions={actions} onPick={setPick} />}
          {pick.kind === 'hero' && <HeroSheet state={state} stats={stats} />}
        </aside>
      )}
    </div>
  );
};
