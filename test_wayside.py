"""Check road candidates and map provenance without connecting to a map service."""
import csv
import gzip
import json
from collections import Counter
from pathlib import Path
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

source = {str(i): (k, x, y) for i, k, x, y in json.load(gzip.open("wayside.gz"))}
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
    for route in ("Seoul-Yeongdeungpo", "Cheongnyangni-Hoegi"):
        page = browser.new_page()
        with ZipFile("../" + route + "-v018.zip") as archive:
            def rows(name):
                return list(csv.DictReader(archive.read(name+".csv").decode("utf-8-sig").splitlines()))

            points = rows("roadview")
            assert {p["side"] for p in points} == {"좌","우"}
            for p in points:
                assert (float(p["lateral_m"]) < 0) == (p["side"]=="좌")
                assert p["url"] == "https://map.kakao.com/link/roadview/"+p["lat"]+","+p["lon"]
            page.set_content(archive.read("roadview.html").decode("utf-8-sig"))
            assert page.locator("tbody a").count() == len(points)
            for i in range(1,page.locator("option").count()):
                page.select_option("#station",index=i)
                pos = float(page.input_value("#at"))
                expected = sum(abs(int(p["route_m"])-pos)<=250 for p in points)
                assert page.locator("tbody tr:visible").count()==expected
            page.fill("#at","")
            assert page.locator("tbody tr:visible").count()==len(points)
            nodes = rows("wayside")
            for p in nodes:
                assert source[p["osm_node"]] == (p["kind"],round(float(p["lon"])*1e6),round(float(p["lat"])*1e6))
            features = Counter(p["feature"] for p in rows("facilities"))
            assert features["manhole"] and features["relay_marker"]
            assert all(features[k]==sum(n["kind"]==k for n in nodes) for k in ["lamp","pole"])
            names = {Path(p).name:p for p in archive.namelist()}
            for key in ("adjacent","foundation","rail"):
                assert b"gravel_floor_02.jpg" in archive.read(names[key+".csv"])
            print(route,len(points),Counter(p["kind"] for p in nodes),
                  {k:features[k] for k in ["manhole","maintenance_gate","relay_marker"]})
    browser.close()
