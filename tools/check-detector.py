"""Desktop tensor contract check on the cached validation split. No object ground truth."""
from pathlib import Path
from collections import Counter
import sys
import numpy as np
from PIL import Image
from ai_edge_litert.interpreter import Interpreter

model = Interpreter(model_path="android/src/main/assets/efficientdet.tflite", num_threads=2)
model.allocate_tensors()
inp, = model.get_input_details()
out = model.get_output_details()
assert inp["dtype"] == np.uint8 and list(inp["shape"]) == [1,320,320,3]
assert len(out)==4 and list(out[0]["shape"])[-1]==4
root = Path(sys.argv[1])
labels = {2:"car",3:"motorcycle",5:"bus",7:"truck"}
counts = Counter()
frames = 0
for name in (root/"samples.txt").read_text().splitlines():
    a = np.asarray(Image.open(root/name).convert("RGB"))
    h,w = a.shape[:2]
    side = max(h,w)
    padded = np.zeros((side,side,3),dtype=np.uint8)
    l,t = (side-w)//2,(side-h)//2
    padded[t:t+h,l:l+w] = a
    idx = np.arange(320)*side//320
    model.set_tensor(inp["index"], padded[idx[:,None],idx][None])
    model.invoke()
    boxes, classes, scores, n = [model.get_tensor(d["index"])[0] for d in out]
    assert len(boxes)==len(classes)==len(scores) and 0<=n<=len(scores)
    assert all(0<=s<=1 for s in scores[:int(n)])
    assert all(float(c).is_integer() for c in classes[:int(n)])
    hits = [labels[c] for c,s in zip(classes[:int(n)],scores) if c in labels and s>=.5]
    frames += bool(hits)
    counts.update(hits)
print("Frames with candidates",frames,"candidate counts",counts)
