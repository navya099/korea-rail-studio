"""Validate the exported map layers and station approach clearances."""
import csv
from pathlib import Path
from zipfile import ZipFile

for service in ("regular", "local", "express", "ktx"):
    with ZipFile(Path("..") / f"Seoul-Suwon-{service}-v017.zip") as z:
        def rows(name):
            return list(csv.DictReader(z.read(name + ".csv").decode("utf-8-sig").splitlines()))

        features = rows("facilities")
        kinds = {v["feature"] for v in features}
        assert {"power", "telecom", "tension", "grass", "tree", "apartment", "shop", "house"} <= kinds
        assert any(v["source"] == "OSM-use" for v in features)
        assert all(v["source"] == "OSM" for v in features if v["feature"] in ("grass", "tree"))
        pads = rows("platform_geometry")
        signals = rows("signals")
        entry = [v for v in signals if v["device"] == "장내"]
        assert len(entry) == len(rows("timetable")) - 1
        for v in entry:
            station = v["label"].rsplit(" ", 1)[0]
            start = min(float(p["start_m"]) for p in pads if p["station"] == station)
            margin = start - float(v["position_m"])
            assert margin >= 50, (service, station, margin)
            if station == "수원":
                print(service, v["position_m"], round(margin, 2))
