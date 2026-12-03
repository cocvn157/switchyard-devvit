# SwitchYard Daily (`switchyard-devvit`)

> **Deterministic Freight Car Classification & Turnout Switch Daily Puzzle for Reddit Devvit**

Built for the **Reddit Daily Games Hackathon** using `@devvit/web@0.15.6`, React 19, TypeScript, Vite 6, and a bidirectional BFS shortest-move puzzle engine.

- **Live Playable Demo:** https://cocvn157.github.io/switchyard-devvit/
- **Demo Video (HD):** https://cdn.jsdelivr.net/gh/cocvn157/switchyard-devvit@media/switchyard-demo.mp4
- **Repository:** https://github.com/cocvn157/switchyard-devvit

![SwitchYard Daily Screenshot](demo/screenshot.png)

## How It Works

Each UTC day generates a deterministic railway classification yard (`SwitchYard Daily`) from `FNV-1a` + `Mulberry32`:
- **West Inbound Spurs (`W1`, `W2`, `W3`)** hold scrambled freight cars (`A` Timber, `B` Coal, `C` Grain, `D` Steel, `E` Tanker).
- **4 Turnout Switches (`SW1`–`SW4`)** route the central interlocking throat between a lined West spur and a lined East outbound track.
- **Shunt Controls (`Shunt West` / `Shunt East`)** transfer the throat-facing freight car across the lined emerald track path.
- **Exact Bidirectional BFS Par Solver (`src/shared/yardEngine.ts`)** verifies every puzzle is solvable within `5–9` optimal moves, powers the 1-step `Hint` solver, and scores clears as **Gold**, **Silver**, or **Bronze**.

## Reddit Devvit Integration

- **Daily Posts (`devvit.json`):** Automatic custom post creation on install (`/internal/on-app-install`) and subreddit moderator menu (`/internal/menu/post-create`).
- **Redis Persistence & Leaderboard (`src/server/app.ts`):** Server-side solution validation (`sanitizeYardState` + `evaluateYardState`), UTC daily streaks, user streak flair (`setUserFlair`), daily clears leaderboard, and spoiler-free Reddit comment sharing (`POST /api/share-comment`).
- **Keyboard & Touch Accessible:** Click turnouts (`SW1`–`SW4`) or press `1`–`4`, shunt with `A`/`D` or `←`/`→`, undo (`Z`), reset (`R`), and hint (`H`).

## Local Development & Verification

```powershell
npm.cmd install
npx.cmd tsc --noEmit
npx.cmd vitest run
npm.cmd run build
```

## License

MIT License — see [LICENSE](LICENSE).
