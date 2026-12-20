"""Fit a small experimental daylight fog screen on DSERT-RoLL train sequences.
Usage: python3 tools/train-fog.py TRAIN_FOLDER VALIDATION_FOLDER
One RGB file per sequence named as in sample-frames.py. Never fit on validation.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image


def features(path):
    a = np.asarray(Image.open(path).convert("RGB"), dtype=np.int32)
    h,w,_ = a.shape
    a = a[np.arange(48)*h//48][:, np.arange(64)*w//64]
    y = (a @ [77,150,29]) >> 8
    result = []
    for band in [y[8:28], y[28:44]]:
        result.extend([band.mean(), band.std(), (band<64).mean(), (band>230).mean(),
                       np.abs(np.diff(band)).mean(), np.abs(np.diff(band,axis=0)).mean()])
    return np.array(result)


train, valid = [sorted(Path(folder).glob("*.rgb")) for folder in sys.argv[1:]]
assert train and valid and not {p.name for p in train}.intersection(p.name for p in valid)
x = np.stack([features(p) for p in train])
y = np.array([p.name.startswith("Fog-") for p in train])
mu, std = x.mean(0), x.std(0).clip(min=.001)
x = (x-mu)/std
w, b = np.zeros(x.shape[1]), 0.
for _ in range(1500):
    error = 1/(1+np.exp(-(x@w+b)))-y
    w -= .15*(x.T@error/len(x)+.03*w)
    b -= .15*error.mean()
print("train",len(x),"fog",sum(y))
print("weights", ",".join("%.10g"%v for v in w/std))
print("bias", b-mu@(w/std))
for label in sorted(set(p.name.split("-")[0] for p in valid)):
    scores = [1/(1+np.exp(-(features(p)@(w/std)+b-mu@(w/std)))) for p in valid if p.name.startswith(label+"-")]
    print(label,len(scores),sum(v>=.75 for v in scores),np.round(scores,2))
