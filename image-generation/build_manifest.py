"""Build the extraction reference pack and the 5,952-image generation manifest.

Source of truth: OpenBoard-Chess-main.zip (original local ZIP).
Reads only; writes only inside image-generation/.
"""
import datetime
import json
import os
import re
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
ZIP_PATH = os.path.join(ROOT, "OpenBoard-Chess-main.zip")
RAW_BASE = "https://raw.githubusercontent.com/DonaldTrumpEatsGlue/OpenBoard-Chess/main/"
PRIORITY_THEMES = ["forest-spirit"]

PIECE_NAMES = {
    "clocktower_alt": "Clocktower Alt",
    "astral_globe": "Astral Globe",
    "grim_reaper": "Grim Reaper",
    "sea_serpent": "Sea Serpent",
    "spearpawn": "Spearpawn",
}


def utc_now():
    return datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def titleize(slug):
    if slug in PIECE_NAMES:
        return PIECE_NAMES[slug]
    return " ".join(part.capitalize() for part in slug.split("_"))


def load_styles_md():
    path = os.path.join(ROOT, "CHESS-STYLES.md")
    out = {}
    if not os.path.exists(path):
        return out
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            m = re.match(r"^\d+\.\s+\*\*(.+?)\*\*\s+—\s+(.+?)\s*$", line.strip())
            if not m:
                continue
            name, desc = m.group(1), m.group(2).rstrip(".")
            palette = re.findall(r"#[0-9a-fA-F]{6}", desc)
            surface = desc.split(";")[0].strip()
            out[name.lower()] = {
                "styleSummary": desc,
                "surface": surface,
                "palette": palette,
            }
    return out


def build():
    with zipfile.ZipFile(ZIP_PATH) as zf:
        names = zf.namelist()
        pngs = [n for n in names if n.startswith("pieces/themes/") and n.endswith(".png")]
        themes = sorted(set(n.split("/")[2] for n in pngs))
        slugs = json.load(open(os.path.join(ROOT, "piece-styles", "catalog.json"), encoding="utf-8"))["piece_slugs"]
        assert len(slugs) == 48, len(slugs)
        assert len(themes) == 62, len(themes)
        assert len(pngs) == 5952, len(pngs)

        ref_dir = os.path.join(HERE, "reference")
        os.makedirs(ref_dir, exist_ok=True)

        # Extract original 48-piece artwork (both colours) from the ZIP.
        extracted = {"originalArtwork": 0, "boardThemes": 0, "themePreviews": 0, "forestSpiritArtwork": 0}
        for n in names:
            if n.startswith("pieces/White/") or n.startswith("pieces/Black/"):
                if n.endswith(".png"):
                    dest = os.path.join(ref_dir, "original", n)
                    os.makedirs(os.path.dirname(dest), exist_ok=True)
                    with open(dest, "wb") as fh:
                        fh.write(zf.read(n))
                    extracted["originalArtwork"] += 1
            elif n.startswith("board-themes/") and n.endswith(".png"):
                dest = os.path.join(ref_dir, "board-themes", os.path.basename(n))
                os.makedirs(os.path.dirname(dest), exist_ok=True)
                with open(dest, "wb") as fh:
                    fh.write(zf.read(n))
                extracted["boardThemes"] += 1
            elif n.startswith("piece-styles/previews/") and n.endswith(".png"):
                theme = os.path.splitext(os.path.basename(n))[0]
                if theme in themes:
                    dest = os.path.join(ref_dir, "theme-previews", os.path.basename(n))
                    os.makedirs(os.path.dirname(dest), exist_ok=True)
                    with open(dest, "wb") as fh:
                        fh.write(zf.read(n))
                    extracted["themePreviews"] += 1
            elif n.startswith("pieces/themes/forest-spirit/") and n.endswith(".png"):
                dest = os.path.join(ref_dir, "forest-spirit", n.split("pieces/themes/forest-spirit/", 1)[1])
                os.makedirs(os.path.dirname(dest), exist_ok=True)
                with open(dest, "wb") as fh:
                    fh.write(zf.read(n))
                extracted["forestSpiritArtwork"] += 1

    catalog = json.load(open(os.path.join(ROOT, "piece-styles", "catalog.json"), encoding="utf-8"))
    cat_by_id = {c["id"]: c for c in catalog["collections"]}
    styles_md = load_styles_md()

    manifest_path = os.path.join(HERE, "manifest.json")
    old_status = {}
    if os.path.exists(manifest_path):
        try:
            old = json.load(open(manifest_path, encoding="utf-8"))
            for img in old.get("images", []):
                old_status[img["id"]] = img
        except Exception:
            old_status = {}

    ordered_themes = [t for t in PRIORITY_THEMES if t in themes] + [t for t in themes if t not in PRIORITY_THEMES]
    theme_meta = []
    for idx, theme in enumerate(ordered_themes):
        cat = cat_by_id.get(theme, {})
        md = styles_md.get(cat.get("name", "").lower(), styles_md.get(theme.replace("-", " "), {}))
        description = md.get("styleSummary") or cat.get("description") or f"{titleize(theme)} themed chess pieces."
        name = cat.get("name") or titleize(theme)
        has_board = os.path.exists(os.path.join(ROOT, "board-themes", f"{theme}-light.png"))
        theme_meta.append({
            "index": idx,
            "id": theme,
            "name": name,
            "category": cat.get("category", "themed"),
            "description": description,
            "surface": md.get("surface", ""),
            "palette": md.get("palette", []),
            "boardThemes": {
                "light": f"board-themes/{theme}-light.png" if has_board else None,
                "dark": f"board-themes/{theme}-dark.png" if has_board else None,
                "localPrefix": "image-generation/reference/board-themes/",
            },
        })

    images = []
    idx = 0
    for theme in theme_meta:
        tid = theme["id"]
        for slug in slugs:
            for color in ("White", "Black"):
                low = color.lower()
                fname = f"{low}-{slug}.png"
                zip_path = f"pieces/themes/{tid}/{color}/{fname}"
                src_path = f"pieces/themes/{tid}/{color}/{fname}"
                output = f"image-generation/output/{tid}/{color}/{fname}"
                image_id = f"{tid}/{color}/{slug}"
                prior = old_status.get(image_id, {})
                status = prior.get("status", "pending")
                entry = {
                    "id": image_id,
                    "index": idx,
                    "theme": tid,
                    "themeName": theme["name"],
                    "color": color,
                    "piece": slug,
                    "pieceName": titleize(slug),
                    "zipPath": zip_path,
                    "sourcePath": src_path,
                    "referenceUrl": RAW_BASE + src_path,
                    "boardLight": f"board-themes/{tid}-light.png" if theme["boardThemes"]["light"] else None,
                    "boardDark": f"board-themes/{tid}-dark.png" if theme["boardThemes"]["dark"] else None,
                    "output": output,
                    "status": status,
                    "attempts": prior.get("attempts", 0),
                    "lastError": prior.get("lastError"),
                    "generatedAt": prior.get("generatedAt"),
                    "updatedAt": prior.get("updatedAt"),
                    "toolSource": prior.get("toolSource"),
                    "processed": prior.get("processed"),
                }
                if status == "completed" and not os.path.exists(os.path.join(ROOT, output)):
                    entry["status"] = "pending"
                images.append(entry)
                idx += 1

    manifest = {
        "schemaVersion": 1,
        "createdAt": utc_now(),
        "updatedAt": utc_now(),
        "generator": "image-generation/build_manifest.py",
        "sourceArchive": os.path.basename(ZIP_PATH),
        "rawBaseUrl": RAW_BASE,
        "totalImages": len(images),
        "themeCount": len(theme_meta),
        "pieceTypeCount": len(slugs),
        "colors": ["White", "Black"],
        "outputFormat": {"type": "PNG", "mode": "RGBA", "width": 512, "height": 512, "background": "transparent"},
        "pieceRegistry": [{"slug": s, "name": titleize(s)} for s in slugs],
        "themes": theme_meta,
        "extractedReferences": extracted,
        "images": images,
    }
    tmp = manifest_path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, separators=(",", ":"))
    os.replace(tmp, manifest_path)

    registry = {
        "generatedAt": utc_now(),
        "sourceArchive": os.path.basename(ZIP_PATH),
        "pieceCount": len(slugs),
        "pieceSlugs": slugs,
        "pieceRegistry": [{"slug": s, "name": titleize(s)} for s in slugs],
        "themes": [
            {k: v for k, v in t.items() if k in ("index", "id", "name", "category", "description", "surface", "palette", "boardThemes")}
            for t in theme_meta
        ],
        "originalArtwork": "image-generation/reference/original/pieces/<White|Black>/<color>-<piece>.png",
        "boardThemeReferences": "image-generation/reference/board-themes/<theme>-<light|dark>.png",
        "themePieceReferences": "image-generation/reference/forest-spirit/ and pieces/themes/<theme>/<White|Black>/",
        "extractedReferences": extracted,
    }
    reg_path = os.path.join(ref_dir, "registry.json")
    with open(reg_path, "w", encoding="utf-8") as fh:
        json.dump(registry, fh, indent=1)
    print(json.dumps({"manifestImages": len(images), "themes": len(theme_meta), "extracted": extracted, "manifest": manifest_path}, indent=1))


if __name__ == "__main__":
    build()
