# CROWN & COIN — CrazyGames Submission Kit

Ready-to-paste English metadata, cover assets, and build checklist for submitting **CROWN & COIN** to [CrazyGames Developer Portal](https://developer.crazygames.com/).

---

## 1. Upload Files

- **HTML5 Game Build ZIP**: `crown-and-coin-web.zip` (~25.8 MB, built with `base: './'`, CrazyGames SDK v3 integrated, zero cash IAP, rewarded ads wired, audio auto-muted during ads, safe `localStorage` fallback).
- **Cover Images (3 Mandatory — Title Text Only, Zero Badges/Borders)**:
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
