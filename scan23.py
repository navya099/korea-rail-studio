"""Screen the actual exported map and fixed structure meshes in local rail frames."""
import sys, re, csv, zipfile, collections
z = zipfile.ZipFile(sys.argv[1])
route = z.read(next((p for p in z.namelist() if '/Route/' in p))).decode('utf-8-sig')
keys = {int(i): f for i, f in re.findall('\\.FreeObj\\((\\d+)\\) [^\\\\\\n]+\\\\([^\\r\\n]+)\\.csv', route)}
folder = next((p.rsplit('/', 1)[0] for p in z.namelist() if '/Object/' in p))
byfile = collections.defaultdict(list)
for line in route.split('With Track')[1].splitlines():
    for idx in re.findall('\\.FreeObj 0;(\\d+);0;0;0(?:,|$)', line):
        name = keys[int(idx)]
        if name.startswith(('map', 'concourse', 'stationShell', 'overpass', 'gantry', 'urban_', 'rural_', 'bank22', 'civil')):
            byfile[name].append(int(line.split(',')[0]))
print(len(byfile), sum(map(len, byfile.values())), flush=True)

def intersects(points):
    """Clip a mesh face against all six planes of the clearance box."""
    for axis, sign, bound in [(0, 1, 1.5), (0, -1, 1.5), (1, 1, 4.5), (1, -1, -0.12), (2, 1, 26), (2, -1, 26)]:
        result = []
        last = points[-1]
        x = sign * last[axis] - bound
        for p in points:
            y = sign * p[axis] - bound
            if (x < 0) != (y < 0):
                result.append(tuple((a + (b - a) * x / (x - y) for a, b in zip(last, p))))
            if y < 0:
                result.append(p)
            x = y
            last = p
        points = result
        if not points:
            return False
    return True
output = open(sys.argv[2], 'w', newline='')
out = csv.writer(output)
out.writerow(['viewer_m', 'object', 'face'])
for name, dist in byfile.items():
    s = z.read(folder + '/' + name + '.csv')
    for mesh in s.split(b'CreateMeshBuilder')[1:]:
        pts = [tuple(map(float, line.split(b',')[:3])) for line in re.findall(b'AddVertex,([^\\r\\n]+)', mesh)]
        if not pts or all((x[1] <= 0.12 for x in pts)) or all((x[1] >= 4.5 for x in pts)) or all((x[0] >= 1.5 for x in pts)) or all((x[0] <= -1.5 for x in pts)):
            continue
        for row in re.findall(b'AddFace2?,([^\\r\\n]+)', mesh):
            face = [pts[int(i)] for i in row.split(b',')]
            if intersects(face):
                for m in dist:
                    out.writerow([m, name, face])
                break
output.close()
z.close()
