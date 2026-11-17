#!/usr/bin/env python3
"""Build small, transparent web cursor assets from GitHub-uploaded originals.

The source files in public/cursors/*.png are never modified. Cloudflare deploy
runs this script before uploading public/ assets. This is required because
browser CSS cursors reject very large PNGs even when <img> displays them.
"""
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
CURSORS = ROOT / "public" / "cursors"
TARGET = CURSORS / "optimized"
SEASONS = ("spring", "summer", "autumn", "winter")
SIZE = 48
MARGIN = 2
MAX_SOURCE_PIXELS = 16_000_000
Image.MAX_IMAGE_PIXELS = MAX_SOURCE_PIXELS


def optimize_cursor(source: Path, destination: Path) -> None:
    if source.stat().st_size > 12_000_000:
        raise ValueError(f"Cursor PNG source too large: {source.name}")
    with Image.open(source) as original:
        if original.format != "PNG":
            raise ValueError(f"Expected an actual PNG image: {source.name}")
        original_size = original.size
        if original.width * original.height > MAX_SOURCE_PIXELS:
            raise ValueError(f"PNG dimensions too large: {source.name}")
        # Preserve original glass transparency. Do not tint or replace art.
        image = ImageOps.exif_transpose(original).convert("RGBA")

    alpha = image.getchannel("A")
    # Ignore only near-invisible noise that often surrounds AI-rendered art.
    visible = alpha.point(lambda level: 255 if level >= 12 else 0)
    bounds = visible.getbbox() or alpha.getbbox()
    if not bounds:
        raise ValueError(f"Uploaded cursor is fully transparent: {source.name}")

    image = image.crop(bounds)
    image.thumbnail((SIZE - 2 * MARGIN, SIZE - 2 * MARGIN), Image.Resampling.LANCZOS)
    result = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    x = MARGIN + ((SIZE - 2 * MARGIN - image.width) // 2)
    y = MARGIN + ((SIZE - 2 * MARGIN - image.height) // 2)
    result.alpha_composite(image, (x, y))
    destination.parent.mkdir(parents=True, exist_ok=True)
    result.save(destination, format="PNG", optimize=True, compress_level=9)
    with Image.open(destination) as check:
        if check.size != (SIZE, SIZE) or check.getchannel("A").getextrema()[0] != 0:
            raise ValueError(f"Cursor size/transparency validation failed: {destination.name}")
    print(
        f"CURSOR_OPTIMIZED {source.name}: "
        f"{original_size[0]}x{original_size[1]} -> {SIZE}x{SIZE}; "
        f"{source.stat().st_size} -> {destination.stat().st_size} bytes"
    )


def main() -> None:
    TARGET.mkdir(parents=True, exist_ok=True)
    completed = 0
    for season in SEASONS:
        for suffix in ("", "-pointer"):
            name = f"{season}{suffix}.png"
            original = CURSORS / name
            optimized = TARGET / name
            if original.is_file():
                optimize_cursor(original, optimized)
                completed += 1
            else:
                optimized.unlink(missing_ok=True)
                print(f"CURSOR_NOT_YET_UPLOADED {name}; native browser fallback applies")
    print(f"CURSOR_BUILD_READY {completed}/8 optimized PNG assets")


if __name__ == "__main__":
    main()
