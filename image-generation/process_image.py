"""Automatic background removal and PNG processing for generated chess-piece artwork.

Pipeline:
  generated image -> detect flat background from border colour -> border flood fill ->
  transparent alpha -> crop to subject -> square pad -> resize 512x512 -> RGBA PNG.
"""
from collections import deque
import sys

import numpy as np

from png_tools import read_png, write_png

OUTPUT_SIZE = 512
DEFAULT_TOLERANCE = 26.0
MARGIN_RATIO = 0.06


def _background_mask(rgb_u8, tolerance):
    """Return a boolean mask of background pixels connected to the image border."""
    rgb = rgb_u8.astype(np.int16)
    h, w = rgb.shape[:2]
    border = np.concatenate([rgb[0, :, :], rgb[-1, :, :], rgb[:, 0, :], rgb[:, -1, :]], axis=0)
    bg = np.median(border, axis=0)
    diff = rgb - bg.reshape(1, 1, 3)
    dist = np.sqrt((diff.astype(np.float32) ** 2).sum(axis=2))
    candidate = dist <= tolerance
    mask = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        if candidate[0, x] and not mask[0, x]:
            mask[0, x] = True
            q.append((0, x))
        if candidate[h - 1, x] and not mask[h - 1, x]:
            mask[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if candidate[y, 0] and not mask[y, 0]:
            mask[y, 0] = True
            q.append((y, 0))
        if candidate[y, w - 1] and not mask[y, w - 1]:
            mask[y, w - 1] = True
            q.append((y, w - 1))
    while q:
        y, x = q.popleft()
        if y > 0 and candidate[y - 1, x] and not mask[y - 1, x]:
            mask[y - 1, x] = True
            q.append((y - 1, x))
        if y + 1 < h and candidate[y + 1, x] and not mask[y + 1, x]:
            mask[y + 1, x] = True
            q.append((y + 1, x))
        if x > 0 and candidate[y, x - 1] and not mask[y, x - 1]:
            mask[y, x - 1] = True
            q.append((y, x - 1))
        if x + 1 < w and candidate[y, x + 1] and not mask[y, x + 1]:
            mask[y, x + 1] = True
            q.append((y, x + 1))
    return mask, bg


def _resize_rgba(rgba, size):
    """Bilinear resize of an RGBA image to size x size (premultiplied alpha)."""
    arr = rgba.astype(np.float32) / 255.0
    h, w = arr.shape[:2]
    alpha = arr[:, :, 3:4]
    premult = np.concatenate([arr[:, :, :3] * alpha, alpha], axis=2)
    ys = (np.arange(size, dtype=np.float32) + 0.5) * (h / size) - 0.5
    xs = (np.arange(size, dtype=np.float32) + 0.5) * (w / size) - 0.5
    ys = np.clip(ys, 0, h - 1)
    xs = np.clip(xs, 0, w - 1)
    y0 = np.floor(ys).astype(np.int32)
    x0 = np.floor(xs).astype(np.int32)
    y1 = np.minimum(y0 + 1, h - 1)
    x1 = np.minimum(x0 + 1, w - 1)
    wy = (ys - y0).reshape(-1, 1, 1)
    wx = (xs - x0).reshape(1, -1, 1)
    top = premult[y0][:, x0] * (1 - wx) + premult[y0][:, x1] * wx
    bottom = premult[y1][:, x0] * (1 - wx) + premult[y1][:, x1] * wx
    out = top * (1 - wy) + bottom * wy
    out_alpha = out[:, :, 3:4]
    rgb = np.divide(out[:, :, :3], np.maximum(out_alpha, 1e-6))
    rgb = np.clip(rgb, 0, 1)
    result = np.concatenate([rgb, np.clip(out_alpha, 0, 1)], axis=2)
    return (result * 255.0 + 0.5).astype(np.uint8)


def process(src_path, out_path, tolerance=DEFAULT_TOLERANCE, size=OUTPUT_SIZE, keep_raw=None):
    """Remove background from src_path and write a clean transparent PNG to out_path."""
    rgba = read_png(src_path)
    if rgba.shape[2] == 4 and rgba[:, :, 3].min() < 250:
        # Source already has transparency; just crop/pad/resize.
        alpha = rgba[:, :, 3] > 8
        bg = None
    else:
        bg_mask, bg = _background_mask(rgba[:, :, :3], tolerance)
        alpha = ~bg_mask
    if not alpha.any():
        raise ValueError("Background removal left an empty image")
    ys, xs = np.where(alpha)
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    h = y1 - y0
    w = x1 - x0
    side = int(round(max(h, w) * (1 + 2 * MARGIN_RATIO)))
    side = max(side, 8)
    canvas = np.zeros((side, side, 4), dtype=np.uint8)
    off_y = (side - h) // 2
    off_x = (side - w) // 2
    crop = rgba[y0:y1, x0:x1].copy()
    crop_alpha = alpha[y0:y1, x0:x1]
    crop[:, :, 3] = np.where(crop_alpha, 255, 0)
    crop[~crop_alpha, :3] = 0
    canvas[off_y:off_y + h, off_x:off_x + w] = crop
    processed = _resize_rgba(canvas, size)
    processed[processed[:, :, 3] < 6] = 0
    if keep_raw:
        write_png(keep_raw, rgba)
    write_png(out_path, processed)
    coverage = float((processed[:, :, 3] > 16).mean())
    return {
        "width": size,
        "height": size,
        "subjectCoverage": round(coverage, 4),
        "backgroundRgb": None if bg is None else [int(v) for v in bg],
        "sourceSize": [int(rgba.shape[1]), int(rgba.shape[0])],
    }


if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: python process_image.py <source.png> <output.png>")
        raise SystemExit(2)
    info = process(sys.argv[1], sys.argv[2])
    print(info)
