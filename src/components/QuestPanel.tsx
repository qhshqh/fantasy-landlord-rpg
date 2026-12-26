import React from 'react';
import { Gift } from 'lucide-react';
import { RARITY_META } from '../data/gameData';
import { ACHIEVEMENTS, BOUNTIES, BOUNTY_GEMS, QUESTS } from '../data/rpgData';
import type { SaveState } from '../types/game';
import type { GameActions } from '../useGame';
import { formatNum } from '../utils/format';
import {
  achievementGems,
  bountyProgress,
  bountyReward,
  goalValue,
  mainQuestReward,
  nextAchievementTier,
} from '../utils/rpg';
import { GameIcon } from './GameIcon';
import { NpcPortrait } from './NpcPortrait';

const Progress: React.FC<{ value: number; target: number }> = ({ value, target }) => (
  <div className="quest-progress">
    <div className="bar-track">
      <div className="bar-fill" style={{ width: `${Math.min(100, (value / target) * 100)}%`, background: 'linear-gradient(90deg,#d8a537,#fde68a)' }} />
    </div>
    <span>
      {formatNum(Math.min(value, target))} / {formatNum(target)}
    </span>
  </div>
);

export const QuestPanel: React.FC<{ state: SaveState; actions: GameActions }> = ({ state, actions }) => {
  const quest = QUESTS[state.questIndex];
  const reward = mainQuestReward(state);
  const bounty = bountyReward(state);
  // Ready to claim first, finished last
  const achievements = ACHIEVEMENTS.map((a) => ({ ...a, next: nextAchievementTier(state, a.id) }))
    .map((a) => ({ ...a, order: a.next?.ready ? 0 : a.next ? 1 : 2 }))
    .sort((a, b) => a.order - b.order);

  return (
    <>
      <div className="section-title">
        <span>
          이야기 퀘스트 {Math.min(state.questIndex + 1, QUESTS.length)} / {QUESTS.length}
        </span>
      </div>
      {quest ? (
        <div className="card quest-main">
          <div className="item-detail">
            <NpcPortrait race={quest.race} size={54} />
            <div>
              <b className="gold-text">{quest.title}</b>
              <div className="muted-sm">{quest.speaker}</div>
              <p>“{quest.story}”</p>
            </div>
          </div>
          <b>목표: {quest.goalText}</b>
          <Progress value={goalValue(state, quest.goal)} target={quest.target} />
          <div className="row-between">
            <span className="muted-sm">
              보상: {formatNum(reward.gold)}G · 경험치 {formatNum(reward.xp)} · <GameIcon name="ui-gem" size={15} /> {quest.gems}
              {quest.item && <b style={{ color: RARITY_META[quest.item].color }}> · {RARITY_META[quest.item].label} 장비</b>}
            </span>
            <button className="btn-gold" disabled={goalValue(state, quest.goal) < quest.target} onClick={actions.claimQuest}>
              <Gift size={13} /> 보상 받기
            </button>
          </div>
        </div>
      ) : (
        <div className="card">모든 이야기를 끝냈습니다. 당신의 이름은 도시의 전설이 되었습니다.</div>
      )}

      <div className="section-title">
        <span>길드 의뢰 (끝없이 갱신)</span>
      </div>
      {state.bounties.map((b) => {
        const value = bountyProgress(state, b);
        return (
          <div key={b.goal} className="card">
            <div className="row-between">
              <div>
                <b>{BOUNTIES.find((t) => t.goal === b.goal)?.text}</b>
                <div className="muted-sm">
                  보상: {formatNum(bounty.gold)}G · 경험치 {formatNum(bounty.xp)} · <GameIcon name="ui-gem" size={15} /> {BOUNTY_GEMS}
                </div>
              </div>
              <button className="btn-gold" disabled={value < b.target} onClick={() => actions.claimBounty(b.goal)}>
                받기
              </button>
            </div>
            <Progress value={value} target={b.target} />
          </div>
        );
      })}

      <div className="section-title">
        <span>업적</span>
        <span className="muted-sm">받을 때마다 공격력·HP 영구 +1%</span>
      </div>
      {achievements.map((a) => {
        const next = a.next;
        return (
          <div key={a.id} className={`card ${next?.ready ? 'ready' : ''}`}>
            <div className="row-between">
              <div>
                <b>{a.name}</b> <span className="badge badge-gold">{'★'.repeat(state.achievements[a.id] ?? 0) || (!next?.ready && '도전 중')} {next?.ready && '달성!'}</span>
                <div className="muted-sm">{next ? `${formatNum(next.target)}${a.unit}` : '모두 달성했습니다!'}</div>
              </div>
              {next && (
                <button className="btn-gold" disabled={!next.ready} onClick={() => actions.claimAchievement(a.id)}>
                  <GameIcon name="ui-gem" size={16} /> {achievementGems(next.tier)}
                </button>
              )}
            </div>
            {next && <Progress value={goalValue(state, a.id)} target={next.target} />}
          </div>
        );
      })}
    </>
  );
};
