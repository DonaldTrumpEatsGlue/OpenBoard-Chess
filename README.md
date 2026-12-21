# OpenBoard Chess — Fresh Themes Build

This build separates board appearance from piece appearance and replaces the old overlapping custom-piece artwork with one new, consistent piece-skin library.

## What is included

- **50 board themes** backed by 50 real light/dark texture pairs in `board-themes/`.
- **50 independent piece skins** in `piece-skins/`. Every skin includes all 48 piece types for White and Black (96 transparent PNGs per skin; 4,800 skin images total).
- **Fresh default pieces** in `pieces/` (48 types for each side).
- Preview galleries: `board-themes/gallery.png` and `piece-skins/previews/gallery.png`.
- The original chess and variant-piece definitions are retained. Only the old art collections and old generated showcase sheets were removed.

Board themes and piece skins are selected independently. Changing the board does not change the selected piece skin.

## Run locally

Serve this folder over HTTP rather than opening `index.html` directly:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000` in a browser.

The original upload did not contain a local `chess.js` dependency. The app loads chess.js 0.10.3 from cdnjs, so the first page load needs an internet connection. The optional Stockfish distribution was also absent; bot play and move suggestions therefore use the project's local rules-aware search worker. Move-review feedback is the built-in local estimate rather than Stockfish analysis.

The upload did not include its referenced audio files or cat portrait assets. Missing audio is disabled cleanly, and bot portraits/dialogue use built-in fallbacks instead of requesting missing files.

## Regenerate piece artwork

From this folder, run:

```bash
python3 scripts/generate_piece_skins.py
```

This rebuilds default pieces, all 50 skin packs, the skin catalogue, and skin previews.
