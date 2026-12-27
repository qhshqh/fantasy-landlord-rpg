# CROWN & COIN — CrazyGames Submission Kit & Progress Log

Ready-to-paste English metadata, cover assets, build checklist, and live CrazyGames draft resume guide for **CROWN & COIN**.

---

## 0. Current Status & Jan 10 Resume Guide (2026-12-27)

- **GitHub Branch**: `crazygames-web` (built cleanly on top of `origin/main` commit `b9c3c72`; original `main` untouched).
- **CrazyGames Draft URL**: `https://developer.crazygames.com/games/6570407a-bc94-4204-9417-f33b000594a8`
- **Status**: `Draft` (`Basic Launch` flow). Step 1 (`Upload`) completed and verified in CrazyGames QA Preview (`Total size: 26.5 MB`, `0 warnings`, rendered cleanly inside CrazyGames iframe).
- **Why Paused**: CrazyGames paused all new game submissions from **Dec 21 to Jan 10, 2027** (`submissionBlocked=true`), temporarily disabling the **Continue to Details** button on Step 2 (`QA`).
- **Already Fixed After 1st QA Check (`864d961`)**:
  - Fixed `"CrazySDK is not initialized yet"` error by awaiting `window.CrazyGames.SDK.init()` before any SDK call.
  - Added `loadingStart()` + `loadingStop()` right after `SDK.init()` so CrazyGames QA detects SDK v3 and records exact `Load size` & `Load time`.
  - Handled Basic Launch disabled-ad environments (`adsDisabled` / `environment === 'disabled'`) gracefully so rewarded-ad buttons never stall.
  - Completed full EN localization across Battle, My Town (42 NPC quotes/titles, building sheet, lease buttons with zero overflow), Dungeons (`Floor`, `Wave`, `Exit`), Combat Logs, 6 Visitor Events, 36 Forge Tiers, Settings, Ranks, and Shop (all cash IAP / `₩` removed for web; preserved under `VITE_PLATFORM=android` for Google Play Store).
  - Unit tests: **84 / 84 passing**, lint: **0 errors**.

### Step-by-Step Resume Checklist on Jan 10, 2027
1. Run `npm.cmd run build` (or use existing `dist/` folder — note CrazyGames Uploader rejects `.zip` and requires uploading the **unzipped `dist/` folder** via **Select folder**).
2. Open the saved draft: `https://developer.crazygames.com/games/6570407a-bc94-4204-9417-f33b000594a8`.
3. In **Step 1 (Upload)**: click **Delete all files**, then **Select folder** → choose `dist/` so the latest SDK v3 fix (`864d961`) is live on the build.
4. Click **Go to QA →** (Step 2): confirm SDK v3 detection + `Load size` / `Load time`, then click **Continue to Details**.
5. In **Step 3 (Details)**: paste the Title, Description, Controls, and Tags below, and upload the 3 cover images from `crazygames-assets/`.
6. In **Step 4 (Submit)**: submit for **Basic Launch** (7–21 days, 500+ plays) → graduate to **Full Launch** (~70% ad revenue share) → later build Google Play Store version from the same repo with `VITE_PLATFORM=android`.

---

## 1. Upload Files

- **HTML5 Game Build Folder (CrazyGames)**: `dist/` (run `npm run build`; **must upload unzipped folder**, NOT `.zip` — CrazyGames rejects archives).
- **Backup ZIP (for itch.io / Poki / other portals)**: `crown-and-coin-web.zip` (~25.8 MB, gitignored; regenerate with `Compress-Archive -Path 'dist\*' -DestinationPath 'crown-and-coin-web.zip'`).
- **Cover Images (3 Mandatory — Committed in Repo, Title Text Only, Zero Badges/Borders)**:
  - **Landscape (16:9, `1920×1080`)**: `crazygames-assets/cover-landscape-1920x1080.png`
  - **Portrait (2:3, `800×1200`)**: `crazygames-assets/cover-portrait-800x1200.png`
  - **Square (1:1, `800×800`)**: `crazygames-assets/cover-square-800x800.png`

---

## 2. Copy-Paste Store Listing (English)

### Game Title
```
CROWN & COIN
```

### Short Tagline (if requested)
```
Slay fantasy dungeon bosses, buy skyscrapers, and collect idle rent to become the City Emperor!
```

### Full Description (Markdown / Plain Text)
```
CROWN & COIN is an addictive Idle RPG & Fantasy Real Estate Tycoon where you rise from a broke rookie to the Emperor of Hunter City!

Fight through monster-infested dimensional gates, loot powerful weapons and legendary artifacts, and invest your battle gold into buildings across two bustling districts—from a humble Old Dormitory and Hunter Pub all the way to the Goblin Bank, Dragon Castle, and Sky Palace.

Key Features:
• Auto-Battle Action & Boss Raids — Watch your hero battle slimes, goblins, abyssal knights, and Fafnir, the Dragon of Greed. Unleash elemental skills to exploit monster weaknesses for 1.5x damage and unlock 4 distinct Classes with 5 Promotion Tiers!
• Build Your Fantasy Real Estate Empire — Buy and upgrade 14 unique buildings across Hunter Town & Sky Harbor. Collect passive rent even while offline, customize Lease Policies, and fight off Raid Captains for 3x back-rent rewards.
• Recruit & Assign 42 Multi-Race Guild Members — Recruit humans, dwarves, elves, goblins, orcs, beastkin, demons, undead, and dragonkin. Bring 3 into your battle party and assign the rest to their Best Fit buildings for 1.5x Rent & stat synergies.
• 5 Daily Dungeons & Rift Bosses — Sweep cleared floors in the Golden Vault, Hunter Training Grounds, Forge Stone Quarry, Relic Ruins, and Mercenary Barracks, plus summon 36 Ancient Relics with rate-up wish targeting.
• Deep Gear Forging & Endless Progression — Open Loot Boxes, forge permanent equipment slot upgrades, roll Legendary affixes, and climb through Easy, Normal, Hard, and Nightmare difficulties!
```

### Controls
```
• Left Click / Tap — Cast Skills, Open Loot Boxes, Buy & Upgrade Buildings, Recruit Guild Members, Navigate Menus
• 1–5 Keys (optional / click) — Trigger active combat skills & Class Ultimate
• Auto Skill & Auto Stage — Toggle freely at any time for full idle progression
```

### Genre & Tags (Recommended Selection)
- **Primary Genre**: `RPG` (or `Idle` / `Clicker`)
- **Sub-genre / Tags**: `Idle`, `RPG`, `Fantasy`, `Tycoon`, `Upgrade`, `Monster`, `Management`, `Single Player`
- **Supported Platforms**: Desktop + Mobile Web (Responsive UI)
- **Orientation**: Landscape & Portrait supported (Responsive)
- **Age Rating**: Everyone / 7+ (Fantasy cartoon combat, no gore, no cash gambling)

---

## 3. Platform Verification Checklist

- [x] CrazyGames SDK v3 (`crazygames-sdk-v3.js`) loaded & wired (`gameplayStart`, `gameplayStop`, `happytime`, `requestRewardedAd`, `requestMidgameAd`)
- [x] Audio automatically muted via `sfx.sleep(true/false)` during ad breaks
- [x] All cash IAP / Korean Won (`₩`) pricing & mobile store account links hidden when `isWebPortal === true`
- [x] `Auto Skill` & `Auto Loot Box` unlocked free for web players
- [x] Relative asset paths (`base: './'`), zero external CDN fonts, zero local 404 errors
- [x] `localStorage` guarded by `safeStorage` fallback for sandboxed iframes
- [x] English (`EN`) default language with live `EN / 한` toggle
- [x] Same repository supports future Google Play Store build via `VITE_PLATFORM=android`
