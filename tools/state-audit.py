"""Compare existing NH records with actual QWR2 geometry. Run from repo root."""
from collections import defaultdict
import hashlib
from pathlib import Path
import re
import struct
import sys

import duckdb
import shapely

source = Path(sys.argv[1])
if hashlib.sha256(source.read_bytes()).hexdigest() != "49668712d1bb6e8ba77314a13cb49e81797a5f4ec5eb1f590b7c3694e35078a2":
    raise ValueError("Review the inventory revision before comparison")
data = Path("android/src/main/assets/india.qwr").read_bytes()
magic, n, count, cells = struct.unpack_from(">4sIII", data)
assert magic == b"QWR2"
pos = 16
names = []
for _ in range(n):
    size, = struct.unpack_from(">H", data, pos)
    names.append(data[pos+2:pos+2+size].decode())
    pos += 2 + size
_, offset, pointers = struct.unpack_from(">III", data, pos + 12*(cells-1))
pos = offset + 4*pointers
packed = set()
for _ in range(count):
    label, size = struct.unpack_from(">HH", data, pos)
    end = pos + 4 + size*8
    packed.add((names[label], data[pos+4:end]))
    pos = end
assert pos == len(data)

db = duckdb.connect()
db.execute("set enable_geoparquet_conversion=false")
rows = db.execute("""select state_ut,road_name,geometry from read_parquet(?)
where status='EXISTING' and road_type='National Highway'""", [str(source)]).fetchall()
areas = defaultdict(set)
unresolved = defaultdict(int)
gaps = defaultdict(set)
for state, name, geometry in rows:
    if state.replace(" ", "").lower() == "madhyapradesh":
        state = "Madhya Pradesh"
    ref = re.fullmatch(r"NH[ -]*(\d+[A-Z]{0,4})", (name or "").strip().upper())
    if not ref:
        unresolved[state] += 1
        continue
    label = "NH " + ref[1]
    areas[state].add(label)
    found = False
    for line in shapely.get_parts(shapely.from_wkb(geometry)):
        if line.geom_type != "LineString" or line.is_empty:
            continue
        coords = list(line.simplify(.000025, preserve_topology=False).coords)
        # Adjacent chunks must share their endpoint. Compare geometry, not just the label.
        for start in range(0, len(coords)-1, 256):
            found = True
            points = coords[start:start+257]
            def key(seq):
                return label, b"".join(struct.pack(">ii", round(x*1e6), round(y*1e6)) for x,y in seq)
            if key(points) not in packed and key(reversed(points)) not in packed:
                gaps[state].add(label)
    if not found:
        gaps[state].add(label)

feeds = {"Telangana":"NH 65, NH 44 / Hyderabad","Delhi":"NH 44 / Delhi",
         "Tamil Nadu":"NH 32 / Chennai","Andhra Pradesh":"NH 16 / —",
         "Karnataka":"— / Bengaluru","Maharashtra":"— / Mumbai, Pune",
         "Chandigarh":"— / Chandigarh"}
print("""# State audit of the national highway pack

[Source and rebuild instructions](INDIA.md) · [Validation protocol](PROTOCOL.md)

Run `python tools/state-audit.py file.parquet` with the pinned 2024 MoRTH extract, DuckDB and Shapely. Compare each identifiable existing NH line against the shipped India pack after simplification, rounding and 256-edge splitting. A gap flags a label with any unmatched chunk. Counts of labels per area avoid adding lanes or carriageway lengths. Unresolved rows have no standard NH reference. They require review before adding aliases. The source combines Gujarat with other territories and also lists Daman Diu separately. Preserve this ambiguity. Zero rows means no eligible record under that area name.

This checks ingestion only. It cannot establish current designations, junction connectivity or completeness. The independent OSM pack stays separate. Never use these counts as a percentage of India's roads.

| Source area | Distinct NH labels | Labels with gaps | Unresolved rows | Bus stretches / police cities |
|---|---:|---|---:|---|""")
for state in sorted(set(areas) | set(unresolved) | {"Chandigarh","Puducherry","Lakshadweep"}):
    missing = ", ".join(sorted(gaps[state])) or "—"
    print(f"| {state} | {len(areas[state])} | {missing} | {unresolved[state]} | {feeds.get(state,'— / —')} |")
print("""
Bus data covers selected stretches only. City reports have no guaranteed highway or direction match. See [source age limits](DATA.md) and [measured availability](INDIA.md). Both use [Reclaim](https://api.reclaim.city/docs/) without a key. Public access alone does not establish redistribution rights. Keep raw feeds out of releases. Amazon Location uses an optional restricted key per request and its estimates expire after one minute. No continuous national car feed is available here.

Before updating a label, match a current notification to termini, direction and geometry. Review breaks, service roads and forks with a passenger. Do not infer a new alignment from a shared number or fill missing observations with synthetic traffic.""")
