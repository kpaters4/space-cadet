"""Bake the street scene (real buildings, roads, water, parks) for one place in every US state, so the game never has to download them.

Run:  python3 bake_us_buildings.py [--work DIR]      (needs internet; resumable: finished sites are kept in DIR)
Output: us_buildings.js  (const US_PKG = {...}) which build.py splices into world.html.

Data: OpenStreetMap contributors, ODbL (https://www.openstreetmap.org/copyright). Credit is shown in the game.
Sites: the most populous place per state in places.json (Natural Earth), plus capitals for the states that file lacks.
The query is the same one the game sends (06i_street.js), so a baked site and a live download look the same.
"""
import argparse, base64, collections, gzip, json, os, sys, time, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ENDPOINTS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter"]
UA = "space-cadet-class-project/1.0 (student project; static building bake)"
ST_R = 280
ROADS = "motorway|trunk|primary|secondary|tertiary|unclassified|residential|service|living_street|pedestrian|footway|path|cycleway|track"
KEEP = ("building", "height", "building:levels", "building:colour", "building:material", "roof:shape", "roof:colour", "roof:levels",
        "highway", "natural", "landuse", "leisure", "waterway", "amenity", "shop")
EXTRA = [  # states missing from places.json: (state, name, lat, lon)
    ("Arkansas", "Little Rock", 34.7465, -92.2896), ("Delaware", "Dover", 39.1582, -75.5244), ("Kentucky", "Louisville", 38.2527, -85.7585),
    ("New Hampshire", "Concord", 43.2081, -71.5376), ("New Jersey", "Newark", 40.7357, -74.1724), ("Rhode Island", "Providence", 41.8240, -71.4128)]


def sites():
    feats = json.load(open(os.path.join(HERE, "places.json"), encoding="utf-8"))["features"]
    best = {}
    for f in feats:
        p = f["properties"]
        if p.get("adm0name") != "United States of America":
            continue
        s = p["adm1name"]
        if s not in best or p["pop_max"] > best[s][0]:
            best[s] = (p["pop_max"], p["name"], round(p["latitude"], 4), round(p["longitude"], 4))
    out = {s: (n, la, lo) for s, (_, n, la, lo) in best.items()}
    for s, n, la, lo in EXTRA:
        out.setdefault(s, (n, la, lo))
    # the game's own start city stays Houston (a ground-view default); make sure it is baked exactly where the game puts it
    out["Texas"] = ("Houston", 29.82, -95.34)
    out["North Carolina"] = ("Charlotte", 35.2271, -80.8431)               # the game's base: Uptown Charlotte (the ground-view default)
    return out


def query(la, lo):
    A = f"(around:{ST_R},{la},{lo})"
    return (f'[out:json][timeout:60];nwr["building"]{A};out geom 2500;way["highway"~"^({ROADS})$"]{A};out geom 1200;'
            f'(way["natural"~"^(water|wood|scrub|grassland)$"]{A};way["landuse"~"^(forest|grass|meadow|recreation_ground|village_green)$"]{A};'
            f'way["leisure"~"^(park|garden|pitch|playground)$"]{A};way["waterway"="riverbank"]{A};);out geom 300;')


def fetch(la, lo):
    body = ("data=" + urllib.parse.quote(query(la, lo))).encode()
    last = None
    for attempt in range(3):
        for url in ENDPOINTS:
            try:
                req = urllib.request.Request(url, data=body, headers={"User-Agent": UA, "Content-Type": "application/x-www-form-urlencoded"})
                with urllib.request.urlopen(req, timeout=90) as r:
                    j = json.loads(r.read())
                if isinstance(j.get("elements"), list):
                    return j["elements"]
            except Exception as e:  # noqa: BLE001 - any failure: try the next server
                last = e
            time.sleep(3)
        time.sleep(15 * (attempt + 1))
    raise RuntimeError(f"gave up: {last}")


def reduce(elements):
    """Keep only what the game reads, with coordinates rounded to 1e-5 degrees (about 1 m). A building mapped as a relation (most big towers) becomes one way per outer ring."""
    out = []
    def add(i, tags, geom):
        if len(geom) >= 2:
            out.append({"id": i, "tags": {k: v for k, v in tags.items() if k in KEEP}, "g": [[round(p["lat"], 5), round(p["lon"], 5)] for p in geom]})
    for e in elements:
        if not e.get("tags"):
            continue
        if e.get("type") == "way" and e.get("geometry"):
            add(e["id"], e["tags"], e["geometry"])
        elif e.get("type") == "relation":
            for k, m in enumerate(e.get("members", [])):
                if m.get("role") == "outer" and m.get("geometry"):
                    add(e["id"] * 10 + k, e["tags"], m["geometry"])
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", default=os.path.join(HERE, "..", "bake_us_work"))
    a = ap.parse_args()
    os.makedirs(a.work, exist_ok=True)
    table = sites()
    print(len(table), "sites", flush=True)
    packed = []
    for i, (state, (name, la, lo)) in enumerate(sorted(table.items())):
        path = os.path.join(a.work, state.replace(" ", "_") + ".json")
        if not os.path.exists(path):
            try:
                els = reduce(fetch(la, lo))
            except RuntimeError as e:                                       # a busy server: skip this site now, a re-run fills the gap
                print(f"{i + 1:2d}/{len(table)} {state:22s} SKIPPED ({e})", flush=True)
                time.sleep(20)
                continue
            json.dump(els, open(path, "w"), separators=(",", ":"))
            time.sleep(8)                                                   # be gentle with the free servers
        els = json.load(open(path))
        raw = json.dumps(els, separators=(",", ":")).encode()
        gz = gzip.compress(raw, 9)
        nb = sum(1 for e in els if "building" in e["tags"])
        print(f"{i + 1:2d}/{len(table)} {state:22s} {name:16s} {nb:4d} buildings  {len(els):5d} ways  {len(raw) // 1024:4d} KB -> {len(gz) // 1024:3d} KB gz", flush=True)
        packed.append([state, name, la, lo, nb, base64.b64encode(gz).decode()])
    js = "const US_PKG = " + json.dumps({"credit": "(c) OpenStreetMap contributors, ODbL", "r": ST_R, "sites": packed}, separators=(",", ":")) + ";\n"
    open(os.path.join(HERE, "us_buildings.js"), "w", encoding="utf-8").write(js)
    print("us_buildings.js", len(js) // 1024, "KB;", len(packed), "of", len(table), "sites")


if __name__ == "__main__":
    sys.exit(main())
