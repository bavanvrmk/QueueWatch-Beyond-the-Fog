"""DSERT-RoLL (jeongyh98, CC BY 4.0). One left RGB image per validation sequence."""
import concurrent.futures
import hashlib
import json
from pathlib import Path
import re
import subprocess

revision = "a8e1162b1cc5c95e50ff2020d206af965758ddef"
dataset = "datasets/jeongyh98/DSERT-RoLL"
root = Path(".local/validation-frames")
root.mkdir(parents=True, exist_ok=True)


def get(url):
    return subprocess.check_output(["curl", "-fsSL", "--proto", "=https", "--retry", "2",
                                    "--max-time", "45", "--max-filesize", "8388608", url])


def resolve(path):
    return get(f"https://huggingface.co/{dataset}/resolve/{revision}/{path}")


def sample(sequence):
    if not re.fullmatch(r"(Fog|Clear|(?:Heavy|Light)_(?:Rain|Snow))/[0-9_]+", sequence):
        raise ValueError("Unexpected split")
    folder = sequence + "/rectified_crop_RGB_L"
    entries = json.loads(get(f"https://huggingface.co/api/{dataset}/tree/{revision}/{folder}?limit=5"))
    item = next(x for x in entries if x["path"].lower().endswith((".png", ".jpeg", ".jpg")))
    path = item["path"]
    if not path.startswith(folder+"/") or ".." in path:
        raise ValueError("Unexpected path")
    dest = root / (sequence.replace("/", "-") + ".rgb")
    data = dest.read_bytes() if dest.exists() else resolve(path)
    if "lfs" in item:
        valid = hashlib.sha256(data).hexdigest() == item["lfs"]["oid"]
    else:
        valid = hashlib.sha1(f"blob {len(data)}\0".encode() + data).hexdigest() == item["oid"]
    if not valid or len(data) != item["size"]:
        raise ValueError("Invalid frame")
    dest.write_bytes(data)
    return dest.name


sequences = list(filter(None, resolve("split/val.txt").decode().splitlines()))
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    names = list(pool.map(sample, sequences))
(root / "samples.txt").write_text("\n".join(names))
print("Verified validation sequences", len(names))
