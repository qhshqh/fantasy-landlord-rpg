import type { SaveState } from '../types/game';
import { harvestReady } from '../utils/estate';
import { getBuildingCost } from '../utils/format';
import { goalValue, ownedBuildings, trialReady, worldPower } from '../utils/rpg';
import { DUNGEONS } from './dungeonData';
import { BUILDINGS, NPCS, ZONES } from './gameData';
import { CLASS_LEVELS, difficultyName, QUESTS } from './rpgData';

/** A screen the step needs on show: the battle, the town, or one of the menus. */
export type TutorialPlace = 'battle' | 'town' | 'quests' | 'hero' | 'gear' | 'npcs' | 'dungeon' | 'relics' | 'shop';
export interface TutorialStep {
  text: string;
  at?: TutorialPlace;
  target?: string; // CSS selector: every match is lit up, the arrow points at the first
}
export interface Tutorial {
  id: string;
  title: string;
  npc: string; // who explains
  when: (s: SaveState) => boolean;
  steps: TutorialStep[];
}

const recruited = (s: SaveState) => NPCS.filter((n) => s.npcs[n.id].recruited).length;
const reached = (world: number) => (s: SaveState) => worldPower(s.difficulty, s.maxUnlockedZone) >= world;
const PANEL = '.tab-btn.active, .side-body'; // the menu button and the menu it opened
const HARD = 12;
const NIGHTMARE = 18;

const BASICS: Tutorial[] = [
  {
    id: 'start', title: '헌터 도시에 온 걸 환영해요', npc: 'leo', when: () => true,
    steps: [
      { text: '저는 중개인 강이현이에요. 백수에서 도시의 황제가 될 때까지 제가 안내할게요!', at: 'battle' },
      { text: '전투는 자동이에요. 몬스터를 잡으면 골드와 경험치, 장비가 들어와요.', at: 'battle', target: '.canvas-wrap' },
      { text: '스킬을 누르면 큰 피해를 줘요. 몬스터의 약점과 같은 스킬을 쓰면 더 아파요!', at: 'battle', target: '.skills-grid' },
      { text: '지금 있는 구역과 스테이지예요. 누르면 다른 구역으로 가거나 몬스터 도감을 볼 수 있어요.', at: 'battle', target: '.zone-badge' },
      { text: '골드를 누르면 다이아와 재료까지, 가진 재화가 모두 펼쳐져요.', at: 'battle', target: '.wallet .res-chip' },
    ],
  },
  {
    id: 'quest', title: '퀘스트 보상', npc: 'leo', when: (s) => s.questIndex > 0 || goalValue(s, QUESTS[0].goal) >= QUESTS[0].target,
    steps: [
      { text: '첫 퀘스트를 끝냈어요! 이 줄을 누르면 보상을 받고 다음 목표가 나와요.', at: 'battle', target: '.quest-strip' },
      { text: '길드 의뢰와 업적 보상도 여기에 모여 있어요. 완료한 것은 맨 위로 올라와요.', at: 'quests', target: PANEL },
    ],
  },
  {
    id: 'box', title: '전리품 상자', npc: 'grix', when: (s) => s.gateBoxes > 0 && s.bestProgress >= 1,
    steps: [{ text: '몬스터가 떨어뜨린 상자예요. 열어서 나온 장비가 더 좋으면 바로 갈아입으세요. 많이 열수록 상자 레벨도 올라요!', at: 'battle', target: '.box-open' }],
  },
  {
    id: 'hero', title: '영웅 성장', npc: 'horan', when: (s) => s.heroLevel >= 2,
    steps: [{ text: '레벨이 오르면 능력치와 스킬 포인트를 받아요. 처음에는 공격력부터 올리는 걸 추천해요!', at: 'hero', target: PANEL }],
  },
  {
    id: 'gear', title: '장비와 단조', npc: 'torin', when: (s) => s.itemsFound > 0 || s.inventory.length > 0,
    steps: [{ text: '여기서 장비를 갈아입고 단조로 강화해요. 장비를 바꾸면 겉모습도 달라지고, 단조 단계는 장비를 바꿔도 그대로 남아요.', at: 'gear', target: PANEL }],
  },
  {
    id: 'town', title: '내 타운', npc: 'leo', when: (s) => ownedBuildings(s).length > 0 || s.gold >= getBuildingCost(BUILDINGS[0].id, 0),
    steps: [
      { text: '건물을 살 돈이 모였어요! 여기를 누르면 내 타운으로 가요.', at: 'battle', target: '.view-switch button:last-child' },
      { text: '건물을 눌러 사고 증축하세요. 건물은 가만히 있어도 월세를 벌어 줘요.', at: 'town', target: '.town' },
    ],
  },
  {
    id: 'npcs', title: '길드원 영입', npc: 'luna', when: (s) => recruited(s) > 0 || (ownedBuildings(s).length > 0 && s.gold >= NPCS[0].recruitCost),
    steps: [
      { text: '함께할 길드원을 영입하세요. 초록색 "영입 가능"이 뜬 사람부터 부를 수 있어요.', at: 'npcs', target: PANEL },
      { text: '세 명까지 전투에 데려가고, 건물에 배치하면 월세가 올라요. 천직인 건물에 두면 1.5배예요!', at: 'npcs', target: PANEL },
    ],
  },
  {
    id: 'shop', title: '상점', npc: 'mina', when: (s) => s.bestProgress >= 6,
    steps: [{ text: '어서 와요! 오늘의 선물은 매일 공짜니까 꼭 챙겨 가요. 교환소에서는 다이아로 재료와 길드원 계약서를 살 수 있어요.', at: 'shop', target: PANEL }],
  },
  {
    id: 'relics', title: '아티팩트 소환', npc: 'silvia', when: (s) => s.gems >= 10 && s.bestProgress >= 3,
    steps: [{ text: '다이아로 고대 아티팩트를 소환해요. 가지고만 있어도 효과가 계속 적용돼요.', at: 'relics', target: PANEL }],
  },
  {
    id: 'dungeon', title: '던전', npc: 'brok', when: (s) => s.bestProgress >= 12,
    steps: [{ text: '던전마다 하루 두 번 들어갈 수 있고, 다 쓰면 다이아로 한 번 더 들어가요. 층이 높을수록 보상이 크고, 깬 층은 소탕으로 바로 받아요.', at: 'dungeon', target: PANEL }],
  },
  {
    id: 'harvest', title: '자원 수확', npc: 'grix', when: (s) => BUILDINGS.some((b) => harvestReady(s, b.id, Date.now()) >= 1),
    steps: [{ text: '건물이 만든 자원이 쌓였어요. 여덟 시간이면 꽉 차니 가끔 들러 수확하세요!', at: 'town', target: '.town-harvest' }],
  },
  {
    id: 'boss', title: '구역 보스', npc: 'korg', when: (s) => s.bestProgress >= 25 || s.bossFailed,
    steps: [{ text: '스테이지 끝에는 구역 보스가 있어요. 져도 괜찮아요. 앞 몬스터를 잡으며 강해진 뒤 "보스 재도전"을 누르면 돼요.', at: 'battle', target: '.zone-overlay-top' }],
  },
  {
    id: 'raid', title: '건물 습격!', npc: 'aria', when: (s) => s.raid !== null,
    steps: [{ text: '내 건물이 습격당했어요! 월세가 절반이 돼요. "습격! 건물 탈환"을 눌러 대장을 쓰러뜨리면 못 받은 월세의 세 배를 돌려받아요.', at: 'battle', target: '.zone-overlay-top' }],
  },
  {
    id: 'class', title: '전직', npc: 'torin', when: (s) => s.heroLevel >= CLASS_LEVELS[0],
    steps: [{ text: '이제 직업을 고를 수 있어요! 직업마다 무기와 궁극기가 달라요.', at: 'hero', target: PANEL }],
  },
  {
    id: 'trial', title: '승급 심사', npc: 'torin', when: trialReady,
    steps: [{ text: '승급 심사를 볼 수 있어요! 심사관을 쓰러뜨리면 직업이 한 단계 올라요. 져도 잃는 건 없으니 힘을 키워 다시 도전하세요.', at: 'hero', target: '.trial-card' }],
  },
  {
    id: 'dispatch', title: '상권 파견', npc: 'vex', when: (s) => recruited(s) >= 5,
    steps: [{ text: '쉬는 길드원이 있네요. 트로피를 눌러 라이벌 상권에 파견 보내면 두 시간 뒤 보상을 가져와요.', at: 'battle', target: '.rank-open' }],
  },
  {
    id: 'gate', title: '균열 보스', npc: 'naria', when: (s) => s.consumables.gateKey > 0,
    steps: [{ text: '게이트 열쇠를 얻었어요! 던전 메뉴 맨 아래에서 균열 보스에게 도전하세요. 영웅 등급 이상 장비가 나와요.', at: 'dungeon', target: PANEL }],
  },
];

const TOWN_OPENING: Tutorial = {
  id: 'town2', title: '두 번째 타운 「스카이 하버」', npc: 'leo', when: reached(6),
  steps: [{ text: '보통 단계에 올라 새 타운이 열렸어요! 화살표를 누르거나 옆으로 밀어서 건너가세요.', at: 'town', target: '.town-nav' }],
};
const CHAPTERS: Partial<Record<number, string>> = {
  [HARD]: '여기부터 어려움이에요. 남은 건물과 길드원이 모두 이 단계에서 열려요!',
  [NIGHTMARE]: '드디어 악몽이에요. 새로 열리는 것은 없지만, 가장 큰 보상과 명예가 기다려요!',
};

/** One for every world after the first: says what has just opened there. */
const WORLDS: Tutorial[] = Array.from({ length: NIGHTMARE }, (_, i) => i + 1).map((world) => {
  const names = (list: { name: string }[]) => list.map((x) => x.name).join(', ');
  const buildings = BUILDINGS.filter((b) => b.unlockZone === world);
  const people = NPCS.filter((n) => n.unlockZone === world);
  const dungeons = DUNGEONS.filter((d) => d.unlockWorld === world);
  const opened = [
    buildings.length > 0 && `새 건물: ${names(buildings)}`,
    people.length > 0 && `새 길드원: ${names(people)}`,
    dungeons.length > 0 && `새 던전: ${names(dungeons)}`,
  ].filter(Boolean);
  return {
    id: `world${world}`,
    title: `${difficultyName(Math.floor(world / ZONES.length))} ${(world % ZONES.length) + 1}구역 「${ZONES[world % ZONES.length].name}」 개방`,
    npc: people[0]?.id ?? 'leo',
    when: reached(world),
    steps: [{ text: [CHAPTERS[world], ...opened].filter(Boolean).join('\n'), at: 'battle' }],
  };
});

export const TUTORIALS: Tutorial[] = [...BASICS, TOWN_OPENING, ...WORLDS];

export const nextTutorial = (s: SaveState): Tutorial | undefined =>
  s.settings.tutorial ? TUTORIALS.find((t) => !s.tutorials.includes(t.id) && t.when(s)) : undefined;
