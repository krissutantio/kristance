"""Generate warm, anti-aliased Kristance PWA icons using Python stdlib only."""

import math
import os
import struct
import zlib

BG = (0xFD, 0xF8, 0xF3)       # #FDF8F3 warm cream
CIRCLE = (0xF7, 0xE3, 0xDA)   # #F7E3DA soft blush-peach
HEART = (0xD9, 0x77, 0x6C)    # #D9776C warm terracotta
SPARKLE = (0xFD, 0xF8, 0xF3)  # #FDF8F3 tiny cream sparkle dot


def blend(dst, src, alpha):
    a = max(0.0, min(1.0, alpha))
    return (
        dst[0] * (1.0 - a) + src[0] * a,
        dst[1] * (1.0 - a) + src[1] * a,
        dst[2] * (1.0 - a) + src[2] * a,
    )


def smoothstep(edge0, edge1, x):
    t = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


def heart_sdf(px, py):
    """Signed distance approximation for a cozy, rounded heart centered near origin."""
    # Scale so heart fits nicely inside [-1, 1]
    x = abs(px) * 1.15
    y = -(py - 0.14) * 1.15

    # Classic smooth heart SDF (Inigo Quilez)
    if x + y > 1.0:
        dx = x - 0.25
        dy = y - 0.75
        return math.sqrt(dx * dx + dy * dy) - math.sqrt(2.0) / 4.0

    d1_x = x
    d1_y = y - 1.0
    d1 = d1_x * d1_x + d1_y * d1_y

    t = 0.5 * max(x + y, 0.0)
    d2_x = x - t
    d2_y = y - t
    d2 = d2_x * d2_x + d2_y * d2_y

    d = math.sqrt(min(d1, d2))
    s = 1.0 if (x - y) >= 0.0 else -1.0
    return d * s


def write_png(path, width, height, rgb_bytes):
    def chunk(tag, data):
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    raw = bytearray()
    stride = width * 3
    for y in range(height):
        raw.append(0)  # filter type 0 (None)
        raw.extend(rgb_bytes[y * stride : (y + 1) * stride])

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", ihdr)
    png += chunk(b"IDAT", zlib.compress(bytes(raw), level=9))
    png += chunk(b"IEND", b"")

    with open(path, "wb") as f:
        f.write(png)


def render_icon(size):
    pixels = bytearray(size * size * 3)
    cx = size * 0.5
    cy = size * 0.5
    inv_half = 2.0 / size
    aa = 2.0 / size * 1.4

    circle_r = 0.72
    heart_scale = 0.92
    # Center the heart optically inside the blush circle
    heart_y_offset = 0.43

    # Small sparkle dot tucked cleanly inside the upper-right lobe
    sp_x = 0.19
    sp_y = -0.10
    sp_r = 0.046

    for y in range(size):
        ny = (y + 0.5 - cy) * inv_half
        row_offset = y * size * 3
        for x in range(size):
            nx = (x + 0.5 - cx) * inv_half
            col = BG

            # Inner blush circle
            dist_c = math.sqrt(nx * nx + ny * ny) - circle_r
            alpha_c = 1.0 - smoothstep(-aa, aa, dist_c)
            if alpha_c > 0.0:
                col = blend(col, CIRCLE, alpha_c)

            # Terracotta heart
            hx = nx / heart_scale
            hy = (ny - heart_y_offset) / heart_scale
            dist_h = (heart_sdf(hx, hy) + 0.14) * heart_scale  # gently plump the silhouette
            alpha_h = 1.0 - smoothstep(-aa, aa, dist_h)
            if alpha_h > 0.0:
                col = blend(col, HEART, alpha_h)

            # Tiny cream sparkle dot on heart
            dist_s = math.sqrt((nx - sp_x) ** 2 + (ny - sp_y) ** 2) - sp_r
            alpha_s = 1.0 - smoothstep(-aa, aa, dist_s)
            if alpha_s > 0.0 and alpha_h > 0.2:
                col = blend(col, SPARKLE, alpha_s * 0.92)

            i = row_offset + x * 3
            pixels[i] = int(round(col[0]))
            pixels[i + 1] = int(round(col[1]))
            pixels[i + 2] = int(round(col[2]))

    return pixels


def main():
    out_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), "public", "icons")
    os.makedirs(out_dir, exist_ok=True)

    targets = [
        ("apple-touch-icon.png", 180),
        ("icon-192.png", 192),
        ("icon-512.png", 512),
    ]
    for filename, size in targets:
        path = os.path.join(out_dir, filename)
        rgb = render_icon(size)
        write_png(path, size, size, rgb)
        print(f"Generated {path} ({size}x{size}, {os.path.getsize(path)} bytes)")


if __name__ == "__main__":
    main()
