import { Lock } from 'lucide-react';
import { DUNGEON_ENTRIES, DUNGEONS, EXTRA_ENTRY_GEMS, PASS_ENTRIES } from '../data/dungeonData';
import { CONSUMABLES, GATE_BOXES, GATE_GEMS } from '../data/estateData';
import { art } from '../data/townData';
import { rewardText } from '../estateActions';
import type { SaveState } from '../types/game';
import type { GameActions } from '../useGame';
import { bestFloor, dungeonReward, entriesLeft, entriesMax, extraLeft, isDungeonOpen, nextFloor } from '../utils/dungeon';
import { hasMonthlyPass } from '../utils/format';
import { worldName } from '../utils/rpg';
import { isWebPortal } from '../platform/sdk';
import { GameIcon } from './GameIcon';

export function DungeonPanel({ state, actions, onFight }: { state: SaveState; actions: GameActions; onFight: () => void }) {
  const now = Date.now();
  const introText = isWebPortal
    ? `던전마다 하루 ${DUNGEON_ENTRIES}번. 횟수는 이겼을 때만 줄고, 깬 층은 [소탕]으로 바로 보상을 받습니다.`
    : `던전마다 하루 ${DUNGEON_ENTRIES}번${hasMonthlyPass(state, now) ? ` + 정액권 ${PASS_ENTRIES}번` : ' (정액권이 있으면 1번 더)'}. 횟수는 이겼을 때만 줄고, 깬 층은 [소탕]으로 바로 보상을 받습니다.`;
  return (
    <>
      <div className="muted-sm">{introText}</div>
      {DUNGEONS.map((d) => {
        const open = isDungeonOpen(state, d.id);
        const best = bestFloor(state, d.id);
        const next = nextFloor(state, d.id);
        const left = entriesLeft(state, d.id, now);
        return (
          <div key={d.id} className={`card dungeon-card ${open ? '' : 'locked'}`} style={{ backgroundImage: `url(${art.dungeon(d.id)})` }}>
            <img className="dungeon-boss" src={art.monster(d.boss.name)} alt="" loading="lazy" />
            <div className="dungeon-body">
              <b className="dungeon-name">
                <GameIcon name={d.icon} size={30} /> {d.name}
              </b>
              <div className="dungeon-desc">{d.desc}</div>
              {open ? (
                <>
                  <div className="dungeon-reward">
                    {`${next}층 보상: ${rewardText(dungeonReward(state, d.id, next))}`}
                  </div>
                  <div className="btn-group">
                    {extraLeft(state, d.id, now) ? (
                      <button className="btn-gold" disabled={state.gems < EXTRA_ENTRY_GEMS} onClick={() => actions.buyDungeonEntry(d.id)}>
                        <GameIcon name="ui-gem" size={18} /> {EXTRA_ENTRY_GEMS} 추가 입장
                      </button>
                    ) : (
                      <>
                        <button
                          className="btn-gold"
                          disabled={left < 1}
                          onClick={() => {
                            actions.startDungeon(d.id);
                            onFight();
                          }}
                        >
                          {`${next}층 도전`}
                        </button>
                        {best > 0 && (
                          <button className="btn-outline" disabled={left < 1} onClick={() => actions.sweepDungeon(d.id)}>
                            {`${best}층 소탕`}
                          </button>
                        )}
                      </>
                    )}
                    <span className="badge badge-gold">
                      {`오늘 ${left} / ${entriesMax(state, d.id, now)}`}
                    </span>
                  </div>
                </>
              ) : (
                <div className="dungeon-reward">
                  <Lock size={13} /> {worldName(d.unlockWorld)} 구역에 도달하면 열립니다
                </div>
              )}
            </div>
          </div>
        );
      })}
      <div className="card dungeon-card" style={{ backgroundImage: `url(${art.zone(5)})` }}>
        <div className="dungeon-body">
          <b className="dungeon-name">
            <GameIcon name="item-key" size={30} /> 균열 보스
          </b>
          <div className="dungeon-desc">{`${CONSUMABLES.gateKey.name}로 여는 강한 보스. 열쇠는 이겼을 때만 사라집니다.`}</div>
          <div className="dungeon-reward">
            {`영웅 이상 장비 · 다이아 +${GATE_GEMS} · 전리품 상자 +${GATE_BOXES}`}
            <br />
            열쇠는 스카이 하버의 게이트 하역장·배틀 아레나에서 생산합니다
          </div>
          <div className="btn-group">
            <button
              className="btn-gold"
              disabled={state.consumables.gateKey < 1}
              onClick={() => {
                actions.startGateBattle();
                onFight();
              }}
            >
              입장
            </button>
            <span className="badge badge-gold">{`열쇠 ${state.consumables.gateKey}개`}</span>
          </div>
        </div>
      </div>
    </>
  );
}
