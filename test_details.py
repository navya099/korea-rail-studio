"""Check v0.17 materials, embedded photo files and mesh indices."""
from pathlib import Path
import re
from zipfile import ZipFile

for sample in ("Seoul-Yeongdeungpo", "Cheongnyangni-Hoegi"):
    with ZipFile(Path("..") / (sample + "-v017.zip")) as z:
        files = set(z.namelist())
        route = z.read(next(p for p in files if "/Route/" in p)).decode("utf-8-sig")
        assert route.count(".Fog 270;1350;194;211;222") == 1
        photos = set()
        for path in files:
            if "/Object/" not in path or not path.endswith(".csv"):
                continue
            text = z.read(path).decode("utf-8-sig")
            for ref in re.findall(r"(?m)^LoadTexture,([^,\r\n]+)", text):
                assert (Path(path).parent / ref).as_posix() in files, (path, ref)
                if ref.endswith(".jpg"):
                    photos.add(ref)
            if not Path(path).name.startswith(("cityBlock", "map")):
                continue
            for group in text.split("CreateMeshBuilder")[1:]:
                vertices = group.count("AddVertex,")
                for f in re.findall(r"AddFace2,([0-9,]+)", group):
                    assert max(map(int, f.split(","))) < vertices, (path, f)
        assert {"gravel_floor_02.jpg", "clean_asphalt.jpg", "asphalt_02.jpg",
                "concrete_pavement_02.jpg", "concrete_wall_004.jpg"} <= photos
        for path in files:
            if path.endswith(".jpg"):
                name = Path(path).name
                assert name == "sky.jpg" or name in photos
                assert z.read(path) == (Path("assets") / name).read_bytes()
        print(sample, len(photos), "referenced JPG materials")
