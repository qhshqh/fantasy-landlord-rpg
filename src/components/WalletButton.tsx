import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { CONSUMABLES } from '../data/estateData';
import type { ConsumableId, SaveState } from '../types/game';
import { formatNum } from '../utils/format';
import { GameIcon } from './GameIcon';

/** Gold in the header; a tap folds out everything else the player owns. */
export function WalletButton({ state, rentPerSec }: { state: SaveState; rentPerSec: number }) {
  const [open, setOpen] = useState(false);
  const rows = [
    { icon: 'ui-gold', name: '골드', count: state.gold, desc: `월세 +${formatNum(rentPerSec)}/초` },
    { icon: 'ui-gem', name: '다이아', count: state.gems, desc: '소환·던전 입장·장비 옵션' },
    { icon: 'ui-box', name: '전리품 상자', count: state.gateBoxes, desc: '전투 화면에서 열기' },
    ...(Object.keys(CONSUMABLES) as ConsumableId[]).map((id) => ({ ...CONSUMABLES[id], count: state.consumables[id] })),
    { icon: 'ui-quests', name: '상권 점수', count: state.rankPoints, desc: '랭킹 창의 상권 파견' },
  ];
  return (
    <div className="wallet" onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
      <button className="res-chip" aria-expanded={open} aria-label={`골드 ${formatNum(state.gold)}, 모든 재화 보기`} onClick={() => setOpen(!open)}>
        <GameIcon name="ui-gold" size={34} />
        <div>
          <span className="res-label">골드 (+{formatNum(rentPerSec)}/초)</span>
          <span className="res-val" style={{ color: '#fde047' }}>{formatNum(state.gold)}</span>
        </div>
        <ChevronDown size={15} className="wallet-arrow" />
      </button>
      {open && (
        <>
          <div className="wallet-shade" onClick={() => setOpen(false)} />
          <ul className="wallet-list" aria-label="가진 재화">
            {rows.map((r) => (
              <li key={r.name}>
                <GameIcon name={r.icon} size={34} />
                <span>
                  {r.name}
                  <small>{r.desc}</small>
                </span>
                <b>{formatNum(r.count)}</b>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
