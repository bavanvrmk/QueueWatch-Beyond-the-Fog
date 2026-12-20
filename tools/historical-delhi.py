"""Offline coverage checks only. No identifiers or location traces are emitted."""
from collections import Counter, defaultdict
from hashlib import sha1
from io import BytesIO
from pathlib import Path
from sys import argv
from xml.etree import ElementTree as ET
from zipfile import ZipFile
import json
import numpy as np
import pandas as pd


def timing(archive):
    data = archive.read_bytes()
    if sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest() != "9fb28b62231be421b97155bd2a82ed005caa4cb0":
        raise ValueError("Unexpected Delhi bus archive")
    totals = defaultdict(Counter)
    with ZipFile(archive) as z:
        for name in z.namelist():
            if not name.endswith(".xlsx"):
                continue
            route = name.split("/")[1]
            counts = totals[route]
            counts["days"] += 1
            # Excel shared strings and node numbers must stay scoped to this file.
            tracks = defaultdict(list)
            with ZipFile(BytesIO(z.read(name))) as sheet:
                strings = ["".join(item.itertext()) for item in ET.fromstring(sheet.read("xl/sharedStrings.xml"))]
                rows = ET.fromstring(sheet.read("xl/worksheets/sheet1.xml")).findall(".//{*}row")
                for i, row in enumerate(rows):
                    fields = {}
                    for cell in row.findall("{*}c"):
                        v = cell.findtext("{*}v")
                        fields[cell.get("r")[0]] = strings[int(v)] if cell.get("t") == "s" else v
                    if not i:
                        if [fields.get(k) for k in "BCDE"] != ["Node","Number","Route","Time"]:
                            raise ValueError("Column mismatch")
                        continue
                    counts["rows"] += 1
                    try:
                        hh, mm, ss, ms = map(int, fields["E"].split(":"))
                        if not fields["C"] or fields["D"] not in ("up","down") or not (0 <= hh < 24 and 0 <= mm < 60 and 0 <= ss < 60 and 0 <= ms < 1000):
                            raise ValueError()
                        tracks[fields["C"],fields["D"]].append(((hh*3600+mm*60+ss)*1000+ms,int(fields["B"])))
                    except (KeyError, AttributeError, ValueError, TypeError):
                        counts["invalid"] += 1
            for track in tracks.values():
                # Don't connect over conflicting simultaneous records.
                by_time = defaultdict(set)
                for t,node in track:
                    by_time[t].add(node)
                counts["repeatedTimes"] += len(track)-len(by_time)
                times = sorted(by_time)
                for a,b in zip(times,times[1:]):
                    if len(by_time[a]) != 1 or len(by_time[b]) != 1:
                        counts["ambiguous"] += 1
                        continue
                    dt = (b-a)/1000
                    counts["rapid" if 4 <= dt <= 30 else "coarse" if 30 < dt <= 75 else "short" if dt < 4 else "long"] += 1
    return totals


def density(root):
    days = set()
    blocks = []
    for path in sorted(root.glob("*.csv.gz")):
        df = pd.read_csv(path)
        columns = [f"{kind}Density{i}" for i in range(1,7) for kind in ["Queue","Stop"]]
        ts = df.EpochTime.to_numpy()
        if len(ts)!=54001 or ts[0]%300 or not (np.diff(ts)==1).all() or ts[0] in days:
            raise ValueError(f"Unexpected sampling in {path.name}")
        days.add(ts[0])
        data = df[columns].to_numpy().reshape(-1,6,2)
        q,s = data[:,:,0],data[:,:,1]
        if not ((0<=s)&(s<=q)&(q<=1)).all():
            raise ValueError(f"Invalid density in {path.name}")
        # The final sample at 22:00 belongs to the next half-open window.
        blocks.append(data[:-1].reshape(180,300,6,2).mean(axis=1))
    if len(days)!=40:
        raise ValueError("Expected all 40 days")
    q,s = np.concatenate(blocks).reshape(-1,2).T
    return dict(days=len(days),cameraWindows=len(q),meanQueue=q.mean(),meanStop=s.mean(),
                queueAtLeast30=int((q>=.30).sum()),bothAtLeast30=int(((q>=.30)&(s>=.30)).sum()),
                highQueueLowStop=int(((q>=.30)&(s<.10)).sum()))


if __name__ == "__main__":
    print(json.dumps({"density": density(Path(argv[1])), "routes": timing(Path(argv[2]))}, indent=2))
