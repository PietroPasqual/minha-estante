#!/usr/bin/env python3
"""Rastreia componentes por classe de cor numa região, quadro a quadro.

Uso: rastrear.py PASTA_QUADROS CLASSE X Y W H INICIO FIM [PASSO]
CLASSE: escuro | claro | verde | fundo (tudo que difere do fundo claro 247,248,253)
Imprime, por quadro, os 3 maiores componentes: x0-x1,y0-y1 (largura x altura) área.
Coordenadas são relativas à região (X,Y,W,H na imagem). Quadros nomeados n001.png...
Precisa de numpy, pillow, scipy.
"""
import sys, numpy as np
from PIL import Image
from scipy import ndimage as ndi

def componentes(mask, minimo=60):
    lab, n = ndi.label(mask); out = []
    for i, sl in enumerate(ndi.find_objects(lab), 1):
        a = int((lab[sl] == i).sum())
        if a >= minimo: out.append((a, sl[1].start, sl[0].start, sl[1].stop - 1, sl[0].stop - 1))
    return sorted(out, reverse=True)

def mascara(im, classe):
    lum = im.sum(2) / 3
    if classe == "escuro": return lum < 60
    if classe == "claro": return im.min(2) > 150
    if classe == "verde": return (im[:, :, 1] - im[:, :, 0] > 60) & (im[:, :, 1] > 110) & (im[:, :, 2] < 170)
    if classe == "fundo": return np.abs(im - np.array([247, 248, 253])).sum(2) > 30
    raise SystemExit("classe desconhecida")

if __name__ == "__main__":
    pasta, classe = sys.argv[1], sys.argv[2]
    x, y, w, h, a, b = map(int, sys.argv[3:9]); passo = int(sys.argv[9]) if len(sys.argv) > 9 else 1
    for n in range(a, b, passo):
        im = np.asarray(Image.open(f"{pasta}/n{n+1:03d}.png").convert("RGB").crop((x, y, x + w, y + h))).astype(int)
        cs = componentes(mascara(im, classe))[:3]
        print(f"#{n:3d}", " | ".join(f"{x0}-{x1},{y0}-{y1} ({x1-x0+1}x{y1-y0+1}) a{a_}" for a_, x0, y0, x1, y1 in cs))
