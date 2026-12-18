#!/usr/bin/env python3
"""Download 50 real/AI pairs matched by ImageNet category from Hugging Face."""
import json
import os
import random
import shutil
import tempfile
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

DATASET_NAME = "naatee/genimage-subset-9"
DATASET_URL = f"https://huggingface.co/datasets/{DATASET_NAME}"
LICENSE = "CC-BY-NC-SA-4.0"
LICENSE_URL = "https://creativecommons.org/licenses/by-nc-sa/4.0/"
API_URL = "https://datasets-server.huggingface.co/rows"
TARGET_PAIRS = 50
MIN_SIDE = 250
PAGE_SIZE = 100
MAX_SCAN_ROWS = 1000
OUT_DIR = Path("./images")
OUT_JSON = Path("./dataset.json")

FOOD_TERMS = {
    "apple", "banana", "bakery", "beer", "bread", "burger", "cheese",
    "chocolate", "coffee", "cream", "espresso", "food", "fruit", "hamburger",
    "hotdog", "lemon", "loaf", "lolly", "orange", "pizza", "restaurant",
    "sandwich", "strawberry", "soup", "wine",
}
SCENE_TERMS = {
    "alp", "beach", "canyon", "cliff", "coast", "desert", "forest",
    "geyser", "lake", "lakeside", "mountain", "park", "reef", "river",
    "seashore", "shore", "valley", "volcano", "waterfall",
}
PEOPLE_TERMS = {
    "athlete", "baby", "ballplayer", "bridegroom", "diver", "doctor",
    "groom", "lifeguard", "man", "person", "runner", "scuba", "skier",
    "swimmer", "waiter", "woman",
}


def request_json(url):
    request = urllib.request.Request(
        url, headers={"User-Agent": "smarter-than-ai-dataset-builder/1.0"}
    )
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            return json.load(response)
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as error:
        raise RuntimeError(f"Unable to read Hugging Face dataset API: {error}") from error


def fetch_page(offset):
    query = urllib.parse.urlencode({
        "dataset": DATASET_NAME,
        "config": "default",
        "split": "train",
        "offset": offset,
        "length": PAGE_SIZE,
    })
    return request_json(f"{API_URL}?{query}")


def priority(name):
    normalized = name.lower().replace("-", " ")
    words = set(normalized.split())
    food_words = words & FOOD_TERMS
    if food_words:
        return 0
    if words & SCENE_TERMS and not words & {"bike", "dog", "spider"}:
        return 1
    if words & PEOPLE_TERMS:
        return 2
    return 3


def collect_pairs():
    candidates = {0: {}, 1: {}}
    total_rows = None
    for offset in range(0, MAX_SCAN_ROWS, PAGE_SIZE):
        page = fetch_page(offset)
        total_rows = page.get("num_rows_total", total_rows)
        rows = page.get("rows", [])
        if not rows:
            break
        for item in rows:
            row = item["row"]
            if row.get("label") not in (0, 1):
                continue
            if min(row.get("width", 0), row.get("height", 0)) < MIN_SIDE:
                continue
            if not row.get("image", {}).get("src"):
                continue
            class_id = row.get("class_id")
            class_name = row.get("class_name")
            if class_id is None or not class_name:
                continue
            candidates[row["label"]].setdefault(class_id, []).append(row)

        matched = set(candidates[0]) & set(candidates[1])
        print(f"Scanned {min(offset + len(rows), total_rows or offset + len(rows))} rows; "
              f"{len(matched)} matched categories found.", flush=True)
        if len(matched) >= TARGET_PAIRS + 20:
            break
        if len(rows) < PAGE_SIZE or (total_rows and offset + len(rows) >= total_rows):
            break

    matched = set(candidates[0]) & set(candidates[1])
    if len(matched) < TARGET_PAIRS:
        raise RuntimeError(
            f"Found only {len(matched)} matched categories; need {TARGET_PAIRS}."
        )

    categories = sorted(
        matched,
        key=lambda class_id: (
            priority(candidates[1][class_id][0]["class_name"]),
            candidates[1][class_id][0]["class_name"].lower(),
        ),
    )
    return candidates, categories


def choose_row(rows, is_ai):
    if is_ai:
        return max(rows, key=lambda row: row.get("bytes", 0))
    return max(
        rows,
        key=lambda row: (
            row.get("width", 0) * row.get("height", 0),
            row.get("bytes", 0),
        ),
    )


def extension(row):
    image_format = row.get("format", "").lower()
    if image_format in ("jpeg", "jpg"):
        return ".jpg"
    if image_format == "png":
        return ".png"
    raise ValueError(f"Unsupported image format: {image_format or 'unknown'}")


def download_image(row):
    request = urllib.request.Request(
        row["image"]["src"],
        headers={"User-Agent": "smarter-than-ai-dataset-builder/1.0"},
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        data = response.read()
    if not data:
        raise ValueError("empty image response")
    if not (data.startswith(b"\x89PNG\r\n\x1a\n") or data.startswith(b"\xff\xd8\xff")):
        raise ValueError("downloaded file is not a PNG or JPEG")
    return data


def build():
    candidates, categories = collect_pairs()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    run_id = datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S%f")
    entries = []

    with tempfile.TemporaryDirectory(prefix=".dataset-build-", dir=".") as temp_dir:
        stage_images = Path(temp_dir) / "images"
        stage_images.mkdir()
        for class_id in categories:
            real = choose_row(candidates[0][class_id], False)
            ai = choose_row(candidates[1][class_id], True)
            class_name = real["class_name"]
            pair_index = len(entries) // 2 + 1
            pair_entries = []
            try:
                for is_ai, row in ((False, real), (True, ai)):
                    label = "ai_generated" if is_ai else "real"
                    filename = (
                        f"matched_{run_id}_{pair_index:03d}_"
                        f"{'ai' if is_ai else 'real'}{extension(row)}"
                    )
                    data = download_image(row)
                    (stage_images / filename).write_bytes(data)
                    pair_entries.append({
                        "class_id": class_id,
                        "context_id": f"imagenet-{class_id}",
                        "context": class_name,
                        "generator": row["generator"],
                        "source_image_path": row["image_path"],
                        "filename": filename,
                        "label": label,
                        "is_ai": is_ai,
                    })
            except (urllib.error.URLError, TimeoutError, ValueError) as error:
                print(f"Skipping {class_name}: {error}", flush=True)
                continue

            entries.extend(pair_entries)
            print(f"Downloaded pair {len(entries) // 2}/{TARGET_PAIRS}: {class_name}",
                  flush=True)
            if len(entries) == TARGET_PAIRS * 2:
                break

        if len(entries) != TARGET_PAIRS * 2:
            raise RuntimeError(
                f"Downloaded {len(entries) // 2} pairs; need {TARGET_PAIRS}. "
                "The old dataset has been left unchanged."
            )

        random.Random(7).shuffle(entries)
        images = []
        for index, entry in enumerate(entries, 1):
            target = OUT_DIR / entry["filename"]
            shutil.copyfile(stage_images / entry["filename"], target)
            images.append({
                "id": index,
                "game_index": index,
                "src": f"./images/{entry['filename']}",
                "label": entry["label"],
                "is_ai": entry["is_ai"],
                "context_id": entry["context_id"],
                "context": entry["context"],
                "generator": entry["generator"],
                "source_image_path": entry["source_image_path"],
            })

        data = {
            "total": len(images),
            "real_count": sum(not image["is_ai"] for image in images),
            "ai_count": sum(image["is_ai"] for image in images),
            "source": DATASET_NAME,
            "source_url": DATASET_URL,
            "source_license": LICENSE,
            "source_license_url": LICENSE_URL,
            "images": images,
        }
        staged_json = Path(temp_dir) / "dataset.json"
        staged_json.write_text(json.dumps(data, indent=2), encoding="utf-8")
        if OUT_JSON.exists():
            shutil.copy2(OUT_JSON, Path(str(OUT_JSON) + ".bak"))
        os.replace(staged_json, OUT_JSON)
    return data


def verify(data):
    assert data["total"] == TARGET_PAIRS * 2
    assert data["real_count"] == TARGET_PAIRS
    assert data["ai_count"] == TARGET_PAIRS
    contexts = {}
    for image in data["images"]:
        path = Path(image["src"].replace("./", "", 1))
        assert path.is_file() and path.stat().st_size > 0, path
        contexts.setdefault(image["context_id"], set()).add(image["is_ai"])
    assert len(contexts) == TARGET_PAIRS
    assert all(labels == {False, True} for labels in contexts.values())
    print(
        f"VERIFIED: {TARGET_PAIRS} matched categories, "
        f"{TARGET_PAIRS} real + {TARGET_PAIRS} AI images."
    )


if __name__ == "__main__":
    verify(build())
