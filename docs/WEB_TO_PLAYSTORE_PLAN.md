# CROWN & COIN — 웹게임(CrazyGames / Poki) → 구글 플레이스토어 2단계 출시 기획서

> 브랜치: `crazygames-web` (원본 `main` 분리 유지)  
> 플랫폼 분기 플래그: `VITE_PLATFORM=web` *(기본값, 웹게임 포털용)* | `VITE_PLATFORM=android` *(구글 플레이스토어용)*

---

## 1. 원소스 멀티플랫폼 구조 (`src/platform/sdk.ts`)

- **웹게임 모드 (`VITE_PLATFORM=web`):**
  - 현금 결제(IAP) 버튼 **100% 제거** (CrazyGames / Poki 심사 규정 준수)
  - `자동 스킬` · `상자 연속 자동 개봉` **무료 개방** (초반 이탈률 방지)
  - `보스 정복 성장 보상` **무료 개방 + 📺 광고 보고 2배 수령**
  - 보상형 광고 6종 (`CrazyGames SDK v3` / `Poki SDK` 자동 감지):
    1. 황금 러시 (15분 월세·골드 2배)
    2. 전투 광폭화 (15분 공격력 +45% · 공속 +35%)
    3. 무료 보석 상자 (+20 보석)
    4. 부재중(오프라인) 보상 2배
    5. 구역 보스 정복 보상 2배
    6. 상권 파견 2시간 즉시 완료
  - 기술 심사 대응:
    - 외부 Google Fonts CDN 제거 (`index.html`)
    - 광고 재생 중 자동 음소거 (`sfx.setAdMuted(true)`)
    - `gameplayStart()`, `gameplayStop()`, `happytime()` 생명주기 훅 연동
    - `safeStorage` (시크릿 모드 `localStorage` 보호 + CrazyGames 클라우드 세이브)

- **플레이스토어 모드 (`VITE_PLATFORM=android`):**
  - Capacitor로 Android AAB 패키징
  - `ShopPanel.tsx`의 기존 4종 BM 패키지(`건물주 편의 정액권 ₩5,900`, `광고 제거 패스 ₩6,900`, `스타터 팩 ₩2,900`, `성장 패스 ₩9,900`) 즉시 복구 + Google Play Billing / AdMob 연결

---

## 2. 빌드 & 제출 명령어

```bash
# 단위 테스트 (49개)
npm test

# CrazyGames / Poki 제출용 웹 빌드 (dist/)
npm run build

# 추후 Google Play Android 빌드 시
VITE_PLATFORM=android npm run build
```

- CrazyGames 업로드: https://developer.crazygames.com/ 에서 `dist/` 폴더 압축 파일(`crown-and-coin-web.zip`) 제출
- 1차 목표: **Basic Launch(7~21일, 500플레이)** 통과 → **Full Launch(광고 수익 약 70% 정산)**
- 2차 목표: 인기·잔존율 검증 후 Capacitor + Google Play Store 글로벌 출시
