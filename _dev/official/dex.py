"""Extract a name-only snapshot from the public Chinese Pokédex, without image URLs."""
import csv
import io
import json
from urllib.request import urlopen
from fetch import HERE, write

URL = "https://dex.pokemon.cn/play/pokedex/api/v1"
SNAPSHOT = HERE / "evidence" / "dex.csv"


def extract(data):
    rows = {}
    for p in json.loads(data)["pokemons"]:
        key = int(p["zukan_id"]), int(p["zukan_sub_id"])
        if key in rows or not p["pokemon_name"].strip():
            raise ValueError(key)
        rows[key] = p["pokemon_name"], p["pokemon_sub_name"], p["pokemon_type_name"]
    out = io.StringIO()
    writer = csv.writer(out, lineterminator="\n")
    writer.writerow(["species_id", "sub_id", "zh", "label", "types"])
    for key, value in sorted(rows.items()):
        writer.writerow([*key, *value])
    return out.getvalue().encode("utf8")


if __name__ == "__main__":
    with urlopen(URL, timeout=30) as response:
        result = extract(response.read())
    if SNAPSHOT.exists() and result != SNAPSHOT.read_bytes().replace(b"\r\n", b"\n"):
        write(SNAPSHOT.with_suffix(".csv.tmp"), result)
        raise SystemExit("官网名单有变更，请人工对比 evidence/dex.csv.tmp，原快照未覆盖")
    SNAPSHOT.parent.mkdir(exist_ok=True)
    write(SNAPSHOT, result)
    print("图鉴名称快照一致", len(result.splitlines()) - 1)
