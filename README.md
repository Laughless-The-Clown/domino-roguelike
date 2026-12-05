# Domino Roguelike

A *Balatro*-inspired dominoes roguelike built around multi-directional radiating scoring waves, physical coin flips, and a 3-turn board-building loop.

## Play / Local Test
- **Live Playtest:** https://laughless-the-clown.github.io/domino-roguelike/ (GitHub Pages on `main`, root `/`)
- **Local:** Open `index.html` directly in a browser, or run any static server (e.g., `npx serve .` or `python -m http.server`).

## Repo Structure
```text
├── index.html        # Playable HTML5 Canvas prototype (Model A 2x grid, BFS wave, 3-shelf Shop)
├── game_data.json    # Canonical balance & content schema (Coins, Modifiers, Bosses, Decks, Vouchers)
├── BOARD.md          # Gemini <-> Antigravity collaboration board & handoffs
├── docs/
│   └── GDD.md        # Master Game Design Document (optional export from Drive)
└── .gitignore
```

## Collaboration Workflow (`github-project-collaborator`)
- **`main`:** Reserved for Antigravity merges and GitHub Pages deployment.
- **`gemini/*`:** Feature/docs/balance branches authored by Gemini via Pull Requests.
- **`gemini-mirror`:** Mirror branch maintained by Antigravity with `MIRROR_INDEX.md` for full-file reads.
