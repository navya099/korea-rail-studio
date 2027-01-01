"""Compare sampled linework in KoreaRailroad 2021.04 or 2024.04 against the Busan example.
Usage: python review_kmz.py input.kmz route.zip output.csv
Requires NumPy and SciPy. No original KML geometry is written to the report.
"""
import csv
import io
import json
import math
import sys
from xml.etree import ElementTree
from zipfile import ZipFile
import numpy as np
from scipy.spatial import cKDTree

SCALE = np.array([90000, 111100])
LINES = {
    "기존선": {"중앙선", "동해선", "동해남부선"},
    "미래철도": {"중앙선", "동해남부선"},
}


def classify(folders, name):
    if folders[:2] == ("Path", "ROK"):
        for category, names in LINES.items():
            prefix = ("국철", category) if category == "기존선" else (category,)
            n = 2 + len(prefix)
            if folders[2:n] == prefix and len(folders) > n and folders[n] in names:
                return category
    # In 2024 planned lines may be named at Placemark level only.
    if (len(folders) >= 7 and folders[:3] == ("Path", "ASIA", "ROK")
            and folders[3] in ("영업", "미래") and folders[4] == "국철"
            and folders[5] in ("간선", "준고속선") and folders[6] == "한국철도공사"):
        line = folders[7] if len(folders) > 7 else name
        if line in ("중앙선", "동해선"):
            return "기존선" if folders[3] == "영업" else "미래철도"


def sample(node, groups, folders=(), name=""):
    if node.tag == "Folder":
        folders += (node.findtext("name", "").strip(),)
    if node.tag == "Placemark":
        name = node.findtext("name", "").strip()
    if node.tag == "LineString":
        category = classify(folders, name)
        if not category:
            return
        coords = [p.split(",")[:2] for p in node.findtext("coordinates", "").split()]
        pts = np.array(coords, dtype=float) * SCALE
        for a,b in zip(pts,pts[1:]):
            n = int(np.linalg.norm(a-b)/5)+1
            if n <= 20000:
                groups[category].append(np.linspace(a,b,n,endpoint=False))
    for child in node:
        sample(child, groups, folders, name)


def review(kmz, route, output):
    with ZipFile(kmz) as archive:
        if archive.getinfo("doc.kml").file_size > 32*1024*1024:
            raise ValueError("doc.kml exceeds 32 MB")
        doc = ElementTree.fromstring(archive.read("doc.kml"))
    for element in doc.iter():
        element.tag = element.tag.split("}")[-1]
    groups = {k:[] for k in LINES}
    sample(doc, groups)
    with ZipFile(route) as archive:
        checks = json.loads(archive.read("routing.json").decode("utf-8-sig"))["checks"]
        data = csv.DictReader(io.StringIO(archive.read("profile.csv").decode("utf-8-sig")))
        x = np.array([[float(t["longitude"]),float(t["latitude"])] for t in data])*SCALE
    if not checks or not all(groups.values()) or any(t["route_m"] is None for t in checks):
        raise ValueError("Check reference folders and station chainages")
    distances = [cKDTree(np.concatenate(parts)).query(x)[0] for parts in groups.values()]
    distances.append(np.minimum(*distances))
    with open(output, "w", encoding="utf-8-sig", newline="") as out:
        writer = csv.writer(out)
        columns = [f"{k} {t}m 이내 %" for t in (25,50) for k in [*LINES,"둘 중 하나"]]
        writer.writerow(["구간","출발 기준 시작 m","출발 기준 끝 m","표본 수",*columns])
        for a,b in list(zip(checks,checks[1:]))+[(checks[0],checks[-1])]:
            i,j = [math.ceil(t["route_m"]/25) for t in (a,b)]
            values = [round(float((d[i:j]<=t).mean()*100),1) for t in (25,50) for d in distances]
            writer.writerow([a["name"]+" → "+b["name"],a["route_m"],b["route_m"],j-i,*values])


if __name__ == "__main__":
    review(*sys.argv[1:])
