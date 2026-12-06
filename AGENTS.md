# Domino Roguelike — Antigravity Workspace Rules

## Identity
- Always refer to the user as **Laughless** (GitHub: `Laughless-The-Clown`).

## Required Git & Mirror Sync After Completed Changes
This repo hosts the live playtest on **GitHub Pages** (`main` branch, root `/`: `https://laughless-the-clown.github.io/domino-roguelike/`) and mirrors source files to the orphan `gemini-mirror` branch for Gemini Web collaboration.

Whenever you finish implementing a requested change to the project (skip only if Laughless explicitly asks for a preview/mockup only or says not to wire/push it yet):
1. If `game_data.json` was edited, verify it parses cleanly (`py -c "import json; json.load(open('game_data.json', encoding='utf-8'))"`).
2. Stage, commit to `main`, and push:
   ```powershell
   $env:GIT_TERMINAL_PROMPT = "0"
   git add -A
   git commit -m "<concise summary of changes>"
   git push origin main
   ```
3. Immediately refresh the Gemini read mirror:
   ```powershell
   .\Tools\sync-gemini-mirror.ps1
   ```
4. Note in your reply that the commit was pushed to `main` and `gemini-mirror` was synced (GitHub Pages deploys in ~30–60s; browsers may cache CSS/JS for up to 10 minutes unless hard-refreshed with `Ctrl+Shift+R`).

## Collaboration & Mirror Guardrails
- **Git commit email:** Keep `user.email` set to `295407883+Laughless-The-Clown@users.noreply.github.com` (prevents GitHub `GH007` rejection).
- **`BOARD.md`:** Shared Antigravity ↔ Gemini handoff board. Sign entries `[Antigravity | YYYY-MM-DD]`, never delete history (`[OPEN]` → `[IN PROGRESS]` → `[DONE]`), and update `BOARD.md` when completing Gemini handoffs or major milestones.
- **`gemini/*` PR branches:** Gemini authors code/docs on `gemini/*` branches; Antigravity reviews, merges into `main`, pushes, and runs `.\Tools\sync-gemini-mirror.ps1`.
- **Keep source files modular (`< 40 KB`):** GitHub's `get_commit` API can omit full patches for very large files on `gemini-mirror`. Avoid letting single CSS/JS files grow unnecessarily large.
