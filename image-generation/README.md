# OpenBoard Chess image-generation pipeline

Persistent, resumable image-generation system for **5,952 pieces**:

- 62 themes in `pieces/themes`
- 48 piece types (from `piece-styles/catalog.json`)
- 2 colours per piece (White and Black separate files)
- 62 × 48 × 2 = **5,952** required images

Original project files are read-only for this pipeline. All new files live in `image-generation/`.

## Folder layout

| Path | Purpose |
| --- | --- |
| `manifest.json` | Full 5,952-image registry. Holds reference paths, output paths, prompts source data, and per-image status (`pending`, `completed`, `failed`). |
| `queue-state.json` | Small resumable summary: counts, next unfinished image, failures, last completed. |
| `output/<theme>/<White\|Black>/<color>-<piece>.png` | Final transparent 512×512 RGBA PNGs. |
| `reference/registry.json` | Extracted 48-piece registry, 62 theme metadata entries, palette/surface notes. |
| `reference/original/` | Extracted original 96 OpenBoard piece PNGs from the ZIP. |
| `reference/board-themes/` | Extracted 100 board-theme light/dark PNGs from the ZIP. |
| `reference/forest-spirit/` | Extracted Forest Spirit reference artwork (96 PNGs). |
| `reference/theme-previews/` | Extracted theme preview posters where present. |
| `build_manifest.py` | Rebuilds `manifest.json` and extracts references from `OpenBoard-Chess-main.zip`. Preserves existing statuses. |
| `queue.py` | Queue manager (next / complete / fail / status / prompt). |
| `process_image.py` | Automatic background removal, crop, square pad, 512×512 RGBA PNG write. |
| `png_tools.py` | Dependency-free PNG reader/writer (numpy + zlib). |

## How images are generated

The built-in `generate_image` tool is used by the assistant. It needs a public `https` reference URL, so each manifest entry stores the public raw GitHub URL of the original theme piece. The prompt built by `queue.py prompt <id>` requires:

- one individual piece only (no sprite sheets, no collages)
- complete recognizable piece with matching pedestal
- genuinely distinct thematic redesign for the theme (not recolouring)
- thin clean outlines, OpenBoard identity
- White and Black as separate files
- flat pure white background so background removal is automatic

Every successful result is saved immediately as a transparent 512×512 PNG and both `manifest.json` and `queue-state.json` are updated.

## Resume in a later session

1. Run `python image-generation/queue.py status` to see progress and `nextUnfinished`.
2. Run `python image-generation/queue.py next --count 5` to get the next five entries with prompt and reference URL.
3. For each entry, call the built-in `generate_image` tool with the `referenceUrl` and `prompt`.
4. Save immediately with:
   `python image-generation/queue.py complete "<id>" "<returned-image-url-or-local-file>"`
5. If generation or processing fails: `python image-generation/queue.py fail "<id>" "short reason"`.
6. Stop after a small batch. Never try thousands in one session.

Completed entries are skipped by `next` and `complete` refuses to overwrite them, so images are never regenerated. Failed entries are retried up to 3 attempts.

Shell tip: IDs contain `/`, so always quote them.

## Notes

- Image generation usage and limits are controlled by Freebuff and the built-in tool; this pipeline does not assume unlimited generation.
- Do not run thousands of generations in one session. Use small batches (for example 5).
- Rebuild manifest anytime with `python image-generation/build_manifest.py`; existing completed statuses are preserved.
