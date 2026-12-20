"""Create private luminance grids for VisionTest from the cached validation photos."""
from pathlib import Path
import sys
import numpy as np
from PIL import Image

root = Path(sys.argv[1])
for name in (root/"samples.txt").read_text().splitlines():
    assert Path(name).name == name
    rgb = np.asarray(Image.open(root/name).convert("RGB"),dtype=np.int32)
    h,w = rgb.shape[:2]
    grid = rgb[np.arange(48)*h//48][:,np.arange(64)*w//64]
    y = (grid @ [77,150,29]) >> 8
    (root/(name+".y")).write_bytes(y.astype(np.uint8).tobytes())
