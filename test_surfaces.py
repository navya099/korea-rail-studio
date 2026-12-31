"""Check the route exports against the ground source, including network topology."""
import csv
import gzip
import json
from collections import Counter
from zipfile import ZipFile

areas, stops = json.load(gzip.open("ground.gz"))
kinds = {(row[0], row[1]) for row in areas + stops}


def check(sample, plazas):
    with ZipFile("../" + sample + "-v015.zip") as z:
        def rows(name):
            return list(csv.DictReader(z.read(name + ".csv").decode("utf-8-sig").splitlines()))

        data = rows("surfaces")
        assert all((int(p["osm_id"]), p["kind"]) in kinds for p in data)
        assert {p["station"]: int(p["osm_id"]) for p in data if p["station"]} == plazas
        assert all(int(p["trees"]) for p in data if p["station"])
        streets = rows("streets")
        arms = Counter((s[side + "_lon"], s[side + "_lat"])
                       for s in streets if s["bridge"] == "0" for side in ("start", "end"))
        joints = rows("road_nodes")
        assert len({(p["lon"], p["lat"]) for p in joints}) == len(joints)
        assert all(2 <= int(p["arms"]) <= arms[p["lon"], p["lat"]] for p in joints)
        assert any(int(p["arms"]) >= 3 for p in joints)
        assert all(any(f.endswith("/" + k + ".png") for f in z.namelist())
                   for k in ("lot", "granite", "court", "busStop", "taxiStop"))
        print(sample, Counter(p["kind"] for p in data), len(streets), len(joints),
              sum(int(p["arms"]) >= 3 for p in joints),
              [sum(int(p[k]) for p in data) for k in ("trees", "parking_bays", "shelters")])


check("Seoul-Yeongdeungpo", {"서울": 782906487, "용산": 926264165})
check("Cheongnyangni-Hoegi", {"청량리": 925780061})
