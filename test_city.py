"""Run after test_turnouts.py --generate."""
import csv
import gzip
import json
import re
from pathlib import Path
from zipfile import ZipFile

with gzip.open("city.gz") as f:
    rings, landmarks, crossings = json.load(f)
source = {r[0]: r for r in rings.values() if r}
source.update({r[0]: r for x, y, name, r in landmarks})


def check(route, expected):
    with ZipFile(f"../{route}-v015.zip") as z:
        def rows(name):
            return list(csv.DictReader(z.read(name).decode("utf-8-sig").splitlines()))

        buildings = rows("city.csv")
        streets = rows("streets.csv")
        ids = {int(b["osm_way"]) for b in buildings}
        assert len(ids) == len(buildings) and expected <= ids
        for b in buildings:
            way, height, levels, coords = source[int(b["osm_way"])]
            assert int(b["vertices"]) >= 3 and float(b["height_m"]) > 0
            if way in expected:
                assert b["name"] and b["source"] == "landmark" and height
            if height:
                assert b["height_source"] == "height" and abs(float(b["height_m"]) - height) < .01, b
            else:
                assert b["height_source"] == ("levels" if levels else "estimate"), b
        nodes = [n for s in streets for n in s["crossing_nodes"].split(";") if n]
        assert nodes and len(nodes) == len(set(nodes))
        assert all(sum(int(s[k]) for s in streets) > 0 for k in ("cars", "lamps"))
        files = set(z.namelist())
        for prefix in ("cityBlock", "map"):
            objects = [p for p in files if re.fullmatch(prefix + r"\d+\.csv", Path(p).name)]
            assert objects
            for p in objects:
                data = z.read(p).decode("utf-8-sig")
                assert "NaN" not in data and "Infinity" not in data
                for texture in re.findall(r"(?im)^LoadTexture,([^,\r\n]+)", data):
                    assert (Path(p).parent / texture.strip()).as_posix() in files, texture
        print(route, len(ids), "buildings,", len(streets), "segments,", len(nodes), "crossings")


check("Seoul-Yeongdeungpo", {216477743, 363982568, 454119921})
check("Cheongnyangni-Hoegi", {1040139397, 1040459262})
