"""Persistent generation queue for the OpenBoard Chess image set.

Commands:
  status
  next [--count N] [--theme ID]
  complete <image-id> <local-file-or-url> [--keep-raw]
  fail <image-id> "<reason>"
  prompt <image-id>

The manifest is the single source of truth. queue-state.json is a quick summary.
Completed images are never overwritten or regenerated.
"""
import argparse
import datetime
import json
import os
import sys
import tempfile
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
MANIFEST = os.path.join(HERE, "manifest.json")
STATE = os.path.join(HERE, "queue-state.json")
TMP_DIR = os.path.join(HERE, ".tmp")
MAX_FAILED_ATTEMPTS = 3

sys.path.insert(0, HERE)
from process_image import process, DEFAULT_TOLERANCE  # noqa: E402


def utc_now():
    return datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def load_manifest():
    with open(MANIFEST, encoding="utf-8") as fh:
        return json.load(fh)


def save_manifest(manifest):
    manifest["updatedAt"] = utc_now()
    tmp = MANIFEST + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, separators=(",", ":"))
    os.replace(tmp, MANIFEST)


def write_state(manifest, last_batch=None):
    images = manifest["images"]
    completed = [i for i in images if i["status"] == "completed"]
    failed = [i for i in images if i["status"] == "failed"]
    pending = [i for i in images if i["status"] not in ("completed",)]
    next_unfinished = None
    for i in images:
        if i["status"] == "pending" or (i["status"] == "failed" and i["attempts"] < MAX_FAILED_ATTEMPTS):
            next_unfinished = {
                "id": i["id"], "index": i["index"], "theme": i["theme"],
                "piece": i["piece"], "color": i["color"], "output": i["output"],
            }
            break
    prev = {}
    if os.path.exists(STATE):
        try:
            prev = json.load(open(STATE, encoding="utf-8"))
        except Exception:
            prev = {}
    state = {
        "schemaVersion": 1,
        "updatedAt": utc_now(),
        "total": len(images),
        "completed": len(completed),
        "pending": len(images) - len(completed) - len(failed),
        "failed": len(failed),
        "remaining": len(images) - len(completed),
        "progressPercent": round(len(completed) * 100.0 / len(images), 3),
        "maxFailedAttempts": MAX_FAILED_ATTEMPTS,
        "nextUnfinished": next_unfinished,
        "failures": [
            {"id": i["id"], "attempts": i["attempts"], "error": i["lastError"], "updatedAt": i["updatedAt"]}
            for i in failed
        ],
        "lastBatch": last_batch if last_batch is not None else prev.get("lastBatch"),
        "lastCompleted": [
            {"id": i["id"], "output": i["output"], "generatedAt": i["generatedAt"]}
            for i in completed[-10:]
        ],
    }
    tmp = STATE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(state, fh, indent=1)
    os.replace(tmp, STATE)
    return state


def find_image(manifest, image_id):
    for img in manifest["images"]:
        if img["id"] == image_id:
            return img
    raise SystemExit(f"Unknown image id: {image_id}")


def build_prompt(manifest, img):
    theme = next(t for t in manifest["themes"] if t["id"] == img["theme"])
    color = img["color"]
    if color == "White":
        color_guide = (
            "White side: use the theme's lightest ivory/pale material as the main body, "
            "with bright clean highlights and dark readable outlines."
        )
    else:
        color_guide = (
            "Black side: use the theme's deepest dark material as the main body, "
            "with subtle cool or rim highlights so the dark piece still reads clearly. "
            "It must be clearly different from the White side file."
        )
    palette = ", ".join(theme.get("palette") or []) or "restrained theme-appropriate colours"
    surface = theme.get("surface") or ""
    return (
        f"One single individual chess piece illustration for OpenBoard Chess: {theme['name']} themed set, "
        f"{img['pieceName']} piece, {color} side.\n"
        f"Use the reference image for the original OpenBoard silhouette, pedestal form and artistic identity of this exact piece. "
        f"Redesign it as genuinely distinct {theme['name']} artwork, not a recolour and not a copy of the reference colours. "
        f"Theme direction: {theme['description']}. Surface detail, ornament and carving must express this theme. "
        f"Palette: {palette}. {color_guide} "
        f"Draw a complete, recognizable {img['pieceName']} chess piece with its own matching themed pedestal. "
        f"If the piece is a creature or figure, include the complete recognizable figure. "
        f"Thin, clean dark outlines, restrained shading, polished 2D illustrated chess-piece artwork in the OpenBoard style. "
        f"Exactly one piece only, centered, full piece visible with a small clear margin. "
        f"No sprite sheet, no collage, no multiple pieces, no board, no extra objects, no text, no letters, no numbers, no border, no watermark. "
        f"Flat solid pure white background (#FFFFFF), no shadow, no floor, no gradient, isolated hard-edged subject for automatic background removal. "
        f"Square 1:1 composition."
    )


def cmd_next(args):
    manifest = load_manifest()
    selected = []
    for img in manifest["images"]:
        if args.theme and img["theme"] != args.theme:
            continue
        eligible = img["status"] == "pending" or (img["status"] == "failed" and img["attempts"] < MAX_FAILED_ATTEMPTS)
        if not eligible:
            continue
        selected.append(img)
        if len(selected) >= args.count:
            break
    out = []
    for img in selected:
        out.append({
            "id": img["id"], "index": img["index"], "theme": img["theme"], "themeName": img["themeName"],
            "color": img["color"], "piece": img["piece"], "pieceName": img["pieceName"],
            "status": img["status"], "attempts": img["attempts"],
            "referenceUrl": img["referenceUrl"], "output": img["output"],
            "boardLight": img["boardLight"], "boardDark": img["boardDark"],
            "prompt": build_prompt(manifest, img),
        })
    print(json.dumps(out, indent=1))


def download(url, dest):
    req = urllib.request.Request(url, headers={"User-Agent": "OpenBoard-Chess-ImageGen/1.0"})
    with urllib.request.urlopen(req, timeout=120) as resp, open(dest, "wb") as fh:
        fh.write(resp.read())


def cmd_complete(args):
    manifest = load_manifest()
    img = find_image(manifest, args.id)
    if img["status"] == "completed":
        print(json.dumps({"ok": False, "error": "Image is already completed. Completed images are never regenerated.", "id": img["id"]}, indent=1))
        raise SystemExit(2)
    out_path = os.path.join(ROOT, img["output"])
    if img["status"] == "completed" and os.path.exists(out_path):
        raise SystemExit(2)
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    os.makedirs(TMP_DIR, exist_ok=True)
    tmp_dl = None
    src = args.source
    local_src = src
    tool_source = src
    if src.startswith("http://") or src.startswith("https://"):
        fd, tmp_dl = tempfile.mkstemp(suffix=".png", dir=TMP_DIR)
        os.close(fd)
        try:
            download(src, tmp_dl)
        except Exception as exc:
            try:
                os.remove(tmp_dl)
            except OSError:
                pass
            print(json.dumps({"ok": False, "error": f"Download failed: {exc}", "id": img["id"]}, indent=1))
            raise SystemExit(1)
        local_src = tmp_dl
    if not os.path.exists(local_src):
        print(json.dumps({"ok": False, "error": f"Source file not found: {local_src}", "id": img["id"]}, indent=1))
        raise SystemExit(1)
    raw_keep = None
    if args.keep_raw:
        raw_keep = os.path.join(HERE, "raw", img["theme"], img["color"], f"{img['color'].lower()}-{img['piece']}-raw.png")
        os.makedirs(os.path.dirname(raw_keep), exist_ok=True)
    try:
        info = process(local_src, out_path, tolerance=args.tolerance, keep_raw=raw_keep)
    except Exception as exc:
        print(json.dumps({"ok": False, "error": f"Processing failed: {exc}", "id": img["id"]}, indent=1))
        if tmp_dl:
            try:
                os.remove(tmp_dl)
            except OSError:
                pass
        raise SystemExit(1)
    if tmp_dl:
        try:
            os.remove(tmp_dl)
        except OSError:
            pass
    now = utc_now()
    img["status"] = "completed"
    img["attempts"] = int(img.get("attempts", 0)) + 1
    img["generatedAt"] = now
    img["updatedAt"] = now
    img["lastError"] = None
    img["toolSource"] = tool_source
    img["processed"] = info
    save_manifest(manifest)
    state = write_state(manifest, last_batch={"completedAt": now, "completed": [img["id"]], "tool": "built-in generate_image"})
    print(json.dumps({
        "ok": True, "id": img["id"], "output": img["output"], "bytes": os.path.getsize(out_path),
        "processed": info, "nextUnfinished": state["nextUnfinished"], "completed": state["completed"], "remaining": state["remaining"],
    }, indent=1))


def cmd_fail(args):
    manifest = load_manifest()
    img = find_image(manifest, args.id)
    if img["status"] == "completed":
        print(json.dumps({"ok": False, "error": "Image is already completed. Not marking it failed.", "id": img["id"]}, indent=1))
        raise SystemExit(2)
    now = utc_now()
    img["status"] = "failed"
    img["attempts"] = int(img.get("attempts", 0)) + 1
    img["lastError"] = args.reason
    img["updatedAt"] = now
    save_manifest(manifest)
    state = write_state(manifest, last_batch={"failedAt": now, "failed": [img["id"]], "reason": args.reason})
    print(json.dumps({"ok": True, "id": img["id"], "error": args.reason, "attempts": img["attempts"], "nextUnfinished": state["nextUnfinished"]}, indent=1))


def cmd_status(_args):
    manifest = load_manifest()
    state = write_state(manifest)
    print(json.dumps(state, indent=1))


def cmd_prompt(args):
    manifest = load_manifest()
    img = find_image(manifest, args.id)
    print(json.dumps({"id": img["id"], "referenceUrl": img["referenceUrl"], "output": img["output"], "prompt": build_prompt(manifest, img)}, indent=1))


def main():
    parser = argparse.ArgumentParser(description="OpenBoard Chess persistent image-generation queue")
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("status")
    p_next = sub.add_parser("next")
    p_next.add_argument("--count", type=int, default=5)
    p_next.add_argument("--theme")
    p_done = sub.add_parser("complete")
    p_done.add_argument("id")
    p_done.add_argument("source")
    p_done.add_argument("--tolerance", type=float, default=DEFAULT_TOLERANCE)
    p_done.add_argument("--keep-raw", action="store_true")
    p_fail = sub.add_parser("fail")
    p_fail.add_argument("id")
    p_fail.add_argument("reason")
    p_prompt = sub.add_parser("prompt")
    p_prompt.add_argument("id")
    args = parser.parse_args()
    {"status": cmd_status, "next": cmd_next, "complete": cmd_complete, "fail": cmd_fail, "prompt": cmd_prompt}[args.cmd](args)


if __name__ == "__main__":
    main()
