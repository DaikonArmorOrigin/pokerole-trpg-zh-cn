"""Populate a resumable cache. Build and audit commands never need the network."""
import csv
import hashlib
import io
import json
from pathlib import Path
import time
from urllib.request import urlopen

HERE = Path(__file__).resolve().parent
SHA = "8ad646541e6b13fd4a51734ea7444bfd4da224be"
BASE = f"https://raw.githubusercontent.com/PokeAPI/pokeapi/{SHA}/data/v2/csv/"
CACHE = HERE.parent / "tmp" / "official" / SHA
LOCK = HERE / "sources.json"
TABLES = {
    "pokemon": "pokemon_species", "moves": "move", "abilities": "ability",
    "items": "item", "natures": "nature", "types": "type", "regions": "region",
    "locations": "location", "terms": "stat",
}
FILES = [v + "_names" for v in TABLES.values()] + [
    "languages", "pokemon_form_names", "pokemon_forms", "pokemon", "items", "locations"
]


def digest(data):
    return hashlib.sha256(data).hexdigest()


def write(path, data):
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_bytes(data)
    tmp.replace(path)


def checked(path, expected):
    data = path.read_bytes()
    if digest(data) != expected:
        raise ValueError(f"{path.name} 校验失败，请重新执行 fetch.py")
    return data


def read_lock():
    info = json.loads(LOCK.read_text("utf8"))
    if info["url"] != BASE or set(info["sha256"]) != set(FILES):
        raise ValueError("来源版本不一致，请核对 sources.json")
    return info["sha256"]


def fetch(name, expected):
    path = CACHE / (name + ".csv")
    if expected and path.exists() and digest(path.read_bytes()) == expected:
        print("复用", path.name)
        return expected
    for attempt in range(3):
        try:
            with urlopen(BASE + path.name, timeout=25) as r:
                data = r.read()
            reader = csv.reader(io.StringIO(data.decode("utf-8-sig")))
            header = next(reader)
            if not header[0].endswith("id") or not data.endswith(b"\n") or not next(reader):
                raise ValueError("下载内容不完整")
            actual = digest(data)
            if expected and actual != expected:
                raise ValueError("上游内容与锁定的 SHA256 不符")
            write(path, data)
            print("下载", path.name, len(data))
            return actual
        except (OSError, ValueError, StopIteration):
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)


if __name__ == "__main__":
    CACHE.mkdir(parents=True, exist_ok=True)
    progress = CACHE / "progress.json"
    pinned = LOCK.exists()
    known = read_lock() if pinned else (json.loads(progress.read_text()) if progress.exists() else {})
    hashes = {}
    for name in FILES:
        hashes[name] = fetch(name, known.get(name))
        write(progress, json.dumps(known | hashes, indent=2).encode())
    if not pinned:
        write(LOCK, (json.dumps({"url": BASE, "sha256": hashes}, indent=2) + "\n").encode())
    print("来源校验通过", len(hashes))
