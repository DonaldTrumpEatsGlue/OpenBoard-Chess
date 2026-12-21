# Expanded Chess Piece Style Packs

This add-on expands the project’s existing piece artwork without overwriting the original `pieces/White` or `pieces/Black` files.

## What is included

- **16 complete visual packs** covering all **48 existing piece designs**. Every pack contains matching White and Black 128×128 transparent PNGs (96 images per pack).
- **1 special illustrated pack, Enchanted Carving**, with new detailed artwork for King, Queen, Rook, Bishop, Knight, Pawn, Dragon, Unicorn, Phoenix, Witch, Griffin, and Paladin (12 designs × 2 sides).
- An asset catalogue at `piece-styles/catalog.json` and preview sheets in `piece-styles/previews/`.
- Updated source and `dist` copies of the app so the new sets appear in the existing **Pieces** selector.

The 16 complete packs retain the silhouettes of the source project’s full custom-piece library and apply coordinated material palettes. Enchanted Carving is a newly illustrated subset; all other piece types safely fall back to the original artwork when that set is selected.

## Selecting a set

Open the game settings and use **Pieces**:

- **Auto · match board theme** chooses a coordinated pack for the currently selected board. Changing the board theme updates the artwork automatically.
- Choose any named pack to keep that piece style regardless of board theme.
- **Original Openboard pieces** restores the original supplied artwork and board-theme tinting.
- **Enchanted Carving · 12 pieces** uses the illustrated core pieces and keeps the original art for other custom types.

The auto mapping covers all 50 board themes defined in `src/visual-themes.js`.

## Theme packs

| Pack | Best-matched board families |
|---|---|
| Woodland Carving | Meadow, Forest Moss, Dragon Scale |
| Glacial Crystal | Glacier, Nordic Rune, Frostfire, Arctic Silver, Sapphire Mist |
| Imperial Amethyst | Royal Amethyst, Royal Blue |
| Crimson Court | Crimson Court, Blood Moon |
| Obsidian Gold | Obsidian Gold, Onyx, Haunted |
| Jade Dynasty | Emerald Dynasty, Jade Temple |
| Celestial Marble | Celestial, Ivory Marble |
| Sakura Porcelain | Sakura, Rose Quartz, Cherry Blossom, Sunset |
| Pastel Dream | Candy Pop, Pastel Dream |
| Ancient Sandstone | Walnut, Desert Sand, Ancient Parchment, Golden Hour, Bronze Age, Steampunk, Copper Forge |
| Oceanic Pearl | Deep Sea, Oceanic Pearl, Ocean Depth |
| Silver Knight | Silver Knight, Monochrome, Arctic Silver, Military |
| Inferno Forged | Inferno, Lava Rock, Solar Flare, Pumpkin |
| Neon Circuit | Midnight Neon, Cyberpunk, Toxic Slime, Electric Lime, Sapphire |
| Void Nebula | Violet Nebula, Galaxy, Haunted |
| Pixel Arcade | Retro Arcade |

All original source files and original piece PNGs are preserved in the updated project archive.
