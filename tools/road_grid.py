"""QWR2 builder shared by the two independent source snapshots."""
import collections
import hashlib
import struct

def write_grid(routes, output):
    names=sorted(routes)
    cells=collections.defaultdict(set)
    records=bytearray()
    count=0
    for index,name in enumerate(names):
        lines=routes.pop(name)
        for line in lines:
            coords=[(round(x*1e6),round(y*1e6)) for x,y in line.simplify(.000025,preserve_topology=False).coords]
            for start in range(0,len(coords)-1,256):
                part=coords[start:start+257]
                offset=len(records)
                records.extend(struct.pack(">HH",index,len(part)))
                for x,y in part:
                    records.extend(struct.pack(">ii",x,y))
                for (x,y),(u,v) in zip(part,part[1:]):
                    # Pad by more than the largest GPS corridor at Indian latitudes.
                    for i in range((min(x,u)-500)//50000,(max(x,u)+500)//50000+1):
                        for j in range((min(y,v)-500)//50000,(max(y,v)+500)//50000+1):
                            cells[i*1000+j].add(offset)
                count+=1
    with output.open("wb") as f:
        f.write(b"QWR2"+struct.pack(">III",len(names),count,len(cells)))
        for name in names:
            label=name.encode()
            f.write(struct.pack(">H",len(label))+label)
        offset=f.tell()+12*len(cells)
        for key,group in sorted(cells.items()):
            f.write(struct.pack(">III",key,offset,len(group)))
            offset+=4*len(group)
        for key,group in sorted(cells.items()):
            for pointer in sorted(group):
                f.write(struct.pack(">I",offset+pointer))
        f.write(records)
    print(len(names),"route labels",count,"sections",len(cells),"cells",output.stat().st_size,"bytes")
    print(collections.Counter(n.split()[0] for n in names))
    print(hashlib.sha256(output.read_bytes()).hexdigest())
