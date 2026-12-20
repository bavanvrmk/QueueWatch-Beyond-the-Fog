"""Build the offline India road database. See docs/INDIA.md for data and terms."""
import argparse
import hashlib
import re
from collections import defaultdict
from road_grid import write_grid
from pathlib import Path

import duckdb
import shapely

args = argparse.ArgumentParser()
args.add_argument("parquet", type=Path)
args.add_argument("--output", type=Path, default=Path("android/src/main/assets/india.qwr"))
opts = args.parse_args()
digest = hashlib.sha256(opts.parquet.read_bytes()).hexdigest()
if digest != "49668712d1bb6e8ba77314a13cb49e81797a5f4ec5eb1f590b7c3694e35078a2":
    raise ValueError("Unexpected source revision. Review before replacing the pinned snapshot.")
db = duckdb.connect()
db.execute("set enable_geoparquet_conversion=false")
rows = db.execute("""select road_name,road_type,geometry,state_ut from read_parquet(?)
where status='EXISTING' and road_type in ('National Highway','State Highway','State Expressway','Frontier Highway')
and road_name is not null order by road_name,id""", [str(opts.parquet)]).fetchall()
sections = defaultdict(dict)
states = set()
for name, kind, geom, state in rows:
    ref = re.fullmatch(r"(NH|SH|NE)[ -]*(\d+[A-Z]{0,4})", name.strip().upper())
    if ref:
        name = " ".join(ref.groups())
    elif kind != "State Expressway" or len(name) > 52:
        continue
    for line in shapely.get_parts(shapely.from_wkb(geom)):
        if line.geom_type != "LineString" or line.is_empty:
            continue
        if not (67<line.bounds[0]<=line.bounds[2]<99 and 6<line.bounds[1]<=line.bounds[3]<38):
            continue
        states.add(state.replace(" ","").lower())
        sections[name][line.normalize().wkb]=line
write_grid({key:lines.values() for key,lines in sections.items()},opts.output)
print(len(states),"distinct source area labels")
