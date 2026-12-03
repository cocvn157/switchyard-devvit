# SwitchYard Daily — Devpost Submission Checklist

**Hackathon:** Reddit Daily Games Hackathon ($35,000 USD Prize Pool)  
**Deadline:** December 9, 2026 (09:00 VN)  
**Project Name:** SwitchYard Daily (`switchyard-devvit`)  
**GitHub Repo:** https://github.com/cocvn157/switchyard-devvit  
**Live Playable Demo:** https://cocvn157.github.io/switchyard-devvit/  
**Demo Video CDN:** https://cdn.jsdelivr.net/gh/cocvn157/switchyard-devvit@media/switchyard-demo.mp4

---

## Pre-Submission Verification Status

- **`devvit.json` (`v1` schema):** Configured for `@devvit/web@0.15.6` (`post.dir: "dist"`, `post.entrypoints.default.height: "tall"`, `server.dir: "dist-server"`, `server.entry: "index.cjs"`, `permissions: { redis: true, reddit: true }`, `triggers.onAppInstall: "/internal/on-app-install"`, `menu.items[0].endpoint: "/internal/menu/post-create"`).
- **Shared Railway Engine (`src/shared/yardEngine.ts`):** Pure TypeScript deterministic freight car classification & turnout switch generator (`FNV-1a` + `Mulberry32`), track capacity & turnout routing evaluator (`evaluateYardState`), exact bidirectional BFS shortest-move par solver (`solveYardBfs` guaranteeing `5..9` optimal moves), 1-step optimal hint (`getOptimalHint`), Gold/Silver/Bronze rating calculator, and spoiler-free Reddit comment share card (`buildSpoilerFreeShareCard`).
- **Signal-Engineering UI (`src/client/`):** React 19 + Vite 6 + bundled `@fontsource/ibm-plex-sans` & `@fontsource/ibm-plex-mono` (tabular numbers) + `lucide-react` icons + Web Audio mechanical relay cues on a warm ballast & signal-emerald palette (`#F5F4F0`, `#FFFFFF`, `#15803D`, `#D97706`, `#1E293B`).
- **Devvit Server (`src/server/index.ts`, `src/server/app.ts`):** Express routes for `GET /api/init`, `POST /api/submit-clear`, `GET /api/daily-stats`, `POST /api/share-comment`, `POST /internal/on-app-install`, and `POST /internal/menu/post-create`.
- **Verification:** `npx.cmd tsc --noEmit` (0 errors), `npx.cmd vitest run`, `npm.cmd run build` (clean `dist/` and `dist-server/index.cjs`), and headless Chrome QA (`1280×720` and `390×844` with `0` console/page errors and `0` horizontal overflow).

---

## Remaining Manual Steps (PowerShell)

Run inside `C:\Users\NITRO\.gemini\antigravity\scratch\reddit-switchyard-devvit`:

### 1. Authenticate with Reddit Devvit CLI
```powershell
npx.cmd devvit login
```

### 2. Build & Upload App to Devvit
```powershell
npm.cmd run build
npx.cmd devvit upload
```

### 3. Playtest in Your Test Subreddit (<200 subscribers)
```powershell
npx.cmd devvit playtest <your-test-subreddit>
```
1. Wait for Devvit to install `switchyard-daily` on `r/<your-test-subreddit>`.
2. Open `https://www.reddit.com/r/<your-test-subreddit>/` — `onAppInstall` creates today's interactive post, or trigger **"Create SwitchYard Daily Post"** from the subreddit moderator menu.
3. Solve a puzzle inside Reddit, verify **"Post to Reddit"**, and copy the Reddit Interactive Post URL for Devpost.

### 4. Submit on Devpost (Before December 9, 2026 09:00 VN)
- Attach the demo video (`https://cdn.jsdelivr.net/gh/cocvn157/switchyard-devvit@media/switchyard-demo.mp4` or upload to YouTube) and screenshot (`demo/screenshot.png`).
- Link the GitHub repo (`https://github.com/cocvn157/switchyard-devvit`), live playable demo (`https://cocvn157.github.io/switchyard-devvit/`), and Reddit Interactive Post URL.
