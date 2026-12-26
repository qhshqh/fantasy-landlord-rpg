import React from 'react';
import { Hammer, Lock, Sparkles, Swords, TrendingUp, UserPlus } from 'lucide-react';
import { BUILDINGS, NPCS, RACES, RANKS, RARITY_META } from '../data/gameData';
import { CLASSES, PARTY_MAX } from '../data/rpgData';
import { art } from '../data/townData';
import type { BuildingId, DerivedStats, SaveState } from '../types/game';
import type { GameActions } from '../useGame';
import { formatNum, getBuildingCost, getBuildingUnlockedSlots, getNpcMaxLevel, getNpcUpgradeCost, npcBonusText } from '../utils/format';
import { classTier, gearLook, isContentUnlocked, worldName } from '../utils/rpg';
import { HeroFigure } from './HeroFigure';
import { LevelButtons } from './LevelButtons';
import type { TownPick } from './TownMap';

const SLOT_LEVELS = [1, 4, 10];
const ROLE_NAME = { melee: '근접 전투', ranged: '원거리 전투', magic: '마법 · 회복' };

interface SheetProps {
  state: SaveState;
  actions: GameActions;
  onPick: (pick: TownPick) => void;
}

export const BuildingSheet: React.FC<SheetProps & { id: BuildingId; stats: DerivedStats }> = ({ id, state, stats, actions, onPick }) => {
  const b = BUILDINGS.find((x) => x.id === id)!;
  const own = state.buildings[id];
  const open = isContentUnlocked(state, b.unlockZone);
  const cost = getBuildingCost(id, own.level);
  const synergy = stats.buildingSynergies[id];
  const slots = getBuildingUnlockedSlots(id, own.level);
  const free = NPCS.filter((n) => state.npcs[n.id].recruited && state.npcs[n.id].assignedBuilding !== id).sort(
    (x, y) => Number(y.preferredBuilding === id) - Number(x.preferredBuilding === id)
  );

  return (
    <>
      <img className="sheet-art" src={art.building(id)} alt="" />
      <h3>
        {b.name} {own.level > 0 && <span className="badge badge-gold">Lv.{own.level}</span>}
      </h3>
      <p className="muted-sm">{b.subtitle}</p>
      <dl className="sheet-facts">
        <dt>월세</dt>
        <dd className="gold-text">{formatNum(stats.buildingRents[id])} G/초</dd>
        <dt>건물 효과</dt>
        <dd>{b.passiveDesc}</dd>
        {synergy.raceBonusPct > 0 && (
          <>
            <dt>다종족 상권</dt>
            <dd>월세 +{synergy.raceBonusPct}%</dd>
          </>
        )}
      </dl>
      {open && own.level > 0 ? (
        <LevelButtons label="증축" level={own.level} gold={state.gold} costAt={(l) => getBuildingCost(id, l)} onUp={(n) => actions.upgradeBuilding(id, n)} />
      ) : open ? (
        <button className="btn-gold wide" disabled={state.gold < cost} onClick={() => actions.upgradeBuilding(id)}>
          <TrendingUp size={15} /> 매입 · {formatNum(cost)} G
        </button>
      ) : (
        <p className="sheet-lock">
          <Lock size={14} /> {worldName(b.unlockZone)}에 도착하면 열립니다
        </p>
      )}

      {own.level > 0 && (
        <>
          <div className="row-between" style={{ marginTop: 14, marginBottom: 7 }}>
            <h4 style={{ margin: 0 }}>일하는 길드원 ({own.assignedNpcIds.length}/{slots})</h4>
            <button
              className="btn-gold"
              style={{ padding: '4px 10px', fontSize: '0.75rem' }}
              disabled={own.assignedNpcIds.length >= slots}
              onClick={() => actions.autoAssignBuilding(id)}
              title="다른 건물에 천직으로 배치된 길드원은 빼지 않고, 이 건물의 천직 길드원과 빈자리 시너지를 자동으로 채웁니다"
            >
              <Sparkles size={13} /> 자동 배치
            </button>
          </div>
          <div className="sheet-slots">
            {SLOT_LEVELS.slice(0, b.maxSlots).map((need, i) => {
              const npc = NPCS.find((n) => n.id === own.assignedNpcIds[i]);
              if (npc) {
                return (
                  <button key={need} className="sheet-slot" onClick={() => onPick({ kind: 'npc', id: npc.id })}>
                    <img src={art.npc(npc.id)} alt="" />
                    {npc.name}
                    {npc.preferredBuilding === id && <span className="badge badge-match">천직</span>}
                  </button>
                );
              }
              return (
                <div key={need} className="sheet-slot empty">
                  {i < slots ? '빈자리' : `Lv.${need}에 열림`}
                </div>
              );
            })}
          </div>
          {free.length > 0 && <h4>길드원 보내기</h4>}
          {free.map((n) => (
            <div key={n.id} className="row-between sheet-row">
              <img src={art.npc(n.id)} alt="" />
              <div>
                <b>{n.name}</b> {n.preferredBuilding === id && <span className="badge badge-match">천직 1.5배</span>}
                <div className="muted-sm">{npcBonusText(n, state.npcs[n.id].level)}</div>
              </div>
              <button className="btn-outline" onClick={() => actions.assignNpc(n.id, id)}>
                배치
              </button>
            </div>
          ))}
        </>
      )}
    </>
  );
};

export const NpcSheet: React.FC<SheetProps & { id: string }> = ({ id, state, actions, onPick }) => {
  const n = NPCS.find((x) => x.id === id)!;
  const own = state.npcs[id];
  const race = RACES[n.race];
  const rarity = RARITY_META[n.rarity];
  const favourite = BUILDINGS.find((b) => b.id === n.preferredBuilding)!;
  const work = BUILDINGS.find((b) => b.id === own.assignedBuilding);
  const maxLevel = getNpcMaxLevel(n);
  const maxed = own.recruited && own.level >= maxLevel;
  const inParty = state.party.includes(id);
  const site = state.buildings[n.preferredBuilding];
  const canSend =
    work !== favourite && site.assignedNpcIds.length < getBuildingUnlockedSlots(n.preferredBuilding, site.level) && site.level > 0;

  return (
    <>
      <img className="sheet-art person" src={art.npc(id)} alt="" />
      <h3>
        {n.name} {own.recruited && <span className="badge badge-gold">Lv.{own.level} / {maxLevel}</span>}
      </h3>
      <p className="muted-sm">
        <b style={{ color: rarity.color }}>{rarity.label}</b> · <b style={{ color: race.color }}>{race.name}</b> · {n.title}
      </p>
      <p className="sheet-quote">“{n.quote}”</p>
      <dl className="sheet-facts">
        <dt>능력</dt>
        <dd>{npcBonusText(n, own.level)}</dd>
        {own.recruited && !maxed && (
          <>
            <dt>다음 레벨</dt>
            <dd style={{ color: '#86efac' }}>{npcBonusText(n, own.level + 1)}</dd>
          </>
        )}
        <dt>전투</dt>
        <dd>{ROLE_NAME[n.combatRole]}</dd>
        <dt>천직</dt>
        <dd>{favourite.name}</dd>
        {own.recruited && (
          <>
            <dt>근무지</dt>
            <dd>{work?.name ?? '없음 (효과 50%)'}</dd>
          </>
        )}
      </dl>
      {maxed ? (
        <button className="btn-gold wide" disabled>만렙 달성 (Lv.{maxLevel})</button>
      ) : own.recruited ? (
        <LevelButtons label="레벨" level={own.level} max={maxLevel} gold={state.gold} costAt={(l) => getNpcUpgradeCost(n.recruitCost, l)} onUp={(levels) => actions.upgradeNpc(id, levels)} />
      ) : (
        <button className="btn-gold wide" disabled={state.gold < n.recruitCost} onClick={() => actions.recruitNpc(id)}>
          <UserPlus size={15} /> 영입 · {formatNum(n.recruitCost)} G
        </button>
      )}
      {own.recruited && (
        <div className="btn-group">
          {canSend && (
            <button className="btn-outline" onClick={() => actions.assignNpc(id, n.preferredBuilding)}>
              <Hammer size={13} /> 천직에 배치 (1.5배)
            </button>
          )}
          <button className="btn-outline" disabled={!inParty && state.party.length >= PARTY_MAX} onClick={() => actions.toggleParty(id)}>
            <Swords size={13} /> {inParty ? '파티에서 빼기' : `파티에 넣기 (${state.party.length}/${PARTY_MAX})`}
          </button>
          <button className="btn-outline" onClick={() => onPick({ kind: 'building', id: own.assignedBuilding ?? n.preferredBuilding })}>
            {work ? '근무지 보기' : '천직 건물 보기'}
          </button>
          {work && (
            <button className="btn-outline" onClick={() => actions.assignNpc(id, null)}>
              쉬게 하기
            </button>
          )}
        </div>
      )}
    </>
  );
};

export const HeroSheet: React.FC<{ state: SaveState; stats: DerivedStats }> = ({ state, stats }) => (
  <>
    <HeroFigure className="sheet-art person" heroClass={state.heroClass} gear={gearLook(state.equipped)} />
    <h3>
      {state.heroClass ? CLASSES[state.heroClass].tierNames[classTier(state.heroLevel)] : '모험가'}{' '}
      <span className="badge badge-gold">Lv.{state.heroLevel}</span>
    </h3>
    <p className="muted-sm">{RANKS[stats.rankIndex].name}</p>
    <dl className="sheet-facts">
      <dt>공격력</dt>
      <dd>{formatNum(stats.atk)}</dd>
      <dt>최대 HP</dt>
      <dd>{formatNum(stats.maxHp)}</dd>
      <dt>전체 월세</dt>
      <dd className="gold-text">{formatNum(stats.totalRentPerSec)} G/초</dd>
    </dl>
  </>
);
