"""Compare two local builds with identical Bujeon–Gangneung inputs.

python compare26.py OLD.html Rail.html route.kmz vworld.zip ngii.zip trace25.json
"""
import argparse
import json
import math
from pathlib import Path
from statistics import mean
from playwright.sync_api import sync_playwright


def rms(values):
    return math.sqrt(mean(x*x for x in values))


def measure(browser, html, refs, trace, legacy):
    page = browser.new_page()
    page.set_default_timeout(180000)
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.route("https://**", lambda req: req.abort())
    page.set_content(html.read_text(encoding="utf-8"))
    for slot, path in enumerate(refs):
        page.set_input_files(f"#inputRef{slot}", path)
        page.wait_for_function("i=>pack20.some(([k])=>k===i)", arg=slot)
    page.select_option("#line", label="동해선")
    page.fill("#from", "부전 · 동해선")
    page.fill("#to", "강릉 · 경강선")
    page.select_option("#width", "25")
    page.check("#lite")
    page.click("#find")
    data = json.loads(trace.read_text(encoding="utf-8-sig"))
    assert (data["from"], data["to"], data["report"]["to_m"]) == ("부전", "강릉", 364275)
    if legacy:
        # v0.25 has no loader. Reconstruct its in-memory arrays from the file.
        page.evaluate("""obs=>{
          const hits=current.path.map(()=>null), offsets=current.path.map(()=>0);
          for (const o of obs) {
            const i=o.distance_m/25;
            hits[i]={d:o.image_right_m,prior:o.prior_m,strength:o.strength};
            offsets[i]=o.target_right_m||0;
          }
          current.trace25={hits,offsets,report:{}};
        }""", data["observations"])
    else:
        page.set_input_files("#traceFile26", trace)
        page.wait_for_function("current.trace25!=null", timeout=20000)
    raw = page.evaluate("""()=>{
      const r=current, g=routeGeometry(r,{layout:r.layout,cant:true,slope:true,speed:80});
      const narrow=new Set();
      let flips=0;
      for(const [i,b] of r.layout.blocks.entries())for(const p of b.parts){
        if(p.extension||p.s<250||p.end>364525)continue;
        if(p.x*p.y<0)flips++;
        if(!p.row[3]&&!b.joins.length&&!b.pads.length&&Math.min(Math.abs(p.x),Math.abs(p.y))<3.4)narrow.add(i);
      }
      return {map:g.after,trace:r.trace25.report,design:r.design26?.stats,
        flips,narrow:narrow.size,opposing_m:r.audit.opposing_m,unknown_m:r.audit.unspecified_m,
        crossovers:r.audit.crossovers,directions:pairedAudit21(r).directions21,
        path:r.path.map(o=>o.p.slice(0,2)),points:g.rows.map(p=>[p.cross,p.radius])}
    }""")
    page.close()
    assert not errors, errors
    assert raw["trace"]["applied"]
    pts = raw.pop("points")
    assert len(pts) == 14572
    curvature = [1/r if r else 0 for _, r in pts]
    raw["curvature_change_rms"] = rms(a-b for a, b in zip(curvature, curvature[1:]))
    raw["R100"] = sum(abs(r)==100 for _, r in pts)
    for name, selected in [("all", None), ("accepted", True), ("other", False)]:
        residual = [pts[o["distance_m"]//25][0]-o["image_right_m"] for o in data["observations"]
                    if selected is None or bool(o["target_right_m"]) == selected]
        raw[name] = {"n":len(residual), "image_rms":rms(residual)}
    return raw


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("html", nargs=2, type=Path)
    cli.add_argument("refs", nargs=3, type=Path)
    cli.add_argument("trace", type=Path)
    args = cli.parse_args()
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path="/usr/bin/chromium",
                              args=["--no-sandbox","--js-flags=--max-old-space-size=6500"])
        old, new = [measure(b, h, args.refs, args.trace, i==0) for i,h in enumerate(args.html)]
        b.close()
    assert old.pop("path")==new.pop("path"), "Different route samples"
    for result in (old,new):
        directions = result.pop("directions")
        result["side_suspect_m"] = sum(float(end)-float(start)
            for start,end,_,side,*rest in directions if side==-1)
    print(json.dumps({"v0.25":old, "v0.26":new}, indent=2))
