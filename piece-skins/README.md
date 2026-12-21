# Openboard Piece Skins v3

This folder contains **50 new piece skins**, independent from the 50 board themes.
Each skin contains 48 piece designs for White and Black (96 transparent PNGs per skin).
The artwork is regenerated from a single, consistent vector family; old overlapping skin
collections and staging assets have been removed. The underlying chess-variant rules and
piece definitions remain unchanged.

To regenerate the default pieces, all 4,800 skin images, catalogue, and preview images:

```bash
python3 scripts/generate_piece_skins.py
```

The app uses `src/piece-styles.js` as the browser catalogue and `catalog.json` as a
human-readable inventory.
