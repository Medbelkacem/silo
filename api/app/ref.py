"""Reference geography: approximate coordinates of each wilaya's capital (lat, lng).
Used for distances in v1 instead of PostGIS (DECISIONS.md #25)."""

from math import asin, cos, radians, sin, sqrt

WILAYA_GEO: dict[int, tuple[float, float]] = {
    1: (27.87, -0.29), 2: (36.16, 1.33), 3: (33.80, 2.86), 4: (35.88, 7.11), 5: (35.56, 6.17), 6: (36.75, 5.06),
    7: (34.85, 5.73), 8: (31.62, -2.22), 9: (36.47, 2.83), 10: (36.37, 3.90), 11: (22.79, 5.52), 12: (35.40, 8.12),
    13: (34.88, -1.32), 14: (35.37, 1.32), 15: (36.71, 4.05), 16: (36.75, 3.06), 17: (34.67, 3.26), 18: (36.82, 5.77),
    19: (36.19, 5.41), 20: (34.83, 0.15), 21: (36.88, 6.91), 22: (35.19, -0.64), 23: (36.90, 7.77), 24: (36.46, 7.43),
    25: (36.37, 6.61), 26: (36.26, 2.75), 27: (35.93, 0.09), 28: (35.71, 4.54), 29: (35.40, 0.14), 30: (31.95, 5.33),
    31: (35.70, -0.63), 32: (33.68, 1.02), 33: (26.48, 8.47), 34: (36.07, 4.76), 35: (36.76, 3.48), 36: (36.77, 8.31),
    37: (27.67, -8.15), 38: (35.61, 1.81), 39: (33.37, 6.86), 40: (35.43, 7.14), 41: (36.29, 7.95), 42: (36.59, 2.45),
    43: (36.45, 6.26), 44: (36.27, 1.97), 45: (33.27, -0.31), 46: (35.30, -1.14), 47: (32.49, 3.67), 48: (35.74, 0.56),
    49: (29.26, 0.24), 50: (21.33, 0.95), 51: (34.42, 5.07), 52: (30.13, -2.17), 53: (27.20, 2.47), 54: (19.57, 5.77),
    55: (33.10, 6.06), 56: (24.55, 9.48), 57: (33.95, 5.92), 58: (30.58, 2.88),
}


def km(a: int | None, b: int | None) -> float | None:
    """Great-circle distance between two wilaya capitals, in km."""
    if not a or not b or a not in WILAYA_GEO or b not in WILAYA_GEO:
        return None
    (la1, lo1), (la2, lo2) = WILAYA_GEO[a], WILAYA_GEO[b]
    p1, p2, dl, dn = radians(la1), radians(la2), radians(la2 - la1), radians(lo2 - lo1)
    h = sin(dl / 2) ** 2 + cos(p1) * cos(p2) * sin(dn / 2) ** 2
    return round(2 * 6371 * asin(sqrt(h)), 1)


def point(wilaya: int, seed: str = "") -> dict | None:
    """Map position: the wilaya capital, nudged a little per listing so pins do not stack (commune-level privacy)."""
    if wilaya not in WILAYA_GEO:
        return None
    lat, lng = WILAYA_GEO[wilaya]
    h = sum(ord(c) for c in seed) if seed else 0
    return {"lat": round(lat + ((h % 17) - 8) * 0.012, 4), "lng": round(lng + ((h % 23) - 11) * 0.012, 4)}
