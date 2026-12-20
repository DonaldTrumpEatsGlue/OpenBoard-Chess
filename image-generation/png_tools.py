"""Minimal dependency-free PNG reader/writer (8-bit, non-interlaced) built on numpy + zlib."""
import struct
import zlib

import numpy as np

SIGNATURE = b"\x89PNG\r\n\x1a\n"
CHANNELS = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}


def _unfilter(raw, width, height, bits_per_pixel):
    stride = (width * bits_per_pixel + 7) // 8
    bpp = max(1, bits_per_pixel // 8)
    out = bytearray(height * stride)
    prev = bytearray(stride)
    pos = 0
    for y in range(height):
        ftype = raw[pos]
        pos += 1
        row = bytearray(raw[pos:pos + stride])
        pos += stride
        if ftype == 1:
            for i in range(bpp, stride):
                row[i] = (row[i] + row[i - bpp]) & 0xFF
        elif ftype == 2:
            for i in range(stride):
                row[i] = (row[i] + prev[i]) & 0xFF
        elif ftype == 3:
            for i in range(stride):
                left = row[i - bpp] if i >= bpp else 0
                row[i] = (row[i] + ((left + prev[i]) >> 1)) & 0xFF
        elif ftype == 4:
            for i in range(stride):
                a = row[i - bpp] if i >= bpp else 0
                b = prev[i]
                c = prev[i - bpp] if i >= bpp else 0
                p = a + b - c
                pa = abs(p - a)
                pb = abs(p - b)
                pc = abs(p - c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                row[i] = (row[i] + pr) & 0xFF
        elif ftype != 0:
            raise ValueError(f"Unsupported PNG filter {ftype}")
        out[y * stride:(y + 1) * stride] = row
        prev = row
    return bytes(out)


def read_png(path):
    """Read a PNG file and return RGBA uint8 array shaped (H, W, 4)."""
    with open(path, "rb") as fh:
        data = fh.read()
    if data[:8] != SIGNATURE:
        raise ValueError("Not a PNG file")
    pos = 8
    width = height = bit_depth = color_type = interlace = None
    palette = None
    trns = None
    idat = bytearray()
    while pos + 8 <= len(data):
        (length,) = struct.unpack(">I", data[pos:pos + 4])
        ctype = data[pos + 4:pos + 8]
        chunk = data[pos + 8:pos + 8 + length]
        pos += 12 + length
        if ctype == b"IHDR":
            width, height, bit_depth, color_type, _comp, _filt, interlace = struct.unpack(">IIBBBBB", chunk)
        elif ctype == b"PLTE":
            palette = np.frombuffer(chunk, dtype=np.uint8).reshape(-1, 3)
        elif ctype == b"tRNS":
            trns = chunk
        elif ctype == b"IDAT":
            idat.extend(chunk)
        elif ctype == b"IEND":
            break
    if interlace:
        raise ValueError("Interlaced PNG is not supported")
    if bit_depth != 8:
        raise ValueError(f"Unsupported PNG bit depth {bit_depth}")
    channels = CHANNELS.get(color_type)
    if channels is None:
        raise ValueError(f"Unsupported PNG color type {color_type}")
    raw = zlib.decompress(bytes(idat))
    pixels = _unfilter(raw, width, height, channels * 8)
    arr = np.frombuffer(pixels, dtype=np.uint8).reshape(height, width, channels)
    if color_type == 0:
        rgb = np.repeat(arr, 3, axis=2)
        alpha = np.full((height, width, 1), 255, dtype=np.uint8)
    elif color_type == 2:
        rgb = arr
        alpha = np.full((height, width, 1), 255, dtype=np.uint8)
    elif color_type == 3:
        if palette is None:
            raise ValueError("Palette PNG without PLTE chunk")
        rgb = palette[arr[:, :, 0]]
        alpha = np.full((height, width, 1), 255, dtype=np.uint8)
        if trns is not None:
            trns_arr = np.frombuffer(trns, dtype=np.uint8)
            alpha[:, :, 0] = np.where(arr[:, :, 0] < len(trns_arr), trns_arr[np.minimum(arr[:, :, 0], len(trns_arr) - 1)], 255)
    elif color_type == 4:
        rgb = np.repeat(arr[:, :, :1], 3, axis=2)
        alpha = arr[:, :, 1:2]
    else:
        rgb = arr[:, :, :3]
        alpha = arr[:, :, 3:4]
    return np.concatenate([rgb, alpha], axis=2).astype(np.uint8)


def _chunk(ctype, payload):
    return struct.pack(">I", len(payload)) + ctype + payload + struct.pack(">I", zlib.crc32(ctype + payload) & 0xFFFFFFFF)


def write_png(path, rgba):
    """Write an RGBA uint8 array as an opaque-free 8-bit PNG."""
    arr = np.ascontiguousarray(rgba, dtype=np.uint8)
    if arr.ndim != 3 or arr.shape[2] != 4:
        raise ValueError("write_png expects an (H, W, 4) RGBA array")
    height, width = arr.shape[:2]
    raw = bytearray()
    for y in range(height):
        raw.append(0)
        raw.extend(arr[y].tobytes())
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    out = bytearray(SIGNATURE)
    out.extend(_chunk(b"IHDR", ihdr))
    out.extend(_chunk(b"IDAT", zlib.compress(bytes(raw), 9)))
    out.extend(_chunk(b"IEND", b""))
    with open(path, "wb") as fh:
        fh.write(bytes(out))
