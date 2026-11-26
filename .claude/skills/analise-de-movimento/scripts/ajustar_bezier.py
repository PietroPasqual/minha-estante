#!/usr/bin/env python3
"""Ajusta um cubic-bezier a um movimento medido.

Uso: ajustar_bezier.py "t0:v0,t1:v1,..."   (tempo em ms, valor em qualquer unidade)
Imprime a curva, a duração e o erro RMS em % do curso. Erro > ~2% = provavelmente mola/rebote.
"""
import sys, numpy as np
from scipy.optimize import minimize

def bez(p, u):
    a, b, c, d = p; lo = np.zeros_like(u); hi = np.ones_like(u)
    for _ in range(50):
        s = (lo + hi) / 2; x = 3*(1-s)**2*s*a + 3*(1-s)*s**2*c + s**3
        m = x < u; lo = np.where(m, s, lo); hi = np.where(m, hi, s)
    s = (lo + hi) / 2
    return 3*(1-s)**2*s*b + 3*(1-s)*s**2*d + s**3

def ajustar(ts, vs):
    ts = np.array(ts, float); vs = np.array(vs, float)
    u = (ts - ts[0]) / (ts[-1] - ts[0]); v = (vs - vs[0]) / (vs[-1] - vs[0]); best = None
    for ini in [(.25,.1,.25,1), (.1,.9,.3,1), (.7,0,.3,1), (.4,0,.2,1), (.3,1.5,.5,1), (.42,0,.58,1), (0,.8,.2,1)]:
        f = lambda p: np.sqrt(np.mean((bez(np.array([np.clip(p[0],0,1), p[1], np.clip(p[2],0,1), p[3]]), u) - v) ** 2))
        r = minimize(f, ini, method="Nelder-Mead", options={"xatol": 1e-4, "fatol": 1e-6, "maxiter": 3000})
        if best is None or r.fun < best.fun: best = r
    p = best.x
    return [float(np.clip(p[0],0,1)), float(p[1]), float(np.clip(p[2],0,1)), float(p[3])], ts[-1] - ts[0], best.fun * 100

if __name__ == "__main__":
    pares = [tuple(map(float, x.split(":"))) for x in sys.argv[1].split(",")]
    p, dur, err = ajustar([a for a, _ in pares], [b for _, b in pares])
    print(f"dur={dur:.0f}ms cubic-bezier({p[0]:.2f}, {p[1]:.2f}, {p[2]:.2f}, {p[3]:.2f}) erro={err:.1f}% do curso" + ("  <- provavelmente mola" if err > 2 else ""))
