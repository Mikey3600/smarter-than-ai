#!/usr/bin/env python3
"""Remove the easy tells from public/dataset.json + public/images:
every image becomes a 256x256 center-cropped JPEG (same size, same encoder, no metadata),
filenames become opaque hashes, and fields that reveal the source (generator, source path) are dropped.
Run from the repo root:  python scripts/normalize_images.py
"""
import hashlib, json
from pathlib import Path
from PIL import Image

PUB = Path("public")
SIZE, QUALITY = 256, 88
meta = json.loads((PUB / "dataset.json").read_text(encoding="utf-8"))
out = []
for item in meta["images"]:
    src = PUB / item["src"].lstrip("./")
    with Image.open(src) as im:
        im = im.convert("RGB")
        side = min(im.size)
        left, top = (im.width - side) // 2, (im.height - side) // 2
        im = im.crop((left, top, left + side, top + side)).resize((SIZE, SIZE), Image.LANCZOS)
        name = "p_" + hashlib.sha1(f"{item['id']}-{item['label']}-salt".encode()).hexdigest()[:10] + ".jpg"
        im.save(PUB / "images" / name, "JPEG", quality=QUALITY, optimize=True)  # no EXIF written
    if src.name != name:
        src.unlink()
    item = {k: v for k, v in item.items() if k not in ("generator", "source_image_path")}
    item["src"] = f"./images/{name}"
    out.append(item)
meta["images"] = out
(PUB / "dataset.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
print("normalized", len(out), "images")
