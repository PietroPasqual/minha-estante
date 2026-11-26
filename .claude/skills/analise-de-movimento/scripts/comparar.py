#!/usr/bin/env python3
"""Compara quadros originais x recriados por região (SSIM e MAE).

Uso: comparar.py PASTA_ORIGINAL PASTA_MEUS REGIOES.json N_QUADROS
REGIOES.json: {"C1": [x, y, w, h], ...}   originais n001.png..., recriados m001.png...
"""
import sys, json, numpy as np
from PIL import Image
from skimage.metrics import structural_similarity as ssim

o, m, regs, n = sys.argv[1], sys.argv[2], json.load(open(sys.argv[3])), int(sys.argv[4])
corte = lambda im, r: np.asarray(im.crop((r[0], r[1], r[0] + r[2], r[1] + r[3])).convert("L"), dtype=np.float32)
res = {k: [] for k in regs}
for i in range(1, n + 1):
    a, b = Image.open(f"{o}/n{i:03d}.png"), Image.open(f"{m}/m{i:03d}.png")
    for k, r in regs.items():
        x, y = corte(a, r), corte(b, r)
        res[k].append((float(np.abs(x - y).mean()), float(ssim(x, y, data_range=255))))
print("regiao  MAE medio  SSIM medio  pior quadro")
for k, v in res.items():
    s = [t[1] for t in v]; w = int(np.argmin(s))
    print(f"{k:6s}  {np.mean([t[0] for t in v]):8.2f}  {np.mean(s):9.3f}   #{w} (SSIM {s[w]:.3f})")
