import { useState } from 'react';
import { Flag, PlayCircle, Shield } from 'lucide-react';
import { requestRewardedAd } from '../platform/sdk';
import { NPCS } from '../data/gameData';
import { DISPATCH_MAX, RIVAL_LORDS } from '../data/estateData';
import { art } from '../data/townData';
import type { SaveState } from '../types/game';
import type { GameActions } from '../useGame';
import type { DispatchReport } from '../utils/estate';
import { idleMembers, rushCost, winChance } from '../utils/estate';
import { formatNum } from '../utils/format';
import { GameIcon } from './GameIcon';

const timeLeft = (ms: number) => {
  const minutes = Math.ceil(ms / 60_000);
  return `${minutes >= 60 ? `${Math.floor(minutes / 60)}시간 ` : ''}${minutes % 60}분`;
};

/** Sends members without a job to a rival's district for two hours. */
export function DispatchTab({ state, actions }: { state: SaveState; actions: GameActions }) {
  const [picked, setPicked] = useState<string[] | null>(null); // null: the three strongest
  const [report, setReport] = useState<DispatchReport | null>(null);
  const [boosting, setBoosting] = useState(false);
  const idle = idleMembers(state);
  const team = (picked ?? idle.map((n) => n.id)).filter((id) => idle.some((n) => n.id === id)).slice(0, DISPATCH_MAX);
  const trip = state.dispatch;
  const now = Date.now();
  const left = trip ? trip.endsAt - now : 0;
  const rush = rushCost(state, now);
  const toggle = (id: string) => setPicked(team.includes(id) ? team.filter((x) => x !== id) : [...team, id].slice(-DISPATCH_MAX));
  const onAdRush = async () => {
    setBoosting(true);
    const ok = await requestRewardedAd(state.shop.adFree);
    setBoosting(false);
    if (ok) actions.speedUpDispatch();
  };

  return (
    <div className="card dispatch">
      {report && (
        <p className="dispatch-report" role="status">
          <b className={report.won ? 'gold-text' : ''}>{report.won ? '상권 쟁탈 성공!' : '아쉽게 밀렸습니다'}</b> +{formatNum(report.gold)}G · 다이아 +{report.gems} · 상권 점수 +{report.points}
          <br />
          <Shield size={12} /> {report.defended ? '출전 파티가 상대의 보복 약탈도 막아 냈습니다!' : '보복 약탈은 막지 못했지만 잃은 것은 없습니다.'}
        </p>
      )}
      {trip ? (
        <div className="row-between">
          <div className="dispatch-team">
            {trip.npcIds.map((id) => (
              <img key={id} src={art.npc(id)} alt={NPCS.find((n) => n.id === id)!.name} />
            ))}
            <div className="muted-sm">
              <b>{RIVAL_LORDS.find((r) => r.id === trip.rivalId)!.name}</b>
              <br />
              {`성공 확률 ${Math.round(winChance(state, trip.npcIds, trip.rivalId) * 100)}%`}
            </div>
          </div>
          {left > 0 ? (
            <div className="dispatch-wait">
              <span className="muted-sm">{timeLeft(left)} 남음</span>
              <button className="btn-gold" disabled={boosting} onClick={() => void onAdRush()}>
                <PlayCircle size={14} /> {boosting ? '광고 중...' : '즉시 완료'}
              </button>
              <button className="btn-outline" disabled={state.gems < rush} onClick={actions.rushDispatch}>
                <GameIcon name="ui-gem" size={18} /> {rush} 바로 귀환
              </button>
            </div>
          ) : (
            <button className="btn-gold" onClick={() => setReport(actions.claimDispatch())}>
              돌아왔습니다! 보상 받기
            </button>
          )}
        </div>
      ) : idle.length === 0 ? (
        <div className="muted-sm">보낼 길드원이 없습니다. 건물이나 전투 파티에 없는 길드원만 떠날 수 있어요.</div>
      ) : (
        <>
          <div className="muted-sm">
            {`쉬는 길드원을 ${DISPATCH_MAX}명까지 고른 뒤, 아래에서 상대를 정하세요. 2시간 뒤 골드·다이아·상권 점수를 가져옵니다.`}
          </div>
          <div className="dispatch-pool">
            {idle.map((n) => (
              <button key={n.id} aria-pressed={team.includes(n.id)} onClick={() => toggle(n.id)}>
                <img src={art.npc(n.id)} alt="" loading="lazy" />
                {n.name}
                <small>Lv.{state.npcs[n.id].level}</small>
              </button>
            ))}
          </div>
          <div className="dispatch-rivals">
            {[...RIVAL_LORDS].reverse().map((r) => (
              <button key={r.id} className="btn-outline" disabled={team.length === 0} onClick={() => { setReport(null); setPicked(null); actions.sendDispatch(r.id, team); }}>
                <Flag size={13} /> {r.name}
                <small>{`성공 ${Math.round(winChance(state, team, r.id) * 100)}%`}</small>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
