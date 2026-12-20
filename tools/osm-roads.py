"""Stream India highway ways into a random-access, memory-mappable grid (ODbL)."""
import argparse
import collections
from pathlib import Path
import re

import ijson
import shapely

parser=argparse.ArgumentParser()
parser.add_argument("source",type=Path)
parser.add_argument("--output",type=Path,default=Path("android/src/main/assets/osm.qwr"))
args=parser.parse_args()
with args.source.open("rb") as f:
    if next(ijson.items(f,"remark"),None):
        raise ValueError("Partial Overpass response")
routes=collections.defaultdict(list)
with args.source.open("rb") as f:
    for row in ijson.items(f,"elements.item",use_float=True):
        tags=row["tags"]
        if tags.get("access") in {"private","no"} or tags.get("area")=="yes":
            continue
        match=re.fullmatch(r"(NH|SH|NE|AH|EXP)[ -]*([0-9]{1,4}[A-Z]{0,4})",tags["ref"].split(";")[0].strip().upper())
        if not match:
            continue
        pts=[(p["lon"],p["lat"]) for p in row["geometry"]]
        if len(pts)>1 and all(67<x<99 and 6<y<38 for x,y in pts):
            routes[" ".join(match.groups())].append(pts)
if len(routes)<400:
    raise ValueError("Missing coverage")
from road_grid import write_grid

# Join only at shared endpoints. Keep branches and carriageways independent.
for name in routes:
    routes[name]=shapely.get_parts(shapely.line_merge(shapely.MultiLineString(routes[name])))
write_grid(routes,args.output)
