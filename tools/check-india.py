"""Audit every section and cell reference in the packaged QWR2 indexes."""
from collections import Counter
from pathlib import Path
import hashlib
import struct

labels=set()
for name in ("india","osm"):
    data=Path(f"android/src/main/assets/{name}.qwr").read_bytes()
    assert data[:4]==b"QWR2"
    n,sections,cells=struct.unpack_from(">III",data,4)
    pos=16
    names=[]
    for _ in range(n):
        size=struct.unpack_from(">H",data,pos)[0]
        names.append(data[pos+2:pos+2+size].decode())
        pos+=size+2
    assert names==sorted(set(names))
    labels.update(names)
    table={}
    end=pos+12*cells
    previous=-1
    for i in range(cells):
        key,pointer,count=struct.unpack_from(">III",data,pos+12*i)
        assert key>previous and pointer==end and count>0
        previous=key
        end=pointer+4*count
        table[key]=set(struct.unpack_from(f">{count}I",data,pointer))
    offsets=set()
    for _ in range(sections):
        start=end
        offsets.add(start)
        label,size=struct.unpack_from(">HH",data,start)
        assert label<n and 2<=size<=257
        end=start+4+8*size
        for x,y in struct.iter_unpack(">ii",data[start+4:end]):
            assert 67000000<x<99000000 and 6000000<y<38000000
            assert start in table[x//50000*1000+y//50000]
    assert end==len(data) and set.union(*table.values())==offsets
    print(name,sections,cells,hashlib.sha256(data).hexdigest())
print(len(labels),Counter(label.split()[0] for label in labels))
