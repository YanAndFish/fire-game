"""生成木纹的颜色、粗糙度与法线贴图，以及共用的火焰贴图。"""

import struct
import zlib
import numpy as np


def png(path, pixels):
    """将取值 0 到 1 的像素写入 PNG。"""
    pixels = np.rint(np.clip(pixels, 0, 1) * 255).astype(np.uint8)
    height, width, channels = pixels.shape

    def chunk(name, data):
        body = name + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body))

    scanlines = b"".join(b"\x00" + row.tobytes() for row in pixels)
    color_type = {1: 0, 3: 2, 4: 6}[channels]
    path.write_bytes(
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, color_type, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(scanlines))
        + chunk(b"IEND", b"")
    )


def wood_maps(directory):
    """生成沿 U 方向延伸的木纹。V 方向的弯曲细纹经过节疤。"""
    rng = np.random.default_rng(141)
    size = 512
    x, y = np.meshgrid(np.arange(size) / size, np.arange(size) / size)

    def noise(columns, rows):
        grid = rng.random((rows, columns))
        gx, gy = x * columns, y * rows
        ix, iy = gx.astype(int), gy.astype(int)
        u, v = gx - ix, gy - iy
        u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
        lo = grid[iy, ix] * (1 - u) + grid[iy, (ix + 1) % columns] * u
        hi = grid[(iy + 1) % rows, ix] * (1 - u) + grid[(iy + 1) % rows, (ix + 1) % columns] * u
        return lo * (1 - v) + hi * v

    fibers = noise(9, 210) ** 3
    broad = noise(5, 12)
    wave = 0.018 * (broad - 0.5) + 0.005 * np.sin(x * np.pi * 4)
    knots = np.zeros_like(x)
    for kx, ky in ((0.19, 0.34), (0.72, 0.67), (0.43, 0.91)):
        dx, dy = (x - kx + 0.5) % 1 - 0.5, (y - ky + 0.5) % 1 - 0.5
        radius = np.hypot(dx * 2.8, dy * 1.45)
        wave += 0.034 * np.exp(-50 * radius) * np.tanh(dy * 88)
        knots += np.exp(-53 * radius) + 0.16 * np.exp(-19 * radius) * np.cos(radius * 300)

    grain = 0.5 + 0.5 * np.sin((y + wave) * np.pi * 114)
    height = 0.43 * grain**6 + 0.44 * fibers + 0.34 * knots
    grain_color = 0.91 + 0.24 * broad - 0.31 * height - 0.29 * knots
    color = np.asarray([0.53, 0.339, 0.224]) * grain_color[..., None]
    roughness = 0.48 + 0.16 * height + 0.11 * broad
    du = np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)
    dv = np.roll(height, 1, axis=0) - np.roll(height, -1, axis=0)
    normal = np.stack((-du * 0.65, -dv * 0.65, np.ones_like(x)), axis=-1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    png(directory / "wood-color.png", color)
    png(directory / "wood-roughness.png", roughness[..., None])
    png(directory / "wood-normal.png", normal * 0.5 + 0.5)


def flame_map(directory):
    """为炉膛生成多条半透明火焰。"""
    x, y = np.meshgrid(np.linspace(-1, 1, 256), np.linspace(1, 0, 256))
    core = np.zeros_like(x)
    glow = np.zeros_like(x)
    for index, (root, peak, width) in enumerate((
        (-0.66, 0.42, 0.21), (-0.44, 0.69, 0.24), (-0.2, 0.53, 0.22),
        (-0.02, 0.96, 0.25), (0.24, 0.71, 0.24), (0.39, 0.53, 0.22), (0.59, 0.32, 0.18),
    )):
        t = np.clip(y / peak, 0, 1)
        center = root + 0.15 * np.sin(t * 6 + index * 1.2) * t + (0.22 - root * 0.29) * t
        span = width * ((1 - t)**0.86 + 0.01)
        edge = np.exp(-((x - center) / span)**2 * 2.7)
        tail = np.clip((peak - y) * 21, 0, 1) * np.clip(y * 20, 0, 1)
        texture = 0.74 + 0.26 * np.sin(29 * y + 12 * x + index)
        glow = np.maximum(glow, edge * tail)
        center_heat = np.exp(-((x - center) / (span * 0.65))**2 * 2)
        core = np.maximum(core, center_heat * tail * (1 - t)**0.76 * texture)

    rgb = np.stack((np.ones_like(x), 0.15 + 0.85 * core**0.46, 0.025 + 0.89 * core**1.9), axis=-1)
    png(directory / "flame.png", np.dstack((rgb, glow**0.72)))


def sky_map(directory):
    """为远处夜空生成蓝色渐变和低亮度的星星。"""
    rng = np.random.default_rng(28)
    height, width = 512, 1024
    y, x = np.mgrid[0:height, 0:width]
    t = y / (height - 1)
    horizon = np.clip(t**2.95 + 0.14 * np.sin(x / width * 4), 0, 1)
    sky = np.asarray([0.039, 0.073, 0.149]) + horizon[..., None] * [0.073, 0.15, 0.22]
    for _ in range(380):
        row, column = rng.integers(2, height - 21), rng.integers(2, width - 2)
        sparkle = rng.uniform(0.07, 0.55) * (1 - row / height)
        sky[row, column] += sparkle
        if sparkle > 0.28:
            sky[row - 1 : row + 2, column - 1 : column + 2] += sparkle * 0.22
    png(directory / "sky.png", sky)
