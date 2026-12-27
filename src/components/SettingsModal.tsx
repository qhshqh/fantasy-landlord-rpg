import { useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { RANKS } from '../data/gameData';
import { difficultyName } from '../data/rpgData';
import type { DerivedStats, SaveState, Settings } from '../types/game';
import type { GameActions } from '../useGame';
import { decodeSave } from '../utils/saveCode';
import { isWebPortal } from '../platform/sdk';
import { GameIcon } from './GameIcon';

interface Props {
  state: SaveState;
  stats: DerivedStats;
  actions: GameActions;
  onClose: () => void;
}
type Page = 'account' | 'sound' | 'screen' | 'game';
type SwitchKey = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];
/** What the player is asked to confirm before the running game is put away. */
type Swap = { next: SaveState | null; ask: string };

const PAGES: { id: Page; name: string }[] = [
  { id: 'account', name: '계정' },
  { id: 'sound', name: '소리' },
  { id: 'screen', name: '화면' },
  { id: 'game', name: '게임' },
];
const summary = (s: SaveState) => `${s.nickname} · Lv.${s.heroLevel} · ${difficultyName(s.difficulty)} ${s.maxUnlockedZone + 1}구역`;

const Switch = ({ label, desc, on, onToggle }: { label: string; desc: string; on: boolean; onToggle: () => void }) => (
  <button className="set-row" role="switch" aria-checked={on} onClick={onToggle}>
    <span>
      {label}
      <small>{desc}</small>
    </span>
    <i className="set-switch" aria-hidden="true" />
  </button>
);

export function SettingsModal({ state, stats, actions, onClose }: Props) {
  const [page, setPage] = useState<Page>('account');
  const { settings } = state;
  const toggle = (key: SwitchKey, label: string, desc: string): ReactNode => (
    <Switch key={key} label={label} desc={desc} on={settings[key]} onToggle={() => actions.setSettings({ [key]: !settings[key] })} />
  );
  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-box settings" role="dialog" aria-modal="true" aria-label="설정" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <div className="row-between">
          <h2>설정</h2>
          <button className="icon-btn" aria-label="설정 닫기" autoFocus onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        <div className="set-tabs">
          {PAGES.map((p) => (
            <button key={p.id} aria-pressed={page === p.id} onClick={() => setPage(p.id)}>
              {p.name}
            </button>
          ))}
        </div>

        {page === 'account' && <Account state={state} stats={stats} actions={actions} />}
        {page === 'sound' && (
          <>
            <label className="set-row">
              <span>
                배경음
                <small>{settings.musicVolume > 0 ? `${Math.round(settings.musicVolume * 100)}%` : '꺼짐'}</small>
              </span>
              <input type="range" min={0} max={100} step={5} value={Math.round(settings.musicVolume * 100)} onChange={(e) => actions.setSettings({ musicVolume: Number(e.target.value) / 100 })} />
            </label>
            <Switch label="효과음" desc="전투·소환·보상 소리" on={!state.muted} onToggle={() => actions.toggle('muted')} />
            <label className="set-row">
              <span>
                효과음 음량
                <small>{Math.round(settings.volume * 100)}%</small>
              </span>
              <input type="range" min={0} max={100} step={5} value={Math.round(settings.volume * 100)} disabled={state.muted} onChange={(e) => actions.setSettings({ volume: Number(e.target.value) / 100 })} />
            </label>
            {toggle('vibrate', '진동', '보스 강공격에 맞으면 울림 (지원하는 휴대폰만)')}
          </>
        )}
        {page === 'screen' && (
          <>
            {toggle('damageText', '전투 숫자', '피해량과 획득 골드 표시')}
            {toggle('shake', '화면 흔들림', '강공격을 맞을 때 흔들림')}
            {toggle('simpleFx', '스킬 효과 간단히', '화려한 효과 대신 작은 표시만')}
            {toggle('saver', '절전 모드', '전투 화면을 초당 30장으로 줄여 배터리 절약')}
          </>
        )}
        {page === 'game' && (
          <>
            {toggle('tutorial', '튜토리얼', '새 기능이 열릴 때마다 안내')}
            <div className="set-row">
              <span>
                튜토리얼 다시 보기
                <small>지금까지 열린 안내를 처음부터 보여줌</small>
              </span>
              <button
                className="btn-outline"
                onClick={() => {
                  actions.replayTutorials();
                  onClose();
                }}
              >
                다시 보기
              </button>
            </div>
            <Switch label="자동 진행" desc="스테이지를 깨면 다음으로 이동" on={state.autoAdvance} onToggle={() => actions.toggle('autoAdvance')} />
          </>
        )}
      </div>
    </div>
  );
}

function Account({ state, stats, actions }: Omit<Props, 'onClose'>) {
  const [name, setName] = useState(state.nickname);
  const [code, setCode] = useState('');
  const [note, setNote] = useState('');
  const [swap, setSwap] = useState<Swap | null>(null);
  const [previous] = useState(actions.previousSave);

  const copy = async () => {
    try {
      const text = await actions.saveCode();
      setCode(text);
      await navigator.clipboard.writeText(text);
      setNote('저장 코드를 복사했어요. 메모장이나 메신저에 붙여 넣어 보관하세요.');
    } catch (err) {
      console.error(err);
      setNote('자동 복사가 안 됐어요. 아래 칸의 코드를 직접 복사해 주세요.');
    }
  };
  const load = async () => {
    try {
      const next = await decodeSave(code);
      setNote('');
      setSwap({ next, ask: `이 저장을 불러올까요? (${summary(next)})` });
    } catch (err) {
      console.error(err);
      setNote('올바른 저장 코드가 아니에요. 처음부터 끝까지 빠짐없이 붙여 넣었는지 확인해 주세요.');
    }
  };
  const confirm = () => {
    try {
      actions.replaceSave(swap!.next);
    } catch (err) {
      console.error(err);
      setSwap(null);
      setNote('저장 공간이 부족해 바꾸지 못했어요. 지금 게임은 그대로예요.');
    }
  };

  if (swap) {
    return (
      <div className="set-confirm" role="alertdialog" aria-label="저장 바꾸기 확인">
        <b>{swap.ask}</b>
        <p>지금 게임은 &lsquo;이전 게임&rsquo;으로 한 개만 보관돼요. 전에 보관한 것이 있으면 지워져요.</p>
        <div className="btn-group">
          <button className="btn-outline" autoFocus onClick={() => setSwap(null)}>
            취소
          </button>
          <button className="btn-gold" onClick={confirm}>
            네, 바꿀게요
          </button>
        </div>
      </div>
    );
  }
  return (
    <>
      <div className="set-profile">
        <GameIcon name={`rank-${stats.rankIndex}`} size={64} />
        <div>
          <small>{RANKS[stats.rankIndex].name}</small>
          <b>{state.nickname}</b>
          <small>
            Lv.{state.heroLevel} · {difficultyName(state.difficulty)} {state.maxUnlockedZone + 1}구역
          </small>
        </div>
      </div>
      <form
        className="set-row"
        onSubmit={(e) => {
          e.preventDefault();
          actions.setNickname(name);
          setNote('닉네임을 저장했어요.');
        }}
      >
        <input aria-label="닉네임" value={name} maxLength={14} onChange={(e) => setName(e.target.value)} />
        <button className="btn-gold" disabled={!name.trim() || name.trim() === state.nickname}>
          이름 변경
        </button>
      </form>
      {!isWebPortal && (
        <div className="set-row">
          <span>
            구글 · 애플 계정 연동
            <small>스토어 출시 때 열려요. 지금은 이 기기에만 저장돼요.</small>
          </span>
          <button className="btn-outline" disabled>
            준비 중
          </button>
        </div>
      )}
      <div className="set-block">
        <b>기기 옮기기</b>
        <small>저장 코드를 복사해 새 휴대폰의 같은 칸에 붙여 넣으면 이어서 할 수 있어요.</small>
        <textarea aria-label="저장 코드" rows={3} value={code} placeholder="저장 코드를 여기에 붙여 넣으세요" spellCheck={false} onChange={(e) => setCode(e.target.value)} />
        <div className="btn-group">
          <button className="btn-gold" onClick={copy}>
            내 코드 복사
          </button>
          <button className="btn-outline" disabled={!code.trim()} onClick={load}>
            불러오기
          </button>
        </div>
        <p className="set-note" role="status">
          {note}
        </p>
      </div>
      <div className="btn-group">
        {previous && (
          <button className="btn-outline" onClick={() => setSwap({ next: previous, ask: `이전 게임으로 돌아갈까요? (${summary(previous)})` })}>
            이전 게임으로
          </button>
        )}
        <button className="btn-outline set-danger" onClick={() => setSwap({ next: null, ask: '처음부터 새로 시작할까요?' })}>
          새 게임 시작
        </button>
      </div>
    </>
  );
}
