# OpenBoard New Piece Skins

This pack contains 12 new skins built from the original OpenBoard Chess artwork in `index.zip`.

## What is included

- 12 new skin collections.
- 48 piece designs per collection (6 original + 42 custom).
- White and Black artwork for every design.
- 96 individual PNG files per collection.
- 1,152 PNG files total.
- Exact original 128×128 canvas size.
- Exact original alpha channel and silhouette geometry.

## Styles

- **Aurora Borealis** (`aurora-borealis`): Cool sea-glass teal, aurora mint, and deep blue-green outlines.
- **Garnet Velvet** (`garnet-velvet`): Garnet, muted wine, rose, and warm ivory highlights.
- **Cobalt Enamel** (`cobalt-enamel`): Deep cobalt blue, porcelain, and clear steel-blue linework.
- **Verdigris Bronze** (`verdigris-bronze`): Aged bronze with restrained oxidized teal accents.
- **Moonstone Silver** (`moonstone-silver`): Pearl silver, cool lavender shadows, and graphite outlines.
- **Amber Resin** (`amber-resin`): Honey amber, warm cream, and dark resin outlines.
- **Crimson Lacquer** (`crimson-lacquer`): Deep lacquer red, muted scarlet, and pale warm highlights.
- **Lichen Stone** (`lichen-stone`): Muted stone, moss green, and natural mineral highlights.
- **Opal Mist** (`opal-mist`): Soft opal lilac, pale rose, and misty blue undertones.
- **Frosted Slate** (`frosted-slate`): Glacier blue, slate, and icy silver highlights.
- **Rosewood Porcelain** (`rosewood-porcelain`): Rosewood brown, warm porcelain, and muted blush accents.
- **Solar Brass** (`solar-brass`): Brushed brass, pale gold, and dark bronze detailing.

## Important design rule

These are not replacement chess-piece drawings. Each image is a palette/material treatment of the matching original OpenBoard PNG. The original piece identity, outline placement, silhouette, pedestal, canvas, and alpha mask are preserved.

## Directory layout

`pieces/themes/<style-id>/White/white-<piece-id>.png`

`pieces/themes/<style-id>/Black/black-<piece-id>.png`

Use `skin-manifest.json` to integrate the style IDs, names, descriptions, and asset paths.

## Preview

See `openboard_new_skin_preview.png` for a contact sheet showing the same original Hound and Archer in each new palette.

## Validation

All generated images were checked:
- 1,152 of 1,152 PNGs are 128×128 RGBA.
- Every generated file has the exact same alpha channel as its matching original source image.
- All 48 designs have both White and Black versions in all 12 themes.

## Integration

See `FREEBUFF_PROMPT_OPENBOARD_PIECE_SKINS.md` for the detailed Freebuff integration and testing instructions.
